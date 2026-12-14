import type { QueryClient } from "@tanstack/react-query";

// Las ediciones pueden afectar dos días, el resumen semanal y la opción de repetir.
export function invalidateMealQueries(client: QueryClient) {
  return Promise.all([
    "dailyNutrition", "weeklyStats", "qualityAndWaterStats",
    "recentMeals", "yesterdayMeals", "userStreak",
  ].map((key) => client.invalidateQueries({ queryKey: [key] })));
}
