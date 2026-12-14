import { showAlert } from "@/utils/alerts";
import React, { useState, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from "react-native";
import { useRouter } from "expo-router";
import { useFavoriteMeals, FavoriteMealWithItems } from "@/hooks/useFavoriteMeals";
import { Search, X, Star, History } from "lucide-react-native";
import { RecentMealsList } from "./RecentMealsList";
import { normalizeMealSearch } from "@/utils/recentMeals";
import { formatQuantityDisplay } from "@/utils/liquidUnits";
import { FavoriteComboInput, useMealReviewStore } from "@/stores/useMealReviewStore";
import { colors } from "@/constants/colors";
import { MealType } from "@/types/meal";

interface FavoritesModalProps {
  visible: boolean;
  onClose: () => void;
  mealType?: MealType;
  onSelectCombo?: (fav: FavoriteComboInput) => void;
}

type FilterType = "all" | "combos" | "singles";

export function FavoritesModal({
  visible,
  onClose,
  mealType,
  onSelectCombo,
}: FavoritesModalProps) {
  const router = useRouter();
  const {
    favorites,
    error,
    refetchFavorites,
    isLoading,
    logFavoriteMeal,
    isLoggingFavorite,
    deleteFavorite,
  } = useFavoriteMeals();
  const { loadFavoriteCombo } = useMealReviewStore();

  const [recent, setRecent] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");

  const combosCount = useMemo(
    () => favorites.filter((f) => f.items.length > 1).length,
    [favorites]
  );
  const singlesCount = useMemo(
    () => favorites.filter((f) => f.items.length === 1).length,
    [favorites]
  );

  const filteredFavorites = useMemo(() => {
    return favorites.filter((fav) => {
      // Filtro de tipo
      if (activeFilter === "combos" && fav.items.length <= 1) return false;
      if (activeFilter === "singles" && fav.items.length > 1) return false;

      // Filtro de texto
      if (!searchQuery.trim()) return true;
      const q = normalizeMealSearch(searchQuery);
      const inTitle = normalizeMealSearch(fav.title).includes(q);
      const inItems = fav.items.some((i) =>
        normalizeMealSearch(i.food_name).includes(q)
      );
      return inTitle || inItems;
    });
  }, [favorites, activeFilter, searchQuery]);

  // Registro directo en 1 toque
  const handleSelectFavorite = async (fav: FavoriteMealWithItems) => {
    try {
      await logFavoriteMeal({ ...fav, targetMealType: mealType });
      showAlert("¡Listo!", `Se registró "${fav.title}" en tus comidas del día.`);
      onClose();
    } catch (err: any) {
      showAlert("Error", err?.message || "No se pudo registrar la comida favorita");
    }
  };

  // Cargar combo en el review store para editarlo antes de guardar
  const handleLoadAndEdit = (fav: FavoriteComboInput) => {
    if (onSelectCombo) {
      onSelectCombo(fav);
      onClose();
      return;
    }
    loadFavoriteCombo(fav, mealType);
    onClose();
    router.push("/meal/review");
  };

  // Confirmar eliminación
  const handleDelete = (fav: FavoriteMealWithItems) => {
    showAlert(
      "Eliminar de favoritas",
      `¿Deseas quitar "${fav.title}" de tus comidas frecuentes?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteFavorite(fav.id);
            } catch (err: any) {
              showAlert("Error", err?.message || "No se pudo eliminar.");
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Comidas frecuentes</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Cerrar comidas frecuentes"
                onPress={onClose}
                style={styles.closeBtn}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.subtitle}>
              {onSelectCombo ? "Elige una comida para añadirla al registro." : recent
                ? "Elige entre tus últimas 30 comidas y ajusta las porciones antes de guardar."
                : "Guarda en un toque o revisa las porciones primero."}
            </Text>
          </View>

          <View style={styles.tabs}>
            {[false, true].map((isRecent) => {
              const Icon = isRecent ? History : Star;
              const active = isRecent === recent;
              return (
                <TouchableOpacity
                  key={String(isRecent)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.tab, active && styles.activeTab]}
                  onPress={() => {
                    setRecent(isRecent);
                    setSearchQuery("");
                  }}
                >
                  <Icon size={16} color={active ? colors.primaryDark : colors.textSecondary} />
                  <Text style={[styles.tabText, active && styles.filterPillTextActive]}>
                    {isRecent ? "Recientes" : "Favoritas"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {(recent || favorites.length > 0) && (
            <View style={styles.searchContainer}>
              <Search size={17} color={colors.textSecondary} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar por alimento"
                accessibilityLabel="Buscar por alimento"
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                clearButtonMode="while-editing"
              />
            </View>
          )}

          {!recent && favorites.length > 0 && (
            <View style={styles.filterPillsRow}>
              <TouchableOpacity
                style={[
                  styles.filterPill,
                  activeFilter === "all" && styles.filterPillActive,
                ]}
                onPress={() => setActiveFilter("all")}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    activeFilter === "all" && styles.filterPillTextActive,
                  ]}
                >
                  Todos ({favorites.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterPill,
                  activeFilter === "combos" && styles.filterPillActive,
                ]}
                onPress={() => setActiveFilter("combos")}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    activeFilter === "combos" && styles.filterPillTextActive,
                  ]}
                >
                  Combos ({combosCount})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterPill,
                  activeFilter === "singles" && styles.filterPillActive,
                ]}
                onPress={() => setActiveFilter("singles")}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    activeFilter === "singles" && styles.filterPillTextActive,
                  ]}
                >
                  Individuales ({singlesCount})
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {recent ? (
            <RecentMealsList search={searchQuery} onPick={handleLoadAndEdit} />
          ) : isLoading ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: 30 }} />
          ) : error ? (
            <TouchableOpacity accessibilityRole="button" style={styles.emptyContainer} onPress={() => void refetchFavorites()}>
              <Text style={styles.emptyTitle}>No pudimos cargar tus favoritas</Text>
              <Text style={styles.tabText}>Reintentar</Text>
            </TouchableOpacity>
          ) : favorites.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>🍽️</Text>
              <Text style={styles.emptyTitle}>Aún no tienes comidas favoritas</Text>
              <Text style={styles.emptyDesc}>
                Guarda una favorita desde el diario o entra a Recientes para repetir una comida.
              </Text>
            </View>
          ) : filteredFavorites.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>🔎</Text>
              <Text style={styles.emptyTitle}>No encontramos resultados</Text>
              <Text style={styles.emptyDesc}>
                Prueba con otro término de búsqueda o cambia el filtro.
              </Text>
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.list} showsVerticalScrollIndicator={false}>
              {filteredFavorites.map((fav) => {
                const isCombo = fav.items.length > 1;
                return (
                  <View key={fav.id} style={styles.card}>
                    {/* Encabezado de la tarjeta */}
                    <View style={styles.cardHeader}>
                      <View style={styles.cardTitleWrap}>
                        <Text style={styles.cardTitle}>{fav.title}</Text>
                        <View
                          style={[
                            styles.typeBadge,
                            isCombo ? styles.comboBadge : styles.singleBadge,
                          ]}
                        >
                          <Text
                            style={[
                              styles.typeBadgeText,
                              isCombo ? styles.comboBadgeText : styles.singleBadgeText,
                            ]}
                          >
                            {isCombo ? `🍱 Combo (${fav.items.length})` : "🍎 Individual"}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.headerRightGroup}>
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>
                            {Math.round(fav.total_calories)} kcal
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => handleDelete(fav)}
                          accessibilityRole="button"
                          accessibilityLabel={`Eliminar favorita ${fav.title}`}
                        >
                          <Text style={styles.deleteBtnText}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Desglose de ítems */}
                    <View style={styles.itemsBox}>
                      <Text style={styles.itemsSummary}>
                        {fav.items
                          .map(
                            (i) =>
                              `${i.food_name} (${formatQuantityDisplay(i.grams, i.unit || "g")})`
                          )
                          .join(" • ")}
                      </Text>
                    </View>

                    {/* Macros */}
                    <View style={styles.macrosRow}>
                      <Text style={styles.macroText}>
                        {Math.round(fav.total_protein)}g P • {Math.round(fav.total_carbs)}g C •{" "}
                        {Math.round(fav.total_fat)}g G
                      </Text>
                      <Text style={styles.usageText}>Usada {fav.usage_count} veces</Text>
                    </View>

                    {/* Botones de acción dual: 1 toque vs Cargar y Editar */}
                    <View style={styles.cardActionsRow}>
                      <TouchableOpacity
                        style={styles.editComboBtn}
                        onPress={() => handleLoadAndEdit(fav)}
                        accessibilityRole="button"
                        accessibilityLabel={`Cargar y editar ${fav.title}`}
                      >
                        <Text style={styles.editComboBtnText}>{onSelectCombo ? "Añadir al registro" : "Cargar y editar"}</Text>
                      </TouchableOpacity>
                      {!onSelectCombo && <TouchableOpacity
                        style={styles.directLogBtn}
                        onPress={() => handleSelectFavorite(fav)}
                        disabled={isLoggingFavorite}
                        accessibilityRole="button"
                        accessibilityLabel={`Registrar directo ${fav.title}`}
                      >
                        <Text style={styles.directLogBtnText}>Registrar</Text>
                      </TouchableOpacity>}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}

          {isLoggingFavorite && (
            <View style={styles.loggingOverlay}>
              <ActivityIndicator color="#FFFFFF" size="large" />
              <Text style={styles.loggingText}>Registrando comida...</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    width: "100%",
    alignSelf: "center",
    maxWidth: 580,
    backgroundColor: colors.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    maxHeight: "90%",
    height: 660,
  },
  header: {
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
  },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", padding: 4, backgroundColor: colors.background, borderRadius: 14, marginBottom: 12 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, borderRadius: 10 },
  activeTab: { backgroundColor: colors.primaryLight },
  tabText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    minHeight: 28,
    fontSize: 16,
    color: colors.text,
    padding: 0,
  },
  filterPillsRow: {
    flexWrap: "wrap",
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  filterPill: {
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 20,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  filterPillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  filterPillTextActive: {
    color: colors.primaryDark,
    fontWeight: "700",
  },
  list: {
    marginBottom: 10,
  },
  card: {
    backgroundColor: colors.background,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 6,
  },
  cardTitleWrap: {
    flex: 1,
    marginRight: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  comboBadge: {
    backgroundColor: colors.proteinLight,
  },
  comboBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.protein,
  },
  singleBadge: {
    backgroundColor: colors.surfaceMuted,
  },
  singleBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  headerRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  badge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primaryDark,
  },
  deleteBtn: {
    alignItems: "center",
    justifyContent: "center",
    width: 40,
    height: 40,
  },
  deleteBtnText: {
    fontSize: 14,
  },
  itemsBox: {
    backgroundColor: colors.card,
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  itemsSummary: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  macrosRow: {
    flexWrap: "wrap",
    gap: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  macroText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
  },
  usageText: {
    fontSize: 11,
    color: colors.textMuted,
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  editComboBtn: {
    minHeight: 44,
    justifyContent: "center",
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  editComboBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  directLogBtn: {
    minHeight: 44,
    justifyContent: "center",
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  directLogBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 30,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 6,
  },
  emptyDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 18,
  },
  loggingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  loggingText: {
    color: "#FFFFFF",
    marginTop: 10,
    fontWeight: "700",
    fontSize: 14,
  },
});
