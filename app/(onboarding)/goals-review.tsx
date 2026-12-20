import { useOnboardingDraft } from "@/components/profile/OnboardingDraft";
import { computeMacroEnergySplit } from "@/utils/trendInsights";
import { atwaterCalories } from "@/utils/nutritionMath";
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Redirect, useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/stores/useAuthStore";
import { useQueryClient } from "@tanstack/react-query";
import {
  GoalsSchema,
  OnboardingProfileSchema,
  normalizeCustomAllergies,
  normalizeDietaryRestrictions,
} from "@/types/profile";
import { parseDecimal } from "@/utils/dates";
import { colors, layout } from "@/constants/colors";

export default function GoalsReviewScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, setProfile } = useAuthStore();
  const { draft } = useOnboardingDraft();
  const [calories, setCalories] = useState(String(draft?.goals?.calories ?? ""));
  const [proteinG, setProteinG] = useState(String(draft?.goals?.proteinG ?? ""));
  const [carbsG, setCarbsG] = useState(String(draft?.goals?.carbsG ?? ""));
  const [fatG, setFatG] = useState(String(draft?.goals?.fatG ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft) return <Redirect href="/(onboarding)/profile-setup" />;
  const isFromSettings = draft.fromSettings;
  const manual = !draft.goals;
  const dietaryRestrictions = normalizeDietaryRestrictions(draft.dietaryRestrictions);
  const customAllergies = normalizeCustomAllergies(draft.customAllergies);

  const adjustValue = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    current: string,
    delta: number,
    min: number = 0
  ) => {
    const val = parseDecimal(current);
    if (!Number.isFinite(val)) {
      setError("Escribe la meta antes de ajustarla.");
      return;
    }
    setError(null);
    setter(Math.max(min, val + delta).toString());
  };

  const handleSaveAndContinue = async () => {
    if (!user) {
      setError("No hay sesión de usuario activa.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const checked = GoalsSchema.safeParse({
        calories: parseDecimal(calories), proteinG: parseDecimal(proteinG),
        carbsG: parseDecimal(carbsG), fatG: parseDecimal(fatG),
      });
      if (!checked.success) {
        setError("Completa las cuatro metas. Se admiten 1200–8000 kcal, 20–400 g de proteína, 20–1600 g de carbohidratos y 15–300 g de grasas.");
        return;
      }
      const goals = checked.data;
      const profile = OnboardingProfileSchema.omit({ fullName: true }).parse(draft.profile);
      const { data: updatedProfile, error } = await supabase.rpc("complete_onboarding", {
        p_profile: {
          gender: profile.gender,
          age: profile.age,
          height_cm: profile.heightCm,
          current_weight_kg: profile.weightKg,
          activity_level: profile.activityLevel,
          objective: profile.objective,
          dietary_restrictions: dietaryRestrictions,
          custom_allergies: customAllergies,
        },
        p_goals: {
          calories: Math.round(goals.calories),
          protein_g: Math.round(goals.proteinG),
          carbs_g: Math.round(goals.carbsG),
          fat_g: Math.round(goals.fatG),
        },
      });
      if (error) throw new Error(error.message);
      setProfile(updatedProfile);
      queryClient.setQueryData(["dietaryPreferences", user.id], {
        restrictions: dietaryRestrictions,
        customAllergies,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dailyNutrition"] }),
        queryClient.invalidateQueries({ queryKey: ["personalPlan"] }),
        queryClient.invalidateQueries({ queryKey: ["dietaryPreferences"] }),
      ]);
      // Redirigir a ajustes o al inicio según origen
      if (isFromSettings) {
        router.replace("/(tabs)/settings");
      } else {
        router.replace("/(tabs)");
      }
    } catch (err: any) {
      setError(err?.message || "Ocurrió un error al guardar tus objetivos.");
    } finally {
      setSaving(false);
    }
  };

  const grams = (text: string) => {
    const n = parseDecimal(text);
    return Number.isFinite(n) && n >= 0 && n <= 1600 ? Math.round(n) : 0;
  };
  const macros = { protein: grams(proteinG), carbs: grams(carbsG), fat: grams(fatG) };
  const macroEnergy = atwaterCalories(macros);
  const { proteinPct: protPct, carbsPct, fatPct } = computeMacroEnergySplit(macros);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Volver a modificar medidas"
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={styles.backButton}
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace({
              pathname: "/(onboarding)/profile-setup",
              params: isFromSettings ? { fromSettings: "true" } : {},
            });
          }
        }}
      >
        <ArrowLeft size={18} color={colors.text} />
        <Text style={styles.backButtonText}>Modificar datos</Text>
      </TouchableOpacity>
      <View style={styles.header}>
        <Text style={styles.stepIndicator}>
          {isFromSettings ? "Reajuste de Metas" : "Paso 2 de 2"}
        </Text>
        <Text style={styles.title}>
          {isFromSettings ? "Tus Nuevas Metas" : "Tus Objetivos Diarios"}
        </Text>
        <Text style={styles.subtitle}>
          {manual ? "Ingresa la pauta de tu nutricionista. No se calcularon metas automáticas."
            : "Estimación para adultos. Ya incluye tu actividad habitual. Revisa los valores antes de guardar. En embarazo o lactancia usa una pauta profesional."}
        </Text>
      </View>


      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Tarjeta de Calorías */}
      <View style={styles.calorieCard}>
        <Text style={styles.calorieCardLabel}>Meta diaria en kcal</Text>
        <View style={styles.counterRow}>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="Reducir meta de calorías"
            style={styles.adjustBtn}
            onPress={() => adjustValue(setCalories, calories, -50, 1200)}
          >
            <Text style={styles.adjustBtnText}>-50</Text>
          </TouchableOpacity>
          <View style={styles.mainValueContainer}>
            <TextInput
              style={styles.mainValueText}
              keyboardType="numeric" maxLength={6}
              accessibilityLabel="Meta de calorías"
              value={calories}
              onChangeText={setCalories}
            />
            <Text style={styles.mainValueUnit}>kcal / día</Text>
          </View>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="Aumentar meta de calorías"
            style={styles.adjustBtn}
            onPress={() => adjustValue(setCalories, calories, 50, 1200)}
          >
            <Text style={styles.adjustBtnText}>+50</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Barra de distribución de macros */}
      <View style={styles.ratioBarContainer}>
        <View style={[styles.ratioSegment, { flex: protPct, backgroundColor: colors.protein }]} />
        <View style={[styles.ratioSegment, { flex: carbsPct, backgroundColor: colors.carbs }]} />
        <View style={[styles.ratioSegment, { flex: fatPct, backgroundColor: colors.fat }]} />
      </View>
      <View style={styles.ratioLabelsRow}>
        <Text style={[styles.ratioLabel, { color: colors.protein }]}>Proteína {protPct}%</Text>
        <Text style={[styles.ratioLabel, { color: colors.carbs }]}>Carbos {carbsPct}%</Text>
        <Text style={[styles.ratioLabel, { color: colors.fat }]}>Grasas {fatPct}%</Text>
      </View>

      {/* Controles de Macronutrientes */}
      <View style={styles.macrosSection}>
        {/* Proteína */}
        <View style={styles.macroRow}>
          <View style={styles.macroInfo}>
            <View style={[styles.colorIndicator, { backgroundColor: colors.protein }]} />
            <Text style={styles.macroName}>Proteína</Text>
          </View>
          <View style={styles.inlineControls}>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Reducir meta de proteínas"
              style={styles.inlineBtn}
              onPress={() => adjustValue(setProteinG, proteinG, -5, 20)}
            >
              <Text style={styles.inlineBtnText}>-</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.macroInput}
              keyboardType="numeric" maxLength={6}
              accessibilityLabel="Meta de proteínas"
              value={proteinG}
              onChangeText={setProteinG}
            />
            <Text style={styles.macroUnit}>g</Text>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Aumentar meta de proteínas"
              style={styles.inlineBtn}
              onPress={() => adjustValue(setProteinG, proteinG, 5, 20)}
            >
              <Text style={styles.inlineBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Carbohidratos */}
        <View style={styles.macroRow}>
          <View style={styles.macroInfo}>
            <View style={[styles.colorIndicator, { backgroundColor: colors.carbs }]} />
            <Text style={styles.macroName}>Carbohidratos</Text>
          </View>
          <View style={styles.inlineControls}>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Reducir meta de carbohidratos"
              style={styles.inlineBtn}
              onPress={() => adjustValue(setCarbsG, carbsG, -5, 20)}
            >
              <Text style={styles.inlineBtnText}>-</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.macroInput}
              keyboardType="numeric" maxLength={6}
              accessibilityLabel="Meta de carbohidratos"
              value={carbsG}
              onChangeText={setCarbsG}
            />
            <Text style={styles.macroUnit}>g</Text>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Aumentar meta de carbohidratos"
              style={styles.inlineBtn}
              onPress={() => adjustValue(setCarbsG, carbsG, 5, 20)}
            >
              <Text style={styles.inlineBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Grasas */}
        <View style={styles.macroRow}>
          <View style={styles.macroInfo}>
            <View style={[styles.colorIndicator, { backgroundColor: colors.fat }]} />
            <Text style={styles.macroName}>Grasas</Text>
          </View>
          <View style={styles.inlineControls}>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Reducir meta de grasas"
              style={styles.inlineBtn}
              onPress={() => adjustValue(setFatG, fatG, -5, 15)}
            >
              <Text style={styles.inlineBtnText}>-</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.macroInput}
              keyboardType="numeric" maxLength={6}
              accessibilityLabel="Meta de grasas"
              value={fatG}
              onChangeText={setFatG}
            />
            <Text style={styles.macroUnit}>g</Text>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel="Aumentar meta de grasas"
              style={styles.inlineBtn}
              onPress={() => adjustValue(setFatG, fatG, 5, 15)}
            >
              <Text style={styles.inlineBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {macroEnergy >= 1200 && macroEnergy <= 8000 && macroEnergy !== Math.round(parseDecimal(calories)) && (
        <TouchableOpacity accessibilityRole="button" style={{ paddingVertical: 15 }} onPress={() => setCalories(String(macroEnergy))}>
          <Text style={{ color: colors.primaryDark, textAlign: "center", fontWeight: "700" }}>Usar las {macroEnergy} kcal que suman mis macros</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity accessibilityRole="button"
        style={[styles.saveButton, saving && styles.buttonDisabled]}
        onPress={handleSaveAndContinue}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.saveButtonText}>
            {isFromSettings ? "Guardar y Aplicar Metas" : "Guardar y Comenzar"}
          </Text>
        )}
      </TouchableOpacity>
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
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
    marginBottom: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignSelf: "flex-start",
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  header: {
    marginTop: 16,
    marginBottom: 24,
  },
  stepIndicator: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 6,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 6,
    lineHeight: 20,
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
  },
  calorieCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    marginBottom: 18,
    alignItems: "center",
  },
  calorieCardLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textSecondary,
    marginBottom: 14,
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  adjustBtn: {
    minWidth: 48,
    minHeight: 44,
    justifyContent: "center",
    backgroundColor: colors.primaryLight,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  adjustBtnText: {
    color: colors.primaryDark,
    fontWeight: "700",
    fontSize: 14,
  },
  mainValueContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
  },
  mainValueText: {
    width: 100,
    minWidth: 0,
    fontSize: 34,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  mainValueUnit: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: "600",
  },
  ratioBarContainer: {
    flexDirection: "row",
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
    marginBottom: 8,
  },
  ratioSegment: {
    height: "100%",
  },
  ratioLabelsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
    marginBottom: 24,
  },
  ratioLabel: {
    fontSize: 12,
    fontWeight: "700",
  },
  macrosSection: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    marginBottom: 24,
  },
  macroRow: {
    flexDirection: "column",
    gap: 10,
    alignItems: "stretch",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  macroInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  colorIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 10,
  },
  macroName: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },
  inlineControls: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    maxWidth: 300,
    justifyContent: "space-between",
  },
  inlineBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: colors.background,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  inlineBtnText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
  macroInput: {
    flex: 1,
    width: 54,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  macroUnit: {
    fontSize: 14,
    color: colors.textSecondary,
    marginRight: 6,
  },
  saveButton: {
    backgroundColor: colors.primary,
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});
