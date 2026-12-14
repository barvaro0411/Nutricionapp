import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react-native";
import { colors, shadows } from "@/constants/colors";
import { useFavoriteMeals } from "@/hooks/useFavoriteMeals";
import { BarcodeProduct, searchProductsByName } from "@/services/barcodeService";
import { deleteSavedMeal, updateSavedMeal } from "@/services/mealService";
import { useAuthStore } from "@/stores/useAuthStore";
import { MealType, MealWithItems } from "@/types/meal";
import { showAlert, showToast } from "@/utils/alerts";
import {
  APP_TIME_ZONE,
  dateForMealRoute,
  getDateKey,
  loggedAtForDate,
} from "@/utils/dates";
import { formatQuantityDisplay, resolveItemUnit } from "@/utils/liquidUnits";
import {
  computeMealItemsTotals,
  EditableMealItem,
  editQuantityText,
  MAX_PORTION,
  parseEditQuantity,
  scaleMealItemGrams,
} from "@/utils/mealEditUtils";

interface SavedMealDetailModalProps {
  meal: MealWithItems | null;
  visible: boolean;
  onClose: () => void;
  onChanged: (dateKey?: string) => Promise<void> | void;
}

const MEAL_MOMENTS: { id: MealType; label: string }[] = [
  { id: "desayuno", label: "Desayuno" },
  { id: "almuerzo", label: "Almuerzo" },
  { id: "cena", label: "Once / Cena" },
  { id: "snack", label: "Colación" },
];

export function SavedMealDetailModal({
  meal,
  visible,
  onClose,
  onChanged,
}: SavedMealDetailModalProps) {
  const user = useAuthStore((s) => s.user);
  const { saveFavorite, isSavingFavorite } = useFavoriteMeals();

  const [mealType, setMealType] = useState<MealType>("almuerzo");
  const [targetDateKey, setTargetDateKey] = useState<string>(getDateKey());
  const [baseItems, setBaseItems] = useState<EditableMealItem[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [draftGrams, setDraftGrams] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<"save" | "delete" | null>(null);
  const [savedFav, setSavedFav] = useState(false);
  const [showAddSearch, setShowAddSearch] = useState(false);
  const [addQuery, setAddQuery] = useState("");
  const [addResults, setAddResults] = useState<BarcodeProduct[]>([]);
  const [searchingAdd, setSearchingAdd] = useState(false);

  useEffect(() => {
    if (!meal) return;
    setMealType(meal.meal_type);
    setTargetDateKey(getDateKey(new Date(meal.logged_at)));
    const editable: EditableMealItem[] = meal.items.map((it) => ({
      id: it.id,
      food_name: it.food_name,
      grams: Number(it.grams) || 100,
      unit: it.unit ?? resolveItemUnit(it),
      calories: Number(it.calories) || 0,
      protein: Number(it.protein) || 0,
      carbs: Number(it.carbs) || 0,
      fat: Number(it.fat) || 0,
      confidence: it.confidence ?? null,
      ai_detected: Boolean(it.ai_detected),
      nutrition_reference: it.nutrition_reference,
    }));
    setBaseItems(editable);
    setRemovedIds([]);
    setDraftGrams(
      Object.fromEntries(editable.map((it) => [it.id, editQuantityText(it.grams)]))
    );
    setSavedFav(false);
    setBusyAction(null);
    setShowAddSearch(false);
    setAddQuery("");
    setAddResults([]);
  }, [meal]);

  // Recalcular siempre desde los valores guardados para no acumular redondeos al escribir.
  const { items, invalidIds } = useMemo(() => {
    const invalidIds = new Set<string>();
    const items = baseItems.map((item) => {
      const amount = parseEditQuantity(draftGrams[item.id] ?? "");
      if (amount === null) {
        invalidIds.add(item.id);
        return item;
      }
      return amount === item.grams ? item : scaleMealItemGrams(item, amount);
    });
    return { items, invalidIds };
  }, [baseItems, draftGrams]);
  const totals = useMemo(() => computeMealItemsTotals(items), [items]);
  const invalid = invalidIds.size > 0 || !items.length;
  const atToday = targetDateKey >= getDateKey();

  const handleTextGramsChange = (itemId: string, raw: string) => {
    setDraftGrams((prev) => ({ ...prev, [itemId]: raw }));
  };

  const applyGramsChange = (itemId: string, nextValue: number) => {
    handleTextGramsChange(itemId, editQuantityText(Math.min(MAX_PORTION, Math.max(0.1, nextValue))));
  };

  const handleRemoveItem = (itemId: string) => {
    if (items.length <= 1) {
      showAlert(
        "Último alimento",
        "Para quitar el único alimento, usa el botón Eliminar comida completa abajo."
      );
      return;
    }
    const targetItem = items.find((it) => it.id === itemId);
    setBaseItems((prev) => prev.filter((it) => it.id !== itemId));
    if (!targetItem?.isNew) {
      setRemovedIds((prev) => [...prev, itemId]);
    }
  };

  useEffect(() => {
    const query = addQuery.trim();
    setAddResults([]);
    setSearchingAdd(false);
    if (!showAddSearch || query.length < 2) return;
    let active = true;
    setSearchingAdd(true);
    const timer = setTimeout(() => {
      void searchProductsByName(query, 8)
        .then((results) => { if (active) setAddResults(results); })
        .catch(() => { if (active) showAlert("Búsqueda", "No se pudo buscar. Inténtalo de nuevo."); })
        .finally(() => { if (active) setSearchingAdd(false); });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [addQuery, showAddSearch]);

  const handleAppendFoodItem = (prod: BarcodeProduct) => {
    const unit = prod.unit === "ml" ? "ml" : "g";
    const grams = prod.servingSizeG > 0 ? prod.servingSizeG : unit === "ml" ? 200 : 100;
    const factor = grams / 100;
    const newId = `new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newItem: EditableMealItem = {
      id: newId,
      food_name: prod.productName,
      grams,
      unit,
      calories: Math.round(prod.caloriesPer100g * factor * 10) / 10,
      protein: Math.round(prod.proteinPer100g * factor * 10) / 10,
      carbs: Math.round(prod.carbsPer100g * factor * 10) / 10,
      fat: Math.round(prod.fatPer100g * factor * 10) / 10,
      isNew: true,
    };
    setBaseItems((prev) => [...prev, newItem]);
    setDraftGrams((prev) => ({ ...prev, [newId]: editQuantityText(grams) }));
    setAddQuery("");
    setAddResults([]);
    setShowAddSearch(false);
  };

  const shiftDateByDays = (delta: number) => {
    const base = dateForMealRoute(targetDateKey);
    base.setUTCDate(base.getUTCDate() + delta);
    if (getDateKey(base) <= getDateKey()) setTargetDateKey(getDateKey(base));
  };

  const formattedDate = useMemo(() => {
    const d = dateForMealRoute(targetDateKey);
    if (targetDateKey === getDateKey()) return "Hoy";
    return d.toLocaleDateString("es-CL", {
      timeZone: APP_TIME_ZONE,
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }, [targetDateKey]);

  const handleSaveChanges = async () => {
    if (!meal || !user || busyAction || invalid || targetDateKey > getDateKey()) return;
    setBusyAction("save");
    try {
      const originalDateKey = getDateKey(new Date(meal.logged_at));
      const loggedAtIso =
        targetDateKey === originalDateKey
          ? meal.logged_at
          : loggedAtForDate(dateForMealRoute(targetDateKey));

      await updateSavedMeal({
        userId: user.id,
        mealId: meal.id,
        mealType,
        loggedAtIso,
        items,
        removedItemIds: removedIds,
        expectedUpdatedAt: meal.updated_at ?? null,
      });

      await onChanged(targetDateKey);
      showToast({
        type: "success",
        title: "Comida actualizada",
        message: `${Math.round(totals.calories)} kcal · cambios guardados en tu diario.`,
      });
      onClose();
    } catch (err: any) {
      showAlert(
        "No se pudo guardar",
        err?.message || "Revisa las cantidades e intenta nuevamente."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteMeal = () => {
    if (!meal || !user || busyAction) return;
    showAlert(
      "Eliminar comida",
      "¿Seguro que quieres borrar este registro de tu diario? Esta acción no se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            setBusyAction("delete");
            try {
              await deleteSavedMeal({
                userId: user.id,
                mealId: meal.id,
                imagePath: meal.image_path,
                expectedUpdatedAt: meal.updated_at ?? null,
              });
              await onChanged();
              showToast({
                type: "info",
                title: "Comida eliminada",
                message: "Se actualizó tu resumen del día.",
              });
              onClose();
            } catch (err: any) {
              showAlert(
                "Error al eliminar",
                err?.message || "No se pudo borrar el registro."
              );
            } finally {
              setBusyAction(null);
            }
          },
        },
      ]
    );
  };

  const handleSaveAsFavorite = async () => {
    if (invalid || isSavingFavorite || savedFav) return;
    const title = items
      .slice(0, 2)
      .map((i) => i.food_name)
      .join(" + ")
      .slice(0, 60);
    try {
      await saveFavorite({
        title: title || "Comida guardada",
        mealType,
        items: items.map((i) => ({
          food: i.food_name,
          grams: i.grams,
          unit: i.unit,
          calories: i.calories,
          protein: i.protein,
          carbs: i.carbs,
          fat: i.fat,
          confidence: 1,
          nutrition_reference: i.nutrition_reference,
        })),
        totals,
      });
      setSavedFav(true);
      showToast({
        type: "success",
        title: "Guardada en Favoritos",
        message: "La encontrarás en Comidas Frecuentes para registrarla en 1 toque.",
      });
    } catch (err: any) {
      showAlert(
        "Favoritos",
        err?.message || "No se pudo guardar en tus comidas frecuentes."
      );
    }
  };

  if (!meal) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.overline}>EDITAR REGISTRO</Text>
              <Text style={styles.title}>Ajusta tu comida</Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar editor de comida"
            >
              <X size={18} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="handled"
          >
            {/* Resumen en vivo */}
            <View style={styles.totalsRow}>
              <View style={styles.totalCell}>
                <Text style={[styles.totalNum, { color: colors.primaryDark }]}>
                  {invalid ? "—" : Math.round(totals.calories)}
                </Text>
                <Text style={styles.totalLbl}>kcal</Text>
              </View>
              <View style={styles.totalCell}>
                <Text style={[styles.totalNum, { color: colors.protein }]}>
                  {invalid ? "—" : Math.round(totals.protein) + " g"}
                </Text>
                <Text style={styles.totalLbl}>Prot</Text>
              </View>
              <View style={styles.totalCell}>
                <Text style={[styles.totalNum, { color: colors.carbs }]}>
                  {invalid ? "—" : Math.round(totals.carbs) + " g"}
                </Text>
                <Text style={styles.totalLbl}>Carbos</Text>
              </View>
              <View style={styles.totalCell}>
                <Text style={[styles.totalNum, { color: colors.fat }]}>
                  {invalid ? "—" : Math.round(totals.fat) + " g"}
                </Text>
                <Text style={styles.totalLbl}>Grasas</Text>
              </View>
            </View>

            {/* Momento del día */}
            <Text style={styles.sectionLabel}>Momento del día</Text>
            <View style={styles.momentsRow}>
              {MEAL_MOMENTS.map((m) => {
                const active = m.id === mealType;
                return (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.momentChip, active && styles.momentChipActive]}
                    onPress={() => setMealType(m.id)}
                  >
                    <Text
                      style={[
                        styles.momentChipText,
                        active && styles.momentChipTextActive,
                      ]}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Mover fecha */}
            <Text style={styles.sectionLabel}>Día del registro</Text>
            <View style={styles.dateBar}>
              <TouchableOpacity
                style={styles.dateStepBtn}
                onPress={() => shiftDateByDays(-1)}
                accessibilityRole="button"
                accessibilityLabel="Mover un día atrás"
              >
                <ChevronLeft size={16} color={colors.text} />
              </TouchableOpacity>
              <View style={styles.dateCenter}>
                <CalendarDays size={15} color={colors.primary} />
                <Text style={styles.dateLabel}>{formattedDate}</Text>
              </View>
              <TouchableOpacity
                style={[styles.dateStepBtn, atToday && styles.disabled]}
                disabled={atToday}
                accessibilityRole="button"
                onPress={() => shiftDateByDays(1)}
                accessibilityLabel="Mover un día adelante"
              >
                <ChevronRight size={16} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Alimentos editables */}
            <Text style={styles.sectionLabel}>Alimentos ({items.length})</Text>
            <View style={styles.itemsList}>
              {items.map((item) => {
                const badQuantity = invalidIds.has(item.id);
                const step = item.unit === "ml" ? 50 : 25;
                return (
                  <View key={item.id} style={styles.itemCard}>
                    <View style={styles.itemTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{item.food_name}</Text>
                        {!badQuantity && <Text style={styles.itemMacros}>
                          {Math.round(item.calories)} kcal · {Math.round(item.protein)}g P ·{" "}
                          {Math.round(item.carbs)}g C · {Math.round(item.fat)}g G
                        </Text>}
                      </View>
                      {items.length > 1 && (
                        <TouchableOpacity
                          accessibilityRole="button"
                          style={styles.removeItemBtn}
                          onPress={() => handleRemoveItem(item.id)}
                          accessibilityLabel={`Quitar ${item.food_name}`}
                        >
                          <Trash2 size={15} color={colors.danger} />
                        </TouchableOpacity>
                      )}
                    </View>

                    <View style={styles.stepperRow}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() =>
                          applyGramsChange(item.id, item.grams - step)
                        }
                        accessibilityLabel={`Restar ${step} ${item.unit}`}
                      >
                        <Minus size={14} color={colors.text} />
                        <Text style={styles.stepBtnTxt}>{step}</Text>
                      </TouchableOpacity>

                      <View style={[styles.gramsInputWrap, badQuantity && { borderColor: colors.danger }]}>
                        <TextInput
                          style={styles.gramsInput}
                          value={draftGrams[item.id] ?? ""}
                          accessibilityLabel={"Cantidad guardada de " + item.food_name}
                          onChangeText={(v) => handleTextGramsChange(item.id, v)}
                          keyboardType="decimal-pad"
                          inputMode="decimal"
                        />
                        <Text style={styles.gramsUnit}>{item.unit}</Text>
                      </View>

                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => applyGramsChange(item.id, item.grams + step)}
                        accessibilityLabel={`Sumar ${step} ${item.unit}`}
                      >
                        <Plus size={14} color={colors.text} />
                        <Text style={styles.stepBtnTxt}>{step}</Text>
                      </TouchableOpacity>

                    </View>
                    {badQuantity ? (
                      <Text accessibilityRole="alert" style={styles.warning}>
                        Ingresa de 0,1 a 20.000 {item.unit} con hasta un decimal.
                      </Text>
                    ) : item.grams >= 1000 && (
                      <Text style={styles.displayBadge}>{formatQuantityDisplay(item.grams, item.unit)}</Text>
                    )}
                  </View>
                );
              })}
            </View>

            {/* + Agregar otro alimento al mismo registro */}
            {!showAddSearch ? (
              <TouchableOpacity
                style={styles.addMoreBtn}
                onPress={() => setShowAddSearch(true)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Agregar otro alimento a esta comida"
              >
                <Plus size={16} color={colors.primaryDark} />
                <Text style={styles.addMoreBtnText}>
                  Agregar alimento
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.addSearchBox}>
                <View style={styles.addSearchInputRow}>
                  <Search size={15} color={colors.primary} />
                  <TextInput
                    style={styles.addSearchInput}
                    value={addQuery}
                    onChangeText={setAddQuery}
                    accessibilityLabel="Buscar alimento para agregar"
                    placeholder="Ej. palta, huevo o pan"
                    placeholderTextColor={colors.textMuted}
                    autoFocus
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar búsqueda"
                    onPress={() => {
                      setShowAddSearch(false);
                      setAddQuery("");
                      setAddResults([]);
                    }}
                  >
                    <X size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

                {searchingAdd && (
                  <ActivityIndicator
                    size="small"
                    color={colors.primary}
                    style={{ marginVertical: 8 }}
                  />
                )}

                {!searchingAdd && addQuery.trim().length >= 2 && !addResults.length && (
                  <Text style={styles.addResultMeta}>Sin coincidencias. Prueba con otro nombre.</Text>
                )}
                {addResults.map((prod) => (
                  <TouchableOpacity
                    key={`${prod.barcode}-${prod.productName}`}
                    style={styles.addResultRow}
                    onPress={() => handleAppendFoodItem(prod)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addResultName}>{prod.productName}</Text>
                      <Text style={styles.addResultMeta}>
                        {Math.round(prod.caloriesPer100g)} kcal · {prod.proteinPer100g}g P / 100
                        {prod.unit || "g"}
                      </Text>
                    </View>
                    <Text style={styles.addResultPill}>+ Sumar</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Acción secundaria: Guardar en Favoritos */}
            <TouchableOpacity
              style={[styles.favBtn, savedFav && styles.favBtnDone, invalid && styles.disabled]}
              onPress={() => void handleSaveAsFavorite()}
              disabled={invalid || isSavingFavorite || savedFav}
            >
              {savedFav ? (
                <Check size={16} color={colors.primaryDark} />
              ) : (
                <Star size={16} color={colors.carbs} />
              )}
              <Text style={styles.favBtnText}>
                {savedFav
                  ? "Guardada en tus Comidas Frecuentes"
                  : isSavingFavorite
                    ? "Guardando favorita..."
                    : "Guardar combinación en Favoritos"}
              </Text>
            </TouchableOpacity>
          </ScrollView>

          {/* Footer de acciones */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={handleDeleteMeal}
              disabled={!!busyAction}
              accessibilityRole="button"
              accessibilityLabel="Eliminar comida completa"
            >
              <Trash2 size={17} color={colors.danger} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveBtn, (invalid || busyAction) && styles.disabled]}
              onPress={() => void handleSaveChanges()}
              disabled={invalid || !!busyAction}
              accessibilityRole="button"
              accessibilityLabel="Guardar cambios"
            >
              {busyAction === "save" ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={17} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>Guardar cambios</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(6, 15, 11, 0.62)",
    justifyContent: "flex-end",
  },
  warning: { color: colors.danger, fontSize: 13, paddingVertical: 6 },
  disabled: { opacity: 0.45 },
  sheet: {
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
    backgroundColor: colors.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    maxHeight: "90%",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 20,
    ...shadows.card,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  overline: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.9,
    color: colors.primaryDark,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.text,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBody: {
    paddingBottom: 14,
  },
  totalsRow: {
    flexDirection: "row",
    backgroundColor: colors.surfaceMuted,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingVertical: 12,
    marginBottom: 16,
  },
  totalCell: {
    flex: 1,
    alignItems: "center",
  },
  totalNum: {
    fontSize: 16,
    fontWeight: "800",
  },
  totalLbl: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textSecondary,
    marginBottom: 8,
  },
  momentsRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 14,
  },
  momentChip: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
  },
  momentChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  momentChipText: {
    textAlign: "center",
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  momentChipTextActive: {
    color: colors.primaryDark,
    fontWeight: "800",
  },
  dateBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceMuted,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 6,
    marginBottom: 16,
  },
  dateStepBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  dateCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dateLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    textTransform: "capitalize",
  },
  itemsList: {
    gap: 10,
    marginBottom: 14,
  },
  itemCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 12,
    gap: 10,
  },
  itemTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  itemName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  itemMacros: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  removeItemBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.dangerLight,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepBtn: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  stepBtnTxt: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
  },
  gramsInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 42,
    flex: 1,
    minWidth: 74,
  },
  gramsInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    textAlign: "right",
  },
  gramsUnit: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
    marginLeft: 3,
  },
  displayBadge: {
    marginLeft: "auto",
    fontSize: 11,
    fontWeight: "600",
    color: colors.textMuted,
  },
  favBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.carbsLight,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  favBtnDone: {
    backgroundColor: colors.primaryLight,
  },
  favBtnText: {
    textAlign: "center",
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  addMoreBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 11,
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: colors.primaryGhost,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary,
  },
  addMoreBtnText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  addSearchBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  addSearchInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 10,
    minHeight: 42,
  },
  addSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: colors.text,
  },
  addResultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  addResultName: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  addResultMeta: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  addResultPill: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.primaryDark,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  deleteBtn: {
    width: 50,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
