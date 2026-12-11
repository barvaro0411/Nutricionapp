import React, { useEffect, useState, Suspense, lazy } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import {
  Camera, Mic, Barcode, Star, ChevronRight, ArrowUpRight, ArrowLeft, Search,
  PencilLine, CalendarDays, RotateCcw, FileText, Scale, UtensilsCrossed,
} from "lucide-react-native";
import { useMealReviewStore } from "@/stores/useMealReviewStore";
import { useFavoriteMeals } from "@/hooks/useFavoriteMeals";
import { useYesterdayMeals } from "@/hooks/useYesterdayMeal";
import { useAiConsent } from "@/hooks/useAiConsent";
import { AiConsentModal } from "@/components/common/AiConsentModal";
import { MealType, MealTypeSchema } from "@/types/meal";
import { colors, layout, radius } from "@/constants/colors";
import { ChoiceBar, PageHeading } from "@/components/common/AppUI";
import { getDateKey, dateForMealRoute, loggedAtForDate, APP_TIME_ZONE } from "@/utils/dates";
import { showAlert } from "@/utils/alerts";

const TextVoiceModal = lazy(() =>
  import("@/components/meal/TextVoiceModal").then((m) => ({ default: m.TextVoiceModal }))
);
const FavoritesModal = lazy(() =>
  import("@/components/meal/FavoritesModal").then((m) => ({ default: m.FavoritesModal }))
);
const UsdaSearchModal = lazy(() =>
  import("@/components/meal/UsdaSearchModal").then((m) => ({ default: m.UsdaSearchModal }))
);

const mealTypes = [
  { value: "desayuno", label: "Desayuno", accessibilityLabel: "Elegir Desayuno" },
  { value: "almuerzo", label: "Almuerzo", accessibilityLabel: "Elegir Almuerzo" },
  { value: "cena", label: "Once / Cena", accessibilityLabel: "Elegir Once / Cena" },
  { value: "snack", label: "Colación", accessibilityLabel: "Elegir Colación" },
] as const;

type AiAction = "camera" | "nutrition_label" | "voice";

function guessChileanMealTypeByHour(): MealType {
  const hour = Number(new Intl.DateTimeFormat("en", {
    timeZone: APP_TIME_ZONE,
    hour: "numeric",
    hourCycle: "h23",
  }).format(new Date()));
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
  const [selectedMealType, setSelectedMealType] = useState<MealType>(() =>
    MealTypeSchema.safeParse(params.mealType).data ?? guessChileanMealTypeByHour()
  );
  const [showTextVoiceModal, setShowTextVoiceModal] = useState(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [pendingAiAction, setPendingAiAction] = useState<AiAction | null>(null);

  useEffect(() => {
    const requestedMeal = MealTypeSchema.safeParse(params.mealType);
    if (requestedMeal.success) setSelectedMealType(requestedMeal.data);
  }, [params.mealType]);

  const selectedDate = dateForMealRoute(params.date);
  const dateKey = getDateKey(selectedDate);
  const isToday = dateKey === getDateKey();
  const { data: yesterdayMeals } = useYesterdayMeals(selectedDate);
  const yesterdayMealForType = yesterdayMeals?.[selectedMealType];
  const habitualFavorite = favorites.find((meal) => meal.meal_type === selectedMealType) ?? favorites[0];

  const beginMeal = () => {
    const review = useMealReviewStore.getState();
    review.reset();
    review.setLoggedAt(loggedAtForDate(selectedDate));
    review.setMealType(selectedMealType);
  };

  const openAiAction = (action: AiAction) => {
    beginMeal();
    if (action === "voice") {
      setShowTextVoiceModal(true);
      return;
    }
    router.push({
      pathname: "/meal/camera",
      params: { suggestedMealType: selectedMealType, mode: action === "nutrition_label" ? action : "meal" },
    });
  };

  const chooseAiAction = (action: AiAction) => {
    if (hasConsent) openAiAction(action);
    else setPendingAiAction(action);
  };

  const methods = [
    { label: "Escribir o dictar", description: "Describe lo que comiste con texto o voz", Icon: Mic, onPress: () => chooseAiAction("voice") },
    { label: "Código de barras", description: "Consulta y registra un producto", Icon: Barcode,
      onPress: () => { beginMeal(); router.push({ pathname: "/meal/barcode", params: { mealType: selectedMealType } }); } },
    { label: "Leer etiqueta", description: "Extrae los datos de la tabla nutricional", Icon: FileText, onPress: () => chooseAiAction("nutrition_label") },
    { label: "Ingresar manualmente", description: "Añade la porción y sus nutrientes", Icon: PencilLine,
      onPress: () => { beginMeal(); router.push({ pathname: "/meal/review", params: { manual: "1" } }); } },
    { label: "Comidas frecuentes", description: "Elige una combinación guardada", Icon: Star, onPress: () => { beginMeal(); setShowFavoritesModal(true); } },
    { label: "Comparar productos", description: "Revisa nutrientes y sellos de dos productos", Icon: Scale,
      onPress: () => router.push({ pathname: "/meal/barcode", params: { mode: "compare" } }) },
    { label: "Menú de restaurante o casino", description: "Compara las opciones que tienes a mano", Icon: UtensilsCrossed,
      onPress: () => { beginMeal(); router.push({ pathname: "/meal/menu-assistant", params: { suggestedMealType: selectedMealType } }); } },
  ];

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeading title="Registrar comida" />
        <View style={styles.dateBanner}>
          <CalendarDays size={18} color={colors.primary} />
          <Text style={styles.dateText}>
            {isToday ? "Hoy" : "Registrando para"} · {selectedDate.toLocaleDateString("es-CL", { timeZone: APP_TIME_ZONE, day: "numeric", month: "long" })}
          </Text>
          {!isToday && (
            <Pressable accessibilityRole="button" onPress={() => router.setParams({ date: getDateKey() })} style={styles.todayButton}>
              <Text style={styles.todayText}>Ir a hoy</Text>
            </Pressable>
          )}
        </View>
        <ChoiceBar options={mealTypes} value={selectedMealType} onChange={setSelectedMealType} label="Momento de la comida" />

        <View style={styles.primaryActions}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Registrar con foto de comida"
            onPress={() => chooseAiAction("camera")}
            style={({ pressed }) => [styles.primaryCard, pressed && styles.pressed]}
          >
            <View style={styles.primaryHeader}>
              <Camera size={23} color={colors.mint} />
              <ArrowUpRight size={17} color={colors.mint} />
            </View>
            <Text style={styles.primaryTitle}>Foto del plato</Text>
            <Text style={styles.primaryDescription}>Identifica alimentos y revisa sus porciones</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Buscar un alimento"
            onPress={() => { beginMeal(); setShowSearchModal(true); }}
            style={({ pressed }) => [styles.primaryCard, styles.searchCard, pressed && styles.pressed]}
          >
            <View style={styles.primaryHeader}>
              <Search size={23} color={colors.primaryDark} />
              <ArrowUpRight size={17} color={colors.primaryDark} />
            </View>
            <Text style={[styles.primaryTitle, styles.searchTitle]}>Buscar alimento</Text>
            <Text style={[styles.primaryDescription, styles.searchDescription]}>Catálogo chileno y referencias USDA</Text>
          </Pressable>
        </View>

        {(yesterdayMealForType || habitualFavorite) && (
          <>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Repetir una comida</Text>
            <View style={styles.list}>
              {[{ meal: yesterdayMealForType, label: "De ayer", Icon: RotateCcw }, { meal: habitualFavorite, label: "Habitual", Icon: Star }]
                .map(({ meal, label, Icon }) => {
                  if (!meal) return null;
                  const title = "summaryLabel" in meal ? meal.summaryLabel : meal.title;
                  return (
                    <Pressable
                      key={label}
                      accessibilityRole="button"
                      accessibilityLabel={`Repetir comida ${label === "De ayer" ? "de ayer" : "habitual"}: ${title}`}
                      onPress={() => {
                        beginMeal();
                        useMealReviewStore.getState().loadFavoriteCombo(meal, selectedMealType);
                        router.push("/meal/review");
                      }}
                      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                    >
                      <View style={styles.rowIcon}><Icon size={18} color={colors.primaryDark} /></View>
                      <View style={styles.rowCopy}>
                        <Text style={styles.rowTitle}>{title}</Text>
                        <Text style={styles.rowDescription}>{label} · {Math.round(meal.total_calories)} kcal</Text>
                      </View>
                      <ChevronRight size={16} color={colors.textMuted} />
                    </Pressable>
                  );
                })}
            </View>
          </>
        )}

        <Text accessibilityRole="header" style={styles.sectionTitle}>Más formas de registrar</Text>
        <View style={styles.list}>
          {methods.map(({ label, description, Icon, onPress }, index) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={onPress}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
            >
              <View style={styles.rowIcon}><Icon size={18} color={colors.primaryDark} /></View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>{label}</Text>
                <Text style={styles.rowDescription}>{description}</Text>
              </View>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
        <Pressable
          style={styles.backHomeButton}
          accessibilityRole="button"
          onPress={() => router.replace({ pathname: "/(tabs)", params: { date: dateKey } })}
        >
          <ArrowLeft size={16} color={colors.textSecondary} />
          <Text style={styles.rowDescription}>Volver al diario</Text>
        </Pressable>
      </ScrollView>

      <AiConsentModal
        visible={pendingAiAction !== null}
        isUpdating={isUpdating}
        onCancel={() => setPendingAiAction(null)}
        onViewPrivacy={() => { setPendingAiAction(null); router.push("/legal"); }}
        onAccept={async () => {
          if (!pendingAiAction) return;
          try {
            await setConsent(true);
            setPendingAiAction(null);
            openAiAction(pendingAiAction);
          } catch {
            showAlert("Permiso de IA", "No se pudo guardar tu autorización. Intenta de nuevo.");
          }
        }}
      />

      <Suspense fallback={null}>
        {showTextVoiceModal && (
          <TextVoiceModal visible={showTextVoiceModal} mealType={selectedMealType} onClose={() => setShowTextVoiceModal(false)} />
        )}
        {showSearchModal && (
          <UsdaSearchModal onClose={() => setShowSearchModal(false)} onSelect={(item) => {
            useMealReviewStore.getState().addItem(item);
            router.push("/meal/review");
          }} />
        )}
        {showFavoritesModal && (
          <FavoritesModal visible={showFavoritesModal} mealType={selectedMealType} onClose={() => setShowFavoritesModal(false)} />
        )}
      </Suspense>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { ...layout.narrowPage },
  dateBanner: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  dateText: { flex: 1, color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
  todayButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 5 },
  todayText: { color: colors.primaryDark, fontWeight: "700", fontSize: 13 },
  primaryActions: { flexDirection: "row", gap: 10, marginTop: 13, marginBottom: 18 },
  primaryCard: { flex: 1, minWidth: 0, padding: 14, borderRadius: radius.lg, backgroundColor: colors.forest },
  primaryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 15 },
  primaryTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", lineHeight: 21 },
  primaryDescription: { color: "#D5ECE2", fontSize: 12, lineHeight: 17, marginTop: 4 },
  searchCard: { backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.cardBorder },
  searchTitle: { color: colors.primaryDark },
  searchDescription: { color: colors.textSecondary },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 3, marginBottom: 8 },
  list: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, marginBottom: 16 },
  row: { minHeight: 60, paddingVertical: 9, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 10 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.cardBorder },
  rowIcon: { width: 37, height: 37, borderRadius: 11, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { color: colors.text, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  rowDescription: { color: colors.textSecondary, fontSize: 12, lineHeight: 17, marginTop: 2 },
  pressed: { opacity: 0.78 },
  backHomeButton: { minHeight: 44, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center" },
});
