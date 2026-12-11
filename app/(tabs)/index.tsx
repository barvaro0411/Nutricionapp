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
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ChefHat,
  Camera,
  Mic,
  Barcode,
  Star,
  Target,
  HelpCircle,
  Plus,
  ArrowUpRight,
  Moon,
  Sun,
} from "lucide-react-native";
import { useThemeStore } from "@/stores/useThemeStore";
import { useDailyNutrition } from "@/hooks/useDailyNutrition";
import { useWaterTracker } from "@/hooks/useWaterTracker";
import { useYesterdayMeals, YesterdayMealOption } from "@/hooks/useYesterdayMeal";
import { useActivitySync } from "@/hooks/useActivitySync";
import { useAdaptiveReminders } from "@/hooks/useAdaptiveReminders";
import { useAiConsent } from "@/hooks/useAiConsent";
import { saveMealToDatabase } from "@/services/mealService";
import { DailySummary } from "@/components/dashboard/DailySummary";
import { DayStrip } from "@/components/dashboard/DayStrip";
import { MealCard } from "@/components/dashboard/MealCard";
import { WaterCard } from "@/components/dashboard/WaterCard";
import { StreakBadge } from "@/components/dashboard/StreakBadge";
import { SmartCoachCard } from "@/components/dashboard/SmartCoachCard";
import { MasterPlanCard } from "@/components/dashboard/MasterPlanCard";
import { OfflineBanner } from "@/components/common/OfflineBanner";
import { AiConsentModal } from "@/components/common/AiConsentModal";
import { useAuthStore } from "@/stores/useAuthStore";
import { StateCard } from "@/components/common/AppUI";
import { colors, shadows, layout } from "@/constants/colors";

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
  const wide = width >= 900;
  const compact = width < 380;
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
  const [pendingAiAction, setPendingAiAction] = useState<"camera" | "voice" | null>(null);
  const [editingMeal, setEditingMeal] = useState<MealWithItems | null>(null);
  const [showDays, setShowDays] = useState(false);
  const [activeMealType, setActiveMealType] = useState<MealType>("almuerzo");
  const { hasConsent, setConsent, isUpdating: isUpdatingConsent } = useAiConsent();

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

  const openAiRegistration = (action: "camera" | "voice") => {
    beginMeal();
    if (action === "camera") {
      router.push("/meal/camera");
    } else {
      setShowTextVoiceModal(true);
    }
  };

  const handleAiRegistration = (action: "camera" | "voice") => {
    if (hasConsent) {
      openAiRegistration(action);
    } else {
      setPendingAiAction(action);
    }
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
        {/* Encabezado con Saludo, Guía y Racha */}
        <View style={styles.topHeader}>
          <View style={styles.greetingWrap}>
            <Text accessibilityRole="header" style={styles.greetingTitle}>
              {profile?.full_name
                ? `Hola, ${profile.full_name.split(" ")[0]}`
                : "Tu diario"}
            </Text>
            {personalPlan && (
              <TouchableOpacity
                onPress={() => setShowMasterPlanModal(true)}
                activeOpacity={0.7}
                style={styles.headerPlanPill}
                accessibilityRole="button"
                accessibilityLabel={`Plan Maestro activo: ${personalPlan.user.objectiveTitle}`}
              >
                <View style={styles.headerPlanDot} />
                <Target size={13} color={colors.primaryDark} />
                <Text style={styles.headerPlanPillText} numberOfLines={1}>
                  {personalPlan.user.objectiveTitle}
                </Text>
                <ChevronRight size={13} color={colors.primaryDark} />
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.headerRightActions}>
            <TouchableOpacity
              style={styles.helpGuideBtn}
              onPress={toggleDark}
              activeOpacity={0.8}
              accessibilityLabel={
                isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
              }
              accessibilityRole="button"
            >
              {isDark ? (
                <Sun size={18} color={colors.primary} />
              ) : (
                <Moon size={18} color={colors.primary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.helpGuideBtn}
              onPress={() => setShowGuideModal(true)}
              activeOpacity={0.8}
              accessibilityLabel="¿Cómo funciona la app?"
              accessibilityRole="button"
            >
              <HelpCircle size={18} color={colors.primary} />
            </TouchableOpacity>
            <StreakBadge onPress={() => setShowStreakModal(true)} />
          </View>
        </View>

        <View style={[styles.dayControls, wide && styles.dayControlsWide]}>
          <View style={[styles.dateSelector, wide && styles.dateSelectorWide]}>
            <View style={styles.dateRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Día anterior"
                style={styles.dateArrow}
                onPress={() => changeDay(-1)}
              >
                <ChevronLeft size={18} color={colors.text} />
              </TouchableOpacity>
              <View style={styles.dateCenter}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Elegir fecha del diario"
                  accessibilityState={{ expanded: showDays }} aria-expanded={showDays}
                  onPress={() => setShowDays((value) => !value)} style={styles.datePickerButton}>
                  <CalendarDays size={16} color={colors.primary} />
                  <View style={styles.dateCopy}>
                    <Text style={styles.dateTitle}>
                      {isToday ? `Hoy, ${selectedDate.toLocaleDateString("es-CL", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short" })}` : formattedDate}
                    </Text>
                  </View>
                  {showDays ? <ChevronUp size={15} color={colors.textSecondary} /> : <ChevronDown size={15} color={colors.textSecondary} />}
                </TouchableOpacity>
                {!isToday && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Volver a hoy"
                    onPress={() => setSelectedDate(new Date())}
                  >
                    <Text style={styles.todayLink}>Volver a hoy</Text>
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Día siguiente"
                style={[styles.dateArrow, isToday && styles.dateArrowDisabled]}
                onPress={() => !isToday && changeDay(1)}
                disabled={isToday}
              >
                <ChevronRight
                  size={18}
                  color={isToday ? colors.textMuted : colors.text}
                />
              </TouchableOpacity>
            </View>
            {showDays && <DayStrip date={selectedDate} onSelect={setSelectedDate} />}
          </View>

          <View style={[styles.registerActions, wide && styles.registerActionsWide]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Añadir comida a este día"
              activeOpacity={0.85}
              onPress={() => {
                beginMeal();
                router.push({ pathname: "/(tabs)/record", params: { date: getDateKey(selectedDate) } });
              }}
              style={styles.addMealAction}
            >
              <Plus size={21} color="#FFFFFF" />
              <Text style={styles.addMealTitle}>Registrar comida</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Registrar con foto"
              activeOpacity={0.8}
              onPress={() => handleAiRegistration("camera")}
              style={styles.photoAction}
            >
              <Camera size={19} color={colors.primaryDark} />
              <Text style={styles.photoActionText}>Foto IA</Text>
            </TouchableOpacity>
          </View>
        </View>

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
            <View style={[styles.overviewGrid, wide && styles.overviewGridWide]}>
              <View style={[styles.overviewEnergy, wide && styles.overviewEnergyWide]}>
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
              </View>

              <View style={[styles.overviewWater, wide && styles.overviewWaterWide]}>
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
                  wide={wide}
                />
              </View>
            </View>
            {/* Comidas del Día */}
            <View style={styles.mealsHeading}>
              <View>
                <Text accessibilityRole="header" style={styles.mealsHeaderTitle}>
                  Tus comidas
                </Text>
                <Text style={styles.mealsDescription}>
                  {distinctMoments > 0
                    ? `${distinctMoments} de 4 momentos · ${totalFoodsCount} ${totalFoodsCount === 1 ? "alimento" : "alimentos"}`
                    : "Sin registros aún en este día"}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Ver tendencias de alimentación"
                onPress={() => router.push("/(tabs)/history")}
                style={styles.progressLink}
              >
                <Text style={styles.progressLinkText}>Ver progreso</Text>
                <ArrowUpRight size={16} color={colors.primary} />
              </TouchableOpacity>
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

            <View style={styles.quickActionsBar}>
              <TouchableOpacity
                style={styles.quickActionBtn}
                accessibilityRole="button"
                accessibilityLabel="Registrar con texto o voz"
                onPress={() => handleAiRegistration("voice")}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.quickActionIconWrap,
                    { backgroundColor: colors.proteinLight },
                  ]}
                >
                  <Mic size={18} color={colors.protein} />
                </View>
                <Text style={styles.quickActionText}>Texto/Voz</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickActionBtn}
                accessibilityRole="button"
                accessibilityLabel="Registrar con código de barras"
                onPress={() => {
                  beginMeal();
                  router.push("/meal/barcode");
                }}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.quickActionIconWrap,
                    { backgroundColor: colors.fatLight },
                  ]}
                >
                  <Barcode size={18} color={colors.fat} />
                </View>
                <Text style={styles.quickActionText}>Código</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickActionBtn}
                accessibilityRole="button"
                accessibilityLabel="Registrar comida frecuente"
                onPress={() => {
                  beginMeal();
                  setShowFavoritesModal(true);
                }}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.quickActionIconWrap,
                    { backgroundColor: colors.carbsLight },
                  ]}
                >
                  <Star size={18} color={colors.carbs} />
                </View>
                <Text style={styles.quickActionText}>Frecuentes</Text>
              </TouchableOpacity>
            </View>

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
                {/* Banner Destacado: Coach Nutricional IA y Recetas (Fase 3) */}
                <View style={[styles.assistantBannersRow, (compact || (wide && isToday)) && styles.assistantBannersStack]}>
                  <TouchableOpacity
                    style={styles.coachBanner}
                    accessibilityRole="button"
                    accessibilityLabel="Hablar con el coach"
                    onPress={() => router.push("/coach")}
                    activeOpacity={0.85}
                  >
                    <View style={styles.bannerIconBadge}>
                      <Sparkles size={18} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.coachBannerTitle}>Coach IA</Text>
                      <Text style={styles.coachBannerDesc}>
                        ¿Qué comer hoy?
                      </Text>
                    </View>
                    <ChevronRight size={16} color={colors.textMuted} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.recipesBanner}
                    accessibilityRole="button"
                    accessibilityLabel="Explorar recetas"
                    onPress={() => router.push("/recipes")}
                    activeOpacity={0.85}
                  >
                    <View
                      style={[
                        styles.bannerIconBadge,
                        { backgroundColor: colors.carbsLight },
                      ]}
                    >
                      <ChefHat size={18} color={colors.carbs} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recipesBannerTitle}>Recetas y Plan</Text>
                      <Text style={styles.recipesBannerDesc}>
                        Plan semanal y feria
                      </Text>
                    </View>
                    <ChevronRight size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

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

      <AiConsentModal
        visible={pendingAiAction !== null}
        isUpdating={isUpdatingConsent}
        onCancel={() => setPendingAiAction(null)}
        onViewPrivacy={() => {
          setPendingAiAction(null);
          router.push("/legal");
        }}
        onAccept={async () => {
          if (!pendingAiAction) return;
          try {
            await setConsent(true);
            setPendingAiAction(null);
            openAiRegistration(pendingAiAction);
          } catch {
            showAlert("Permiso de IA", "No se pudo guardar tu autorización. Intenta de nuevo.");
          }
        }}
      />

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
  content: { ...layout.page, maxWidth: 1080, paddingHorizontal: 16, paddingTop: 14 },
  dayControls: { gap: 10, marginBottom: 14 },
  dayControlsWide: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  overviewGrid: { gap: 12, marginBottom: 18 },
  overviewGridWide: { flexDirection: "row", alignItems: "stretch", gap: 16 },
  overviewEnergy: { minWidth: 0 },
  overviewEnergyWide: { flex: 1 },
  overviewWater: { minWidth: 0 },
  overviewWaterWide: { width: 340 },
  summaryLayout: { gap: 0 },
  summaryWide: { flexDirection: "row", gap: 24, alignItems: "flex-start" },
  summaryMain: { flex: 1, minWidth: 0, width: "100%" },
  summarySide: { width: "100%" },
  summarySideWide: { width: 300 },
  mealGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  mealGridItem: { width: "100%", minWidth: 0 },
  mealGridItemWide: { width: "48%" },
  todayLink: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: "600",
    minHeight: 44,
    paddingVertical: 12,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  helpGuideBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  greetingWrap: {
    flex: 1,
    marginRight: 10,
  },
  greetingTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.8,
  },
  headerPlanPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  headerPlanDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  headerPlanPillText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.primaryDark,
    maxWidth: 240,
  },
  dateSelector: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  dateSelectorWide: { flex: 1, maxWidth: 420 },
  dateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  registerActions: { flexDirection: "row", gap: 8 },
  registerActionsWide: { width: 360 },
  addMealAction: {
    flex: 1,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.forest,
    borderRadius: 15,
  },
  addMealTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", flexShrink: 1 },
  photoAction: {
    minHeight: 52,
    flexDirection: "row",
    gap: 7,
    borderRadius: 15,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  photoActionText: { color: colors.primaryDark, fontSize: 14, fontWeight: "800" },
  mealsHeading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 },
  mealsDescription: { color: colors.textSecondary, fontSize: 12, marginTop: 5 },
  progressLink: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.primaryLight },
  progressLinkText: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  dateArrow: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    justifyContent: "center",
    alignItems: "center",
  },
  dateArrowDisabled: {
    opacity: 0.3,
  },
  dateCenter: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  dateTitle: {
    textAlign: "center",
    fontSize: 14.5,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.3,
  },
  datePickerButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, maxWidth: "100%" },
  dateCopy: { flexShrink: 1 },
  assistantBannersRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  assistantBannersStack: {
    flexDirection: "column",
  },
  coachBanner: {
    flex: 1,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  bannerIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  coachBannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.2,
  },
  coachBannerDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
    fontWeight: "500",
  },
  recipesBanner: {
    flex: 1,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  recipesBannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.2,
  },
  recipesBannerDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
    fontWeight: "500",
  },
  masterPlanBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
    marginBottom: 14,
    gap: 12,
  },
  masterPlanBadge: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  masterPlanTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
  },
  masterPlanPill: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  masterPlanPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  masterPlanSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: "500",
  },
  quickActionsBar: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    marginBottom: 14,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  quickActionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  quickActionText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.1,
  },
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
