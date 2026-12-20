import { MealType } from "@/types/meal";
import { DietaryRestriction } from "@/types/profile";
import { Recipe, UpsertShoppingItemInput } from "@/types/recipe";
import { isRecipeCompatible } from "@/utils/foodAlerts";
import { buildShoppingItemsFromRecipe } from "@/utils/shoppingList";

export type WeekdayId = "lun" | "mar" | "mie" | "jue" | "vie" | "sab" | "dom";

export const WEEKLY_PLANNER_DAYS: { id: WeekdayId; short: string; label: string }[] = [
  { id: "lun", short: "Lun", label: "Lunes" },
  { id: "mar", short: "Mar", label: "Martes" },
  { id: "mie", short: "Mié", label: "Miércoles" },
  { id: "jue", short: "Jue", label: "Jueves" },
  { id: "vie", short: "Vie", label: "Viernes" },
  { id: "sab", short: "Sáb", label: "Sábado" },
  { id: "dom", short: "Dom", label: "Domingo" },
];

export const WEEKLY_PLANNER_MOMENTS: { id: MealType; label: string }[] = [
  { id: "desayuno", label: "Desayuno" },
  { id: "almuerzo", label: "Almuerzo" },
  { id: "cena", label: "Once / Cena" },
  { id: "snack", label: "Colación" },
];

export interface WeeklyMealSlot {
  recipeId: string;
  title: string;
  source: "catalog" | "ai";
  servings: number;
  caloriesPerServing: number;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
}

export type WeeklyDaySlots = Partial<Record<MealType, WeeklyMealSlot>>;
export type WeeklyPlanGrid = Record<WeekdayId, WeeklyDaySlots>;

export function createEmptyWeeklyPlan(): WeeklyPlanGrid {
  return {
    lun: {},
    mar: {},
    mie: {},
    jue: {},
    vie: {},
    sab: {},
    dom: {},
  };
}

export function recipeToPlannerSlot(recipe: Recipe, servings = 1): WeeklyMealSlot {
  return {
    recipeId: recipe.id,
    title: recipe.title,
    source: recipe.source === "ai" ? "ai" : "catalog",
    servings: Math.max(1, Math.min(8, Math.round(servings))),
    caloriesPerServing: Math.round(recipe.caloriesPerServing),
    proteinPerServing: Math.round(recipe.proteinPerServing * 10) / 10,
    carbsPerServing: Math.round(recipe.carbsPerServing * 10) / 10,
    fatPerServing: Math.round(recipe.fatPerServing * 10) / 10,
  };
}

export function summarizeDayPlan(day: WeeklyDaySlots) {
  let mealCount = 0;
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;

  for (const moment of WEEKLY_PLANNER_MOMENTS) {
    const slot = day?.[moment.id];
    if (!slot) continue;
    mealCount++;
    calories += slot.caloriesPerServing * slot.servings;
    protein += slot.proteinPerServing * slot.servings;
    carbs += slot.carbsPerServing * slot.servings;
    fat += slot.fatPerServing * slot.servings;
  }

  return {
    mealCount,
    calories: Math.round(calories),
    protein: Math.round(protein),
    carbs: Math.round(carbs),
    fat: Math.round(fat),
  };
}

export function summarizeWeekPlan(plan: WeeklyPlanGrid) {
  let plannedMeals = 0;
  let totalCalories = 0;
  let totalProtein = 0;
  let daysWithMeals = 0;

  for (const day of WEEKLY_PLANNER_DAYS) {
    const summary = summarizeDayPlan(plan[day.id]);
    if (summary.mealCount > 0) {
      daysWithMeals++;
      plannedMeals += summary.mealCount;
      totalCalories += summary.calories;
      totalProtein += summary.protein;
    }
  }

  return {
    plannedMeals,
    daysWithMeals,
    avgDailyCalories: daysWithMeals > 0 ? Math.round(totalCalories / daysWithMeals) : 0,
    avgDailyProtein: daysWithMeals > 0 ? Math.round(totalProtein / daysWithMeals) : 0,
  };
}

/**
 * Genera una semana Lun-Dom equilibrada filtrando restricciones/alergias del usuario
 * y evitando repetir recetas en días consecutivos cuando hay variedad suficiente.
 */
export function autoGenerateWeeklyPlan(params: {
  recipes: Recipe[];
  restrictions?: DietaryRestriction[];
  customAllergies?: string[];
  targetCalories?: number;
  targetProtein?: number;
  weekTargets?: { calories: number; protein: number }[];
}): { plan: WeeklyPlanGrid; compatibleCount: number } {
  const {
    recipes,
    restrictions = [],
    customAllergies = [],
    targetCalories = 2000,
    targetProtein = 120,
  } = params;

  const hasFilters = restrictions.length > 0 || customAllergies.length > 0;
  const compatible = hasFilters
    ? recipes.filter((r) => r.ingredients.length > 0 && r.ingredients.every(i => i.foodName.trim()) &&
        isRecipeCompatible(r, restrictions, customAllergies).compatible)
    : recipes;

  const pool = compatible;
  const plan = createEmptyWeeklyPlan();

  if (!pool.length) {
    return { plan, compatibleCount: 0 };
  }

  const byMoment = new Map<MealType, Recipe[]>([
    ["desayuno", []],
    ["almuerzo", []],
    ["cena", []],
    ["snack", []],
  ]);

  for (const recipe of pool) {
    byMoment.get(recipe.mealType)?.push(recipe);
  }

  const previous = new Map<MealType, string>();
  const withSnack = !!byMoment.get("snack")!.length;
  const shares = withSnack
    ? { desayuno: 0.25, almuerzo: 0.36, cena: 0.27, snack: 0.12 }
    : { desayuno: 0.28, almuerzo: 0.41, cena: 0.31, snack: 0 };

  WEEKLY_PLANNER_DAYS.forEach((day, dayIndex) => {
    const goal = params.weekTargets?.[(dayIndex + 1) % 7];
    const alreadyChosen = new Set<string>();
    for (const { id } of WEEKLY_PLANNER_MOMENTS) {
      if (!shares[id]) continue;
      const idealCalories = (goal?.calories ?? targetCalories) * shares[id];
      const idealProtein = (goal?.protein ?? targetProtein) * shares[id];
      const options = byMoment.get(id)!;
      const alternatives = id === "cena" && byMoment.get("almuerzo")!.length ? byMoment.get("almuerzo")! : pool;
      const candidates = options.length ? options : alternatives;
      const different = candidates.filter(r => !alreadyChosen.has(r.id) && r.id !== previous.get(id));
      const variety = candidates.filter(r => !alreadyChosen.has(r.id));
      const available = different.length ? different : variety.length ? variety : candidates;
      const score = (r: Recipe) => Math.abs(r.caloriesPerServing - idealCalories) +
        Math.max(0, idealProtein - r.proteinPerServing) * 4 - (r.isFavorite ? 30 : 0);
      const chosen = available.reduce((best, r) => score(r) < score(best) ? r : best);
      plan[day.id][id] = recipeToPlannerSlot(chosen, 1);
      previous.set(id, chosen.id);
      alreadyChosen.add(chosen.id);
    }
  });

  return { plan, compatibleCount: compatible.length };
}

/**
 * Consolida todos los ingredientes de todas las recetas planificadas en la semana,
 * escalando por las porciones de cada casilla y agrupando por (normalizedKey, unit).
 */
export function buildShoppingItemsFromWeeklyPlan(
  plan: WeeklyPlanGrid,
  recipesById: Map<string, Recipe>
): UpsertShoppingItemInput[] {
  const grouped = new Map<string, UpsertShoppingItemInput>();

  for (const day of WEEKLY_PLANNER_DAYS) {
    const daySlots = plan[day.id];
    if (!daySlots) continue;

    for (const moment of WEEKLY_PLANNER_MOMENTS) {
      const slot = daySlots[moment.id];
      if (!slot) continue;

      const recipe = recipesById.get(slot.recipeId);
      if (!recipe) continue;

      const items = buildShoppingItemsFromRecipe(recipe, slot.servings);
      for (const item of items) {
        const mapKey = `${item.normalizedKey}::${item.unit}`;
        const prev = grouped.get(mapKey);
        if (prev) {
          prev.quantity = Math.round((prev.quantity + item.quantity) * 100) / 100;
        } else {
          grouped.set(mapKey, {
            ...item,
            sourceRecipe: "Plan semanal",
          });
        }
      }
    }
  }

  return Array.from(grouped.values());
}
