import { resolveDayPlanTargets, type PlanShapeLike } from "./personalPlan";
import type { Nutrients } from "./nutritionMath";
import type { DayStat } from "./progressStats";

export function targetsForWeek(plan: PlanShapeLike | null | undefined, goal: {
  calories: number; protein_g: number; carbs_g: number; fat_g: number;
}) {
  const base = {
    calories: Number(goal.calories), proteinG: Number(goal.protein_g),
    carbsG: Number(goal.carbs_g), fatG: Number(goal.fat_g),
  };
  return Array.from({ length: 7 }, (_, weekday) => {
    const day = resolveDayPlanTargets(plan, weekday, base);
    return {
      isMatchDay: day.isMatchDay,
      calories: day.calories, protein: day.proteinG, carbs: day.carbsG, fat: day.fatG,
    };
  });
}

export function meanTargets(targets: Nutrients[]) {
  if (!targets.length) return undefined;
  const mean = (key: keyof Nutrients) =>
    Math.round(targets.reduce((sum, goal) => sum + goal[key], 0) / targets.length);
  return { calories: mean("calories"), protein: mean("protein"), carbs: mean("carbs"), fat: mean("fat") };
}

export function progressTargets(days: DayStat[], week?: Nutrients[]) {
  if (week?.length !== 7) return undefined;
  const byDate: Record<string, Nutrients> = {};
  const logged: Nutrients[] = [];
  for (const day of days) {
    const target = week[new Date(day.date + "T12:00:00Z").getUTCDay()];
    byDate[day.date] = target;
    if (day.mealCount > 0) logged.push(target);
  }
  return { byDate, mean: meanTargets(logged) };
}
