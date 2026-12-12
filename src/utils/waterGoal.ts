export function waterGoalMlFor(planMl?: number | null, weightKg?: number | null) {
  if (planMl && Number.isFinite(planMl) && planMl > 0) return Math.round(planMl);
  return weightKg && Number.isFinite(weightKg) && weightKg > 0 ? Math.round(weightKg * 35) : 2000;
}
