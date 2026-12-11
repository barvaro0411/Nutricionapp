import { showAlert, showToast } from "@/utils/alerts";
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  ActivityIndicator,
  Modal,
  Pressable,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useMealReviewStore } from "@/stores/useMealReviewStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useFavoriteMeals } from "@/hooks/useFavoriteMeals";
import { saveMealToDatabase } from "@/services/mealService";
import { VariantModal } from "@/components/meal/VariantModal";
import { FavoritesModal } from "@/components/meal/FavoritesModal";
import { UsdaSearchModal } from "@/components/meal/UsdaSearchModal";
import { MealReviewItemCard } from "@/components/meal/MealReviewItemCard";
import { ReviewPortionGuide } from "@/components/meal/ReviewPortionGuide";
import {
  ManualAddFoodForm,
  ManualFoodDraft,
  EMPTY_MANUAL_FOOD_DRAFT,
} from "@/components/meal/ManualAddFoodForm";
import { Camera, ChevronDown, ChevronUp, Star, Utensils } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChoiceBar, PageBackHeader } from "@/components/common/AppUI";
import { colors, layout } from "@/constants/colors";
import { DetectedFoodItemSchema } from "@/types/meal";
import { parseDecimal, getDateKey, APP_TIME_ZONE } from "@/utils/dates";
import { parseQuantityInput, resolveItemUnit } from "@/utils/liquidUnits";
import { useDietaryPreferences } from "@/hooks/useDietaryPreferences";
import { DietaryRestriction } from "@/types/profile";
import { evaluateFoodAlerts } from "@/utils/foodAlerts";
import {
  getAllUserFoodCorrections,
  normalizeFoodKey,
  recordUserFoodCorrection,
  UserFoodCorrection,
} from "@/services/userFoodCorrectionsService";

const mealTypes = [
  { value: "desayuno", label: "Desayuno", accessibilityLabel: "Cambiar comida a desayuno" },
  { value: "almuerzo", label: "Almuerzo", accessibilityLabel: "Cambiar comida a almuerzo" },
  { value: "cena", label: "Once / Cena", accessibilityLabel: "Cambiar comida a cena" },
  { value: "snack", label: "Colación", accessibilityLabel: "Cambiar comida a colación" },
] as const;

function collectMealDietaryWarnings(
  items: Parameters<typeof evaluateFoodAlerts>[0][],
  restrictions: DietaryRestriction[],
  customAllergies: string[]
): { food: string; labels: string[] }[] {
  if (!restrictions.length && !customAllergies.length) return [];
  const warnings: { food: string; labels: string[] }[] = [];
  for (const item of items) {
    const { alerts } = evaluateFoodAlerts(item, restrictions, customAllergies);
    if (alerts.length > 0) {
      warnings.push({
        food: item.food,
        labels: Array.from(new Set(alerts.map((a) => a.label))),
      });
    }
  }
  return warnings;
}

export default function MealReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ manual?: string }>();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { saveFavorite, isSavingFavorite } = useFavoriteMeals();
  const { restrictions, customAllergies } = useDietaryPreferences();


  const {
    items,
    mealType,
    localImageUri,
    imagePath,
    userNotes,
    loggedAt,
    clientRequestId,
    setMealType,
    updateItemGrams,
    adjustItemGramsDelta,
    updateItemUnit,
    applyDrinkVariant,
    updateItemVariant,
    removeItem,
    addItem,
    replaceItem,
    reconcileItemCalories,
    loadFavoriteCombo,
    addComboItems,
    getTotals,
    reset,
  } = useMealReviewStore();

  const [saving, setSaving] = useState(false);
  const [showPortionGuide, setShowPortionGuide] = useState(false);
  const [activeVariantIndex, setActiveVariantIndex] = useState<number | null>(null);
  const [showAddModal, setShowAddModal] = useState(params.manual === "1");
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [usdaTarget, setUsdaTarget] = useState<string | "new" | null>(null);
  const [showFavModal, setShowFavModal] = useState(false);
  const [favTitle, setFavTitle] = useState("");
  const [manualDraft, setManualDraft] = useState<ManualFoodDraft>(EMPTY_MANUAL_FOOD_DRAFT);
  const [inputValues, setInputValues] = useState<Record<number, string>>({});
  const [inputErrors, setInputErrors] = useState<Record<number, string>>({});
  const [userCorrections, setUserCorrections] = useState<Record<string, UserFoodCorrection>>({});
  const [editedItemIds, setEditedItemIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void getAllUserFoodCorrections(user?.id).then(setUserCorrections);
  }, [user?.id]);

  const markItemEdited = (index: number) => {
    const id = items[index]?.id || String(index);
    setEditedItemIds((prev) => ({ ...prev, [id]: true }));
  };

  const totals = getTotals();
  const clearQuantityInput = (index: number) => {
    setInputValues(previous => { const next = { ...previous }; delete next[index]; return next; });
    setInputErrors(previous => { const next = { ...previous }; delete next[index]; return next; });
  };

  const handleSaveFavorite = async () => {
    if (!favTitle.trim()) {
      showAlert("Título requerido", "Ingresa un nombre para tu comida frecuente (ej: Mi desayuno habitual)");
      return;
    }
    try {
      await saveFavorite({
        title: favTitle.trim(),
        mealType,
        items,
        totals,
      });
      setShowFavModal(false);
      showAlert("¡Guardada!", "Esta comida ahora está disponible en tus Comidas Frecuentes para registrarla con 1 toque.");
    } catch (err: any) {
      showAlert("Error", err?.message || "No se pudo guardar como favorita");
    }
  };

  const handleConfirmMeal = async () => {
    if (saving) return;
    if (!user) {
      showAlert("Error", "No se detectó sesión de usuario.");
      return;
    }

    if (items.length === 0) {
      showAlert("Aviso", "Debes tener al menos un alimento en la lista.");
      return;
    }
    if (items.some(item => item.grams <= 0) || Object.values(inputErrors).some(Boolean)) {
      showAlert("Revisa las porciones", "Cada alimento necesita una cantidad válida mayor que cero antes de guardar.");
      return;
    }

    setSaving(true);
    try {
      const result = await saveMealToDatabase({
        userId: user.id,
        mealType,
        imagePath,
        items,
        totals,
        notes: userNotes,
        loggedAt: loggedAt ? new Date(loggedAt) : undefined,
        clientRequestId,
      });

      // Invalidar queries de TanStack para refrescar Dashboard, Historial y Racha de inmediato
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dailyNutrition"] }),
        queryClient.invalidateQueries({ queryKey: ["weeklyStats"] }),
        queryClient.invalidateQueries({ queryKey: ["userStreak"] }),
      ]);

      // Guardar correcciones personales en el dispositivo para recordar porciones futuras (Ley 21.719)
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (editedItemIds[item.id || String(i)]) {
          void recordUserFoodCorrection(item, user.id);
        }
      }

      if ((result as any)?.offline) {
        showToast({
          type: "info",
          title: "Guardado sin conexión",
          message: "Se sincronizará automáticamente en segundo plano al volver internet.",
        });
      } else {
        showToast({
          type: "success",
          title: "¡Comida registrada!",
          message: `${Math.round(totals.calories)} kcal agregadas a tu día.`,
        });
      }
      const date = loggedAt ? getDateKey(new Date(loggedAt)) : getDateKey();
      reset();
      router.replace({ pathname: "/(tabs)", params: { date } });
    } catch (err: any) {
      showAlert("Error al guardar", err?.message || "Ocurrió un error al persistir la comida.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddNewItem = () => {
    if (!manualDraft.name.trim()) return;
    const parseRes = parseQuantityInput(manualDraft.grams, manualDraft.unit);
    if (!parseRes.ok || parseRes.value <= 0) {
      showAlert("Cantidad inválida", parseRes.ok ? "Ingresa una cantidad mayor que cero." : parseRes.error);
      return;
    }
    const calories = parseDecimal(manualDraft.calories);
    const protein = parseDecimal(manualDraft.protein);
    const carbs = parseDecimal(manualDraft.carbs);
    const fat = parseDecimal(manualDraft.fat);
    const validation = DetectedFoodItemSchema.safeParse({
      food: manualDraft.name.trim(),
      grams: parseRes.value,
      unit: parseRes.unit,
      calories,
      protein,
      carbs,
      fat,
    });
    if (!validation.success) {
      showAlert("Datos inválidos", "Ingresa cantidades y nutrientes válidos, sin números negativos.");
      return;
    }

    addItem({
      food: manualDraft.name.trim(),
      grams: parseRes.value,
      unit: parseRes.unit,
      calories,
      protein,
      carbs,
      fat,
      confidence: 1.0,
    });

    setManualDraft(EMPTY_MANUAL_FOOD_DRAFT);
    setShowAddModal(false);
  };

  const mealDietaryWarnings = collectMealDietaryWarnings(items, restrictions, customAllergies);

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) }]} keyboardShouldPersistTaps="handled">
        <PageBackHeader title="Revisa tu comida" backLabel="Volver a registrar" disabled={saving} onBack={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/record")} />
        {/* Banner de foto y resumen */}
        <View style={styles.topSummaryCard}>
          {localImageUri && (
            <Image source={{ uri: localImageUri }} style={styles.mealThumbnail} />
          )}
          <View style={styles.summaryInfo}>
            <Text style={styles.mealDate}>
              {(loggedAt ? new Date(loggedAt) : new Date()).toLocaleDateString("es-CL", { timeZone: APP_TIME_ZONE, day: "numeric", month: "long" })}
            </Text>
            <Text style={styles.totalCalsText}>{Math.round(totals.calories).toLocaleString("es-CL")} kcal</Text>
            <Text style={styles.macrosSummaryText}>
              {Math.round(totals.protein)} g proteína · {Math.round(totals.carbs)} g carbos · {Math.round(totals.fat)} g grasas
            </Text>
          </View>
        </View>

        <ChoiceBar options={mealTypes} value={mealType} onChange={setMealType} label="Momento de la comida" style={styles.typeChoice} />
        <Text accessibilityRole="header" style={styles.listHeaderTitle}>
          {items.length ? `Porciones · ${items.length} ${items.length === 1 ? "alimento" : "alimentos"}` : "Añadir alimentos"}
        </Text>

        {/* Estado vacío cuando no hay alimentos detectados */}
        {items.length === 0 && !showAddModal && (
          <View style={styles.emptyContainer}>
            <Utensils size={25} color={colors.primary} />
            <Text style={styles.emptyTitle}>Agrega el primer alimento</Text>
            <Text style={styles.emptyDescription}>
              Busca un alimento o copia los nutrientes de su etiqueta. Aquí podrás ajustar cada porción antes de guardar.
            </Text>
            <View style={styles.emptyButtonsContainer}>
              <TouchableOpacity
                style={styles.emptySecondaryBtn}
                onPress={() => router.push("/meal/camera")}
              >
                <Camera size={18} color={colors.primaryDark} />
                <Text style={styles.emptySecondaryBtnText}>Registrar con foto</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Lista de alimentos interactiva */}
        {items.map((item, index) => (
          <MealReviewItemCard
            key={item.id || index}
            item={item}
            index={index}
            restrictions={restrictions}
            customAllergies={customAllergies}
            inputValue={inputValues[index]}
            inputError={inputErrors[index]}
            rememberedGrams={userCorrections[normalizeFoodKey(item.food)]?.preferredGrams}
            onRemove={(idx) => {
              removeItem(idx);
              setInputValues({});
              setInputErrors({});
              setActiveVariantIndex(null);
            }}
            onOpenUsda={(id) => setUsdaTarget(id)}
            onOpenVariants={(idx) => setActiveVariantIndex(idx)}
            onApplyDrinkVariant={(idx, target) => {
              applyDrinkVariant(idx, target);
              markItemEdited(idx);
            }}
            onUpdateUnit={(idx, unit) => {
              updateItemUnit(idx, unit);
              markItemEdited(idx);
              clearQuantityInput(idx);
            }}
            onAdjustDelta={(idx, delta) => {
              adjustItemGramsDelta(idx, delta);
              markItemEdited(idx);
              clearQuantityInput(idx);
            }}
            onChangeQuantity={(idx, val, parsedValue, newUnit, errorMsg) => {
              setInputValues((prev) => ({ ...prev, [idx]: val }));
              if (errorMsg) {
                setInputErrors((prev) => ({ ...prev, [idx]: errorMsg }));
              } else {
                updateItemGrams(idx, parsedValue);
                markItemEdited(idx);
                const currentUnit = resolveItemUnit(item);
                if (newUnit !== currentUnit) {
                  updateItemUnit(idx, newUnit);
                }
                setInputErrors((prev) => ({ ...prev, [idx]: "" }));
              }
            }}
            onBlurQuantity={(idx) => {
              if (!inputErrors[idx]) clearQuantityInput(idx);
            }}
            onSelectPortion={(idx, portion) => {
              updateItemGrams(idx, portion);
              markItemEdited(idx);
              clearQuantityInput(idx);
            }}
            onReconcileCalories={(idx) => {
              reconcileItemCalories(idx);
              markItemEdited(idx);
            }}
          />
        ))}
        <View style={styles.addActions}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Añadir otro alimento desde USDA" onPress={() => setUsdaTarget("new")} style={styles.addSearchBtn}><Text style={styles.addSearchText}>+ Buscar alimento</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Añadir combo frecuente" onPress={() => setShowFavoritesModal(true)} style={styles.addComboBtn}><Text style={styles.addComboBtnText}>Combo frecuente</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Añadir alimento manualmente" onPress={() => setShowAddModal(true)} style={styles.addManualBtn}><Text style={styles.addFoodLink}>Ingreso manual</Text></TouchableOpacity>
        </View>
        {showAddModal && (
          <ManualAddFoodForm
            draft={manualDraft}
            onChangeDraft={(patch) => setManualDraft((prev) => ({ ...prev, ...patch }))}
            onCancel={() => setShowAddModal(false)}
            onSubmit={handleAddNewItem}
          />
        )}

        {items.length > 0 && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showPortionGuide }}
              aria-expanded={showPortionGuide}
              onPress={() => setShowPortionGuide((visible) => !visible)}
              style={styles.guideButton}
            >
              <Text style={styles.addFoodLink}>Guía de porciones</Text>
              {showPortionGuide ? <ChevronUp size={17} color={colors.primary} /> : <ChevronDown size={17} color={colors.primary} />}
            </Pressable>
            {showPortionGuide && <ReviewPortionGuide />}
          </>
        )}
      </ScrollView>

      {/* Modal de variantes */}
      {usdaTarget !== null && (() => {
        const target = items.find(item => item.id === usdaTarget);
        return <UsdaSearchModal key={usdaTarget} initialQuery={target?.food} initialAmount={target?.grams} initialUnit={target?.unit}
          onClose={() => setUsdaTarget(null)} onSelect={selected => {
            if (usdaTarget === "new") addItem(selected);
            else {
              const index = useMealReviewStore.getState().items.findIndex(item => item.id === usdaTarget);
              if (index >= 0) { replaceItem(index, selected); setInputValues(prev => ({ ...prev, [index]: String(selected.grams) })); setInputErrors(prev => ({ ...prev, [index]: "" })); }
            }
          }} />;
      })()}
      {activeVariantIndex !== null && items[activeVariantIndex] && (
        <VariantModal
          visible={activeVariantIndex !== null}
          foodName={items[activeVariantIndex].food}
          onClose={() => setActiveVariantIndex(null)}
          onSelectVariant={(variant) => {
            updateItemVariant(activeVariantIndex, variant);
            if (variant.grams) {
              setInputValues((prev) => ({
                ...prev,
                [activeVariantIndex]: String(Math.round(variant.grams!)),
              }));
              setInputErrors((prev) => ({ ...prev, [activeVariantIndex]: "" }));
            }
            setActiveVariantIndex(null);
          }}
        />
      )}

      {/* Modal de Combos y Comidas Frecuentes */}
      <FavoritesModal
        visible={showFavoritesModal}
        onClose={() => setShowFavoritesModal(false)}
        mealType={mealType}
        onSelectCombo={(fav) => {
          if (items.length === 0) {
            loadFavoriteCombo(fav, mealType);
          } else {
            addComboItems(fav);
          }
          setShowFavoritesModal(false);
        }}
      />

      {/* Modal para guardar como comida favorita */}
      <Modal visible={showFavModal} transparent animationType="fade" onRequestClose={() => setShowFavModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.favDialog}>
            <Text style={styles.favDialogTitle}>⭐ Guardar como Comida Frecuente</Text>
            <Text style={styles.favDialogSubtitle}>
              Así podrás registrar esta misma combinación con 1 toque en el futuro sin esperar a la IA.
            </Text>
            <TextInput
              style={styles.favInput}
              placeholder="Ej: Mi desayuno habitual"
              placeholderTextColor={colors.textMuted}
              value={favTitle}
              onChangeText={setFavTitle}
              autoFocus
            />
            <View style={styles.favActions}>
              <TouchableOpacity
                style={styles.favCancelBtn}
                onPress={() => setShowFavModal(false)}
              >
                <Text style={styles.favCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.favConfirmBtn, isSavingFavorite && styles.confirmBtnDisabled]}
                onPress={handleSaveFavorite}
                disabled={isSavingFavorite}
              >
                <Text style={styles.favConfirmText}>Guardar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Barra de acción inferior con botones de guardado */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(12, insets.bottom) }]}>
        <View style={styles.bottomActions}>
          {items.length > 0 && mealDietaryWarnings.length > 0 && (
            <View accessibilityRole="alert" style={styles.dietaryWarningBanner}>
              <Text style={styles.dietaryWarningText} numberOfLines={2}>
                ⚠️ Precaución alimentaria:{" "}
                {mealDietaryWarnings
                  .slice(0, 3)
                  .map((w) => `${w.food} (${w.labels.join(", ")})`)
                  .join(" · ")}
                {mealDietaryWarnings.length > 3 ? ` +${mealDietaryWarnings.length - 3} más` : ""}
              </Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.favStarBtn}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving || !items.length }}
            disabled={saving || !items.length}
            onPress={() => setShowFavModal(true)}
          >
            <Star size={15} color={colors.primaryDark} />
            <Text style={styles.favStarBtnText}>Guardar como frecuente</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Guardar comida"
            accessibilityState={{ disabled: saving || !items.length, busy: saving }}
            style={[styles.confirmBtn, (saving || !items.length) && styles.confirmBtnDisabled]}
            onPress={handleConfirmMeal}
            disabled={saving || !items.length}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.confirmBtnText}>
                Guardar comida · {Math.round(totals.calories)} kcal
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: { flex: 1 },
  scrollContent: {
    ...layout.narrowPage,
    paddingBottom: 24,
  },
  addActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 },
  addSearchBtn: { minHeight: 44, paddingHorizontal: 14, justifyContent: "center", borderRadius: 12, backgroundColor: colors.primaryLight },
  addSearchText: { color: colors.primaryDark, fontSize: 13, fontWeight: "700" },
  addComboBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.proteinLight,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  addComboBtnText: {
    color: colors.protein,
    fontSize: 13,
    fontWeight: "700",
  },
  addManualBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  topSummaryCard: {
    flexDirection: "row",
    backgroundColor: colors.forest,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    alignItems: "center",
  },
  mealThumbnail: {
    width: 72,
    height: 72,
    borderRadius: 14,
    marginRight: 14,
  },
  summaryInfo: {
    flex: 1,
  },
  mealDate: { color: "#D5ECE2", fontSize: 12, fontWeight: "600", marginBottom: 3 },
  totalCalsText: { color: "#FFFFFF", fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  macrosSummaryText: { fontSize: 12, color: "#D5ECE2", marginTop: 3, lineHeight: 17 },
  typeChoice: { marginBottom: 16 },
  listHeaderTitle: { fontSize: 17, fontWeight: "800", color: colors.text, marginBottom: 10 },
  guideButton: { minHeight: 44, gap: 6, flexDirection: "row", alignItems: "center" },
  addFoodLink: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },
  dietaryWarningBanner: {
    backgroundColor: colors.warningLight,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  dietaryWarningText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.warning,
    lineHeight: 16,
  },
  bottomBar: {
    backgroundColor: colors.card,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  bottomActions: { ...layout.narrowPage, paddingVertical: 0, paddingBottom: 0 },
  confirmBtn: {
    minHeight: 52,
    justifyContent: "center",
    backgroundColor: colors.forest,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  confirmBtnDisabled: {
    opacity: 0.7,
  },
  confirmBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  favStarBtn: {
    minHeight: 44,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  favStarBtnText: { color: colors.primaryDark, fontWeight: "700", fontSize: 13 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  favDialog: {
    width: "100%",
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
  },
  favDialogTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 6,
  },
  favDialogSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  favInput: {
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    marginBottom: 16,
  },
  favActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 12,
  },
  favCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  favCancelText: {
    color: colors.textSecondary,
    fontWeight: "600",
    fontSize: 14,
  },
  favConfirmBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  favConfirmText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  emptyContainer: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    borderStyle: "dashed",
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 6,
    textAlign: "center",
  },
  emptyDescription: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
    maxWidth: 320,
  },
  emptyButtonsContainer: {
    width: "100%",
    gap: 10,
  },
  emptySecondaryBtn: {
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primaryLight,
    borderWidth: 1.5,
    borderColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    width: "100%",
  },
  emptySecondaryBtnText: {
    color: colors.primaryDark,
    fontWeight: "700",
    fontSize: 15,
  },
});
