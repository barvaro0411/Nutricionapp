import { atwaterCalories, sumNutrition } from "@/utils/nutritionMath";
import { create } from "zustand";
import { randomUUID } from "expo-crypto";
import { DetectedFoodItem, DetectedFoodItemInput, FoodUnit, MealTotals, MealType } from "@/types/meal";
import { resolveItemUnit } from "@/utils/liquidUnits";
import { DrinkVariantData } from "@/utils/drinkVariants";

export interface FavoriteComboInput {
  id?: string;
  title: string;
  meal_type?: MealType;
  items: Array<{
    food_name: string;
    grams: number;
    unit?: FoodUnit;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    nutrition_reference?: any;
  }>;
}

interface MealReviewState {
  imagePath: string | null;
  localImageUri: string | null;
  mealType: MealType;
  items: DetectedFoodItem[];
  userNotes: string;
  loggedAt: string | null;
  clientRequestId: string;
  setLoggedAt: (date: string | null) => void;

  // Acciones
  initializeReview: (params: {
    imagePath: string;
    localImageUri: string;
    mealType: MealType;
    items: DetectedFoodItemInput[];
  }) => void;
  loadFavoriteCombo: (combo: FavoriteComboInput, targetMealType?: MealType) => void;
  addComboItems: (combo: FavoriteComboInput) => void;
  setMealType: (type: MealType) => void;
  setUserNotes: (notes: string) => void;
  updateItemGrams: (index: number, newGrams: number) => void;
  adjustItemGramsDelta: (index: number, delta: number) => void;
  updateItemUnit: (index: number, newUnit: FoodUnit) => void;
  applyDrinkVariant: (index: number, target: DrinkVariantData) => void;
  updateItemVariant: (
    index: number,
    variant: {
      food: string;
      caloriesPer100g: number;
      proteinPer100g: number;
      carbsPer100g: number;
      fatPer100g: number;
      grams?: number;
      unit?: FoodUnit;
    }
  ) => void;
  removeItem: (index: number) => void;
  addItem: (item: DetectedFoodItemInput) => void;
  replaceItem: (index: number, item: DetectedFoodItemInput) => void;
  reconcileItemCalories: (index: number) => void;
  getTotals: () => MealTotals;
  reset: () => void;
}

function withRatios(item: DetectedFoodItemInput): DetectedFoodItem {
  const amount = item.grams > 0 ? item.grams : 100;
  return {
    ...item,
    id: item.id || randomUUID(),
    unit: item.unit || resolveItemUnit(item),
    confidence: item.confidence ?? 0.8,
    ratioCalories: item.ratioCalories ?? item.calories / amount,
    ratioProtein: item.ratioProtein ?? item.protein / amount,
    ratioCarbs: item.ratioCarbs ?? item.carbs / amount,
    ratioFat: item.ratioFat ?? item.fat / amount,
  };
}

function comboItems(combo: FavoriteComboInput) {
  return combo.items.map(({ food_name, ...item }) =>
    withRatios({ ...item, food: food_name, confidence: 1 })
  );
}

export const useMealReviewStore = create<MealReviewState>((set, get) => ({
  imagePath: null,
  localImageUri: null,
  mealType: "almuerzo",
  items: [],
  userNotes: "",
  loggedAt: null,
  clientRequestId: randomUUID(),
  setLoggedAt: (loggedAt) => set({ loggedAt }),

  initializeReview: ({ imagePath, localImageUri, mealType, items }) => {
    set({
      imagePath,
      localImageUri,
      mealType,
      items: items.map(withRatios),
      userNotes: "",
      clientRequestId: randomUUID(),
    });
  },

  loadFavoriteCombo: (combo, targetMealType) => {
    set({
      imagePath: null,
      localImageUri: null,
      mealType: targetMealType || combo.meal_type || "almuerzo",
      items: comboItems(combo),
      userNotes: `Plantilla / Combo: ${combo.title}`,
      clientRequestId: randomUUID(),
    });
  },

  addComboItems: (combo) => {
    set((state) => ({
      items: [...state.items, ...comboItems(combo)],
      userNotes: state.userNotes ? `${state.userNotes} + ${combo.title}` : `Combo: ${combo.title}`,
    }));
  },

  setMealType: (mealType) => set({ mealType }),
  setUserNotes: (userNotes) => set({ userNotes }),

  updateItemGrams: (index, newGrams) => {
    if (!Number.isFinite(newGrams) || newGrams < 0 || newGrams > 20000) return;
    const safeGrams = Math.round(newGrams * 10) / 10;
    set((state) => {
      const updated = [...state.items];
      const item = updated[index];
      if (!item) return state;

      const rCals = item.ratioCalories ?? item.calories / (item.grams || 100);
      const rProt = item.ratioProtein ?? item.protein / (item.grams || 100);
      const rCarbs = item.ratioCarbs ?? item.carbs / (item.grams || 100);
      const rFat = item.ratioFat ?? item.fat / (item.grams || 100);

      updated[index] = {
        ...item,
        grams: safeGrams,
        calories: Math.round(safeGrams * rCals * 10) / 10,
        protein: Math.round(safeGrams * rProt * 10) / 10,
        carbs: Math.round(safeGrams * rCarbs * 10) / 10,
        fat: Math.round(safeGrams * rFat * 10) / 10,
      };
      return { items: updated };
    });
  },

  adjustItemGramsDelta: (index, delta) => {
    const item = get().items[index];
    if (!item) return;
    get().updateItemGrams(index, item.grams + delta);
  },

  updateItemUnit: (index, newUnit) => {
    set((state) => {
      if (!state.items[index]) return state;
      const updated = [...state.items];
      const item = updated[index];
      updated[index] = {
        ...item,
        unit: newUnit,
        nutrition_reference: undefined,
      };
      return { items: updated };
    });
  },

  applyDrinkVariant: (index, target) => {
    set((state) => {
      if (!state.items[index]) return state;
      const updated = [...state.items];
      const item = updated[index];
      const rCals = target.caloriesPer100g / 100;
      const rProt = target.proteinPer100g / 100;
      const rCarbs = target.carbsPer100g / 100;
      const rFat = target.fatPer100g / 100;

      updated[index] = {
        ...item,
        food: target.food,
        nutrition_reference: undefined,
        ratioCalories: rCals,
        ratioProtein: rProt,
        ratioCarbs: rCarbs,
        ratioFat: rFat,
        calories: Math.round(item.grams * rCals * 10) / 10,
        protein: Math.round(item.grams * rProt * 10) / 10,
        carbs: Math.round(item.grams * rCarbs * 10) / 10,
        fat: Math.round(item.grams * rFat * 10) / 10,
        confidence: target.confidence,
      };
      return { items: updated };
    });
  },

  updateItemVariant: (index, variant) => {
    set((state) => {
      const updated = [...state.items];
      const item = updated[index];
      if (!item) return state;

      const rCals = variant.caloriesPer100g / 100;
      const rProt = variant.proteinPer100g / 100;
      const rCarbs = variant.carbsPer100g / 100;
      const rFat = variant.fatPer100g / 100;

      const effectiveGrams = variant.grams && variant.grams > 0 ? variant.grams : item.grams;
      const effectiveUnit = variant.unit || item.unit;

      updated[index] = {
        ...item,
        food: variant.food,
        grams: effectiveGrams,
        unit: effectiveUnit,
        nutrition_reference: undefined,
        ratioCalories: rCals,
        ratioProtein: rProt,
        ratioCarbs: rCarbs,
        ratioFat: rFat,
        calories: Math.round(effectiveGrams * rCals * 10) / 10,
        protein: Math.round(effectiveGrams * rProt * 10) / 10,
        carbs: Math.round(effectiveGrams * rCarbs * 10) / 10,
        fat: Math.round(effectiveGrams * rFat * 10) / 10,
      };
      return { items: updated };
    });
  },

  removeItem: (index) => {
    set((state) => ({
      items: state.items.filter((_, i) => i !== index),
    }));
  },

  addItem: (newItem) => {
    const enriched = withRatios(newItem);
    set((state) => ({ items: [...state.items, enriched] }));
  },

  replaceItem: (index, replacement) => {
    set((state) => {
      const current = state.items[index];
      if (!current) return state;
      const items = [...state.items];
      items[index] = withRatios({ ...replacement, id: current.id, confidence: replacement.confidence ?? 1 });
      return { items };
    });
  },

  reconcileItemCalories: (index) => {
    set((state) => {
      const current = state.items[index];
      if (!current) return state;
      const expectedCalories = atwaterCalories(current);
      if (expectedCalories <= 0) return state;
      const amount = current.grams > 0 ? current.grams : 100;
      const items = [...state.items];
      items[index] = {
        ...current,
        calories: expectedCalories,
        ratioCalories: expectedCalories / amount,
      };
      return { items };
    });
  },

  getTotals: () => sumNutrition(get().items),

  reset: () =>
    set({
      imagePath: null,
      localImageUri: null,
      mealType: "almuerzo",
      items: [],
      userNotes: "",
      loggedAt: null,
      clientRequestId: randomUUID(),
    }),
}));
