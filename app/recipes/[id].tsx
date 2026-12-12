import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Minus, Plus, ShoppingCart, Sparkles, Star, Trash2, Utensils } from "lucide-react-native";
import { colors, layout } from "@/constants/colors";
import { useDietaryPreferences } from "@/hooks/useDietaryPreferences";
import {
  useDeleteUserRecipe,
  useRecipeDetail,
  useToggleRecipeFavorite,
} from "@/hooks/useRecipes";
import { useShoppingList } from "@/hooks/useShoppingList";
import { useMealReviewStore } from "@/stores/useMealReviewStore";
import { DetectedFoodItem, MealType } from "@/types/meal";
import { RecipeSource } from "@/types/recipe";
import { showAlert, showToast } from "@/utils/alerts";
import { isRecipeCompatible } from "@/utils/foodAlerts";
import { formatQuantityDisplay, isLiquidFood } from "@/utils/liquidUnits";
import { formatShoppingQuantity } from "@/utils/shoppingList";

export default function RecipeDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, source } = useLocalSearchParams<{ id: string; source?: RecipeSource }>();
  const { data: recipe, isLoading, error } = useRecipeDetail(id || "", source);
  const { initializeReview } = useMealReviewStore();
  const { restrictions, customAllergies } = useDietaryPreferences();
  const { addRecipeIngredients, isAdding: isAddingShopping } = useShoppingList();
  const toggleFavorite = useToggleRecipeFavorite();
  const deleteMutation = useDeleteUserRecipe();

  const [cookServings, setCookServings] = useState(1);
  const [eatenServings, setEatenServings] = useState(1);
  const [selectedMealType, setSelectedMealType] = useState<MealType>("almuerzo");
  const [addedToShopping, setAddedToShopping] = useState(false);

  useEffect(() => {
    if (recipe) {
      setCookServings(recipe.servings || 1);
      setEatenServings(1);
      setSelectedMealType(recipe.mealType);
      setAddedToShopping(false);
    }
  }, [recipe]);

  const compatibility = React.useMemo(() => {
    if (!recipe || (restrictions.length === 0 && customAllergies.length === 0)) return null;
    return isRecipeCompatible(recipe, restrictions, customAllergies);
  }, [recipe, restrictions, customAllergies]);

  const baseServings = recipe?.servings && recipe.servings > 0 ? recipe.servings : 1;
  const scaleFactor = cookServings / baseServings;
  const eatenScaleFactor = eatenServings / baseServings;

  const handleLogRecipe = () => {
    if (!recipe) return;

    // Convertir ingredientes escalados exactamente por las porciones que consumiste hoy
    const detectedItems: DetectedFoodItem[] = recipe.ingredients.map((ing, idx) => {
      const isLiquid = ing.unit === "ml" || isLiquidFood(ing.foodName);
      return {
        id: `recipe_ing_${idx}_${Date.now()}`,
        food: ing.foodName,
        grams: Math.round(ing.grams * eatenScaleFactor * 10) / 10,
        unit: isLiquid ? "ml" : "g",
        calories: Math.round(ing.calories * eatenScaleFactor * 10) / 10,
        protein: Math.round(ing.protein * eatenScaleFactor * 10) / 10,
        carbs: Math.round(ing.carbs * eatenScaleFactor * 10) / 10,
        fat: Math.round(ing.fat * eatenScaleFactor * 10) / 10,
        confidence: 1.0,
      };
    });

    useMealReviewStore.getState().reset();
    initializeReview({
      imagePath: "",
      localImageUri: "",
      mealType: selectedMealType,
      items: detectedItems,
    });

    router.push("/meal/review");
  };

  const handleAddShopping = async () => {
    if (!recipe || isAddingShopping) return;
    try {
      await addRecipeIngredients({ recipe, servings: cookServings });
      setAddedToShopping(true);
      showToast({
        type: "success",
        title: "Ingredientes agregados",
        message: `${recipe.title} (${cookServings} ${cookServings === 1 ? "porción" : "porciones"})`,
      });
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error al agregar compras",
        message: err?.message,
      });
    }
  };

  const handleDelete = () => {
    if (!recipe || recipe.source !== "ai") return;
    showAlert(
      "Eliminar receta",
      `¿Seguro que deseas eliminar "${recipe.title}" de tus recetas?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => {
            void deleteMutation
              .mutateAsync(recipe.id)
              .then(() => {
                showToast({ type: "success", title: "Receta eliminada" });
                router.replace("/recipes");
              })
              .catch((err: any) =>
                showToast({ type: "error", title: "Error", message: err?.message })
              );
          },
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!recipe || error) {
    return (
      <View style={styles.loadingContainer}>
        <Text>{error?.message || "Receta no disponible."}</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 20) + 30 },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Volver al catálogo de recetas"
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/recipes"))}
        >
          <Text style={styles.backBtnText}>‹ Catálogo</Text>
        </TouchableOpacity>

        <View style={styles.headerRight}>
          {recipe.source === "ai" && (
            <>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={recipe.isFavorite ? "Quitar de favoritas" : "Marcar como favorita"}
                style={styles.iconActionBtn}
                onPress={() =>
                  void toggleFavorite.mutateAsync({
                    recipeId: recipe.id,
                    isFavorite: !recipe.isFavorite,
                  })
                }
              >
                <Star
                  size={18}
                  color={recipe.isFavorite ? "#F59E0B" : colors.textSecondary}
                  fill={recipe.isFavorite ? "#F59E0B" : "transparent"}
                />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Eliminar receta"
                style={styles.iconActionBtn}
                onPress={handleDelete}
              >
                <Trash2 size={18} color={colors.danger} />
              </TouchableOpacity>
            </>
          )}
          <View style={styles.mealBadge}>
            <Text style={styles.mealBadgeText}>{recipe.mealType.toUpperCase()}</Text>
          </View>
        </View>
      </View>

      <View style={styles.metaLine}>
        {recipe.source === "ai" && (
          <View style={styles.aiPill}>
            <Sparkles size={12} color="#4F46E5" />
            <Text style={styles.aiPillText}>Generada con IA</Text>
          </View>
        )}
        <Text style={styles.prepTime}>⏱️ {recipe.prepTimeMinutes} min · {recipe.servings} {recipe.servings === 1 ? "porción base" : "porciones base"}</Text>
      </View>

      <Text accessibilityRole="header" style={styles.title}>{recipe.title}</Text>
      {recipe.description && <Text style={styles.description}>{recipe.description}</Text>}

      {compatibility && (
        <View
          style={[
            styles.compatibilityBanner,
            compatibility.compatible
              ? styles.compatibilityBannerSuccess
              : styles.compatibilityBannerWarning,
          ]}
        >
          <Text
            style={[
              styles.compatibilityBannerTitle,
              compatibility.compatible
                ? styles.compatibilityBannerTitleSuccess
                : styles.compatibilityBannerTitleWarning,
            ]}
          >
            {compatibility.compatible
              ? "✓ Compatible con tus restricciones dietéticas"
              : "⚠️ Advertencia de Alérgenos / Restricciones"}
          </Text>
          {!compatibility.compatible && (
            <View style={styles.compatibilityAlertsList}>
              {compatibility.alerts.map((alert, idx) => (
                <Text key={idx} style={styles.compatibilityAlertText}>
                  • {alert.message}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Tarjeta de Macronutrientes por porción */}
      <View style={styles.macrosCard}>
        <View style={styles.calHero}>
          <Text style={styles.calHeroNumber}>{Math.round(recipe.caloriesPerServing)}</Text>
          <Text style={styles.calHeroUnit}>kcal / porción</Text>
        </View>
        <View style={styles.macrosRow}>
          <View style={styles.macroCol}>
            <Text style={[styles.macroValue, { color: colors.protein }]}>
              {Math.round(recipe.proteinPerServing)}g
            </Text>
            <Text style={styles.macroLabel}>Proteína</Text>
          </View>
          <View style={styles.macroCol}>
            <Text style={[styles.macroValue, { color: colors.carbs }]}>
              {Math.round(recipe.carbsPerServing)}g
            </Text>
            <Text style={styles.macroLabel}>Carbohidratos</Text>
          </View>
          <View style={styles.macroCol}>
            <Text style={[styles.macroValue, { color: colors.fat }]}>
              {Math.round(recipe.fatPerServing)}g
            </Text>
            <Text style={styles.macroLabel}>Grasas</Text>
          </View>
        </View>
      </View>

      {/* Selector de porciones e Ingredientes */}
      <View style={styles.ingredientsHeader}>
        <Text style={styles.sectionTitle}>Ingredientes ({recipe.ingredients.length})</Text>
        <View style={styles.servingsStepper}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Menos porciones a preparar"
            style={styles.stepBtn}
            onPress={() => setCookServings((p) => Math.max(1, p - 1))}
            disabled={cookServings <= 1}
          >
            <Minus size={14} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.stepLabel}>
            Para {cookServings} {cookServings === 1 ? "porción" : "porciones"}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Más porciones a preparar"
            style={styles.stepBtn}
            onPress={() => setCookServings((p) => Math.min(12, p + 1))}
            disabled={cookServings >= 12}
          >
            <Plus size={14} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.ingredientsCard}>
        {recipe.ingredients.map((ing) => {
          const scaledGrams = Math.round(ing.grams * scaleFactor * 10) / 10;
          const displayText =
            ing.unit === "unidad" && typeof ing.quantity === "number"
              ? `${formatShoppingQuantity(Math.round(ing.quantity * scaleFactor * 10) / 10, "unidad")} (${Math.round(scaledGrams)} g)`
              : formatQuantityDisplay(
                  scaledGrams,
                  ing.unit === "ml" || isLiquidFood(ing.foodName) ? "ml" : "g"
                );
          return (
            <View key={ing.id} style={styles.ingredientRow}>
              <Text style={styles.ingredientName}>• {ing.foodName}</Text>
              <Text style={styles.ingredientGrams}>{displayText}</Text>
            </View>
          );
        })}
      </View>

      {/* Preparación paso a paso */}
      <Text style={styles.sectionTitle}>Preparación Paso a Paso</Text>
      <View style={styles.instructionsCard}>
        {recipe.instructions.map((step, idx) => (
          <View key={idx} style={styles.stepRow}>
            <View style={styles.stepNumberBadge}>
              <Text style={styles.stepNumberText}>{idx + 1}</Text>
            </View>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>

      {/* Selector de Porción y Momento del Día */}
      <View style={styles.logConfigCard}>
        <View style={styles.logConfigHeader}>
          <Utensils size={16} color={colors.primary} />
          <Text style={styles.logConfigTitle}>¿Cómo lo registrarás hoy?</Text>
        </View>

        {/* Tipo de comida */}
        <Text style={styles.logConfigLabel}>MOMENTO DEL DÍA</Text>
        <View style={styles.mealTypeChipsRow}>
          {(
            [
              { key: "desayuno", label: "Desayuno" },
              { key: "almuerzo", label: "Almuerzo" },
              { key: "cena", label: "Once / Cena" },
              { key: "snack", label: "Colación" },
            ] as const
          ).map((m) => {
            const active = selectedMealType === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                accessibilityRole="button"
                accessibilityLabel={`Comida: ${m.label}`}
                style={[styles.mealTypeChip, active && styles.mealTypeChipActive]}
                onPress={() => setSelectedMealType(m.key)}
              >
                <Text style={[styles.mealTypeChipText, active && styles.mealTypeChipTextActive]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Selector de porciones consumidas */}
        <View style={styles.servingsRow}>
          <View>
            <Text style={styles.logConfigLabel}>PORCIÓN QUE COMISTE HOY</Text>
            <Text style={styles.servingsCalc}>
              ~{Math.round(recipe.caloriesPerServing * eatenServings)} kcal en total
            </Text>
          </View>

          <View style={styles.servingsStepperConfig}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Restar 0.5 porción"
              style={styles.servingsBtn}
              onPress={() =>
                setEatenServings((s) => Math.max(0.5, Math.round((s - 0.5) * 10) / 10))
              }
            >
              <Minus size={15} color={colors.text} />
            </TouchableOpacity>

            <Text style={styles.servingsValue}>{eatenServings}</Text>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Sumar 0.5 porción"
              style={styles.servingsBtn}
              onPress={() =>
                setEatenServings((s) => Math.min(12, Math.round((s + 0.5) * 10) / 10))
              }
            >
              <Plus size={15} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Acciones: Agregar a Lista de Compras + Registrar comida */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Agregar ingredientes a lista de compras"
        style={[styles.shoppingButton, isAddingShopping && styles.disabledBtn]}
        onPress={() => void handleAddShopping()}
        disabled={isAddingShopping}
      >
        {isAddingShopping ? (
          <ActivityIndicator color={colors.primaryDark} size="small" />
        ) : (
          <View style={styles.shoppingBtnContent}>
            <ShoppingCart size={18} color={colors.primaryDark} />
            <Text style={styles.shoppingButtonText}>
              Agregar ingredientes a Compras ({cookServings} {cookServings === 1 ? "porción" : "porc."})
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {addedToShopping && (
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.goShoppingLink}
          onPress={() => router.push("/recipes/shopping-list")}
        >
          <Text style={styles.goShoppingText}>✓ Guardado · Ver Lista de Compras →</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity accessibilityRole="button" style={styles.logButton} onPress={handleLogRecipe}>
        <Text style={styles.logButtonText}>
          🍽️ Registrar {eatenServings === 1 ? "1 porción" : `${eatenServings} porciones`} en{" "}
          {selectedMealType === "desayuno"
            ? "Desayuno"
            : selectedMealType === "almuerzo"
            ? "Almuerzo"
            : selectedMealType === "cena"
            ? "Once / Cena"
            : "Colación"}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: {
    ...layout.narrowPage,
    paddingTop: Platform.OS === "ios" ? 48 : 20,
    paddingBottom: 50,
  },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  backBtn: { minHeight: 44, justifyContent: "center", paddingVertical: 6 },
  backBtnText: { fontSize: 16, color: colors.primary, fontWeight: "700" },
  mealBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  mealBadgeText: { fontSize: 11, fontWeight: "800", color: colors.primaryDark },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  aiPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.proteinLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  aiPillText: { fontSize: 11, fontWeight: "800", color: colors.protein },
  prepTime: { fontSize: 13, color: colors.textSecondary },
  title: { fontSize: 24, fontWeight: "800", color: colors.text, marginBottom: 6 },
  description: { fontSize: 14, color: colors.textSecondary, lineHeight: 20, marginBottom: 18 },
  macrosCard: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    marginBottom: 24,
    alignItems: "center",
  },
  calHero: { alignItems: "center", marginBottom: 16 },
  calHeroNumber: { fontSize: 34, fontWeight: "900", color: colors.text },
  calHeroUnit: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  macrosRow: {
    flexDirection: "row",
    width: "100%",
    justifyContent: "space-around",
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    paddingTop: 14,
  },
  macroCol: { alignItems: "center" },
  macroValue: { fontSize: 16, fontWeight: "800" },
  macroLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  ingredientsHeader: {
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  servingsStepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: { fontSize: 12, fontWeight: "700", color: colors.text },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: colors.text, marginBottom: 10 },
  ingredientsCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 24,
  },
  ingredientRow: {
    gap: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  ingredientName: { flex: 1, minWidth: 0, fontSize: 14, color: colors.text, fontWeight: "500" },
  ingredientGrams: { flexShrink: 0, fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  instructionsCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 24,
  },
  stepRow: { flexDirection: "row", marginBottom: 14, gap: 12, alignItems: "flex-start" },
  stepNumberBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
  },
  stepNumberText: { fontSize: 12, fontWeight: "800", color: colors.primaryDark },
  stepText: { flex: 1, fontSize: 14, color: colors.text, lineHeight: 20 },
  shoppingButton: {
    minHeight: 50,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.mint,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  disabledBtn: { opacity: 0.65 },
  shoppingBtnContent: { flexDirection: "row", alignItems: "center", gap: 8 },
  shoppingButtonText: { fontSize: 14, fontWeight: "800", color: colors.primaryDark },
  goShoppingLink: { alignItems: "center", paddingVertical: 8, marginBottom: 10 },
  goShoppingText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  logButton: {
    minHeight: 52,
    paddingHorizontal: 16,
    backgroundColor: colors.primary,
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  logButtonText: {
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  compatibilityBanner: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
  },
  compatibilityBannerSuccess: {
    backgroundColor: colors.successLight,
    borderColor: colors.cardBorder,
  },
  compatibilityBannerWarning: {
    backgroundColor: colors.warningLight,
    borderColor: colors.warning,
  },
  compatibilityBannerTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  compatibilityBannerTitleSuccess: {
    color: colors.primaryDark,
  },
  compatibilityBannerTitleWarning: {
    color: colors.warning,
  },
  compatibilityAlertsList: {
    marginTop: 6,
    gap: 4,
  },
  compatibilityAlertText: {
    fontSize: 13,
    color: colors.text,
    lineHeight: 18,
  },
  logConfigCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    marginBottom: 16,
  },
  logConfigHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  logConfigTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  logConfigLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  mealTypeChipsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
    flexWrap: "wrap",
  },
  mealTypeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  mealTypeChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  mealTypeChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  mealTypeChipTextActive: {
    color: colors.primaryDark,
    fontWeight: "700",
  },
  servingsRow: {
    flexWrap: "wrap",
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  servingsCalc: {
    fontSize: 12,
    color: colors.primaryDark,
    fontWeight: "600",
  },
  servingsStepperConfig: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    padding: 4,
  },
  servingsBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  servingsValue: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    minWidth: 28,
    textAlign: "center",
  },
});
