import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ChevronDown,
  ChevronUp,
  Sparkles,
  Minus,
  Plus,
  Info,
  Check,
} from "lucide-react-native";
import { AppButton, ChoiceBar, PageBackHeader } from "@/components/common/AppUI";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "@/stores/useAuthStore";
import { colors, layout } from "@/constants/colors";
import {
  Gender,
  ActivityLevel,
  Objective,
  DietaryRestriction,
  normalizeCustomAllergies,
} from "@/types/profile";
import { useDietaryPreferences } from "@/hooks/useDietaryPreferences";
import { DietaryPreferencesSection } from "@/components/common/DietaryPreferencesSection";
import { parseDecimal } from "@/utils/dates";
import { calculateBMR, calculateTDEE, calculateNutritionGoals } from "@/utils/nutritionCalculator";

export default function ProfileSetupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ fromSettings?: string }>();
  const isFromSettings = params.fromSettings === "true";
  const { profile } = useAuthStore();
  const { restrictions: savedRestrictions, customAllergies: savedCustomAllergies } =
    useDietaryPreferences();

  const [gender, setGender] = useState<Gender>(profile?.gender || "male");
  const [age, setAge] = useState(profile?.age ? String(profile.age) : "28");
  const [heightCm, setHeightCm] = useState(profile?.height_cm ? String(profile.height_cm) : "175");
  const [weightKg, setWeightKg] = useState(profile?.current_weight_kg ? String(profile.current_weight_kg) : "75");
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    profile?.activity_level || "moderate"
  );
  const [objective, setObjective] = useState<Objective>(profile?.objective || "lose_weight");
  const [draftRestrictions, setDraftRestrictions] = useState<DietaryRestriction[]>(savedRestrictions);
  const [draftCustomAllergies, setDraftCustomAllergies] = useState<string[]>(savedCustomAllergies);
  const [showDietary, setShowDietary] = useState(
    savedRestrictions.length > 0 || savedCustomAllergies.length > 0
  );
  const dietaryTouchedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (dietaryTouchedRef.current) return;
    setDraftRestrictions(savedRestrictions);
    setDraftCustomAllergies(savedCustomAllergies);
    if (savedRestrictions.length > 0 || savedCustomAllergies.length > 0) {
      setShowDietary(true);
    }
  }, [savedRestrictions, savedCustomAllergies]);

  const toggleDraftRestriction = (restriction: DietaryRestriction) => {
    dietaryTouchedRef.current = true;
    setDraftRestrictions((prev) =>
      prev.includes(restriction) ? prev.filter((item) => item !== restriction) : [...prev, restriction]
    );
  };

  const addDraftCustomAllergy = (term: string) => {
    dietaryTouchedRef.current = true;
    setDraftCustomAllergies((prev) => normalizeCustomAllergies([...prev, term]));
  };

  const removeDraftCustomAllergy = (term: string) => {
    dietaryTouchedRef.current = true;
    setDraftCustomAllergies((prev) => prev.filter((item) => item !== term));
  };

  // Steppers para ajustes rápidos táctiles
  const handleAdjustValue = (
    currentValue: string,
    delta: number,
    min: number,
    max: number,
    isFloat = false
  ): string => {
    const parsed = parseDecimal(currentValue) || min;
    const next = Math.max(min, Math.min(max, parsed + delta));
    return isFloat ? String(Math.round(next * 10) / 10) : String(Math.round(next));
  };

  // Cálculos en vivo reactivos
  const parsedAge = parseDecimal(age);
  const parsedHeight = parseDecimal(heightCm);
  const parsedWeight = parseDecimal(weightKg);

  const isAgeValid = Number.isInteger(parsedAge) && parsedAge >= 14 && parsedAge <= 100;
  const isHeightValid = !isNaN(parsedHeight) && parsedHeight >= 100 && parsedHeight <= 240;
  const isWeightValid = !isNaN(parsedWeight) && parsedWeight >= 30 && parsedWeight <= 300;
  const canCalculate = isAgeValid && isHeightValid && isWeightValid;

  const livePreview = useMemo(() => {
    if (!canCalculate) return null;

    const heightM = parsedHeight / 100;
    const bmi = Math.round((parsedWeight / (heightM * heightM)) * 10) / 10;
    let bmiCategory = { label: "Saludable", color: colors.primaryDark, bg: colors.primaryLight };
    if (bmi < 18.5) {
      bmiCategory = { label: "Bajo peso", color: colors.warning, bg: colors.warningLight };
    } else if (bmi < 25) {
      bmiCategory = { label: "Saludable", color: colors.primaryDark, bg: colors.primaryLight };
    } else if (bmi < 30) {
      bmiCategory = { label: "Sobrepeso leve", color: colors.warning, bg: colors.warningLight };
    } else {
      bmiCategory = { label: "Obesidad", color: colors.danger, bg: colors.dangerLight };
    }

    const bmr = calculateBMR(parsedWeight, parsedHeight, parsedAge, gender);
    const tdee = calculateTDEE(bmr, activityLevel);

    let targetCalories = tdee;
    let objectiveBadge = "Mantenimiento";
    if (objective === "lose_weight") {
      targetCalories = Math.max(1200, tdee - Math.min(500, Math.round(tdee * 0.2)));
      objectiveBadge = "Déficit moderado (-20%)";
    } else if (objective === "gain_muscle") {
      targetCalories = Math.round(tdee * 1.1);
      objectiveBadge = "Superávit controlado (+10%)";
    }

    return {
      bmi,
      bmiCategory,
      bmr,
      tdee,
      targetCalories,
      objectiveBadge,
      waterMl: Math.round(parsedWeight * 35),
    };
  }, [canCalculate, parsedAge, parsedHeight, parsedWeight, gender, activityLevel, objective]);

  const handleCalculateGoals = () => {
    if (!isAgeValid) {
      setError("Ingresa una edad válida (entre 14 y 100 años).");
      return;
    }
    if (!isHeightValid) {
      setError("Ingresa una estatura válida en centímetros (entre 100 y 240 cm).");
      return;
    }
    if (!isWeightValid) {
      setError("Ingresa un peso válido en kilogramos (entre 30 y 300 kg).");
      return;
    }

    setError(null);

    const calculatedGoals = calculateNutritionGoals({
      fullName: profile?.full_name || "Usuario",
      gender,
      age: parsedAge,
      heightCm: parsedHeight,
      weightKg: parsedWeight,
      activityLevel,
      objective,
    });

    router.push({
      pathname: "/(onboarding)/goals-review",
      params: {
        gender,
        age: parsedAge.toString(),
        heightCm: parsedHeight.toString(),
        weightKg: parsedWeight.toString(),
        activityLevel,
        objective,
        calories: calculatedGoals.calories.toString(),
        proteinG: calculatedGoals.proteinG.toString(),
        carbsG: calculatedGoals.carbsG.toString(),
        fatG: calculatedGoals.fatG.toString(),
        dietaryRestrictions: JSON.stringify(draftRestrictions),
        customAllergies: JSON.stringify(draftCustomAllergies),
        fromSettings: isFromSettings ? "true" : undefined,
      },
    });
  };

  const handleBack = () => {
    if (isFromSettings) {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/(tabs)/settings");
      }
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)");
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 16) }]} keyboardShouldPersistTaps="handled">
      <PageBackHeader title={isFromSettings ? "Recalcular metas" : "Configura tu perfil"} backLabel={isFromSettings ? "Volver a ajustes" : "Volver"} onBack={handleBack} />
      {!isFromSettings && <Text style={styles.stepIndicator}>Paso 1 de 2 · Medidas y objetivo</Text>}
      <Text style={styles.subtitle}>Usamos tus medidas y actividad para estimar una meta que puedes ajustar después.</Text>

      {/* Tarjeta de Previsualización Inteligente en Tiempo Real */}
      {livePreview && (
        <View style={styles.liveCard}>
          <View style={styles.liveCardHeader}>
            <View style={styles.liveCardTitleRow}>
              <Sparkles size={16} color={colors.primaryDark} />
              <Text style={styles.liveCardTitle}>Estimación en tiempo real</Text>
            </View>
            <View style={[styles.bmiPill, { backgroundColor: livePreview.bmiCategory.bg }]}>
              <Text style={[styles.bmiPillText, { color: livePreview.bmiCategory.color }]}>
                IMC {livePreview.bmi} · {livePreview.bmiCategory.label}
              </Text>
            </View>
          </View>

          <View style={styles.liveMetricsGrid}>
            <View style={styles.liveMetricItem}>
              <Text style={styles.liveMetricLabel}>GASTO TOTAL (TDEE)</Text>
              <Text style={styles.liveMetricValue}>{livePreview.tdee} kcal</Text>
              <Text style={styles.liveMetricSub}>Basal: {livePreview.bmr} kcal</Text>
            </View>

            <View style={styles.liveMetricDivider} />

            <View style={styles.liveMetricItem}>
              <Text style={styles.liveMetricLabel}>META CALÓRICA</Text>
              <Text style={[styles.liveMetricValue, { color: colors.primaryDark }]}>
                {livePreview.targetCalories} kcal
              </Text>
              <Text style={styles.liveMetricSub}>{livePreview.objectiveBadge}</Text>
            </View>
          </View>
        </View>
      )}

      {error && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* 1. SEXO BIOLÓGICO */}
      <View style={styles.section}>
        <View style={styles.sectionLabelRow}>
          <Text style={styles.sectionLabel}>Sexo biológico</Text>
          <View style={styles.infoHintRow}>
            <Info size={13} color={colors.textSecondary} />
            <Text style={styles.infoHintText}>Para la fórmula metabólica</Text>
          </View>
        </View>

        <ChoiceBar
          options={[
            { value: "male", label: "Hombre", accessibilityLabel: "Sexo biológico: Hombre" },
            { value: "female", label: "Mujer", accessibilityLabel: "Sexo biológico: Mujer" },
            { value: "other", label: "Otro / Neutro", accessibilityLabel: "Sexo biológico: Otro / Neutro" },
          ]}
          value={gender}
          onChange={setGender}
          label="Sexo biológico"
        />
      </View>

      {/* 2. MEDIDAS CORPORALES (EDAD, ESTATURA, PESO) */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Medidas corporales</Text>

        <View style={styles.measureCardsRow}>
          {/* Edad */}
          <View style={styles.measureCard}>
            <Text style={styles.measureCardLabel}>EDAD</Text>
            <View style={styles.measureStepperRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Restar 1 año"
                style={styles.stepperBtn}
                onPress={() => setAge(handleAdjustValue(age, -1, 14, 100))}
              >
                <Minus size={14} color={colors.text} />
              </TouchableOpacity>

              <TextInput
                style={styles.measureInput}
                keyboardType="numeric"
                accessibilityLabel="Edad en años"
                value={age}
                onChangeText={setAge}
                maxLength={3}
                placeholder="28"
                selectTextOnFocus
              />

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Sumar 1 año"
                style={styles.stepperBtn}
                onPress={() => setAge(handleAdjustValue(age, 1, 14, 100))}
              >
                <Plus size={14} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.measureUnit}>años</Text>
          </View>

          {/* Estatura */}
          <View style={styles.measureCard}>
            <Text style={styles.measureCardLabel}>ESTATURA</Text>
            <View style={styles.measureStepperRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Restar 1 centímetro"
                style={styles.stepperBtn}
                onPress={() => setHeightCm(handleAdjustValue(heightCm, -1, 100, 240))}
              >
                <Minus size={14} color={colors.text} />
              </TouchableOpacity>

              <TextInput
                style={styles.measureInput}
                keyboardType="numeric"
                accessibilityLabel="Estatura en centímetros"
                value={heightCm}
                onChangeText={setHeightCm}
                maxLength={3}
                placeholder="175"
                selectTextOnFocus
              />

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Sumar 1 centímetro"
                style={styles.stepperBtn}
                onPress={() => setHeightCm(handleAdjustValue(heightCm, 1, 100, 240))}
              >
                <Plus size={14} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.measureUnit}>cm</Text>
          </View>

          {/* Peso Actual */}
          <View style={[styles.measureCard, styles.measureCardHighlight]}>
            <Text style={[styles.measureCardLabel, { color: colors.primaryDark }]}>
              PESO ACTUAL
            </Text>
            <View style={styles.measureStepperRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Restar 0.5 kg"
                style={styles.stepperBtn}
                onPress={() => setWeightKg(handleAdjustValue(weightKg, -0.5, 30, 300, true))}
              >
                <Minus size={14} color={colors.text} />
              </TouchableOpacity>

              <TextInput
                style={[styles.measureInput, { color: colors.primaryDark }]}
                keyboardType="decimal-pad"
                accessibilityLabel="Peso actual en kilogramos"
                value={weightKg}
                onChangeText={setWeightKg}
                maxLength={5}
                placeholder="75"
                selectTextOnFocus
              />

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Sumar 0.5 kg"
                style={styles.stepperBtn}
                onPress={() => setWeightKg(handleAdjustValue(weightKg, 0.5, 30, 300, true))}
              >
                <Plus size={14} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.measureUnit}>kg</Text>
          </View>
        </View>
      </View>

      {/* 3. NIVEL DE ACTIVIDAD FÍSICA */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Nivel de Actividad Semanal</Text>
        <Text style={styles.sectionSublabel}>
          Determina el multiplicador de tu gasto calórico diario.
        </Text>

        {(
          [
            {
              key: "sedentary",
              emoji: "🛋️",
              title: "Sedentario",
              desc: "Trabajo sentado, poco o ningún ejercicio planificado.",
              mult: "x1.2",
            },
            {
              key: "light",
              emoji: "🚶‍♂️",
              title: "Ligero",
              desc: "1 a 2 días de caminata o entrenamiento por semana.",
              mult: "x1.375",
            },
            {
              key: "moderate",
              emoji: "🏃‍♂️",
              title: "Moderado (Recomendado)",
              desc: "3 a 5 días de entrenamiento por semana.",
              mult: "x1.55",
            },
            {
              key: "active",
              emoji: "⚡",
              title: "Activo",
              desc: "6 a 7 días de entrenamiento intenso o labor activa.",
              mult: "x1.725",
            },
            {
              key: "very_active",
              emoji: "🏋️‍♂️",
              title: "Muy Activo",
              desc: "Trabajo físico pesado o entrenamientos dobles.",
              mult: "x1.9",
            },
          ] as const
        ).map((item) => {
          const active = activityLevel === item.key;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${item.title}: ${item.desc}`}
              accessibilityState={{ selected: active }}
              key={item.key}
              style={[styles.cardOption, active && styles.cardOptionActive]}
              onPress={() => setActivityLevel(item.key)}
            >
              <Text style={styles.cardEmoji}>{item.emoji}</Text>
              <View style={styles.cardOptionText}>
                <View style={styles.cardTitleRow}>
                  <Text style={[styles.cardOptionTitle, active && styles.cardOptionTitleActive]}>
                    {item.title}
                  </Text>
                  <Text style={styles.multBadge}>{item.mult}</Text>
                </View>
                <Text style={styles.cardOptionDesc}>{item.desc}</Text>
              </View>
              <View style={[styles.cardOptionRadio, active && styles.cardOptionRadioActive]}>
                {active && <Check size={13} color="#FFFFFF" />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 4. OBJETIVO NUTRICIONAL */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>¿Cuál es tu objetivo?</Text>
        <Text style={styles.sectionSublabel}>
          Ajustaremos el reparto calórico y de macronutrientes a esta meta.
        </Text>

        {(
          [
            {
              key: "lose_weight",
              emoji: "🎯",
              title: "Reducir grasa corporal",
              desc: "Déficit calórico moderado (~20%) con alta proteína para proteger tu masa muscular.",
            },
            {
              key: "maintain",
              emoji: "⚖️",
              title: "Mantener mi peso y recomposición",
              desc: "Consumo calórico equivalente a tu gasto diario (100% TDEE).",
            },
            {
              key: "gain_muscle",
              emoji: "💪",
              title: "Aumentar masa muscular",
              desc: "Superávit calórico controlado (+10%) optimizado para hipertrofia y fuerza.",
            },
          ] as const
        ).map((item) => {
          const active = objective === item.key;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${item.title}: ${item.desc}`}
              accessibilityState={{ selected: active }}
              key={item.key}
              style={[styles.cardOption, active && styles.cardOptionActive]}
              onPress={() => setObjective(item.key)}
            >
              <Text style={styles.cardEmoji}>{item.emoji}</Text>
              <View style={styles.cardOptionText}>
                <Text style={[styles.cardOptionTitle, active && styles.cardOptionTitleActive]}>
                  {item.title}
                </Text>
                <Text style={styles.cardOptionDesc}>{item.desc}</Text>
              </View>
              <View style={[styles.cardOptionRadio, active && styles.cardOptionRadioActive]}>
                {active && <Check size={13} color="#FFFFFF" />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Preferencias alimentarias y alergias (opcional) */}
      <View style={styles.section}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Configurar preferencias alimentarias y alergias opcionales"
          accessibilityState={{ expanded: showDietary }}
          style={styles.dietaryToggleCard}
          onPress={() => setShowDietary((prev) => !prev)}
          activeOpacity={0.8}
        >
          <View style={styles.cardOptionText}>
            <Text style={styles.cardOptionTitle}>Preferencias alimentarias y alergias (opcional)</Text>
            <Text style={styles.cardOptionDesc}>
              {draftRestrictions.length + draftCustomAllergies.length > 0
                ? `${draftRestrictions.length + draftCustomAllergies.length} configuradas · El Coach y alertas las respetarán`
                : "Sin restricciones marcadas · Toca si deseas personalizarlas"}
            </Text>
          </View>
          {showDietary ? (
            <ChevronUp size={18} color={colors.textSecondary} />
          ) : (
            <ChevronDown size={18} color={colors.textSecondary} />
          )}
        </TouchableOpacity>
        {showDietary && (
          <View style={styles.dietaryBody}>
            <DietaryPreferencesSection
              restrictions={draftRestrictions}
              customAllergies={draftCustomAllergies}
              onToggleRestriction={toggleDraftRestriction}
              onAddCustomAllergy={addDraftCustomAllergy}
              onRemoveCustomAllergy={removeDraftCustomAllergy}
            />
          </View>
        )}
      </View>

      <AppButton title="Revisar mis metas" onPress={handleCalculateGoals} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    ...layout.narrowPage,
    paddingBottom: 48,
  },
  stepIndicator: {
    color: colors.primaryDark,
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 18,
    lineHeight: 20,
  },
  liveCard: {
    backgroundColor: colors.primaryGhost,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    padding: 16,
    marginBottom: 24,
  },
  liveCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  liveCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  liveCardTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primaryDark,
    letterSpacing: 0.3,
  },
  bmiPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  bmiPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  liveMetricsGrid: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  liveMetricItem: {
    flex: 1,
    alignItems: "center",
  },
  liveMetricDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.cardBorder,
  },
  liveMetricLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  liveMetricValue: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
  },
  liveMetricSub: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "600",
  },
  section: {
    marginBottom: 26,
  },
  sectionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  sectionSublabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 12,
    marginTop: 2,
  },
  infoHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  infoHintText: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  measureCardsRow: {
    flexDirection: "row",
    gap: 10,
  },
  measureCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    padding: 10,
    alignItems: "center",
  },
  measureCardHighlight: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGhost,
  },
  measureCardLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: colors.textSecondary,
    marginBottom: 6,
  },
  measureStepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    width: "100%",
  },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  measureInput: {
    width: 44,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    color: colors.text,
    paddingVertical: 4,
  },
  measureUnit: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textMuted,
    marginTop: 4,
  },
  cardOption: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    marginBottom: 10,
    gap: 12,
  },
  cardOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGhost,
  },
  cardEmoji: {
    fontSize: 22,
  },
  cardOptionText: {
    flex: 1,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardOptionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  cardOptionTitleActive: {
    color: colors.primaryDark,
  },
  multBadge: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primaryDark,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  cardOptionDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  cardOptionRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
  cardOptionRadioActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  dietaryToggleCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    gap: 10,
  },
  dietaryBody: {
    marginTop: 12,
  },
});
