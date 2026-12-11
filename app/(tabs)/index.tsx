import { useMealReviewStore } from "@/stores/useMealReviewStore";
import { useQuickLogStore } from "@/stores/useQuickLogStore";
import { usePersonalPlan } from "@/hooks/usePersonalPlan";
import {
  getDateKey,
  dateForMealRoute,
  loggedAtForDate,
  APP_TIME_ZONE,
} from "@/utils/dates";
import { showAlert, showToast } from "@/utils/alerts";
import React, { useState, useEffect, useMemo, Suspense, lazy } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { adjustGoalsForActivity } from "@/utils/nutritionCalculator";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowUpRight, Plus } from "lucide-react-native";
import { useThemeStore } from "@/stores/useThemeStore";
import { useDailyNutrition } from "@/hooks/useDailyNutrition";
import { useWaterTracker } from "@/hooks/useWaterTracker";
import { useYesterdayMeals, YesterdayMealOption } from "@/hooks/useYesterdayMeal";
import { useActivitySync } from "@/hooks/useActivitySync";
import { useAdaptiveReminders } from "@/hooks/useAdaptiveReminders";
import { saveMealToDatabase } from "@/services/mealService";
import { DailySummary } from "@/components/dashboard/DailySummary";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import {
  DashboardAssistantBanners,
  DashboardQuickActions,
} from "@/components/dashboard/DashboardQuickActions";
import { MealCard } from "@/components/dashboard/MealCard";
import { WaterCard } from "@/components/dashboard/WaterCard";
import { SmartCoachCard } from "@/components/dashboard/SmartCoachCard";
import { MasterPlanCard } from "@/components/dashboard/MasterPlanCard";
import { OfflineBanner } from "@/components/common/OfflineBanner";
import { useAuthStore } from "@/stores/useAuthStore";
import { StateCard } from "@/components/common/AppUI";
import { colors, layout } from "@/constants/colors";

const ActivityModal = lazy(() =>
  import("@/components/dashboard/ActivityModal").then((m) => ({ default: m.ActivityModal }))
);
const TextVoiceModal = lazy(() =>
  import("@/components/meal/TextVoiceModal").then((m) => ({ default: m.TextVoiceModal }))
);
const FavoritesModal = lazy(() =>
  import("@/components/meal/FavoritesModal").then((m) => ({ default: m.FavoritesModal }))
);
const MasterPlanModal = lazy(() =>
  import("@/components/dashboard/MasterPlanModal").then((m) => ({ default: m.MasterPlanModal }))
);
const MasterPlanBuilderModal = lazy(() =>
  import("@/components/dashboard/MasterPlanBuilderModal").then((m) => ({
    default: m.MasterPlanBuilderModal,
  }))
);
const StreakModal = lazy(() =>
  import("@/components/dashboard/StreakModal").then((m) => ({ default: m.StreakModal }))
);
const AppGuideModal = lazy(() =>
  import("@/components/dashboard/AppGuideModal").then((m) => ({ default: m.AppGuideModal }))
);
const SavedMealDetailModal = lazy(() =>
  import("@/components/dashboard/SavedMealDetailModal").then((m) => ({
    default: m.SavedMealDetailModal,
  }))
);
import { MealType, DetectedFoodItem, MealWithItems } from "@/types/meal";

export default function DashboardScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const { isDark, toggleDark } = useThemeStore();
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<Date>(() =>
    dateForMealRoute(params.date),
  );
  useEffect(() => {
    if (params.date) setSelectedDate(dateForMealRoute(params.date));
  }, [params.date]);
  const { data: personalPlan } = usePersonalPlan();
  const { data: yesterdayMeals } = useYesterdayMeals(selectedDate);
  const [repeatingType, setRepeatingType] = useState<MealType | null>(null);
  const beginMeal = () => {
    useMealReviewStore.getState().reset();
    useMealReviewStore.getState().setLoggedAt(loggedAtForDate(selectedDate));
  };
  const { showTextVoice, showFavorites, closeTextVoice, closeFavorites } =
    useQuickLogStore();
  const [showTextVoiceModal, setShowTextVoiceModal] = useState(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showMasterPlanModal, setShowMasterPlanModal] = useState(false);
  const [showMasterPlanBuilder, setShowMasterPlanBuilder] = useState(false);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealWithItems | null>(null);
  const [showDays, setShowDays] = useState(false);
  const [activeMealType, setActiveMealType] = useState<MealType>("almuerzo");

  const { data, error, isLoading, isRefetching, refetch } =
    useDailyNutrition(selectedDate);
  const {
    totalMl,
    targetMl,
    addWater,
    isAdding,
    removeWater,
    isRemoving,
    canRemoveWater,
  } = useWaterTracker(selectedDate);
  const { burnedCalories, steps, logActivity } = useActivitySync(selectedDate);
  useAdaptiveReminders();

  const adjustedGoals = useMemo(() => {
    return adjustGoalsForActivity(
      {
        calories: data?.goal.calories ?? 2000,
        proteinG: data?.goal.protein_g ?? 140,
        carbsG: data?.goal.carbs_g ?? 220,
        fatG: data?.goal.fat_g ?? 65,
      },
      burnedCalories
    );
  }, [data?.goal, burnedCalories]);

  const isToday = getDateKey(selectedDate) === getDateKey(new Date());

  const changeDay = (delta: number) => {
    setSelectedDate((current) => {
      const nextDate = new Date(current);
      nextDate.setDate(nextDate.getDate() + delta);
      return getDateKey(nextDate) > getDateKey(new Date()) ? new Date() : nextDate;
    });
  };

  const handleAddMeal = (mealType: MealType) => {
    beginMeal();
    setActiveMealType(mealType);
    router.push({
      pathname: "/(tabs)/record",
      params: { mealType, date: getDateKey(selectedDate) },
    });
  };

  const handleRepeatYesterday = async (yesterdayMeal: YesterdayMealOption) => {
    if (!user) {
      showAlert("Iniciar sesión", "Inicia sesión para registrar comidas.");
      return;
    }
    setRepeatingType(yesterdayMeal.meal_type);
    try {
      const items: DetectedFoodItem[] = yesterdayMeal.items.map((i, idx) => ({
        id: `repeat_${Date.now()}_${idx}`,
        food: i.food_name,
        grams: i.grams,
        unit: i.unit || "g",
        calories: i.calories,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        confidence: 1.0,
        nutrition_reference: i.nutrition_reference,
      }));

      await saveMealToDatabase({
        userId: user.id,
        mealType: yesterdayMeal.meal_type,
        imagePath: null,
        items,
        totals: {
          calories: yesterdayMeal.total_calories,
          protein: yesterdayMeal.total_protein,
          carbs: yesterdayMeal.total_carbs,
          fat: yesterdayMeal.total_fat,
        },
        notes: `Repetido de ayer: ${yesterdayMeal.summaryLabel}`,
        loggedAt: new Date(loggedAtForDate(selectedDate)),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dailyNutrition"] }),
        queryClient.invalidateQueries({ queryKey: ["weeklyStats"] }),
        queryClient.invalidateQueries({ queryKey: ["recentMeals"] }),
        queryClient.invalidateQueries({ queryKey: ["userStreak"] }),
      ]);
      showToast({
        type: "success",
        title: "¡Guardado en 1 toque!",
        message: `${yesterdayMeal.summaryLabel} (${Math.round(yesterdayMeal.total_calories)} kcal)`,
      });
    } catch (err: any) {
      showAlert("Error", err?.message || "No se pudo guardar la comida.");
    } finally {
      setRepeatingType(null);
    }
  };

  const handleCustomizeYesterday = (yesterdayMeal: YesterdayMealOption) => {
    beginMeal();
    useMealReviewStore.getState().loadFavoriteCombo(yesterdayMeal, yesterdayMeal.meal_type);
    router.push("/meal/review");
  };

  const handleSuggestMeal = (mealType: MealType) => {
    const mealLabel =
      mealType === "desayuno"
        ? "Desayuno"
        : mealType === "almuerzo"
        ? "Almuerzo"
        : mealType === "cena"
        ? "Once / Cena"
        : "Colación";
    const remainingCal = Math.max(
      0,
      adjustedGoals.calories - (data?.consumed.calories || 0)
    );
    const remainingProt = Math.max(
      0,
      adjustedGoals.proteinG - (data?.consumed.protein || 0)
    );
    const calText = Math.round(remainingCal).toLocaleString("es-CL");
    const protText = Math.round(remainingProt).toLocaleString("es-CL");

    router.push({
      pathname: "/coach",
      params: {
        initialPrompt: `Hola Coach, sugiéreme 2 opciones rápidas de ${mealLabel}. Me quedan ${calText} kcal disponibles y ${protText} g de proteína por cubrir hoy.`,
      },
    });
  };

  const distinctMoments = useMemo(() => {
    return new Set((data?.meals || []).map((m) => m.meal_type)).size;
  }, [data?.meals]);

  const totalFoodsCount = useMemo(() => {
    return (data?.meals || []).reduce(
      (acc, m) => acc + (m.items?.length || 0),
      0
    );
  }, [data?.meals]);

  const formattedDate = selectedDate.toLocaleDateString("es-CL", {
    timeZone: APP_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <>
      <OfflineBanner />
      <ScrollView
        testID="dashboard-scroll"
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <DashboardHeader
          firstName={profile?.full_name ? profile.full_name.split(" ")[0] : null}
          isDark={isDark}
          selectedDate={selectedDate}
          formattedDate={formattedDate}
          isToday={isToday}
          showDays={showDays}
          onToggleDark={toggleDark}
          onOpenGuide={() => setShowGuideModal(true)}
          onOpenStreak={() => setShowStreakModal(true)}
          onChangeDay={changeDay}
          onToggleShowDays={() => setShowDays((value) => !value)}
          onSelectDate={setSelectedDate}
          onResetToday={() => setSelectedDate(new Date())}
        />

        {isLoading ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loaderText}>Cargando tu progreso...</Text>
          </View>
        ) : error ? (
          <StateCard
            title="No pudimos cargar tu día"
            message="Revisa tu conexión e inténtalo de nuevo. Tus registros guardados siguen en tu cuenta."
            onRetry={() => void refetch()}
          />
        ) : (
          <>
            {/* Resumen Diario: Calorías y Macronutrientes primero */}
            <DailySummary
              calorieGoal={data?.goal.calories ?? 2000}
              calories={data?.consumed.calories ?? 0}
              protein={data?.consumed.protein ?? 0}
              proteinGoal={data?.goal.protein_g ?? 140}
              carbs={data?.consumed.carbs ?? 0}
              carbsGoal={data?.goal.carbs_g ?? 220}
              fat={data?.consumed.fat ?? 0}
              fatGoal={data?.goal.fat_g ?? 65}
              burnedCalories={burnedCalories}
              onExercisePress={() => setShowActivityModal(true)}
            />

            {/* Widget de Hidratación compacto con acción de deshacer */}
            <WaterCard
              totalMl={totalMl}
              targetMl={targetMl}
              onAddWater={async (ml) => {
                try {
                  await addWater(ml);
                } catch {
                  showAlert(
                    "Agua",
                    "No se pudo guardar. Revisa la conexión.",
                  );
                }
              }}
              onRemoveWater={async () => {
                try {
                  await removeWater(250);
                } catch {
                  showAlert(
                    "Agua",
                    "No se pudo actualizar el registro.",
                  );
                }
              }}
              canRemoveWater={canRemoveWater}
              loading={isAdding || isRemoving}
            />
            {/* Comidas del Día */}
            <View style={styles.mealsHeading}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text accessibilityRole="header" style={styles.mealsHeaderTitle}>
                  Tus comidas
                </Text>
                <Text style={styles.mealsDescription}>
                  {distinctMoments > 0
                    ? `${distinctMoments} de 4 momentos · ${totalFoodsCount} ${totalFoodsCount === 1 ? "alimento" : "alimentos"}`
                    : "Toca + en cualquier comida o usa los atajos rápidos"}
                </Text>
              </View>
              <View style={styles.mealsHeadingActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Añadir comida a este día"
                  activeOpacity={0.85}
                  onPress={() => {
                    beginMeal();
                    router.push("/(tabs)/record");
                  }}
                  style={styles.addMealPill}
                >
                  <Plus size={15} color="#FFFFFF" strokeWidth={2.6} />
                  <Text style={styles.addMealPillText}>Añadir</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Ver tendencias de alimentación"
                  onPress={() => router.push("/(tabs)/history")}
                  style={styles.progressLink}
                >
                  <Text style={styles.progressLinkText}>Progreso</Text>
                  <ArrowUpRight size={15} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.mealGrid}>
              {(["desayuno", "almuerzo", "cena", "snack"] as MealType[]).map(
                (type) => (
                  <View
                    key={type}
                    style={[
                      styles.mealGridItem,
                      wide && styles.mealGridItemWide,
                    ]}
                  >
                    <MealCard
                      mealType={type}
                      meals={data?.meals || []}
                      onAddPress={handleAddMeal}
                      onMealPress={(meal) => setEditingMeal(meal)}
                      onSuggestMeal={handleSuggestMeal}
                      yesterdayMeal={yesterdayMeals?.[type]}
                      onRepeatYesterday={handleRepeatYesterday}
                      onCustomizeYesterday={handleCustomizeYesterday}
                      isRepeating={repeatingType === type}
                    />
                  </View>
                ),
              )}
            </View>

            <DashboardQuickActions
              onCamera={() => {
                beginMeal();
                router.push("/meal/camera");
              }}
              onTextVoice={() => {
                beginMeal();
                setShowTextVoiceModal(true);
              }}
              onBarcode={() => {
                beginMeal();
                router.push("/meal/barcode");
              }}
              onFavorites={() => {
                beginMeal();
                setShowFavoritesModal(true);
              }}
            />

            <View style={[styles.summaryLayout, wide && isToday && styles.summaryWide]}>
              {isToday && (
                <View style={styles.summaryMain}>
                  {/* Smart Coach Proactivo + Audio-Cierre del Día */}
                  <SmartCoachCard
                    userName={profile?.full_name}
                    consumedCalories={data?.consumed.calories || 0}
                    goalCalories={adjustedGoals.calories}
                    remainingCalories={adjustedGoals.calories - (data?.consumed.calories || 0)}
                    consumedProtein={data?.consumed.protein || 0}
                    goalProtein={adjustedGoals.proteinG}
                    remainingProtein={adjustedGoals.proteinG - (data?.consumed.protein || 0)}
                    waterMl={totalMl}
                    targetWaterMl={targetMl}
                    mealCount={data?.meals.length || 0}
                    onAskCoach={(prompt) => {
                      router.push({
                        pathname: "/coach",
                        params: { initialPrompt: prompt },
                      });
                    }}
                  />
                </View>
              )}
              <View
                style={[styles.summarySide, wide && isToday && styles.summarySideWide]}
              >
                <DashboardAssistantBanners
                  onOpenCoach={() => router.push("/coach")}
                  onOpenRecipes={() => router.push("/recipes")}
                  onOpenPlanner={() => router.push("/recipes/planner" as any)}
                  onOpenShopping={() => router.push("/recipes/shopping-list")}
                />

                {/* Plan Maestro + Checklist Diario */}
                <MasterPlanCard
                  plan={personalPlan ?? null}
                  selectedDate={selectedDate}
                  onOpenPlan={() => setShowMasterPlanModal(true)}
                  onOpenBuilder={() => setShowMasterPlanBuilder(true)}
                />
              </View>
            </View>

            <View style={styles.bottomSpacer} />
          </>
        )}
      </ScrollView>

      <Suspense fallback={null}>
        {/* Modal de Texto / Voz */}
        {(showTextVoiceModal || showTextVoice) && (
          <TextVoiceModal
            visible={showTextVoiceModal || showTextVoice}
            mealType={activeMealType}
            onClose={() => {
              setShowTextVoiceModal(false);
              closeTextVoice();
            }}
          />
        )}

        {/* Modal de Comidas Frecuentes */}
        {(showFavoritesModal || showFavorites) && (
          <FavoritesModal
            visible={showFavoritesModal || showFavorites}
            onClose={() => {
              setShowFavoritesModal(false);
              closeFavorites();
            }}
          />
        )}

        {/* Modal de Actividad Física y Apple Health */}
        {showActivityModal && (
          <ActivityModal
            visible={showActivityModal}
            currentBurned={burnedCalories}
            currentSteps={steps}
            onClose={() => setShowActivityModal(false)}
            onSave={async (cal, st) => {
              await logActivity({ calories: cal, steps: st });
            }}
          />
        )}

        {/* Modal de Mi Plan Maestro */}
        {showMasterPlanModal && (
          <MasterPlanModal
            visible={showMasterPlanModal}
            selectedDate={selectedDate}
            onClose={() => setShowMasterPlanModal(false)}
            onOpenBuilder={() => {
              setShowMasterPlanModal(false);
              setShowMasterPlanBuilder(true);
            }}
          />
        )}

        {/* Asistente / Editor de Plan Maestro */}
        {showMasterPlanBuilder && (
          <MasterPlanBuilderModal
            visible={showMasterPlanBuilder}
            existingPlan={personalPlan ?? null}
            onClose={() => setShowMasterPlanBuilder(false)}
          />
        )}

        {/* Modal para editar o eliminar una comida ya guardada */}
        {editingMeal && (
          <SavedMealDetailModal
            meal={editingMeal}
            visible={!!editingMeal}
            onClose={() => setEditingMeal(null)}
            onChanged={async () => {
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["dailyNutrition"] }),
                queryClient.invalidateQueries({ queryKey: ["weeklyStats"] }),
                queryClient.invalidateQueries({ queryKey: ["qualityAndWaterStats"] }),
                queryClient.invalidateQueries({ queryKey: ["recentMeals"] }),
                queryClient.invalidateQueries({ queryKey: ["userStreak"] }),
              ]);
            }}
          />
        )}

        {/* Modal de Racha de Hábitos (Fase 3) */}
        {showStreakModal && (
          <StreakModal
            visible={showStreakModal}
            onClose={() => setShowStreakModal(false)}
            onLogMealPress={() => {
              beginMeal();
              router.push({
                pathname: "/meal/camera",
                params: { suggestedMealType: "almuerzo" },
              });
            }}
          />
        )}

        {/* Modal de Guía de la App y Explicación de Botones */}
        {showGuideModal && (
          <AppGuideModal
            visible={showGuideModal}
            onClose={() => setShowGuideModal(false)}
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
  content: { ...layout.page, maxWidth: 820, alignSelf: "center" },
  summaryLayout: { gap: 0 },
  summaryWide: { flexDirection: "row", gap: 24, alignItems: "flex-start" },
  summaryMain: { flex: 1, minWidth: 0, width: "100%" },
  summarySide: { width: "100%" },
  summarySideWide: { width: 300 },
  mealGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  mealGridItem: { width: "100%", minWidth: 0 },
  mealGridItemWide: { width: "48%" },
  mealsHeading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 4,
    marginBottom: 18,
  },
  mealsDescription: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  mealsHeadingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addMealPill: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    borderRadius: 13,
    backgroundColor: colors.primary,
  },
  addMealPillText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "800",
  },
  progressLink: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    borderRadius: 13,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  progressLinkText: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  loaderContainer: {
    paddingVertical: 60,
    alignItems: "center",
  },
  loaderText: {
    marginTop: 12,
    fontSize: 13,
    color: colors.textSecondary,
  },
  mealsHeaderTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.5,
  },
  bottomSpacer: {
    height: 40,
  },
});
