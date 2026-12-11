import React, { useEffect, useState, Suspense, lazy } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import {
  Camera,
  Mic,
  Barcode,
  Star,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Search,
  PencilLine,
  CalendarDays,
  Check,
  RotateCcw,
  Scale,
  UtensilsCrossed,
  Sunrise,
  Utensils,
  Moon,
  Coffee,
} from "lucide-react-native";
import { useMealReviewStore } from "@/stores/useMealReviewStore";
import { useFavoriteMeals } from "@/hooks/useFavoriteMeals";
import { useYesterdayMeals } from "@/hooks/useYesterdayMeal";
import { CHILEAN_CATALOG_METADATA } from "@/constants/chileanPresets";
import { useAiConsent } from "@/hooks/useAiConsent";
import { AiConsentModal } from "@/components/common/AiConsentModal";
import { MealType } from "@/types/meal";
import { colors, layout, shadows } from "@/constants/colors";
import { PageHeading } from "@/components/common/AppUI";
import {
  getDateKey,
  dateForMealRoute,
  loggedAtForDate,
  APP_TIME_ZONE,
} from "@/utils/dates";

const TextVoiceModal = lazy(() =>
  import("@/components/meal/TextVoiceModal").then((m) => ({
    default: m.TextVoiceModal,
  }))
);
const FavoritesModal = lazy(() =>
  import("@/components/meal/FavoritesModal").then((m) => ({
    default: m.FavoritesModal,
  }))
);
const UsdaSearchModal = lazy(() =>
  import("@/components/meal/UsdaSearchModal").then((m) => ({
    default: m.UsdaSearchModal,
  }))
);

function guessChileanMealTypeByHour(): MealType {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "desayuno";
  if (hour >= 11 && hour < 16) return "almuerzo";
  if (hour >= 16 && hour < 19) return "snack";
  return "cena";
}

export default function RecordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mealType?: MealType; date?: string }>();
  const { favorites } = useFavoriteMeals();
  const { hasConsent, setConsent, isUpdating } = useAiConsent();

  const [selectedMealType, setSelectedMealType] = useState<MealType>(
    params.mealType || guessChileanMealTypeByHour()
  );
  const [showTextVoiceModal, setShowTextVoiceModal] = useState(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [pendingAiAction, setPendingAiAction] = useState<
    "camera" | "voice" | null
  >(null);

  useEffect(() => {
    if (params.mealType) setSelectedMealType(params.mealType);
  }, [params.mealType]);

  const selectedDate = dateForMealRoute(params.date);
  const dateKey = getDateKey(selectedDate);
  const { data: yesterdayMeals } = useYesterdayMeals(selectedDate);
  const yesterdayMealForType = yesterdayMeals?.[selectedMealType];

  const habitualFavorite =
    favorites.find((f) => f.meal_type === selectedMealType) ||
    favorites[0] ||
    null;

  const beginMeal = () => {
    useMealReviewStore.getState().reset();
    useMealReviewStore.getState().setLoggedAt(loggedAtForDate(selectedDate));
    useMealReviewStore.getState().setMealType(selectedMealType);
  };

  const mealTypes: {
    type: MealType;
    label: string;
    Icon: typeof Sunrise;
  }[] = [
    { type: "desayuno", label: "Desayuno", Icon: Sunrise },
    { type: "almuerzo", label: "Almuerzo", Icon: Utensils },
    { type: "cena", label: "Once / Cena", Icon: Moon },
    { type: "snack", label: "Colación", Icon: Coffee },
  ];

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
      >
        <PageHeading
          eyebrow="Registrar alimentación"
          title="Añadir comida"
          description="Elige el momento del día y registra por búsqueda, foto, voz o código de barras."
        />

        <View style={styles.dateBanner}>
          <CalendarDays size={16} color={colors.primary} />
          <Text style={styles.dateText}>
            {dateKey === getDateKey() ? "Hoy" : "Registrando para"} ·{" "}
            {selectedDate.toLocaleDateString("es-CL", {
              timeZone: APP_TIME_ZONE,
              day: "numeric",
              month: "long",
            })}
          </Text>
          {dateKey !== getDateKey() && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.setParams({ date: getDateKey() })}
              style={styles.todayButton}
            >
              <Text style={styles.todayText}>Ir a hoy</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Paso 1: Momento del día */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>1. Momento del día</Text>
          <View style={styles.mealTypesRow}>
            {mealTypes.map(({ type, label, Icon }) => {
              const active = selectedMealType === type;
              return (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.mealTypeChip,
                    active && styles.mealTypeChipActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Elegir ${label}`}
                  accessibilityState={{ selected: active }}
                  aria-pressed={active}
                  onPress={() => setSelectedMealType(type)}
                  activeOpacity={0.8}
                >
                  <Icon
                    size={18}
                    color={active ? colors.primaryDark : colors.textSecondary}
                    strokeWidth={active ? 2.4 : 1.9}
                  />
                  <Text
                    style={[
                      styles.mealTypeLabel,
                      active && styles.mealTypeLabelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                  {active && (
                    <View style={styles.mealCheck}>
                      <Check size={9} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Atajo de 1 toque: Repetir ayer o comida habitual */}
        {yesterdayMealForType ? (
          <TouchableOpacity
            style={styles.quickRepeatBanner}
            accessibilityRole="button"
            accessibilityLabel={`Repetir comida de ayer: ${yesterdayMealForType.summaryLabel}`}
            activeOpacity={0.85}
            onPress={() => {
              beginMeal();
              useMealReviewStore
                .getState()
                .loadFavoriteCombo(yesterdayMealForType, selectedMealType);
              router.push("/meal/review");
            }}
          >
            <View style={styles.repeatIconWrap}>
              <RotateCcw size={17} color={colors.water} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.repeatOverline}>REPETIR DE AYER · 1 TOQUE</Text>
              <Text style={styles.repeatTitle} numberOfLines={1}>
                {yesterdayMealForType.summaryLabel}
              </Text>
              <Text style={styles.repeatMeta}>
                {Math.round(yesterdayMealForType.total_calories)} kcal ·{" "}
                {Math.round(yesterdayMealForType.total_protein)} g proteína
              </Text>
            </View>
            <ChevronRight size={17} color={colors.water} />
          </TouchableOpacity>
        ) : habitualFavorite ? (
          <TouchableOpacity
            style={[
              styles.quickRepeatBanner,
              {
                backgroundColor: colors.carbsLight,
                borderColor: colors.cardBorder,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Registrar comida habitual ${habitualFavorite.title}`}
            activeOpacity={0.85}
            onPress={() => {
              beginMeal();
              useMealReviewStore
                .getState()
                .loadFavoriteCombo(habitualFavorite, selectedMealType);
              router.push("/meal/review");
            }}
          >
            <View
              style={[
                styles.repeatIconWrap,
                { backgroundColor: colors.warningLight },
              ]}
            >
              <Star size={17} color={colors.carbs} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.repeatOverline, { color: colors.carbs }]}>
                TU FAVORITA HABITUAL · 1 TOQUE
              </Text>
              <Text style={styles.repeatTitle} numberOfLines={1}>
                {habitualFavorite.title}
              </Text>
              <Text style={styles.repeatMeta}>
                {Math.round(habitualFavorite.total_calories)} kcal ·{" "}
                {Math.round(habitualFavorite.total_protein)} g proteína
              </Text>
            </View>
            <ChevronRight size={17} color={colors.carbs} />
          </TouchableOpacity>
        ) : null}

        {/* Paso 2: Métodos principales de registro */}
        <Text style={styles.sectionTitle}>2. ¿Cómo quieres registrarlo?</Text>

        {/* Buscador principal */}
        <TouchableOpacity
          style={styles.searchCard}
          accessibilityRole="button"
          accessibilityLabel="Buscar un alimento"
          activeOpacity={0.85}
          onPress={() => {
            beginMeal();
            setShowSearchModal(true);
          }}
        >
          <View style={styles.searchTop}>
            <View style={styles.searchTitleWrap}>
              <Text style={styles.searchTitle}>Buscar alimento</Text>
              <Text style={styles.searchDescription}>
                Catálogo chileno y USDA con porciones claras
              </Text>
            </View>
            <View style={styles.catalogBadge}>
              <Text style={styles.catalogBadgeText}>
                {CHILEAN_CATALOG_METADATA.badgeLabel.toUpperCase()}
              </Text>
            </View>
          </View>
          <View style={styles.searchField}>
            <Search size={17} color={colors.primary} />
            <Text style={styles.searchPlaceholder}>
              Arroz cocido, marraqueta, pollo, yogur…
            </Text>
            <ChevronRight size={18} color={colors.primary} />
          </View>
        </TouchableOpacity>

        {/* Grilla 2x2 simétrica de métodos rápidos */}
        <View style={styles.grid2x2}>
          {/* Foto IA (Plato o Etiqueta) */}
          <TouchableOpacity
            style={[styles.gridCard, styles.gridCardPrimary]}
            accessibilityRole="button"
            accessibilityLabel="Registrar con foto de comida"
            onPress={() => {
              beginMeal();
              if (!hasConsent) {
                setPendingAiAction("camera");
                return;
              }
              router.push({
                pathname: "/meal/camera",
                params: { suggestedMealType: selectedMealType },
              });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.gridCardTop}>
              <View
                style={[styles.gridIcon, { backgroundColor: colors.primary }]}
              >
                <Camera size={20} color="#FFFFFF" />
              </View>
              <View style={styles.aiPill}>
                <Sparkles size={10} color="#FFFFFF" />
                <Text style={styles.aiPillText}>IA</Text>
              </View>
            </View>
            <Text style={styles.gridCardTitle}>Foto IA</Text>
            <Text style={styles.gridCardDesc}>
              Plato completo o etiqueta nutricional
            </Text>
          </TouchableOpacity>

          {/* Voz o Texto */}
          <TouchableOpacity
            style={styles.gridCard}
            accessibilityRole="button"
            accessibilityLabel="Registrar con texto o voz"
            onPress={() => {
              beginMeal();
              if (!hasConsent) {
                setPendingAiAction("voice");
                return;
              }
              setShowTextVoiceModal(true);
            }}
            activeOpacity={0.85}
          >
            <View style={styles.gridCardTop}>
              <View
                style={[
                  styles.gridIcon,
                  { backgroundColor: colors.proteinLight },
                ]}
              >
                <Mic size={20} color={colors.protein} />
              </View>
            </View>
            <Text style={styles.gridCardTitle}>Voz o texto</Text>
            <Text style={styles.gridCardDesc}>
              Dicta o escribe lo que comiste
            </Text>
          </TouchableOpacity>

          {/* Escanear código de barras */}
          <TouchableOpacity
            style={styles.gridCard}
            accessibilityRole="button"
            accessibilityLabel="Registrar con código de barras"
            onPress={() => {
              beginMeal();
              router.push({
                pathname: "/meal/barcode",
                params: { mealType: selectedMealType },
              });
            }}
            activeOpacity={0.85}
          >
            <View style={styles.gridCardTop}>
              <View
                style={[styles.gridIcon, { backgroundColor: colors.fatLight }]}
              >
                <Barcode size={20} color={colors.fat} />
              </View>
            </View>
            <Text style={styles.gridCardTitle}>Código de barras</Text>
            <Text style={styles.gridCardDesc}>
              Envases, sellos Ley 20.606 y veredicto
            </Text>
          </TouchableOpacity>

          {/* Comidas frecuentes */}
          <TouchableOpacity
            style={styles.gridCard}
            accessibilityRole="button"
            accessibilityLabel="Registrar comida frecuente"
            onPress={() => {
              beginMeal();
              setShowFavoritesModal(true);
            }}
            activeOpacity={0.85}
          >
            <View style={styles.gridCardTop}>
              <View
                style={[
                  styles.gridIcon,
                  { backgroundColor: colors.carbsLight },
                ]}
              >
                <Star size={20} color={colors.carbs} />
              </View>
            </View>
            <Text style={styles.gridCardTitle}>Frecuentes</Text>
            <Text style={styles.gridCardDesc}>
              Tus comidas guardadas en 1 toque
            </Text>
          </TouchableOpacity>
        </View>

        {/* Paso 3: Asistentes de decisión y carga manual (jerarquía secundaria clara) */}
        <Text style={styles.toolsTitle}>Asistentes de compra, menú y manual</Text>
        <View style={styles.toolsList}>
          <TouchableOpacity
            style={styles.toolRow}
            accessibilityRole="button"
            accessibilityLabel="Elegir qué pedir en restaurante o casino"
            onPress={() => {
              beginMeal();
              router.push({
                pathname: "/meal/menu-assistant" as any,
                params: { suggestedMealType: selectedMealType },
              });
            }}
            activeOpacity={0.8}
          >
            <View
              style={[styles.toolIcon, { backgroundColor: colors.waterLight }]}
            >
              <UtensilsCrossed size={18} color={colors.water} />
            </View>
            <View style={styles.toolCopy}>
              <View style={styles.toolTitleRow}>
                <Text style={styles.toolRowTitle}>¿Qué pido hoy?</Text>
                <View
                  style={[styles.miniPill, { backgroundColor: colors.waterLight }]}
                >
                  <Text style={[styles.miniPillText, { color: colors.water }]}>
                    IA
                  </Text>
                </View>
              </View>
              <Text style={styles.toolRowDesc}>
                Evalúa la carta de un casino o restaurante según tus macros
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.toolDivider} />

          <TouchableOpacity
            style={styles.toolRow}
            accessibilityRole="button"
            accessibilityLabel="Comparar dos productos de supermercado"
            onPress={() => {
              beginMeal();
              router.push({
                pathname: "/meal/barcode",
                params: { mode: "compare" },
              });
            }}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.toolIcon,
                { backgroundColor: colors.primaryLight },
              ]}
            >
              <Scale size={18} color={colors.primaryDark} />
            </View>
            <View style={styles.toolCopy}>
              <View style={styles.toolTitleRow}>
                <Text style={styles.toolRowTitle}>Comparar 2 productos</Text>
                <View
                  style={[
                    styles.miniPill,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Text
                    style={[styles.miniPillText, { color: colors.primaryDark }]}
                  >
                    Ley 20.606
                  </Text>
                </View>
              </View>
              <Text style={styles.toolRowDesc}>
                Compara sellos negros y proteína lado a lado en el súper
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.toolDivider} />

          <TouchableOpacity
            style={styles.toolRow}
            accessibilityRole="button"
            accessibilityLabel="Ingresar alimento manualmente"
            onPress={() => {
              beginMeal();
              router.push({ pathname: "/meal/review", params: { manual: "1" } });
            }}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.toolIcon,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <PencilLine size={18} color={colors.textSecondary} />
            </View>
            <View style={styles.toolCopy}>
              <Text style={styles.toolRowTitle}>Ingreso manual</Text>
              <Text style={styles.toolRowDesc}>
                Escribe gramos, calorías y macros directamente
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.backHomeBtn}
          accessibilityRole="button"
          onPress={() =>
            router.replace({ pathname: "/(tabs)", params: { date: dateKey } })
          }
          activeOpacity={0.8}
        >
          <ArrowLeft size={16} color={colors.textSecondary} />
          <Text style={styles.backHomeText}>Volver a mi día</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Modal de Consentimiento de IA */}
      <AiConsentModal
        visible={pendingAiAction !== null}
        isUpdating={isUpdating}
        onCancel={() => setPendingAiAction(null)}
        onViewPrivacy={() => {
          setPendingAiAction(null);
          router.push("/legal" as any);
        }}
        onAccept={async () => {
          const action = pendingAiAction;
          try {
            await setConsent(true);
          } catch {
            // Continuar de forma resiliente si la red demora
          }
          setPendingAiAction(null);
          if (action === "camera") {
            router.push({
              pathname: "/meal/camera",
              params: { suggestedMealType: selectedMealType },
            });
          } else if (action === "voice") {
            setShowTextVoiceModal(true);
          }
        }}
      />

      <Suspense fallback={null}>
        {showTextVoiceModal && (
          <TextVoiceModal
            visible={showTextVoiceModal}
            mealType={selectedMealType}
            onClose={() => setShowTextVoiceModal(false)}
          />
        )}
        {showSearchModal && (
          <UsdaSearchModal
            onClose={() => setShowSearchModal(false)}
            onSelect={(item) => {
              useMealReviewStore.getState().addItem(item);
              router.push("/meal/review");
            }}
          />
        )}
        {showFavoritesModal && (
          <FavoritesModal
            visible={showFavoritesModal}
            mealType={selectedMealType}
            onClose={() => setShowFavoritesModal(false)}
          />
        )}
      </Suspense>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    ...layout.narrowPage,
  },
  dateBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    marginBottom: 18,
  },
  dateText: {
    flex: 1,
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: "600",
  },
  todayButton: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  todayText: { color: colors.primary, fontWeight: "700", fontSize: 12 },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  mealTypesRow: {
    flexDirection: "row",
    gap: 8,
  },
  mealTypeChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
  },
  mealTypeChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  mealTypeLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  mealTypeLabelActive: {
    color: colors.primaryDark,
  },
  mealCheck: {
    position: "absolute",
    top: 5,
    right: 5,
    backgroundColor: colors.primary,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  quickRepeatBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.waterLight,
    borderWidth: 1,
    borderColor: colors.waterTrack,
    borderRadius: 16,
    padding: 13,
    marginBottom: 18,
  },
  repeatIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.waterTrack,
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOverline: {
    fontSize: 9.5,
    fontWeight: "800",
    color: colors.water,
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  repeatTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.text,
  },
  repeatMeta: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 1,
  },
  searchCard: {
    backgroundColor: colors.forest,
    padding: 16,
    borderRadius: 20,
    marginBottom: 12,
  },
  searchTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 12,
  },
  searchTitleWrap: {
    flex: 1,
  },
  searchTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.4,
  },
  searchDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: "#CEE1D6",
    marginTop: 2,
  },
  catalogBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: "#275747",
  },
  catalogBadgeText: {
    color: colors.mint,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  searchField: {
    minHeight: 48,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 13,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchPlaceholder: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
  },
  grid2x2: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 22,
  },
  gridCard: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.sm,
  },
  gridCardPrimary: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGhost,
    borderWidth: 1.5,
  },
  gridCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  gridIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  aiPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.primary,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  aiPillText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "800",
  },
  gridCardTitle: {
    fontSize: 14.5,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.2,
    marginBottom: 3,
  },
  gridCardDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  toolsTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  toolsList: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  toolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  toolIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  toolCopy: {
    flex: 1,
    minWidth: 0,
  },
  toolTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  toolRowTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  toolRowDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  miniPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniPillText: {
    fontSize: 9.5,
    fontWeight: "800",
  },
  toolDivider: {
    height: 1,
    backgroundColor: colors.cardBorder,
    marginHorizontal: 14,
  },
  backHomeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
    paddingVertical: 12,
  },
  backHomeText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
});
