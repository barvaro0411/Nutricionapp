import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Activity,
  ChevronRight,
  Droplets,
  Flame,
  History,
  Pencil,
  Scale,
  Sparkles,
  Target,
  Utensils,
} from "lucide-react-native";
import { colors } from "@/constants/colors";

interface BmiCategory {
  label: string;
  color: string;
  bg: string;
}

interface SettingsBodyMetricsSectionProps {
  currentWeight: number | null;
  targetWeight: number | null;
  heightCm: number | null;
  activityLabel: string;
  objectiveLabel: string;
  objectiveBadgeLabel: string;
  bmi: number | null;
  bmiCategory: BmiCategory;
  bmr: number | null;
  tdee: number | null;
  caloriesGoal: number | null;
  proteinGoal: number | null;
  carbsGoal: number | null;
  fatGoal: number | null;
  waterGoalMl: number;
  onOpenWeightModal: () => void;
  onOpenProfileSetup: () => void;
  onOpenHistory: () => void;
  onOpenCustomGoals: () => void;
}

export function SettingsBodyMetricsSection({
  currentWeight,
  targetWeight,
  heightCm,
  activityLabel,
  objectiveLabel,
  objectiveBadgeLabel,
  bmi,
  bmiCategory,
  bmr,
  tdee,
  caloriesGoal,
  proteinGoal,
  carbsGoal,
  fatGoal,
  waterGoalMl,
  onOpenWeightModal,
  onOpenProfileSetup,
  onOpenHistory,
  onOpenCustomGoals,
}: SettingsBodyMetricsSectionProps) {
  return (
    <>
      {/* 1. SECCIÓN: MEDIDAS Y COMPOSICIÓN CORPORAL */}
      <View style={styles.sectionHeaderRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>Medidas corporales</Text>
          <Text style={styles.sectionDescription}>
            Mantén tu peso al día para afinar el cálculo de tus requerimientos.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Registrar peso rápido"
          onPress={onOpenWeightModal}
          style={({ pressed }) => [styles.quickWeightPill, pressed && styles.pressed]}
        >
          <Scale size={14} color="#FFFFFF" />
          <Text style={styles.quickWeightPillText}>Pesarme</Text>
        </Pressable>
      </View>

      <View style={styles.metricsGrid}>
        {/* Tarjeta Peso Actual */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Peso actual: ${currentWeight ? currentWeight + " kg" : "sin registrar"}. Toca para actualizar.`}
          style={({ pressed }) => [styles.metricCard, styles.metricCardInteractive, pressed && styles.pressed]}
          onPress={onOpenWeightModal}
        >
          <View style={styles.metricCardHeader}>
            <Text style={styles.metricCardLabel}>PESO ACTUAL</Text>
            <Scale size={15} color={colors.primary} />
          </View>
          <Text style={styles.metricCardValue}>
            {currentWeight ? `${currentWeight} kg` : "Por registrar"}
          </Text>
          <View style={styles.metricCardFooter}>
            {targetWeight ? (
              <Text style={styles.metricCardHint}>
                Meta de {targetWeight.toLocaleString("es-CL")} kg
              </Text>
            ) : (
              <Text style={styles.metricCardHintTap}>Definir meta de peso</Text>
            )}
          </View>
        </Pressable>

        {/* Tarjeta Estatura */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Estatura: ${heightCm ? heightCm + " cm" : "sin registrar"}. Toca para ajustar.`}
          style={({ pressed }) => [styles.metricCard, pressed && styles.pressed]}
          onPress={onOpenProfileSetup}
        >
          <View style={styles.metricCardHeader}>
            <Text style={styles.metricCardLabel}>ESTATURA</Text>
            <Activity size={15} color={colors.textSecondary} />
          </View>
          <Text style={styles.metricCardValue}>
            {heightCm ? `${heightCm} cm` : "Por definir"}
          </Text>
          <View style={styles.metricCardFooter}>
            <Text style={styles.metricCardHint}>{activityLabel}</Text>
          </View>
        </Pressable>

        {/* Tarjeta IMC con Badge Clínico */}
        <View style={styles.metricCard}>
          <View style={styles.metricCardHeader}>
            <Text style={styles.metricCardLabel}>MASA CORPORAL (IMC)</Text>
          </View>
          <Text style={styles.metricCardValue}>{bmi ? bmi.toLocaleString("es-CL") : "—"}</Text>
          <View style={styles.metricCardFooter}>
            <View style={[styles.bmiBadge, { backgroundColor: bmiCategory.bg }]}>
              <Text style={[styles.bmiBadgeText, { color: bmiCategory.color }]}>
                {bmiCategory.label}
              </Text>
            </View>
          </View>
        </View>

        {/* Tarjeta Gasto Diario TDEE / BMR */}
        <View style={styles.metricCard}>
          <View style={styles.metricCardHeader}>
            <Text style={styles.metricCardLabel}>GASTO TOTAL (TDEE)</Text>
            <Flame size={15} color="#EA580C" />
          </View>
          <Text style={styles.metricCardValue}>{tdee ? `${tdee} kcal` : "—"}</Text>
          <View style={styles.metricCardFooter}>
            <Text style={styles.metricCardHint}>
              {bmr ? `Basal de ${bmr} kcal/día` : "Estimado diario"}
            </Text>
          </View>
        </View>
      </View>

      {/* Enlace directo a Historial de Peso */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver historial y curva de peso en Historial"
        style={({ pressed }) => [styles.historyLinkRow, pressed && styles.pressed]}
        onPress={onOpenHistory}
      >
        <History size={16} color={colors.primary} />
        <Text style={styles.historyLinkText}>
          Ver evolución completa y gráfico de peso
        </Text>
        <ChevronRight size={16} color={colors.primary} />
      </Pressable>

      {/* 2. SECCIÓN: METAS NUTRICIONALES DIARIAS */}
      <Text style={styles.sectionTitle}>Metas de días estándar</Text>
      <Text style={styles.sectionDescription}>
        Objetivo actual:{" "}
        <Text style={{ fontWeight: "700", color: colors.text }}>
          {objectiveLabel}
        </Text>
      </Text>

      <View style={styles.goalsHeroCard}>
        <View style={styles.goalsHeroHeader}>
          <View style={styles.goalsTargetPill}>
            <Target size={14} color={colors.primaryDark} />
            <Text style={styles.goalsTargetPillText}>{objectiveBadgeLabel}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Recalcular metas nutricionales"
            onPress={onOpenProfileSetup}
            style={({ pressed }) => [styles.recalculateBtn, pressed && styles.pressed]}
          >
            <Text style={styles.recalculateBtnText}>Ajustar</Text>
            <ChevronRight size={14} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.macroPillsGrid}>
          <View style={[styles.macroPill, { backgroundColor: colors.dangerLight }]}>
            <View style={styles.macroPillHeader}>
              <Flame size={14} color={colors.danger} />
              <Text style={[styles.macroPillLabel, { color: colors.danger }]}>Calorías</Text>
            </View>
            <Text style={[styles.macroPillValue, { color: colors.text }]}>{caloriesGoal ?? "—"}</Text>
            <Text style={styles.macroPillUnit}>kcal / día</Text>
          </View>

          <View style={[styles.macroPill, { backgroundColor: colors.proteinLight }]}>
            <View style={styles.macroPillHeader}>
              <Utensils size={14} color={colors.protein} />
              <Text style={[styles.macroPillLabel, { color: colors.protein }]}>Proteína</Text>
            </View>
            <Text style={[styles.macroPillValue, { color: colors.text }]}>{proteinGoal === null ? "—" : proteinGoal + " g"}</Text>
            <Text style={styles.macroPillUnit}>diarios</Text>
          </View>

          <View style={[styles.macroPill, { backgroundColor: colors.carbsLight }]}>
            <View style={styles.macroPillHeader}>
              <Sparkles size={14} color={colors.carbs} />
              <Text style={[styles.macroPillLabel, { color: colors.carbs }]}>Carbos</Text>
            </View>
            <Text style={[styles.macroPillValue, { color: colors.text }]}>{carbsGoal === null ? "—" : carbsGoal + " g"}</Text>
            <Text style={styles.macroPillUnit}>diarios</Text>
          </View>

          <View style={[styles.macroPill, { backgroundColor: colors.fatLight }]}>
            <View style={styles.macroPillHeader}>
              <Droplets size={14} color={colors.fat} />
              <Text style={[styles.macroPillLabel, { color: colors.fat }]}>Grasas</Text>
            </View>
            <Text style={[styles.macroPillValue, { color: colors.text }]}>{fatGoal === null ? "—" : fatGoal + " g"}</Text>
            <Text style={styles.macroPillUnit}>diarias</Text>
          </View>
        </View>

        <View style={styles.waterRow}>
          <View style={styles.waterIconCircle}>
            <Droplets size={16} color={colors.water} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.waterTitle}>Meta diaria de agua</Text>
            <Text style={styles.waterSub}>
              {waterGoalMl.toLocaleString("es-CL")} ml al día
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Personalizar metas nutricionales manualmente"
          disabled={caloriesGoal === null}
          onPress={onOpenCustomGoals}
          style={({ pressed }) => [styles.customGoalsBtn, pressed && styles.pressed]}
        >
          <Pencil size={14} color={colors.primaryDark} />
          <Text style={styles.customGoalsBtnText}>
            Personalizar cifras manualmente (pauta nutricionista)
          </Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 4,
  },
  sectionDescription: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
    marginBottom: 14,
  },
  quickWeightPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  quickWeightPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  metricCard: {
    flexGrow: 1,
    flexBasis: "47%",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    borderRadius: 18,
    minWidth: 0,
    justifyContent: "space-between",
  },
  metricCardInteractive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGhost,
  },
  metricCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  metricCardLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: colors.textSecondary,
  },
  metricCardValue: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    lineHeight: 24,
    marginVertical: 2,
  },
  metricCardFooter: {
    marginTop: 4,
    minHeight: 22,
    justifyContent: "center",
  },
  metricCardHint: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  metricCardHintTap: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.primaryDark,
  },
  bmiBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  bmiBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  historyLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primaryLight,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 24,
  },
  historyLinkText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: colors.primaryDark,
  },
  goalsHeroCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    padding: 16,
    marginBottom: 26,
  },
  goalsHeroHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  goalsTargetPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  goalsTargetPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  recalculateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  recalculateBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  macroPillsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  macroPill: {
    flexGrow: 1,
    flexBasis: "47%",
    padding: 12,
    borderRadius: 14,
  },
  macroPillHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
  },
  macroPillLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  macroPillValue: {
    fontSize: 17,
    fontWeight: "800",
  },
  macroPillUnit: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 1,
  },
  waterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.waterLight,
    borderWidth: 1,
    borderColor: colors.waterTrack,
    padding: 12,
    borderRadius: 14,
    marginTop: 4,
  },
  waterIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.waterTrack,
    alignItems: "center",
    justifyContent: "center",
  },
  waterTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.water,
  },
  waterSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  customGoalsBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: colors.primaryGhost,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  customGoalsBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  pressed: { opacity: 0.75 },
});
