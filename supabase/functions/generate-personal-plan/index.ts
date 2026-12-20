import { GoalsSchema, OnboardingProfileSchema } from "../../../src/types/profile.ts";
import { automaticGoalWarning } from "../../../src/utils/goalEligibility.ts";
import { ApiError, authenticate, errorResponse, json, methodResponse, readBody, reserveAiRequest } from "../_shared/http.ts";
import { parseModelJson } from "../_shared/gemini.ts";
import { generateText, optionalGeminiKey } from "../_shared/aiRouting.ts";
import { extractDietaryPreferences, formatCompactDietaryNote } from "../_shared/dietaryPreferences.ts";
import { clampPlanInteger, formatWeekdaysLabel, normalizeWeekdays, loadDayTargets, resizeMeals, standardDaysLabel, type PlanMacroTargets } from "../../../src/utils/personalPlan.ts";
import { GENERATE_PERSONAL_PLAN_SYSTEM_PROMPT } from "./prompts/planPrompt.ts";
import { AIPersonalPlanOutputSchema, GeneratePersonalPlanRequestSchema, type GeneratePersonalPlanRequest } from "./types.ts";

interface ProfileRow {
  full_name?: string | null;
  age?: number | null;
  gender?: string | null;
  height_cm?: number | null;
  current_weight_kg?: number | null;
  target_weight_kg?: number | null;
  activity_level?: string | null;
  objective?: string | null;
}

function buildPlanUserPrompt(
  input: GeneratePersonalPlanRequest,
  profile: ProfileRow,
  currentGoals: PlanMacroTargets,
  loadGoals: PlanMacroTargets,
  dietaryNote: string | undefined,
): string {
  const payload = {
    profile: {
      age: profile.age,
      gender: profile.gender,
      heightCm: profile.height_cm,
      currentWeightKg: profile.current_weight_kg,
      targetWeightKg: input.targetWeightKg ?? profile.target_weight_kg ?? profile.current_weight_kg,
      activityLevel: profile.activity_level,
      objective: profile.objective,
    },
    currentGoals,
    loadGoals,
    preferences: {
      matchDayWeekdays: input.matchDayWeekdays,
      matchDaysLabel: formatWeekdaysLabel(input.matchDayWeekdays),
      trainingDaysPerWeek: input.trainingDaysPerWeek,
      trainingFocus: input.trainingFocus,
      equipment: input.equipment,
      mealsPerDay: input.mealsPerDay,
      includeSupplements: input.includeSupplements,
      ...(input.customNotes ? { customNotes: input.customNotes } : {}),
    },
    ...(dietaryNote ? { strictDietaryExclusion: dietaryNote } : {}),
  };

  return "Diseña el Plan Maestro JSON considerando estos datos exactos: " + JSON.stringify(payload);
}

export async function handleRequest(req: Request) {
  const method = methodResponse(req);
  if (method) return method;
  const start = Date.now();
  try {
    const { client, user } = await authenticate(req);
    const parsed = GeneratePersonalPlanRequestSchema.safeParse(await readBody(req, 16384));
    if (!parsed.success) {
      throw new ApiError(400, "INVALID_REQUEST", "Los parámetros para generar el plan no son válidos.");
    }
    const input = parsed.data;
    const enforcedWeekdays = normalizeWeekdays(input.matchDayWeekdays);

    const geminiKey = await optionalGeminiKey(client);

    const [profileRes, goalRes] = await Promise.all([
      client
        .from("profiles")
        .select("full_name,age,gender,height_cm,current_weight_kg,target_weight_kg,activity_level,objective,dietary_restrictions,custom_allergies")
        .eq("id", user.id)
        .maybeSingle(),
      client
        .from("goals")
        .select("calories,protein_g,carbs_g,fat_g")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    const profile = (profileRes.data ?? null) as ProfileRow | null;
    const goal = goalRes.data;
    if (profileRes.error || goalRes.error) throw new ApiError(503, "PROFILE_ERROR", "No pudimos cargar tus datos.");
    const inputs = OnboardingProfileSchema.omit({ fullName: true }).safeParse({
      age: profile?.age, heightCm: profile?.height_cm, weightKg: profile?.current_weight_kg,
      gender: profile?.gender, activityLevel: profile?.activity_level, objective: profile?.objective,
    });
    const active = GoalsSchema.safeParse({
      calories: goal?.calories, proteinG: goal?.protein_g, carbsG: goal?.carbs_g, fatG: goal?.fat_g,
    });
    if (!profile || !inputs.success || !active.success) {
      throw new ApiError(400, "PROFILE_REQUIRED", "Completa tu perfil y tus metas antes de generar un plan.");
    }
    const standard = active.data;
    const matchDay = loadDayTargets(standard, enforcedWeekdays.length > 0);
    const warning = automaticGoalWarning(inputs.data);
    if (warning) throw new ApiError(400, "AUTOMATIC_PLAN_UNAVAILABLE", warning);
    await reserveAiRequest(client, user.id);
    const dietaryNote = formatCompactDietaryNote(extractDietaryPreferences(profile));

    const validate = (raw: string) => {
      if (!AIPersonalPlanOutputSchema.safeParse(parseModelJson(raw)).success) {
        throw new ApiError(502, "AI_INVALID_RESPONSE", "La IA no devolvió un plan personal con formato válido.");
      }
    };

    const result = await generateText({
      geminiKey,
      task: "text",
      json: true,
      maxTokens: 3200,
      temperature: 0.3,
      validate,
      messages: [
        { role: "system", content: GENERATE_PERSONAL_PLAN_SYSTEM_PROMPT },
        { role: "user", content: buildPlanUserPrompt(input, profile, standard, matchDay, dietaryNote) },
      ],
    });

    const parsedPlan = AIPersonalPlanOutputSchema.safeParse(parseModelJson(result.text));
    if (!parsedPlan.success) {
      throw new ApiError(502, "AI_INVALID_RESPONSE", "La IA no devolvió un plan personal válido.");
    }

    const aiPlan = parsedPlan.data;
    const { heightCm, weightKg: currentWeightKg } = inputs.data;
    const targetWeightKg = input.targetWeightKg ?? profile.target_weight_kg ?? currentWeightKg;
    const waterMl = clampPlanInteger(aiPlan.dailyGoals.waterMl, 1200, 6000);
    const ranges = (goals: PlanMacroTargets) => ({
      ...goals,
      caloriesRange: goals.calories + " kcal",
      carbsRange: goals.carbsG + " g",
      fatRange: goals.fatG + " g",
    });

    const sanitizedPlan = {
      user: {
        fullName: profile?.full_name?.trim() || aiPlan.user.fullName || "Usuario",
        heightCm: Math.round(heightCm * 10) / 10,
        currentWeightKg: Math.round(currentWeightKg * 10) / 10,
        targetWeightKg: Math.round(targetWeightKg * 10) / 10,
        weeklyPaceKg: aiPlan.user.weeklyPaceKg || null,
        objectiveTitle: aiPlan.user.objectiveTitle,
        objectiveDesc: aiPlan.user.objectiveDesc,
      },
      dailyGoals: {
        standard: {
          ...ranges(standard),
          days: standardDaysLabel(enforcedWeekdays),
          proteinRange: standard.proteinG + " g",
        },
        matchDay: {
          ...ranges(matchDay),
          days: formatWeekdaysLabel(enforcedWeekdays),
          weekdays: enforcedWeekdays,
          focus: aiPlan.dailyGoals.matchDay.focus,
        },
        waterMl,
        waterRangeL: String(waterMl / 1000).replace(".", ",") + " L",
      },
      mealSchedule: resizeMeals(aiPlan.mealSchedule, standard),
      weeklyRoutine: aiPlan.weeklyRoutine,
      supplements: input.includeSupplements ? aiPlan.supplements : [],
      dailyChecklist: input.includeSupplements ? aiPlan.dailyChecklist :
        aiPlan.dailyChecklist.filter(item => !/suplement|creatina|whey|multivitam|prote[ií]na en polvo/i.test(item)),
    };

    return json(
      {
        success: true,
        plan: sanitizedPlan,
        meta: {
          model: result.model,
          latency_ms: Date.now() - start,
        },
      },
      200,
      req,
    );
  } catch (error) {
    return errorResponse(error, req);
  }
}

Deno.serve(handleRequest);
