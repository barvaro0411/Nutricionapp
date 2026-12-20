import type { MasterPlanData } from "@/data/masterPlan";
import type { Goals } from "@/types/profile";
import { getMatchDayWeekdays, resizeMeals } from "./personalPlan";

export function withStandardGoals(plan: MasterPlanData, goals: Goals, previous?: Goals): MasterPlanData {
  const { calories, proteinG, carbsG, fatG } = goals;
  const standard = previous ?? plan.dailyGoals.standard;
  const changed = standard.calories !== calories || standard.proteinG !== proteinG ||
    standard.carbsG !== carbsG || standard.fatG !== fatG;
  const specialDays = getMatchDayWeekdays(plan).length > 0;
  if (!changed && specialDays) return plan;
  const targets = {
    calories, proteinG, carbsG, fatG,
    caloriesRange: goals.calories + " kcal", carbsRange: goals.carbsG + " g", fatRange: goals.fatG + " g",
  };
  return {
    ...plan,
    dailyChecklist: plan.dailyChecklist.map(text =>
      /^Alcanzar \d+g de proteína diaria$/.test(text) ? `Alcanzar ${goals.proteinG}g de proteína diaria` : text
    ),
    mealSchedule: changed ? resizeMeals(plan.mealSchedule, goals) : plan.mealSchedule,
    dailyGoals: {
      ...plan.dailyGoals,
      standard: changed ? { ...plan.dailyGoals.standard, ...targets, proteinRange: goals.proteinG + " g" } : plan.dailyGoals.standard,
      matchDay: specialDays ? plan.dailyGoals.matchDay :
        { ...plan.dailyGoals.matchDay, ...targets },
    },
  };
}
