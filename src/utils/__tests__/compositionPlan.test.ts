import { MasterPlanSchema } from "@/data/masterPlan";
import { buildLocalMasterPlanTemplate } from "@/services/personalPlanTemplate";
import type { ActivityLevel, Objective } from "@/types/profile";
import { Measurement } from "../bodyComposition";
import { isLatestWeight, makeProposal, matchingProposal, Profile, trendNote, updatePlan } from "../compositionPlan";
import { resolveDayPlanTargets } from "../personalPlan";

const profile: Profile = {
  id: "test", full_name: "Ejemplo", age: 31, gender: "male", height_cm: 180, birth_date: null,
  current_weight_kg: 80, activity_level: "moderate", objective: "maintain", created_at: "", updated_at: "",
};
const report: Measurement = { source: "InBody", date: "2026-09-07",
  values: { weight: 83.4, bmr: 1800, skeletal: 37, fatPercent: 18 } };

function review(objective: Objective, activity: ActivityLevel = "moderate", entry = report) {
  const result = makeProposal(profile, entry, objective, activity);
  if ("error" in result) throw new Error(result.error);
  return result;
}

test("el gasto depende de la actividad y del metabolismo basal, los macros del objetivo y el peso revisado", () => {
  const muscle = review("gain_muscle");
  const maintain = review("maintain");
  const reduce = review("lose_weight");
  expect(muscle).toMatchObject({ basalSource: "report", maintenance: 2790, goals: { calories: 2930, proteinG: 150 } });
  expect(maintain.goals).toMatchObject({ calories: 2790, proteinG: 133 });
  expect(reduce.goals.calories).toBe(2511);
  expect(review("lose_weight", "very_active").goals.calories).toBe(3420 - 300);
  expect(review("maintain", "sedentary").goals).toMatchObject({ calories: 2160, proteinG: 117 });
  for (const { goals } of [muscle, maintain, reduce]) {
    const energy = goals.proteinG * 4 + goals.carbsG * 4 + goals.fatG * 9;
    expect(Math.abs(energy - goals.calories)).toBeLessThanOrEqual(2);
  }
});

test("una tasa basal ausente o discordante utiliza el peso de la medición y la fórmula del perfil", () => {
  const missing = review("maintain", "moderate", { ...report, values: { weight: 83.4 } });
  const invalid = review("maintain", "moderate", { ...report, values: { weight: 83.4, bmr: 4600 } });
  expect(missing).toMatchObject({ basalSource: "profile", bmr: 1809 });
  expect(invalid).toMatchObject({ basalSource: "fallback", bmr: 1809 });
  expect(invalid.goals).toEqual(missing.goals);
});

test("evita propuestas con datos incompletos, en menores y déficits de riesgo", () => {
  for (const age of [null, 17]) {
    expect(makeProposal({ ...profile, age }, report, "gain_muscle", "moderate")).toHaveProperty("error");
  }
  expect(makeProposal(profile, { ...report, values: {} }, "maintain", "moderate")).toHaveProperty("error");
  expect(makeProposal(profile, { ...report, values: { weight: 58 } }, "lose_weight", "moderate")).toHaveProperty("error");
  expect(makeProposal({ ...profile, age: 19 }, report, "lose_weight", "active")).toHaveProperty("error");
});

test("considera el último peso de cualquier fuente, incluso si la última anotación no incluye peso", () => {
  const newest = { ...report, source: "Balanza", date: "2026-09-09" };
  const partial = { ...newest, values: { waist: 78 } };
  expect(isLatestWeight([newest, report], report)).toBe(false);
  expect(isLatestWeight([partial, report], report)).toBe(true);
  expect(isLatestWeight([partial, report], partial)).toBe(false);
});

test("la evolución compara solo indicadores equivalentes del mismo origen", () => {
  const history = [report, { ...report, date: "2026-09-05", source: "Balanza" },
    { ...report, date: "2026-09-03", values: { muscle: 42 } },
    { ...report, date: "2026-08-10", values: { skeletal: 36.5, fatPercent: 19.1 } }];
  const note = trendNote(history, report, "gain_muscle");
  expect(note).toContain("10/08/2026");
  expect(note).toContain("+0,5 kg");
  expect(note).toContain("-1,1 puntos porcentuales");
  expect(note).toContain("progreso en fuerza");
  expect(trendNote(history.slice(0, 3), report, "gain_muscle")).not.toContain("Desde");
});

test.each([[2, 5], []].map(days => ({ days })))("respeta los días especiales y la estructura del Plan Maestro ($days)", ({ days }) => {
  const plan = buildLocalMasterPlanTemplate({
    fullName: "Prueba", gender: "male", age: 31, heightCm: 180, weightKg: 80,
    targetWeightKg: 85, activityLevel: "moderate", objective: "maintain", matchDayWeekdays: days,
    trainingDaysPerWeek: 4, mealsPerDay: 4,
  });
  const proposal = review("gain_muscle");
  const revised = updatePlan(plan, report, proposal);
  expect(MasterPlanSchema.safeParse(revised).success).toBe(true);
  expect(revised.user).toMatchObject({ bodyFatPct: 18, skeletalMuscleKg: 37, bmrKcal: 1800, currentWeightKg: 83.4 });
  expect(revised.weeklyRoutine).toEqual(plan.weeklyRoutine);
  expect(revised.mealSchedule.map(meal => meal.time)).toEqual(plan.mealSchedule.map(meal => meal.time));
  expect(revised.mealSchedule.reduce((sum, m) => sum + m.energyKcal, 0)).toBe(proposal.goals.calories);
  expect(revised.mealSchedule.reduce((sum, m) => sum + parseInt(m.proteinG, 10), 0)).toBe(proposal.goals.proteinG);
  expect(revised.dailyGoals.standard).toMatchObject(proposal.goals);
  expect(resolveDayPlanTargets(revised, 3, proposal.goals)).toEqual({ isMatchDay: false, ...proposal.goals });
  if (days.length) {
    expect(revised.dailyGoals.matchDay).toEqual(plan.dailyGoals.matchDay);
    expect(resolveDayPlanTargets(revised, 2, proposal.goals)).toMatchObject({ isMatchDay: true,
      calories: plan.dailyGoals.matchDay.calories });
  } else {
    expect(revised.dailyGoals.matchDay).toMatchObject(proposal.goals);
  }
  const partial = updatePlan(revised, { ...report, values: { weight: 83.4 } }, proposal);
  expect(partial.user).toMatchObject({ bodyFatPct: 18, skeletalMuscleKg: 37 });
});

test("el perfil solo enlaza el informe confirmado mientras sus metas sigan vigentes", () => {
  const { goals } = review("maintain");
  const currentProfile = { ...profile, current_weight_kg: 83.4 };
  const active = { calories: goals.calories, protein_g: goals.proteinG, carbs_g: goals.carbsG, fat_g: goals.fatG };
  const history = [{ ...report, date: "2026-09-09" }, { ...report, applied: true as const }];
  expect(matchingProposal([report], currentProfile, active)).toBeNull();
  expect(matchingProposal(history, currentProfile, active)?.entry.date).toBe(report.date);
  expect(matchingProposal(history, profile, active)).toBeNull();
  expect(matchingProposal(history, currentProfile, { ...active, protein_g: 170 })).toBeNull();
});
