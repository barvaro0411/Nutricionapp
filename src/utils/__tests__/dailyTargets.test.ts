import { buildProgressStats, comparisonDates } from "../progressStats";
import { progressTargets, targetsForWeek } from "../progressTargets";
import { computeMacroEnergySplit, computeMetricTrendInsights } from "../trendInsights";
import { calculateNutritionGoals } from "../nutritionCalculator";

const standard = { calories: 2000, proteinG: 140, carbsG: 220, fatG: 65 };
const goal = { calories: 2000, protein_g: 140, carbs_g: 220, fat_g: 65 };
const plan = { dailyGoals: { standard, matchDay: { ...standard, calories: 2600, carbsG: 370, weekdays: [0] } } };

test("compares the same elapsed weekdays even across a year boundary", () => {
  const { current, previous } = comparisonDates("week", "2027-01-01");
  expect(current).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  expect(previous[0]).toBe("2026-12-21");
  expect(previous[4]).toBe("2026-12-25");
  expect(comparisonDates("week", "2026-12-14").previous).toEqual(["2026-12-07"]);
});

test.each([7, 30] as const)("compares non-overlapping windows of %i days", period => {
  const { current, previous } = comparisonDates(period, "2026-12-14");
  expect(new Set([...previous, ...current]).size).toBe(period * 2);
  expect(current[0]).toBe(period === 7 ? "2026-12-08" : "2026-11-15");
  expect(previous[period - 1]).toBe(period === 7 ? "2026-12-07" : "2026-11-14");
});

test("resolves load days individually and skips empty days in both averages", () => {
  const dates = ["2026-12-12", "2026-12-13", "2026-12-14"];
  const { days } = buildProgressStats(dates.slice(1).map((date, i) => ({
    log_date: date, total_calories: i === 0 ? 2600 : 2000, meal_count: 2, total_protein: 120, total_carbs: 200, total_fat: 70,
  })), dates);
  const targets = progressTargets(days, targetsForWeek(plan, goal))!;
  expect(targets.mean?.calories).toBe(2300);
  expect(targets.byDate[dates[1]].calories).toBe(2600);
  expect(computeMetricTrendInsights(days, "calories", 2300, targets.byDate)).toMatchObject({
    daysOnTarget: 2, loggedDays: 2, targetPct: 100,
  });
  expect(targetsForWeek(plan, { ...goal, calories: 2200 })[0].calories).toBe(2200);
});

test("energy share rounding always adds to exactly 100", () => {
  const split = computeMacroEnergySplit({ protein: 101, carbs: 99, fat: 0 });
  expect(split.proteinPct + split.carbsPct + split.fatPct).toBe(100);
});

test("respects the automatic estimation limits and an explicitly selected basal measurement", () => {
  const profile = { weightKg: 70, heightCm: 175, age: 32, objective: "lose_weight", gender: "male", activityLevel: "moderate" } as const;
  expect(() => calculateNutritionGoals({ ...profile, age: 17, objective: "maintain" })).toThrow();
  expect(() => calculateNutritionGoals({ ...profile, age: 19 })).toThrow();
  expect(() => calculateNutritionGoals({ ...profile, weightKg: 49 })).toThrow();
  expect(calculateNutritionGoals(profile, 2200).calories).toBe(3110);
  expect(calculateNutritionGoals({ ...profile, objective: "gain_muscle" }, 1600).calories).toBe(2604);
});
