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

type CachedWeek = { plan: WeeklyPlanGrid; pending: boolean };
function decodeCache(raw: string): CachedWeek {
  const value = JSON.parse(raw);
  return { plan: normalizeWeeklyPlan(value), pending: value?.pending === true };
}

async function readLocalWeeklyPlan(userId: string): Promise<CachedWeek | null> {
  if (!userId) return null;
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        const raw = window.localStorage.getItem(plannerStorageKey(userId));
        return raw ? decodeCache(raw) : null;
      }
      return null;
    }

    const filePath = nativeCachePath(userId);
    if (filePath) {
      const info = await FileSystem.getInfoAsync(filePath);
      if (info.exists) {
        const raw = await FileSystem.readAsStringAsync(filePath);
        return raw ? decodeCache(raw) : null;
      }
    }

    // Migración transparente desde SecureStore antiguo (límite 2 KB en móvil)
    const legacyRaw = await SecureStore.getItemAsync(plannerStorageKey(userId));
    if (legacyRaw) {
      const parsed = normalizeWeeklyPlan(JSON.parse(legacyRaw));
      if (await writeLocalWeeklyPlan(userId, parsed)) {
        await SecureStore.deleteItemAsync(plannerStorageKey(userId)).catch(() => undefined);
      }
      return { plan: parsed, pending: false };
    }
    return null;
  } catch {
    return null;
  }
}

async function writeLocalWeeklyPlan(userId: string, plan: WeeklyPlanGrid, pending = false) {
  try {
    const content = JSON.stringify({ ...plan, pending });
    if (Platform.OS === "web") {
      window.localStorage.setItem(plannerStorageKey(userId), content);
    } else {
      const path = nativeCachePath(userId);
      if (!path) return false;
      await FileSystem.writeAsStringAsync(path, content);
    }
    return true;
  } catch {
    return false;
  }
}

export interface SaveWeeklyPlanResult {
  synced: boolean;
  error?: string;
}

// A newer edit must survive a late response to an older request.
const pending = new Map<string, WeeklyPlanGrid>();
const requests = new Map<string, Promise<SaveWeeklyPlanResult>>();
const listeners = new Set<() => void>();
export function subscribeWeeklyPlan(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function hasPendingWeek(userId: string) {
  return pending.has(userId);
}
function publish() {
  listeners.forEach(listener => listener());
}

async function flush(userId: string): Promise<SaveWeeklyPlanResult> {
  while (pending.has(userId)) {
    const plan = pending.get(userId)!;
    try {
      const { error } = await supabase.from("weekly_meal_plans").upsert(
        { user_id: userId, plan: plan as unknown as Json },
        { onConflict: "user_id" }
      );
      if (pending.get(userId) !== plan) continue;
      if (error) return { synced: false, error: error.message };
      await writeLocalWeeklyPlan(userId, plan);
      if (pending.get(userId) !== plan) continue;
      pending.delete(userId);
      publish();
    } catch {
      if (pending.get(userId) === plan) return { synced: false, error: "No se pudo sincronizar." };
    }
  }
  return { synced: true };
}

export function retryWeeklyPlan(userId: string): Promise<SaveWeeklyPlanResult> {
  const current = requests.get(userId);
  if (current) return current;
  const request = flush(userId).finally(() => requests.delete(userId));
  requests.set(userId, request);
  return request;
}

export async function loadWeeklyPlan(userId: string): Promise<WeeklyPlanGrid> {
  if (!userId) return createEmptyWeeklyPlan();
  const local = await readLocalWeeklyPlan(userId);
  const unsent = pending.get(userId) ?? (local?.pending ? local.plan : undefined);
  if (unsent) {
    pending.set(userId, unsent);
    publish();
    void retryWeeklyPlan(userId);
    return unsent;
  }
  try {
    const { data, error } = await supabase.from("weekly_meal_plans")
      .select("plan").eq("user_id", userId).maybeSingle();
    const newer = pending.get(userId);
    if (newer) return newer;
    if (!error && data?.plan) {
      const cloud = normalizeWeeklyPlan(data.plan);
      await writeLocalWeeklyPlan(userId, cloud);
      return cloud;
    }
    if (!error && !data && local && summarizeWeekPlan(local.plan).plannedMeals > 0) {
      void saveWeeklyPlan(userId, local.plan);
    }
  } catch {
    // Keep the last available copy if the server is unreachable.
  }
  return local?.plan ?? createEmptyWeeklyPlan();
}

export async function saveWeeklyPlan(userId: string, plan: WeeklyPlanGrid): Promise<SaveWeeklyPlanResult> {
  if (!userId) return { synced: false, error: "Sin usuario autenticado." };
  const next = normalizeWeeklyPlan(plan);
  pending.set(userId, next);
  publish();
  const stored = await writeLocalWeeklyPlan(userId, next, true);
  const result = await retryWeeklyPlan(userId);
  return !result.synced && !stored
    ? { synced: false, error: "No se pudo guardar en este dispositivo. Mantén la página abierta y reintenta." }
    : result;
}
