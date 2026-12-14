import React from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react-native";
import { colors } from "@/constants/colors";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/stores/useAuthStore";
import type { FavoriteComboInput } from "@/stores/useMealReviewStore";
import { APP_TIME_ZONE, getDayRange } from "@/utils/dates";
import { formatQuantityDisplay } from "@/utils/liquidUnits";
import { normalizeMealSearch, recentMealOptions } from "@/utils/recentMeals";

const moments = { desayuno: "Desayuno", almuerzo: "Almuerzo", cena: "Once / Cena", snack: "Colación" };

export function RecentMealsList({ search, onPick }: {
  search: string;
  onPick: (meal: FavoriteComboInput) => void;
}) {
  const userId = useAuthStore((state) => state.user?.id);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["recentMeals", userId],
    enabled: !!userId,
    staleTime: 60000,
    queryFn: async ({ signal }) => {
      if (!userId) return [];
      const fetchMeals = (fields: string) => supabase.from("meals")
        .select("id,logged_at,meal_type,meal_items(" + fields + ")")
        .eq("user_id", userId)
        .lt("logged_at", getDayRange().end)
        .order("logged_at", { ascending: false })
        .limit(30)
        .abortSignal(signal);
      const required = "food_name,grams,calories,protein,carbs,fat";
      let result = await fetchMeals(required + ",unit,nutrition_reference");
      if (result.error?.code === "42703") {
        // Compatibilidad con los diarios anteriores a las columnas opcionales.
        result = await fetchMeals(required);
      }
      if (result.error) throw result.error;
      return recentMealOptions(result.data ?? []);
    },
  });

  if (isLoading) return <ActivityIndicator style={styles.state} color={colors.primary} />;
  if (isError) return (
    <TouchableOpacity accessibilityRole="button" onPress={() => void refetch()} style={styles.state}>
      <Text style={styles.name}>No pudimos cargar el diario</Text>
      <Text style={styles.context}>Reintentar</Text>
    </TouchableOpacity>
  );

  const term = normalizeMealSearch(search);
  const matches = data?.filter((meal) => meal.searchText.includes(term));
  if (!matches?.length) return (
    <View style={styles.state}>
      <Text style={styles.name}>{data?.length ? "Sin coincidencias" : "Aún no hay comidas para repetir"}</Text>
      <Text style={styles.detail}>{data?.length ? "Prueba con otro ingrediente." : "Aquí aparecerán tus comidas guardadas en el diario."}</Text>
    </View>
  );

  return (
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {matches.map(({ id, meal_type, logged_at, calories, combo }) => {
        const date = new Date(logged_at).toLocaleDateString("es-CL", {
          timeZone: APP_TIME_ZONE, day: "numeric", month: "short", year: "numeric",
        });
        const context = moments[meal_type] + " · " + date + " · " + calories + " kcal";
        return (
          <TouchableOpacity
            key={id}
            accessibilityRole="button"
            accessibilityLabel={"Repetir " + combo.title + ", " + context}
            style={styles.row}
            onPress={() => onPick(combo)}
          >
            <View style={styles.info}>
              <Text style={styles.context}>{context}</Text>
              <Text style={styles.name} numberOfLines={2}>{combo.title}</Text>
              <Text style={styles.detail} numberOfLines={2}>
                {combo.items.map((item) => {
                  const amount = formatQuantityDisplay(item.grams, item.unit ?? "g");
                  return combo.items.length > 3 ? item.food_name + " " + amount : amount;
                }).join(" · ")}
              </Text>
            </View>
            <ChevronRight size={20} color={colors.primaryDark} />
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 12,
    borderBottomWidth: 1, borderColor: colors.cardBorder,
  },
  info: { flex: 1, gap: 4 },
  context: { color: colors.primaryDark, fontSize: 13, fontWeight: "600" },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
  detail: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  state: { alignItems: "center", paddingVertical: 28, gap: 8 },
});
