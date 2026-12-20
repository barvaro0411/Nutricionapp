import { supabase } from "@/services/supabase";
import { removeMealPhoto } from "@/services/storageService";
import { DetectedFoodItem, DetectedFoodItemSchema, MealTotals, MealType } from "@/types/meal";
import { EditableMealItem } from "@/utils/mealEditUtils";
import { Json } from "@/types/database.types";
import { randomUUID } from "expo-crypto";
import {
  buildMealMutation,
  enqueueMutation,
  requestBackgroundSync,
} from "./offlineQueueStore";
import { useOfflineStore } from "./offlineService";

export interface SaveMealParams {
  userId: string;
  mealType: MealType;
  imagePath: string | null;
  items: DetectedFoodItem[];
  totals: MealTotals;
  notes?: string;
  loggedAt?: Date;
  clientRequestId?: string;
}

export function isQueuedMeal(result: unknown): boolean {
  return typeof result === "object" && result !== null && "offline" in result && result.offline === true;
}

export async function saveMealToDatabase(params: SaveMealParams) {
  const { mealType, imagePath, items, notes, loggedAt, clientRequestId } = params;
  if (!items.length || items.length > 100)
    throw new Error("La comida debe tener entre 1 y 100 alimentos.");

  const validatedItems = items.map((item) => DetectedFoodItemSchema.parse(item));
  const reqId = clientRequestId || randomUUID();

  const timestamp = loggedAt ?? new Date();
  const enqueue = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session || session.user.id !== params.userId) throw new Error("Revisa tu sesión antes de guardar.");
    await enqueueMutation(buildMealMutation({
      id: reqId, userId: params.userId, accessToken: session.access_token, mealType,
      items: validatedItems, imagePath, notes, loggedAt: timestamp, clientRequestId: reqId,
    }));
    useOfflineStore.getState().incrementPendingSync();
    void requestBackgroundSync();
    return { id: reqId, offline: true as const };
  };

  if (typeof navigator !== "undefined" && navigator.onLine === false) return enqueue();
  try {
    const { data, error } = await supabase.rpc("save_meal", {
      p_meal_type: mealType,
      p_items: validatedItems as unknown as Json,
      p_image_path: imagePath || null,
      p_notes: notes?.trim() || null,
      p_logged_at: timestamp.toISOString(),
      p_client_request_id: reqId,
    });
    if (error || !data) throw new Error(error?.message || "Sin respuesta del servidor");
    return data;
  } catch (error) {
    if (error instanceof Error && /network|fetch|aborted|load failed/i.test(error.message)) return enqueue();
    throw error;
  }
}

export interface UpdateSavedMealParams {
  userId: string;
  mealId: string;
  mealType: MealType;
  loggedAtIso: string;
  items: EditableMealItem[];
  removedItemIds?: string[];
  notes?: string | null;
  expectedUpdatedAt?: string | null;
}

export async function updateSavedMeal(params: UpdateSavedMealParams) {
  const {
    userId,
    mealId,
    mealType,
    loggedAtIso,
    items,
    notes = null,
    expectedUpdatedAt = null,
  } = params;
  if (!userId || !mealId) throw new Error("Falta información de la comida.");
  if (!items.length || items.length > 100) {
    throw new Error("Debe quedar al menos un alimento o elimina la comida completa.");
  }

  for (const item of items) {
    if (!item.food_name?.trim()) {
      throw new Error("Cada alimento debe tener un nombre válido.");
    }
    if (!Number.isFinite(item.grams) || item.grams <= 0 || item.grams > 20000) {
      throw new Error(`Cantidad inválida para ${item.food_name}.`);
    }
    if (
      !Number.isFinite(item.calories) || item.calories < 0 ||
      !Number.isFinite(item.protein) || item.protein < 0 ||
      !Number.isFinite(item.carbs) || item.carbs < 0 ||
      !Number.isFinite(item.fat) || item.fat < 0
    ) {
      throw new Error(`Macros inválidos para ${item.food_name}.`);
    }
  }

  const rpcItems = items.map((item) => ({
    food: item.food_name.trim(),
    grams: Math.round(item.grams * 10) / 10,
    unit: item.unit === "ml" ? "ml" : "g",
    calories: Math.round(item.calories * 10) / 10,
    protein: Math.round(item.protein * 10) / 10,
    carbs: Math.round(item.carbs * 10) / 10,
    fat: Math.round(item.fat * 10) / 10,
    confidence: typeof item.confidence === "number" ? item.confidence : 1,
    ai_detected: Boolean(item.ai_detected),
    ...(item.nutrition_reference ? { nutrition_reference: item.nutrition_reference } : {}),
  }));

  const { data, error } = await supabase.rpc("update_meal", {
    p_id: mealId,
    p_meal_type: mealType,
    p_items: rpcItems as unknown as Json,
    p_notes: notes,
    p_expected_updated_at: expectedUpdatedAt,
    p_logged_at: loggedAtIso,
  });

  if (error || !data) {
    if (error?.code === "PT409") {
      throw new Error("Esta comida cambió en otro dispositivo. Vuelve a abrirla antes de guardar.");
    }
    throw new Error(error?.message || "No se pudieron guardar los cambios de la comida.");
  }

  return data;
}

export async function deleteSavedMeal(params: {
  userId: string;
  mealId: string;
  imagePath?: string | null;
  expectedUpdatedAt?: string | null;
}) {
  const { userId, mealId, imagePath, expectedUpdatedAt = null } = params;
  if (!userId || !mealId) throw new Error("Falta información de la comida.");

  const { data: deletedImagePath, error } = await supabase.rpc("delete_meal", {
    p_id: mealId,
    p_expected_updated_at: expectedUpdatedAt,
  });

  if (error) {
    if (error.code === "PT409") {
      throw new Error("Esta comida cambió en otro dispositivo. Vuelve a abrirla antes de eliminar.");
    }
    throw new Error(error.message || "No se pudo eliminar la comida.");
  }

  const pathToRemove =
    typeof deletedImagePath === "string" && deletedImagePath.trim()
      ? deletedImagePath
      : imagePath;
  if (pathToRemove) {
    await removeMealPhoto(pathToRemove).catch(() => undefined);
  }
}
