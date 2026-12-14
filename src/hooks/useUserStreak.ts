import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/stores/useAuthStore";
import { getDateKey } from "@/utils/dates";
import { shiftDateKey } from "@/utils/progressStats";

export interface DayStreakItem {
  date: string; // YYYY-MM-DD
  dayLabel: string; // "L", "M", "X", etc.
  hasLogged: boolean;
  isToday: boolean;
}

export interface UserStreakData {
  currentStreak: number;
  bestStreak: number;
  hasLoggedToday: boolean;
  last7Days: DayStreakItem[];
  motivationMessage: string;
}

export function useUserStreak() {
  const user = useAuthStore((state) => state.user);

  const todayIso = getDateKey();
  return useQuery<UserStreakData>({
    queryKey: ["userStreak", user?.id, todayIso],
    enabled: !!user?.id,
    queryFn: async ({ signal }): Promise<UserStreakData> => {
      if (!user) {
        throw new Error("No hay sesión de usuario activa");
      }

      // Consultamos los registros de los últimos 60 días para calcular racha
      const firstDate = shiftDateKey(todayIso, -59);

      const { data, error } = await supabase
        .from("v_daily_totals")
        .select("log_date, meal_count, total_calories")
        .eq("user_id", user.id)
        .gte("log_date", firstDate)
        .lte("log_date", todayIso)
        .order("log_date", { ascending: false })
        .abortSignal(signal);

      if (error) {
        console.warn("Error al cargar datos de racha:", error);
      }

      const loggedDatesSet = new Set<string>();
      (data || []).forEach((row) => {
        if (Number(row.meal_count) > 0 || Number(row.total_calories) > 0) {
          loggedDatesSet.add(row.log_date);
        }
      });

      const hasLoggedToday = loggedDatesSet.has(todayIso);
      let currentStreak = 0;
      let bestStreak = 0;
      const last7Days: DayStreakItem[] = [];
      const labels = ["D", "L", "M", "X", "J", "V", "S"];

      for (let offset = -59; offset <= 0; offset++) {
        const date = shiftDateKey(todayIso, offset);
        const hasLogged = loggedDatesSet.has(date);
        // Una racha que llega hasta ayer sigue activa durante todo el día de hoy.
        if (hasLogged) currentStreak++;
        else if (offset !== 0) currentStreak = 0;
        bestStreak = Math.max(bestStreak, currentStreak);
        if (offset >= -6) {
          last7Days.push({
            date,
            dayLabel: labels[new Date(date + "T12:00:00Z").getUTCDay()],
            hasLogged,
            isToday: offset === 0,
          });
        }
      }

      // 4. Mensaje motivacional
      let motivationMessage = "¡Comienza tu racha registrando tu primera comida!";
      if (currentStreak >= 1) {
        if (hasLoggedToday) {
          motivationMessage = `¡Excelente! Racha activa de ${currentStreak} ${currentStreak === 1 ? "día" : "días"}.`;
        } else {
          motivationMessage = `¡Registra tu comida de hoy para mantener tu racha de ${currentStreak} ${currentStreak === 1 ? "día" : "días"}!`;
        }
      }

      return {
        currentStreak,
        bestStreak,
        hasLoggedToday,
        last7Days,
        motivationMessage,
      };
    },
  });
}
