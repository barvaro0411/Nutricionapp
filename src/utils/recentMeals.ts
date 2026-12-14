import { z } from "zod";
import type { FavoriteComboInput } from "@/stores/useMealReviewStore";
import { DetectedFoodItemSchema, MealTypeSchema, parseNutritionReference } from "@/types/meal";
import { isLiquidFood } from "./liquidUnits";

const itemSchema = DetectedFoodItemSchema.pick({
  calories: true, protein: true, carbs: true, fat: true,
}).extend({
  food_name: z.string().trim().min(1),
  grams: DetectedFoodItemSchema.shape.grams.positive(),
  unit: z.enum(["g", "ml"]).nullish(),
  nutrition_reference: z.unknown(),
}).transform((item) => ({
  ...item,
  unit: item.unit ?? (isLiquidFood(item.food_name) ? "ml" as const : "g" as const),
  nutrition_reference: parseNutritionReference(item.nutrition_reference),
}));

const mealSchema = z.object({
  id: z.string().min(1),
  meal_type: MealTypeSchema,
  logged_at: z.string().refine((date) => Number.isFinite(Date.parse(date))),
  meal_items: z.array(itemSchema).min(1),
});

export function normalizeMealSearch(text: string) {
  return text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function recentMealOptions(rows: unknown[]) {
  return rows.flatMap((row) => {
    // Evitar repetir solo una parte de una comida si hay alimentos incompletos.
    const result = mealSchema.safeParse(row);
    if (!result.success) return [];
    const { id, meal_type, logged_at, meal_items: items } = result.data;
    const names = items.map((item) => item.food_name);
    const title = names.slice(0, 3).join(" + ") + (names.length > 3 ? " +" + (names.length - 3) + " más" : "");
    const combo: FavoriteComboInput = { title, meal_type, items };
    return [{
      id, logged_at, meal_type, combo,
      calories: Math.round(items.reduce((sum, item) => sum + item.calories, 0)),
      searchText: normalizeMealSearch(names.join(" ")),
    }];
  });
}
