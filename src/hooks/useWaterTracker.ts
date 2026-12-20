import { waterGoalMlFor } from "@/utils/waterGoal";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/services/supabase";
import { getDateKey, getDayRange, loggedAtForDate } from "@/utils/dates";
import { usePersonalPlan } from "@/hooks/usePersonalPlan";
import { useAuthStore } from "@/stores/useAuthStore";
import { randomUUID } from "expo-crypto";
import {
  buildWaterMutation,
  enqueueMutation,
  requestBackgroundSync,
} from "@/services/offlineQueueStore";
import { useOfflineStore } from "@/services/offlineService";

export function useWaterTracker(selectedDate: Date = new Date()) {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();

  const { data: plan } = usePersonalPlan();
  const { start, end } = getDayRange(selectedDate);
  const dateKey = getDateKey(selectedDate);
  const weight = useAuthStore(s => s.profile?.current_weight_kg);
  const targetMl = waterGoalMlFor(plan?.dailyGoals.waterMl, weight);
  const waterQuery = useQuery({
    queryKey: ["waterLogs", user?.id, dateKey, targetMl],
    enabled: !!user?.id,
    queryFn: async ({ signal }) => {
      if (!user) return { totalMl: 0, targetMl: 2000, logs: [] };

      const { data, error } = await supabase
        .from("water_logs")
        .select("*")
        .eq("user_id", user.id)
        .gte("logged_at", start)
        .lt("logged_at", end)
        .order("created_at", { ascending: false })
        .abortSignal(signal);

      if (error) throw new Error("No se pudo cargar el agua registrada.");
      const totalMl = (data || []).reduce((acc, log) => acc + log.amount_ml, 0);

      return {
        totalMl,
        targetMl,
        logs: data || [],
      };
    },
  });

  const refreshWater = async (key: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["waterLogs", user?.id, key] }),
      queryClient.invalidateQueries({ queryKey: ["qualityAndWaterStats", user?.id] }),
    ]);
  };

  const addWaterMutation = useMutation({
    networkMode: "always",
    mutationFn: async (amountMl: number) => {
      if (!user) throw new Error("No hay usuario autenticado");
      if (!Number.isInteger(amountMl) || amountMl < 1 || amountMl > 5000) {
        throw new Error("Ingresa de 1 a 5000 ml.");
      }

      // Conservar el mismo ID si la respuesta se pierde y se reintenta sin conexión.
      const entry = {
        id: randomUUID(),
        user_id: user.id,
        amount_ml: amountMl,
        logged_at: loggedAtForDate(selectedDate),
      };
      const enqueue = async () => {
        const session = await supabase.auth.getSession();
        const token = session.data.session?.access_token;
        if (!token || session.data.session?.user.id !== entry.user_id) throw new Error("Vuelve a iniciar sesión.");
        await enqueueMutation(buildWaterMutation({
          id: entry.id,
          accessToken: token,
          userId: entry.user_id,
          amountMl,
          loggedAt: new Date(entry.logged_at),
        }));
        void requestBackgroundSync();
        useOfflineStore.getState().incrementPendingSync();
        return { ...entry, offline: true };
      };

      if (typeof navigator !== "undefined" && navigator.onLine === false) return enqueue();
      try {
        const { error } = await supabase.from("water_logs").insert(entry);
        if (error) throw new Error(error.message);
        return entry;
      } catch (err) {
        if (err instanceof Error && /network|fetch|aborted/i.test(err.message)) return enqueue();
        throw err;
      }
    },
    onSuccess: (entry) => { if (!("offline" in entry)) return refreshWater(getDateKey(new Date(entry.logged_at))); },
  });

  const latestLog = waterQuery.data?.logs[0];
  const removeWaterMutation = useMutation({
    mutationFn: async () => {
      if (!user || !latestLog) throw new Error("No hay registro para deshacer.");
      const { error } = await supabase
        .from("water_logs")
        .delete()
        .eq("user_id", user.id)
        .eq("id", latestLog.id);
      if (error) throw new Error(error.message);
      return dateKey;
    },
    onSuccess: refreshWater,
  });

  return {
    totalMl: waterQuery.data?.totalMl || 0,
    targetMl,
    logs: waterQuery.data?.logs || [],
    isLoading: waterQuery.isLoading,
    error: waterQuery.error,
    addWater: addWaterMutation.mutateAsync,
    isAdding: addWaterMutation.isPending,
    removeWater: removeWaterMutation.mutateAsync,
    isRemoving: removeWaterMutation.isPending,
    lastAmountMl: latestLog?.amount_ml,
  };
}
