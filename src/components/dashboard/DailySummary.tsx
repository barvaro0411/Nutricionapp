import React, { useMemo } from "react";
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { Flame } from "lucide-react-native";
import { colors, shadows } from "@/constants/colors";
import { adjustGoalsForActivity } from "@/utils/nutritionCalculator";

interface DailySummaryProps {
  calories: number;
  calorieGoal: number;
  protein: number;
  proteinGoal: number;
  carbs: number;
  carbsGoal: number;
  fat: number;
  fatGoal: number;
  burnedCalories: number;
  onExercisePress: () => void;
}

const number = (value: number) => Math.round(value).toLocaleString("es-CL");

function Nutrient({
  label,
  consumed,
  goal,
  color,
}: {
  label: string;
  consumed: number;
  goal: number;
  color: string;
}) {
  const max = Math.max(0, goal);
  const current = Math.min(Math.max(0, consumed), max);
  const progress = max > 0 ? (current / max) * 100 : 0;
  const valueText = `${number(consumed)} de ${number(goal)} gramos`;

  return (
    <View style={styles.nutrient}>
      <View style={styles.nutrientLabel}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.nutrientName}>{label}</Text>
      </View>
      <Text style={styles.nutrientValue}>
        {number(consumed)}
        <Text style={styles.nutrientGoal}> / {number(goal)} g</Text>
      </Text>
      <View
        style={styles.nutrientTrack}
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max, now: current, text: valueText }}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={current}
        aria-valuetext={valueText}
      >
        <View style={[styles.fill, { width: `${progress}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function DailySummary(props: DailySummaryProps) {
  const { calories, calorieGoal, burnedCalories, onExercisePress } = props;
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const wide = width >= 900;

  const adjustedGoals = useMemo(() => {
    return adjustGoalsForActivity(
      {
        calories: calorieGoal,
        proteinG: props.proteinGoal,
        carbsG: props.carbsGoal,
        fatG: props.fatGoal,
      },
      burnedCalories
    );
  }, [calorieGoal, props.proteinGoal, props.carbsGoal, props.fatGoal, burnedCalories]);

  const budget = Math.max(0, adjustedGoals.calories);
  const current = Math.min(Math.max(0, calories), budget);
  const progress = budget > 0 ? current / budget : 0;
  const percent = budget > 0 ? Math.round((calories / budget) * 100) : 0;
  const remaining = budget - calories;
  const over = remaining < 0;
  const size = compact ? 84 : 96;
  const radius = size / 2 - 6;
  const circumference = 2 * Math.PI * radius;
  const valueText = `${number(calories)} de ${number(budget)} kilocalorías`;

  return (
    <View testID="daily-summary" style={styles.card}>
      <View style={styles.energy}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Resumen diario</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Registrar o ver ejercicio"
            onPress={onExercisePress}
            style={({ pressed }) => [styles.exercise, pressed && { opacity: 0.7 }]}
          >
            <Flame size={15} color={colors.mint} />
            <Text style={styles.exerciseText}>
              {burnedCalories > 0 ? `+${number(burnedCalories)} kcal` : "Actividad"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.energyRow}>
          <View
            style={[styles.ring, { width: size, height: size }]}
            accessibilityRole="progressbar"
            accessibilityLabel="Calorías consumidas"
            accessibilityValue={{ min: 0, max: Math.round(budget), now: Math.round(current), text: valueText }}
            aria-valuemin={0}
            aria-valuemax={Math.round(budget)}
            aria-valuenow={Math.round(current)}
            aria-valuetext={valueText}
          >
            <Svg width={size} height={size} aria-hidden accessibilityElementsHidden>
              <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
                <Circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke="rgba(255,255,255,0.20)"
                  strokeWidth={6}
                  fill="none"
                />
                {progress > 0 && (
                  <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={over ? "#FCD68B" : colors.mint}
                    strokeWidth={6}
                    fill="none"
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={circumference * (1 - progress)}
                    strokeLinecap="round"
                  />
                )}
              </G>
            </Svg>
            <View style={styles.ringCopy}>
              <Text style={styles.percent}>{percent}%</Text>
              <Text style={styles.percentLabel}>de la meta</Text>
            </View>
          </View>

          <View style={[styles.energyFigures, wide && styles.energyFiguresWide]}>
            <View style={styles.energyDetails}>
              <Text style={styles.calories}>
                {number(calories)} <Text style={styles.calorieUnit}>kcal</Text>
              </Text>
              <Text style={styles.goalText}>Meta diaria de {number(budget)} kcal</Text>
              {burnedCalories > 0 && (
                <Text style={styles.goalText}>Meta base {number(calorieGoal)} kcal</Text>
              )}
            </View>
            <Text style={[styles.balance, wide && styles.balanceWide, over && styles.overBalance]}>
              {over ? `${number(-remaining)} kcal sobre la meta` : `${number(remaining)} kcal restantes`}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.nutrients}>
        <Text accessibilityRole="header" style={styles.nutrientsTitle}>Macronutrientes</Text>
        <View style={styles.nutrientRow}>
          <Nutrient label="Proteína" consumed={props.protein} goal={adjustedGoals.proteinG} color={colors.protein} />
          <Nutrient label="Carbos" consumed={props.carbs} goal={adjustedGoals.carbsG} color={colors.carbs} />
          <Nutrient label="Grasas" consumed={props.fat} goal={adjustedGoals.fatG} color={colors.fat} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  energy: {
    backgroundColor: colors.forest,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    gap: 8,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { flex: 1, fontWeight: "800", fontSize: 16, color: "#FFFFFF" },
  exercise: {
    minHeight: 44,
    paddingHorizontal: 11,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  exerciseText: { color: "#FFFFFF", fontWeight: "700", fontSize: 12 },
  energyRow: { flexDirection: "row", alignItems: "center", gap: 15 },
  ring: { position: "relative" },
  ringCopy: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  percent: { fontSize: 20, lineHeight: 23, fontWeight: "800", color: "#FFFFFF" },
  percentLabel: { marginTop: 2, fontSize: 10, color: "#D5ECE2" },
  energyFigures: { flex: 1, minWidth: 0, gap: 5 },
  energyFiguresWide: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  energyDetails: { minWidth: 0, flexShrink: 1 },
  calories: {
    color: "#FFFFFF",
    lineHeight: 41,
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1.1,
    fontVariant: ["tabular-nums"],
  },
  calorieUnit: { fontSize: 15, fontWeight: "700", letterSpacing: 0 },
  goalText: { fontSize: 12, lineHeight: 17, color: "#D5ECE2" },
  balance: { fontSize: 13, fontWeight: "800", color: colors.mint },
  balanceWide: { paddingVertical: 9, paddingHorizontal: 11, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.10)" },
  overBalance: { color: "#FCD68B" },
  nutrients: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 },
  nutrientsTitle: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 8 },
  nutrientRow: { flexDirection: "row", gap: 12 },
  nutrient: { flex: 1, minWidth: 0 },
  nutrientLabel: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  nutrientName: { fontSize: 12, fontWeight: "700", color: colors.text, flexShrink: 1 },
  nutrientValue: { fontSize: 17, lineHeight: 22, fontWeight: "800", color: colors.text, marginTop: 2 },
  nutrientGoal: { fontSize: 11, fontWeight: "600", color: colors.textSecondary },
  nutrientTrack: { height: 5, backgroundColor: colors.surfaceMuted, borderRadius: 4, overflow: "hidden", marginTop: 5 },
  fill: { height: "100%", borderRadius: 4 },
});
