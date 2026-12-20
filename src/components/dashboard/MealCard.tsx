import { sumNutrition } from "@/utils/nutritionMath";
import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, Image, ActivityIndicator } from "react-native";
import {
  Sunrise,
  Sun,
  Moon,
  Apple,
  Plus,
  ChevronDown,
  ChevronUp,
  Utensils,
  Check,
  Sparkles,
  RotateCcw,
  Pencil,
  LucideIcon,
} from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { MealWithItems, MealType } from "@/types/meal";
import { colors, shadows } from "@/constants/colors";
import { formatQuantityDisplay, resolveItemUnit } from "@/utils/liquidUnits";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/stores/useAuthStore";
import { YesterdayMealOption } from "@/hooks/useYesterdayMeal";

const MEAL_META: Record<MealType, { title: string; Icon: LucideIcon; color: string; bg: string }> = {
  desayuno: { title: "Desayuno", Icon: Sunrise, color: colors.carbs, bg: colors.carbsLight },
  almuerzo: { title: "Almuerzo", Icon: Sun, color: colors.primary, bg: colors.primaryLight },
  cena: { title: "Once / Cena", Icon: Moon, color: colors.protein, bg: colors.proteinLight },
  snack: { title: "Colación", Icon: Apple, color: colors.fat, bg: colors.fatLight },
};

/** A photo belongs to the whole meal, rather than to any one ingredient. */
function MealPhoto({ path }: { path: string }) {
  const userId = useAuthStore((state) => state.user?.id);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const ownsPath = !!userId && path.startsWith(`${userId}/`);
  const { data: url } = useQuery({
    queryKey: ["meal-photo", userId, path],
    enabled: ownsPath,
    staleTime: 30 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("meal_photos").createSignedUrl(path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  if (!ownsPath || !url || failedUrl === url) return null;
  return (
    <View style={styles.photoRow}>
      <Image source={{ uri: url }} style={styles.photo} accessibilityLabel="Foto de esta comida" onError={() => setFailedUrl(url)} />
      <Text style={styles.photoLabel}>Foto de esta comida</Text>
    </View>
  );
}

interface MealCardProps {
  mealType: MealType;
  meals: MealWithItems[];
  onAddPress: (type: MealType) => void;
  onMealPress?: (meal: MealWithItems) => void;
  onSuggestMeal?: (type: MealType) => void;
  yesterdayMeal?: YesterdayMealOption;
  onRepeatYesterday?: (yesterdayMeal: YesterdayMealOption) => void;
  onCustomizeYesterday?: (yesterdayMeal: YesterdayMealOption) => void;
  isRepeating?: boolean;
}

export function MealCard({
  mealType,
  meals,
  onAddPress,
  onMealPress,
  onSuggestMeal,
  yesterdayMeal,
  onRepeatYesterday,
  onCustomizeYesterday,
  isRepeating = false,
}: MealCardProps) {
  const meta = MEAL_META[mealType];
  const { Icon } = meta;
  const filteredMeals = meals.filter((meal) => meal.meal_type === mealType);
  const hasMeals = filteredMeals.length > 0;
  const [expanded, setExpanded] = useState(hasMeals);
  const prevHasMealsRef = useRef(hasMeals);

  useEffect(() => {
    if (!prevHasMealsRef.current && hasMeals) {
      setExpanded(true);
    } else if (prevHasMealsRef.current && !hasMeals) {
      setExpanded(false);
    }
    prevHasMealsRef.current = hasMeals;
  }, [hasMeals]);
  const totals = sumNutrition(filteredMeals.map(meal => ({
    calories: meal.total_calories, protein: meal.total_protein,
    carbs: meal.total_carbs, fat: meal.total_fat,
  })));

  if (!hasMeals && !yesterdayMeal) {
    return (
      <View testID={`meal-card-${mealType}`} style={[styles.card, styles.emptyRow]}>
        <Pressable style={[styles.header, { flex: 1 }]} accessibilityRole="button"
          accessibilityLabel={`Añadir alimento a ${meta.title}`} onPress={() => onAddPress(mealType)}>
          <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}><Icon size={21} color={meta.color} /></View>
          <Text style={[styles.title, { flex: 1 }]}>{meta.title}</Text>
          <Plus size={20} color={colors.primaryDark} />
        </Pressable>
        {onSuggestMeal && <Pressable accessibilityRole="button" accessibilityLabel={`Sugerir ${meta.title} con IA`}
          style={styles.idea} onPress={() => onSuggestMeal(mealType)}>
          <Sparkles size={16} color={colors.carbs} />
          <Text style={styles.suggestText}>Ideas</Text>
        </Pressable>}
      </View>
    );
  }

  return (
    <View testID={`meal-card-${mealType}`} style={styles.card}>
      <Pressable disabled={!hasMeals} onPress={() => setExpanded((value) => !value)}
        accessibilityRole={hasMeals ? "button" : undefined}
        accessibilityLabel={hasMeals ? `${expanded ? "Ocultar" : "Mostrar"} alimentos de ${meta.title}` : undefined}
        accessibilityState={hasMeals ? { expanded } : undefined} aria-expanded={hasMeals ? expanded : undefined}
        style={({ pressed }) => [styles.header, pressed && hasMeals && { opacity: 0.75 }]}>
        <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}><Icon size={22} color={meta.color} /></View>
        <View style={styles.titleWrapper}>
          <Text style={styles.title}>{meta.title}</Text>
          {hasMeals ? (
            <View style={styles.macrosRow}>
              <View style={styles.macroPill}><View style={[styles.dot, { backgroundColor: colors.protein }]} /><Text style={styles.macroText}>{Math.round(totals.protein)} g P</Text></View>
              <View style={styles.macroPill}><View style={[styles.dot, { backgroundColor: colors.carbs }]} /><Text style={styles.macroText}>{Math.round(totals.carbs)} g C</Text></View>
              <View style={styles.macroPill}><View style={[styles.dot, { backgroundColor: colors.fat }]} /><Text style={styles.macroText}>{Math.round(totals.fat)} g G</Text></View>
            </View>
          ) : <Text style={styles.emptySubtitle}>Sin registro aún</Text>}
        </View>
        {hasMeals && <View style={styles.headerMetrics}>
          <View style={styles.calPill}><Text style={styles.calText}>{Math.round(totals.calories).toLocaleString("es-CL")}</Text><Text style={styles.calUnit}>kcal</Text></View>
          {expanded ? <ChevronUp size={17} color={colors.textSecondary} /> : <ChevronDown size={17} color={colors.textSecondary} />}
        </View>}
      </Pressable>

      {hasMeals && expanded && (
        <View style={styles.itemsList}>
          {filteredMeals.map((meal) => (
            <View key={meal.id} style={styles.mealBlock}>
              {meal.image_path && <MealPhoto key={meal.image_path} path={meal.image_path} />}
              <Pressable disabled={!onMealPress} accessibilityRole={onMealPress ? "button" : undefined}
                accessibilityLabel={onMealPress ? `Editar registro de ${meta.title}` : undefined}
                style={({ pressed }) => [pressed && onMealPress && { opacity: 0.78 }]}
                onPress={() => onMealPress?.(meal)}>
                {meal.items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.foodIcon} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Utensils size={18} color={colors.textMuted} /></View>
                    <View style={styles.itemDetails}>
                      <Text style={styles.itemName}>{item.food_name}</Text>
                      <View style={styles.itemBottom}>
                        <View style={styles.quantityTag}><Text style={styles.itemGrams}>{formatQuantityDisplay(item.grams, item.unit ?? resolveItemUnit(item))}</Text></View>
                        {item.nutrition_reference && (
                          <View style={styles.verifiedBadge}>
                            <Check size={9} color={colors.primaryDark} />
                            <Text style={styles.verifiedText}>
                              {item.nutrition_reference.source === "Catálogo Chileno" ? "Catálogo CL" : "Verificado"}
                            </Text>
                          </View>
                        )}
                        <Text style={styles.itemCalories}>{Math.round(item.calories).toLocaleString("es-CL")} kcal</Text>
                      </View>
                    </View>
                  </View>
                ))}
                {onMealPress && (
                  <View style={styles.editMealHintRow}>
                    <Pencil size={11} color={colors.primaryDark} />
                    <Text style={styles.editMealHintText}>Editar registro</Text>
                  </View>
                )}
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {/* Atajo de 1 toque: Repetir comida de ayer */}
      {!hasMeals && yesterdayMeal && (
        <View style={styles.yesterdayBox}>
          <View style={styles.yesterdayHeader}>
            <View style={styles.yesterdayIconBadge}>
              <RotateCcw size={12} color={colors.water} />
            </View>
            <Text style={styles.yesterdayLabel}>¿REPETISTE LO DE AYER?</Text>
          </View>
          <Text style={styles.yesterdayTitle} numberOfLines={2}>
            {yesterdayMeal.summaryLabel}
          </Text>
          <Text style={styles.yesterdayNutrients}>
            {Math.round(yesterdayMeal.total_calories)} kcal · {Math.round(yesterdayMeal.total_protein)}g Prot
          </Text>

          <View style={styles.yesterdayActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Guardar en un toque: ${yesterdayMeal.summaryLabel}`}
              disabled={isRepeating}
              onPress={() => onRepeatYesterday?.(yesterdayMeal)}
              style={({ pressed }) => [
                styles.repeatBtn,
                pressed && { opacity: 0.8 },
                isRepeating && { opacity: 0.6 },
              ]}
            >
              {isRepeating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <RotateCcw size={13} color="#FFFFFF" />
                  <Text style={styles.repeatBtnText}>Guardar en 1 toque</Text>
                </>
              )}
            </Pressable>

            {onCustomizeYesterday && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ajustar porciones antes de guardar"
                onPress={() => onCustomizeYesterday(yesterdayMeal)}
                style={({ pressed }) => [styles.customizeBtn, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.customizeBtnText}>Ajustar</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {!hasMeals && onSuggestMeal ? (
        <View style={styles.emptyActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sugerir ${meta.title} con IA`}
            onPress={() => onSuggestMeal(mealType)}
            style={({ pressed }) => [styles.suggestButton, pressed && { opacity: 0.75 }]}
          >
            <Sparkles size={14} color={colors.carbs} />
            <Text style={styles.suggestText}>Sugerir con IA</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Añadir alimento a ${meta.title}`}
            onPress={() => onAddPress(mealType)}
            style={({ pressed }) => [styles.addButtonCompact, pressed && { opacity: 0.75 }]}
          >
            <Plus size={16} color={colors.primaryDark} />
            <Text style={styles.addText}>Añadir</Text>
          </Pressable>
        </View>
      ) : (!hasMeals || expanded) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Añadir alimento a ${meta.title}`}
          onPress={() => onAddPress(mealType)}
          style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.75 }]}
        >
          <Plus size={18} color={colors.primaryDark} />
          <Text style={styles.addText}>Añadir alimento</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyRow: { flexDirection: "row", gap: 14, paddingVertical: 6, alignItems: "center" },
  idea: { minHeight: 44, paddingHorizontal: 8, flexDirection: "row", gap: 5, alignItems: "center", borderLeftWidth: 1, borderLeftColor: colors.cardBorder },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.cardBorder, ...shadows.card },
  header: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56 },
  iconWrap: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  titleWrapper: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: "800", color: colors.text, letterSpacing: -0.3 },
  macrosRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 5, flexWrap: "wrap" },
  macroPill: { flexDirection: "row", alignItems: "center", gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  macroText: { fontSize: 10, color: colors.textSecondary, fontWeight: "600" },
  emptySubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  headerMetrics: { flexDirection: "row", alignItems: "center", gap: 7 },
  calPill: { backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, alignItems: "center" },
  calText: { fontSize: 14, fontWeight: "800", color: colors.primaryDark },
  calUnit: { fontSize: 9, color: colors.primaryDark, marginTop: 1 },
  itemsList: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.cardBorder, gap: 10 },
  mealBlock: { gap: 8 },
  itemRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 10, borderRadius: 14, backgroundColor: colors.surfaceMuted, marginBottom: 7 },
  foodIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  itemDetails: { flex: 1, minWidth: 0, gap: 7 },
  itemName: { fontSize: 13, lineHeight: 19, color: colors.text, fontWeight: "600" },
  itemBottom: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  quantityTag: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  itemGrams: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  itemCalories: { fontSize: 12, fontWeight: "700", color: colors.text, marginLeft: "auto" },
  addButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 48, backgroundColor: colors.primaryLight, borderRadius: 14, marginTop: 12 },
  addText: { fontSize: 13, color: colors.primaryDark, fontWeight: "700" },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.primaryLight,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  verifiedText: {
    color: colors.primaryDark,
    fontSize: 9,
    fontWeight: "800",
  },
  emptyActionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  suggestButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.carbsLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  suggestText: {
    fontSize: 12,
    color: colors.carbs,
    fontWeight: "700",
  },
  addButtonCompact: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.primaryLight,
    borderRadius: 14,
  },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  photo: { width: 64, height: 64, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  photoLabel: { fontSize: 11, color: colors.textSecondary, flex: 1 },
  editMealHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 6,
    alignSelf: "flex-end",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.primaryGhost,
  },
  editMealHintText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  yesterdayBox: {
    backgroundColor: colors.waterLight,
    borderWidth: 1.5,
    borderColor: colors.waterTrack,
    borderRadius: 16,
    padding: 12,
    marginTop: 10,
    marginBottom: 4,
  },
  yesterdayHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  yesterdayIconBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.waterTrack,
    alignItems: "center",
    justifyContent: "center",
  },
  yesterdayLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.water,
    letterSpacing: 0.5,
  },
  yesterdayTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    lineHeight: 18,
  },
  yesterdayNutrients: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
    marginBottom: 8,
  },
  yesterdayActions: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  repeatBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 38,
    backgroundColor: colors.water,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  repeatBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  customizeBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    backgroundColor: colors.waterTrack,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  customizeBtnText: {
    color: colors.water,
    fontSize: 12,
    fontWeight: "700",
  },
});
