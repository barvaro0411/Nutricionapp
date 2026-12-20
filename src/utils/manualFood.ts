import { DetectedFoodItemSchema, DetectedFoodItem, FoodUnit } from "@/types/meal";
import { parseDecimal } from "./dates";
import { parseQuantityInput } from "./liquidUnits";
import { atwaterCalories, roundNutrient } from "./nutritionMath";

export interface ManualFoodDraft {
  name: string;
  unit: FoodUnit;
  grams: string;
  basis: "portion" | "hundred" | "label";
  reference: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

export const EMPTY_MANUAL_FOOD_DRAFT: ManualFoodDraft = {
  name: "", unit: "g", grams: "100", basis: "portion", reference: "",
  calories: "", protein: "", carbs: "", fat: "",
};

type Result = { item: DetectedFoodItem; estimated: boolean } | { error: string };

export function readManualFood(draft: ManualFoodDraft): Result {
  const amount = parseQuantityInput(draft.grams, draft.unit);
  if (!amount.ok) return { error: amount.error };
  if (amount.unit !== draft.unit) return { error: "La cantidad y la etiqueta deben usar la misma unidad." };
  let base = amount.value;
  if (draft.basis === "hundred") base = 100;
  if (draft.basis === "label") {
    const reference = parseQuantityInput(draft.reference, draft.unit);
    if (!reference.ok || reference.unit !== draft.unit) return { error: "Revisa la porción de la etiqueta y su unidad." };
    base = reference.value;
  }
  const macros = {
    protein: parseDecimal(draft.protein), carbs: parseDecimal(draft.carbs), fat: parseDecimal(draft.fat),
  };
  const estimated = !draft.calories.trim();
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 50000;
  if (!Object.values(macros).every(valid)) return { error: "Completa los tres macros. Escribe 0 cuando corresponda." };
  const energy = estimated ? atwaterCalories(macros) : parseDecimal(draft.calories);
  if (!valid(energy)) return { error: "Revisa las calorías de la etiqueta." };
  const scale = (value: number) => roundNutrient(value * amount.value / base);
  const food = draft.name.trim();
  if (!food) return { error: "Ingresa el nombre del alimento." };
  const result = DetectedFoodItemSchema.safeParse({
    food, unit: draft.unit, grams: amount.value, confidence: 1,
    ratioCalories: energy / base, ratioProtein: macros.protein / base,
    ratioCarbs: macros.carbs / base, ratioFat: macros.fat / base,
    calories: scale(energy), protein: scale(macros.protein), carbs: scale(macros.carbs), fat: scale(macros.fat),
  });
  if (!result.success) return { error: "Revisa las cantidades y nutrientes de la etiqueta." };
  return { item: result.data, estimated };
}
