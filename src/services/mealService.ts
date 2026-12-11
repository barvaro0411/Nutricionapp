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

export async function saveMealToDatabase(params: SaveMealParams) {
  const { mealType, imagePath, items, notes, loggedAt, clientRequestId } = params;
  if (!items.length || items.length > 100)
    throw new Error("La comida debe tener entre 1 y 100 alimentos.");

  const validatedItems = items.map((item) => DetectedFoodItemSchema.parse(item));
  const reqId = clientRequestId || randomUUID();

  // Si el navegador declara explícitamente estar desconectado, encolar en IndexedDB
  const isWebOffline =
    typeof navigator !== "undefined" && navigator.onLine === false;

  if (isWebOffline) {
    const sessionRes = await supabase.auth.getSession();
    const token = sessionRes.data.session?.access_token;
    if (token) {
      const mutation = buildMealMutation({
        id: reqId,
        accessToken: token,
        mealType,
        items: validatedItems,
        imagePath,
        notes,
        loggedAt,
        clientRequestId: reqId,
      });
      await enqueueMutation(mutation);
      await requestBackgroundSync();
      useOfflineStore.getState().incrementPendingSync();
      return { id: reqId, offline: true };
    }
  }

  try {
    const { data, error } = await supabase.rpc("save_meal", {
      p_meal_type: mealType,
      p_items: validatedItems as unknown as Json,
      p_image_path: imagePath || null,
      p_notes: notes?.trim() || null,
      p_logged_at: (loggedAt || new Date()).toISOString(),
      p_client_request_id: reqId,
    });

    if (error || !data) {
      throw new Error(
        `Error al guardar la comida: ${error?.message || "Sin respuesta del servidor"}`
      );
    }
    return data;
  } catch (err: any) {
    // Si falló por error de red / conexión, guardar en la cola offline para Background Sync
    const isNetworkError =
      !err?.status &&
      (err?.message?.includes("network") ||
        err?.message?.includes("fetch") ||
        err?.message?.includes("Failed") ||
        err?.message?.includes("aborted"));

    if (isNetworkError) {
      const sessionRes = await supabase.auth.getSession();
      const token = sessionRes.data.session?.access_token;
      if (token) {
        const mutation = buildMealMutation({
          id: reqId,
          accessToken: token,
          mealType,
          items: validatedItems,
          imagePath,
          notes,
          loggedAt,
          clientRequestId: reqId,
        });
        await enqueueMutation(mutation);
        await requestBackgroundSync();
        useOfflineStore.getState().incrementPendingSync();
        return { id: reqId, offline: true };
      }
    }

    throw err;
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
