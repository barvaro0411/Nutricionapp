jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(),
  },
}));

jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///mock-docs/",
  getInfoAsync: jest.fn().mockResolvedValue({ exists: false }),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

import * as FileSystem from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { supabase } from "@/services/supabase";
import {
  loadWeeklyPlan,
  normalizeWeeklyPlan,
  saveWeeklyPlan,
} from "@/services/weeklyPlannerService";
import { createEmptyWeeklyPlan, WeeklyPlanGrid } from "@/utils/weeklyPlanner";

const mockFrom = supabase.from as jest.Mock;
const mockGetInfo = FileSystem.getInfoAsync as jest.Mock;
const mockReadString = FileSystem.readAsStringAsync as jest.Mock;
const mockWriteString = FileSystem.writeAsStringAsync as jest.Mock;
const mockSecureGet = SecureStore.getItemAsync as jest.Mock;
const mockSecureDelete = SecureStore.deleteItemAsync as jest.Mock;

describe("weeklyPlannerService (Supabase sync + local cache)", () => {
  const samplePlan: WeeklyPlanGrid = {
    ...createEmptyWeeklyPlan(),
    lun: {
      almuerzo: {
        recipeId: "r-pollo",
        title: "Pollo con arroz",
        source: "catalog",
        servings: 2,
        caloriesPerServing: 520,
        proteinPerServing: 44,
        carbsPerServing: 55,
        fatPerServing: 12,
      },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetInfo.mockResolvedValue({ exists: false });
    mockSecureGet.mockResolvedValue(null);
  });

  test("loadWeeklyPlan prioritizes cloud Supabase row and updates local cache", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({
      data: { plan: samplePlan },
      error: null,
    });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const loaded = await loadWeeklyPlan("user-123");

    expect(mockFrom).toHaveBeenCalledWith("weekly_meal_plans");
    expect(loaded.lun.almuerzo?.title).toBe("Pollo con arroz");
    expect(mockWriteString).toHaveBeenCalledWith(
      "file:///mock-docs/weekly_plan_user-123.json",
      expect.stringContaining("Pollo con arroz")
    );
  });

  test("loadWeeklyPlan migrates legacy SecureStore plan to FileSystem and Supabase when cloud is empty", async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: null, error: null });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockImplementation(() => ({ select, upsert }));
    mockSecureGet.mockResolvedValueOnce(JSON.stringify(samplePlan));

    const loaded = await loadWeeklyPlan("user-123");

    expect(loaded.lun.almuerzo?.recipeId).toBe("r-pollo");
    expect(mockSecureDelete).toHaveBeenCalledWith("weekly_plan_user-123");
    await new Promise((r) => setImmediate(r));
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "user-123" }),
      { onConflict: "user_id" }
    );
  });

  test("loadWeeklyPlan falls back to FileSystem cache when Supabase fails offline", async () => {
    mockFrom.mockImplementation(() => {
      throw new Error("network error");
    });
    mockGetInfo.mockResolvedValueOnce({ exists: true });
    mockReadString.mockResolvedValueOnce(JSON.stringify(samplePlan));

    const loaded = await loadWeeklyPlan("user-123");
    expect(loaded.lun.almuerzo?.title).toBe("Pollo con arroz");
  });

  test("saveWeeklyPlan writes local cache and upserts to Supabase", async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ upsert });

    const res = await saveWeeklyPlan("user-123", samplePlan);

    expect(res).toEqual({ synced: true });
    expect(mockWriteString).toHaveBeenCalledTimes(2);
    expect(JSON.parse(mockWriteString.mock.calls[0][1]).pending).toBe(true);
    expect(JSON.parse(mockWriteString.mock.calls[1][1]).pending).toBe(false);
    expect(upsert).toHaveBeenCalledWith(
      { user_id: "user-123", plan: samplePlan },
      { onConflict: "user_id" }
    );
  });

  test("recovers a pending week before reading an older cloud copy", async () => {
    mockGetInfo.mockResolvedValueOnce({ exists: true });
    mockReadString.mockResolvedValueOnce(JSON.stringify({ ...samplePlan, pending: true }));
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ upsert });
    const loaded = await loadWeeklyPlan("user-offline");
    expect(loaded.lun.almuerzo?.recipeId).toBe("r-pollo");
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  test("normalizeWeeklyPlan strips malformed slots cleanly", () => {
    const clean = normalizeWeeklyPlan({
      lun: {
        desayuno: { recipeId: "", title: "Bad", servings: 1 },
        almuerzo: samplePlan.lun.almuerzo,
      },
      invalidDay: { desayuno: samplePlan.lun.almuerzo },
    });
    expect(clean.lun.desayuno).toBeUndefined();
    expect(clean.lun.almuerzo?.recipeId).toBe("r-pollo");
  });
});
