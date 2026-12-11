import * as FileSystem from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { supabase } from "@/services/supabase";
import type { Json } from "@/types/database.types";
import {
  createEmptyWeeklyPlan,
  summarizeWeekPlan,
  WEEKLY_PLANNER_DAYS,
  WEEKLY_PLANNER_MOMENTS,
  WeeklyMealSlot,
  WeeklyPlanGrid,
} from "@/utils/weeklyPlanner";

function plannerStorageKey(userId: string) {
  return `weekly_plan_${userId || "anon"}`;
}

function nativeCachePath(userId: string): string | null {
  if (!FileSystem.documentDirectory) return null;
  const safeId = (userId || "anon").replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${FileSystem.documentDirectory}weekly_plan_${safeId}.json`;
}

function isValidSlot(value: unknown): value is WeeklyMealSlot {
  if (!value || typeof value !== "object") return false;
  const slot = value as Record<string, unknown>;
  return (
    typeof slot.recipeId === "string" &&
    slot.recipeId.trim().length > 0 &&
    typeof slot.title === "string" &&
    slot.title.trim().length > 0 &&
    typeof slot.servings === "number" &&
    Number.isFinite(slot.servings) &&
    slot.servings > 0
  );
}

export function normalizeWeeklyPlan(raw: unknown): WeeklyPlanGrid {
  const normalized = createEmptyWeeklyPlan();
  if (!raw || typeof raw !== "object") return normalized;
  const record = raw as Record<string, unknown>;

  for (const day of WEEKLY_PLANNER_DAYS) {
    const dayObj = record[day.id];
    if (!dayObj || typeof dayObj !== "object") continue;
    const dayRecord = dayObj as Record<string, unknown>;

    for (const moment of WEEKLY_PLANNER_MOMENTS) {
      const slot = dayRecord[moment.id];
      if (!isValidSlot(slot)) continue;
      normalized[day.id][moment.id] = {
        recipeId: slot.recipeId,
        title: slot.title,
        source: slot.source === "ai" ? "ai" : "catalog",
        servings: Math.max(1, Math.min(8, Math.round(slot.servings))),
        caloriesPerServing: Math.max(0, Math.round(Number(slot.caloriesPerServing) || 0)),
        proteinPerServing: Math.max(0, Math.round((Number(slot.proteinPerServing) || 0) * 10) / 10),
        carbsPerServing: Math.max(0, Math.round((Number(slot.carbsPerServing) || 0) * 10) / 10),
        fatPerServing: Math.max(0, Math.round((Number(slot.fatPerServing) || 0) * 10) / 10),
      };
    }
  }
  return normalized;
}

async function readLocalWeeklyPlan(userId: string): Promise<WeeklyPlanGrid | null> {
  if (!userId) return null;
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        const raw = window.localStorage.getItem(plannerStorageKey(userId));
        return raw ? normalizeWeeklyPlan(JSON.parse(raw)) : null;
      }
      return null;
    }

    const filePath = nativeCachePath(userId);
    if (filePath) {
      const info = await FileSystem.getInfoAsync(filePath);
      if (info.exists) {
        const raw = await FileSystem.readAsStringAsync(filePath);
        return raw ? normalizeWeeklyPlan(JSON.parse(raw)) : null;
      }
    }

    // Migración transparente desde SecureStore antiguo (límite 2 KB en móvil)
    const legacyRaw = await SecureStore.getItemAsync(plannerStorageKey(userId));
    if (legacyRaw) {
      const parsed = normalizeWeeklyPlan(JSON.parse(legacyRaw));
      await writeLocalWeeklyPlan(userId, parsed);
      await SecureStore.deleteItemAsync(plannerStorageKey(userId)).catch(() => undefined);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeLocalWeeklyPlan(userId: string, plan: WeeklyPlanGrid): Promise<void> {
  if (!userId) return;
  try {
    const serialized = JSON.stringify(plan);
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(plannerStorageKey(userId), serialized);
      }
      return;
    }

    const filePath = nativeCachePath(userId);
    if (filePath) {
      await FileSystem.writeAsStringAsync(filePath, serialized);
    }
  } catch {
    // El caché local es best-effort; la fuente de verdad es Supabase.
  }
}

export interface SaveWeeklyPlanResult {
  synced: boolean;
  error?: string;
}

export async function loadWeeklyPlan(userId: string): Promise<WeeklyPlanGrid> {
  if (!userId) return createEmptyWeeklyPlan();

  try {
    const { data, error } = await supabase
      .from("weekly_meal_plans")
      .select("plan")
      .eq("user_id", userId)
      .maybeSingle();

    if (!error && data?.plan) {
      const cloudPlan = normalizeWeeklyPlan(data.plan);
      await writeLocalWeeklyPlan(userId, cloudPlan);
      return cloudPlan;
    }

    const localPlan = await readLocalWeeklyPlan(userId);
    if (localPlan) {
      // Si el usuario ya tenía un plan local antes de esta migración, subirlo a la nube
      if (!error && !data && summarizeWeekPlan(localPlan).plannedMeals > 0) {
        void saveWeeklyPlan(userId, localPlan);
      }
      return localPlan;
    }

    return createEmptyWeeklyPlan();
  } catch {
    const localPlan = await readLocalWeeklyPlan(userId);
    return localPlan || createEmptyWeeklyPlan();
  }
}

export async function saveWeeklyPlan(
  userId: string,
  plan: WeeklyPlanGrid
): Promise<SaveWeeklyPlanResult> {
  if (!userId) return { synced: false, error: "Sin usuario autenticado." };

  const normalized = normalizeWeeklyPlan(plan);
  await writeLocalWeeklyPlan(userId, normalized);

  try {
    const { error } = await supabase
      .from("weekly_meal_plans")
      .upsert(
        {
          user_id: userId,
          plan: normalized as unknown as Json,
        },
        { onConflict: "user_id" }
      );

    if (error) {
      return { synced: false, error: error.message };
    }
    return { synced: true };
  } catch (err: any) {
    return { synced: false, error: err?.message || "Sin conexión con Supabase." };
  }
}
