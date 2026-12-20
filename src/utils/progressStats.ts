import { getDateKey } from "./dates";

export type ProgressPeriod = 7 | 30 | "week";
export type ProgressMetric = "calories" | "protein" | "carbs" | "fat";
export interface DayStat {
  date: string;
  dayLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealCount: number;
}
export interface DailyTotalsRow {
  log_date: string;
  total_calories: number | string | null;
  total_protein: number | string | null;
  total_carbs: number | string | null;
  total_fat: number | string | null;
  meal_count: number | string | null;
}
export interface WeeklyStats {
  days: DayStat[];
  averages: Record<ProgressMetric, number>;
  totalMeals: number;
  loggedDays: number;
}

// Trabajar con fechas de calendario evita saltos de día al cambiar la hora en Chile.
export function shiftDateKey(key: string, days: number) {
  const date = new Date(key + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// La semana completa se usa solo para el calendario. Las consultas terminan hoy.
export function calendarWeek(today = getDateKey()) {
  const weekday = new Date(today + "T12:00:00Z").getUTCDay();
  const offset = (weekday + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => shiftDateKey(today, index - offset));
}

export function progressDateKeys(period: ProgressPeriod, endDate = getDateKey()) {
  if (period === "week") return calendarWeek(endDate).filter(key => key <= endDate);
  return Array.from({ length: period }, (_, index) => shiftDateKey(endDate, 1 - period + index));
}

export function comparisonDates(period: ProgressPeriod, endDate = getDateKey()) {
  const current = progressDateKeys(period, endDate);
  // Una semana en curso se compara con los mismos días de la semana anterior.
  const offset = period === "week" ? 7 : period;
  return { current, previous: current.map(date => shiftDateKey(date, -offset)) };
}

export function buildProgressStats(rows: DailyTotalsRow[], dates: string[]): WeeklyStats {
  const byDate = new Map(rows.map(row => [row.log_date, row]));
  const number = (value: number | string | null | undefined) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  };
  const days = dates.map(date => {
    const row = byDate.get(date);
    return {
      date,
      dayLabel: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][new Date(`${date}T12:00:00Z`).getUTCDay()],
      calories: number(row?.total_calories), protein: number(row?.total_protein),
      carbs: number(row?.total_carbs), fat: number(row?.total_fat), mealCount: number(row?.meal_count),
    };
  });
  const logged = days.filter(day => day.mealCount > 0);
  const average = (metric: ProgressMetric) => logged.length
    ? Math.round(logged.reduce((sum, day) => sum + day[metric], 0) / logged.length) : 0;
  return {
    days, averages: { calories: average("calories"), protein: average("protein"), carbs: average("carbs"), fat: average("fat") },
    totalMeals: days.reduce((sum, day) => sum + day.mealCount, 0), loggedDays: logged.length,
  };
}
