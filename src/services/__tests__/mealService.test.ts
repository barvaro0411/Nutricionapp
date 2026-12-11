jest.mock("@/services/supabase", () => ({
  supabase: {
    rpc: jest.fn(),
    auth: { getSession: jest.fn() },
  },
}));

jest.mock("@/services/storageService", () => ({
  removeMealPhoto: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "11111111-1111-4111-8111-111111111111"),
}));

jest.mock("@/services/offlineQueueStore", () => ({
  buildMealMutation: jest.fn(),
  enqueueMutation: jest.fn(),
  requestBackgroundSync: jest.fn(),
}));

jest.mock("@/services/offlineService", () => ({
  useOfflineStore: { getState: () => ({ incrementPendingSync: jest.fn() }) },
}));

import { supabase } from "@/services/supabase";
import { removeMealPhoto } from "@/services/storageService";
import { deleteSavedMeal, updateSavedMeal } from "@/services/mealService";

const mockRpc = supabase.rpc as jest.Mock;
const mockRemoveMealPhoto = removeMealPhoto as jest.Mock;

describe("mealService atomic RPC operations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("updateSavedMeal invokes update_meal RPC atomically with logged_at, updated_at and item metadata", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { id: "meal-1", total_calories: 440 },
      error: null,
    });

    const result = await updateSavedMeal({
      userId: "user-1",
      mealId: "meal-1",
      mealType: "almuerzo",
      loggedAtIso: "2026-12-11T15:00:00.000Z",
      expectedUpdatedAt: "2026-12-11T14:30:00.000Z",
      items: [
        {
          id: "item-1",
          food_name: "Pechuga de pollo",
          grams: 150,
          unit: "g",
          calories: 247.5,
          protein: 46.5,
          carbs: 0,
          fat: 5.4,
          confidence: 0.92,
          ai_detected: true,
          nutrition_reference: {
            source: "USDA FoodData Central",
            fdc_id: 171077,
            description: "Chicken breast",
          },
        },
        {
          id: "new-1",
          food_name: "Leche descremada",
          grams: 200,
          unit: "ml",
          calories: 70,
          protein: 7,
          carbs: 10,
          fat: 0.5,
          isNew: true,
        },
      ],
    });

    expect(result).toEqual({ id: "meal-1", total_calories: 440 });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("update_meal", {
      p_id: "meal-1",
      p_meal_type: "almuerzo",
      p_notes: null,
      p_expected_updated_at: "2026-12-11T14:30:00.000Z",
      p_logged_at: "2026-12-11T15:00:00.000Z",
      p_items: [
        {
          food: "Pechuga de pollo",
          grams: 150,
          unit: "g",
          calories: 247.5,
          protein: 46.5,
          carbs: 0,
          fat: 5.4,
          confidence: 0.92,
          ai_detected: true,
          nutrition_reference: {
            source: "USDA FoodData Central",
            fdc_id: 171077,
            description: "Chicken breast",
          },
        },
        {
          food: "Leche descremada",
          grams: 200,
          unit: "ml",
          calories: 70,
          protein: 7,
          carbs: 10,
          fat: 0.5,
          confidence: 1,
          ai_detected: false,
        },
      ],
    });
  });

  test("updateSavedMeal surfaces optimistic concurrency conflict (PT409)", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "PT409", message: "conflict" },
    });

    await expect(
      updateSavedMeal({
        userId: "user-1",
        mealId: "meal-1",
        mealType: "cena",
        loggedAtIso: "2026-12-11T21:00:00.000Z",
        expectedUpdatedAt: "2026-12-11T20:00:00.000Z",
        items: [
          {
            id: "i1",
            food_name: "Pan marraqueta",
            grams: 100,
            unit: "g",
            calories: 270,
            protein: 8,
            carbs: 55,
            fat: 1.5,
          },
        ],
      })
    ).rejects.toThrow("cambió en otro dispositivo");
  });

  test("updateSavedMeal rejects empty items or invalid grams before calling RPC", async () => {
    await expect(
      updateSavedMeal({
        userId: "user-1",
        mealId: "meal-1",
        mealType: "almuerzo",
        loggedAtIso: "2026-12-11T15:00:00.000Z",
        items: [],
      })
    ).rejects.toThrow("Debe quedar al menos un alimento");
    expect(mockRpc).not.toHaveBeenCalled();

    await expect(
      updateSavedMeal({
        userId: "user-1",
        mealId: "meal-1",
        mealType: "almuerzo",
        loggedAtIso: "2026-12-11T15:00:00.000Z",
        items: [
          {
            id: "i1",
            food_name: "Arroz",
            grams: 0,
            unit: "g",
            calories: 0,
            protein: 0,
            carbs: 0,
            fat: 0,
          },
        ],
      })
    ).rejects.toThrow("Cantidad inválida");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test("deleteSavedMeal uses delete_meal RPC and cleans up returned image path", async () => {
    mockRpc.mockResolvedValueOnce({
      data: "user-1/photo-123.jpg",
      error: null,
    });

    await deleteSavedMeal({
      userId: "user-1",
      mealId: "meal-1",
      expectedUpdatedAt: "2026-12-11T14:30:00.000Z",
    });

    expect(mockRpc).toHaveBeenCalledWith("delete_meal", {
      p_id: "meal-1",
      p_expected_updated_at: "2026-12-11T14:30:00.000Z",
    });
    expect(mockRemoveMealPhoto).toHaveBeenCalledWith("user-1/photo-123.jpg");
  });
});
