import { remainingNutrition, sumNutrition } from "@/utils/nutritionMath";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/stores/useAuthStore";
import { getDateKey, getDayRange, getWeekday } from "@/utils/dates";
import { usePersonalPlan } from "@/hooks/usePersonalPlan";
import { MealWithItems, parseNutritionReference } from "@/types/meal";
import { isLiquidFood } from "@/utils/liquidUnits";
import { targetsForWeek } from "@/utils/progressTargets";

export function useDailyNutrition(selectedDate: Date = new Date()) {
  const user = useAuthStore((state) => state.user);

  const { data: personalPlan } = usePersonalPlan();
  const dateString = getDateKey(selectedDate);
  const { start, end } = getDayRange(selectedDate);
  return useQuery({
    queryKey: [
      "dailyNutrition",
      user?.id,
      dateString,
      personalPlan?.dailyGoals,
    ],
    enabled: !!user?.id,
    queryFn: async ({ signal }) => {
      if (!user) throw new Error("No hay usuario autenticado");

      // Metas y comidas son independientes: iniciar ambas consultas a la vez.
      const goalQuery = supabase
        .from("goals")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .abortSignal(signal)
        .maybeSingle();
      // 2. Obtener comidas registradas en el día con sus ítems
      let mealsData: any[] | null = null;
      const mealsQuery = supabase
        .from("meals")
        .select(
          `
          id,
          user_id,
          meal_type,
          logged_at,
          updated_at,
          image_path,
          total_calories,
          total_protein,
          total_carbs,
          total_fat,
          notes,
          meal_items (
            id,
            food_name,
            grams,
            nutrition_reference,
            unit,
            calories,
            protein,
            carbs,
            fat,
            confidence,
            ai_detected
          )
        `,
        )
        .eq("user_id", user.id)
        .gte("logged_at", start)
        .lt("logged_at", end)
        .order("logged_at", { ascending: true })
        .abortSignal(signal);

      const [{ data: goalData, error: goalErr }, primaryQuery] =
        await Promise.all([goalQuery, mealsQuery]);
      if (goalErr) throw new Error("No se pudieron cargar tus metas.");
      if (!goalData) throw new Error("Completa tus metas para ver el resumen.");
      const weekTargets = targetsForWeek(personalPlan, goalData);
      const { isMatchDay, ...target } = weekTargets[getWeekday(selectedDate)];
      const goal = isMatchDay
        ? { ...goalData, calories: target.calories, protein_g: target.protein, carbs_g: target.carbs, fat_g: target.fat }
        : goalData;

      if (primaryQuery.error) {
        // Fallback defensivo si la migración de la columna 'unit' aún no se ha ejecutado en Supabase
        const isUnitMissing =
          primaryQuery.error.message.includes("unit") ||
          primaryQuery.error.code === "42703" ||
          primaryQuery.error.message.includes("does not exist");

        if (isUnitMissing) {
          const fallbackQuery = await supabase
            .from("meals")
            .select(
              `
              id,
              user_id,
              meal_type,
              logged_at,
              updated_at,
              image_path,
              total_calories,
              total_protein,
              total_carbs,
              total_fat,
              notes,
              meal_items (
                id,
                food_name,
                grams,
                calories,
                protein,
                carbs,
                fat,
                confidence,
                ai_detected
              )
            `,
            )
            .eq("user_id", user.id)
            .gte("logged_at", start)
            .lt("logged_at", end)
            .order("logged_at", { ascending: true })
            .abortSignal(signal);

          if (fallbackQuery.error) {
            throw new Error(
              `Error al obtener comidas: ${fallbackQuery.error.message}`,
            );
          }
          mealsData = fallbackQuery.data;
        } else {
          throw new Error(
            `Error al obtener comidas: ${primaryQuery.error.message}`,
          );
        }
      } else {
        mealsData = primaryQuery.data;
      }

      const meals: MealWithItems[] = (mealsData || []).map((m: any) => ({
        id: m.id,
        user_id: m.user_id,
        meal_type: m.meal_type,
        logged_at: m.logged_at,
        updated_at: m.updated_at ?? undefined,
        image_path: m.image_path,
        total_calories: Number(m.total_calories),
        total_protein: Number(m.total_protein),
        total_carbs: Number(m.total_carbs),
        total_fat: Number(m.total_fat),
        notes: m.notes,
        items: (m.meal_items || []).map((i: any) => ({
          id: i.id,
          food_name: i.food_name,
          grams: Number(i.grams),
          unit:
            i.unit === "ml" || (!i.unit && isLiquidFood(i.food_name))
              ? "ml"
              : "g",
          calories: Number(i.calories),
          protein: Number(i.protein),
          carbs: Number(i.carbs),
          fat: Number(i.fat),
          confidence: i.confidence ? Number(i.confidence) : null,
          ai_detected: i.ai_detected,
          nutrition_reference: parseNutritionReference(i.nutrition_reference),
        })),
      }));

      // Sumar con la precisión original. El coach necesita el saldo con signo,
      // las propuestas de comida solo pueden usar cantidades positivas.
      const consumed = sumNutrition(meals.map(meal => ({
        calories: meal.total_calories, protein: meal.total_protein,
        carbs: meal.total_carbs, fat: meal.total_fat,
      })));
      const balance = remainingNutrition(target, consumed);
      const remaining = {
        calories: Math.max(0, balance.calories), protein: Math.max(0, balance.protein),
        carbs: Math.max(0, balance.carbs), fat: Math.max(0, balance.fat),
      };

      return {
        goal,
        standardGoal: goalData,
        weekTargets,
        isMatchDay,
        target,
        balance,
        meals,
        consumed,
        remaining,
        dateString,
      };
    },
  });
}
