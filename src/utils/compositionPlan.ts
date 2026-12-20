import type { MasterPlanData } from "@/data/masterPlan";
import type { Database } from "@/types/database.types";
import { ActivityLevel, Goals, GoalsSchema, Objective, OnboardingProfileSchema } from "@/types/profile";
import { Measurement, decimal, displayDate, sameSource } from "./bodyComposition";
import { withStandardGoals } from "./planGoals";
import { automaticGoalWarning } from "./goalEligibility";
import { calculateBMR, calculateTDEE, calculateNutritionGoals } from "./nutritionCalculator";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export const objectives = {
  gain_muscle: "Ganar músculo",
  maintain: "Mantener peso",
  lose_weight: "Reducir grasa",
} as const;
export const activities = {
  sedentary: "Sedentaria",
  light: "Ligera",
  moderate: "Moderada",
  active: "Activa",
  very_active: "Muy activa",
} as const;

export type Proposal = {
  objective: Objective;
  activity: ActivityLevel;
  weight: number;
  bmr: number;
  basalSource: "report" | "profile" | "fallback";
  maintenance: number;
  goals: Goals;
};

export function isLatestWeight(history: Measurement[], selected: Measurement) {
  return !!selected.values.weight && !history.some(item => item.values.weight && item.date > selected.date);
}

export function makeProposal(profile: Profile, entry: Measurement, objective: Objective, activity: ActivityLevel):
  Proposal | { error: string } {
  const input = OnboardingProfileSchema.omit({ fullName: true }).safeParse({
    gender: profile.gender, age: profile.age, heightCm: profile.height_cm,
    weightKg: entry.values.weight, activityLevel: activity, objective,
  });
  if (!input.success) return { error: "Completa tu edad, estatura y sexo en el perfil y revisa el peso de la medición." };
  const { age, heightCm, gender, weightKg: weight } = input.data;
  const warning = automaticGoalWarning(input.data);
  if (warning) return { error: warning };
  const estimate = calculateBMR(weight, heightCm, age, gender);
  const reported = entry.values.bmr;
  // OCR plausibility check, not a clinical cutoff. Never treat basal energy as daily expenditure.
  const useReport = !!reported && Math.abs(estimate - reported) <= estimate * 0.2;
  const bmr = useReport ? Math.round(reported) : estimate;
  const maintenance = calculateTDEE(bmr, activity);

  const goals = GoalsSchema.safeParse(calculateNutritionGoals(input.data, bmr));
  if (!goals.success || bmr < 600 || bmr > 5000) {
    return { error: "Revisa el informe y los datos del perfil. La estimación queda fuera del rango de la app." };
  }
  return { objective, activity, weight, bmr, basalSource: useReport ? "report" : reported ? "fallback" : "profile",
    maintenance, goals: goals.data };
}

export function trendNote(history: Measurement[], selected: Measurement, objective: Objective) {
  const previous = history.find(item => item.date < selected.date && sameSource(item, selected) &&
    ((item.values.skeletal && selected.values.skeletal) || (item.values.fatPercent && selected.values.fatPercent)));
  const tips = {
    gain_muscle: "Registra cargas y repeticiones en tus sesiones de fuerza para ver si progresas.",
    maintain: "Revisa si el peso se mantiene estable entre mediciones comparables.",
    lose_weight: "Sigue también tu fuerza y músculo al revisar la evolución de la grasa.",
  };
  if (!previous) return tips[objective] + " Repite la medición con el mismo equipo y en condiciones similares.";
  const changes: string[] = [];
  const signed = (n: number) => (n > 0 ? "+" : "") + decimal(n);
  const muscle = selected.values.skeletal && previous.values.skeletal
    ? selected.values.skeletal - previous.values.skeletal : undefined;
  const fat = selected.values.fatPercent && previous.values.fatPercent
    ? selected.values.fatPercent - previous.values.fatPercent : undefined;
  if (muscle !== undefined) changes.push("músculo esquelético " + signed(muscle) + " kg");
  if (fat !== undefined) changes.push("grasa " + signed(fat) + " puntos porcentuales");
  let tip = tips[objective];
  if (objective === "gain_muscle" && muscle !== undefined && muscle <= 0) {
    tip = "Antes de aumentar más las calorías, revisa tu progresión en fuerza y la regularidad de tus comidas.";
  } else if (objective === "gain_muscle" && muscle && muscle > 0 && fat !== undefined && fat <= 0) {
    tip = "La tendencia va en la dirección de tu objetivo. Contrástala con tu progreso en fuerza.";
  } else if (objective === "lose_weight" && muscle && muscle < 0) {
    tip = "Confirma la tendencia en condiciones similares antes de reducir más las calorías.";
  }
  return "Desde el " + displayDate(previous.date) + " · " + changes.join(" · ") + ". " + tip;
}

export function updatePlan(plan: MasterPlanData, entry: Measurement, proposal: Proposal): MasterPlanData {
  const { goals, weight, bmr, objective } = proposal;
  const { fatPercent, skeletal } = entry.values;
  return {
    ...withStandardGoals(plan, goals),
    user: {
      ...plan.user, currentWeightKg: weight, bmrKcal: bmr,
      bodyFatPct: fatPercent && fatPercent >= 3 && fatPercent <= 70 ? fatPercent : plan.user.bodyFatPct,
      skeletalMuscleKg: skeletal && skeletal >= 10 && skeletal <= 100 ? skeletal : plan.user.skeletalMuscleKg,
      objectiveTitle: objectives[objective], weeklyPaceKg: null,
      objectiveDesc: "Metas estándar revisadas con la medición del " + displayDate(entry.date) + ".",
    },
  };
}

// Saving a measurement alone must not change the estimated expenditure shown in
// Settings. Use the report only when both the profile and active targets match.
export function matchingProposal(history: Measurement[], profile: Profile | null,
  active?: Pick<Database["public"]["Tables"]["goals"]["Row"], "calories" | "protein_g" | "carbs_g" | "fat_g">) {
  if (!profile?.objective || !profile.activity_level || !active) return null;
  for (const entry of history) {
    if (!entry.applied || entry.values.weight !== profile.current_weight_kg) continue;
    const proposal = makeProposal(profile, entry, profile.objective, profile.activity_level);
    if ("error" in proposal) continue;
    const { goals } = proposal;
    if (active.calories === goals.calories && active.protein_g === goals.proteinG &&
        active.carbs_g === goals.carbsG && active.fat_g === goals.fatG) return { entry, proposal };
  }
  return null;
}
