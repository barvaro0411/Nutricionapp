import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { Activity, ChevronDown, ChevronUp, Utensils } from "lucide-react-native";
import { colors, shadows } from "@/constants/colors";
import { Nutrients, splitRemaining } from "@/utils/nutritionMath";

interface Props {
  target: Nutrients;
  consumed: Nutrients;
  balance: Nutrients;
  isMatchDay: boolean;
  burnedCalories: number;
  onExercisePress: () => void;
  activityUnavailable: boolean;
  loadingActivity: boolean;
}

const macroList = [
  { key: "protein", label: "Proteína", color: "#C6B6FF" },
  { key: "carbs", label: "Carbos", color: "#FFD08A" },
  { key: "fat", label: "Grasas", color: "#8BD7F6" },
] as const;
const number = (value: number) => Math.round(value).toLocaleString("es-CL");

function EnergyRing({ value, goal }: { value: number; goal: number }) {
  const pct = goal > 0 ? Math.max(0, value / goal) : 0;
  const length = 2 * Math.PI * 39;
  const shade = pct > 1 ? "#FFD08A" : colors.mint;
  const text = number(value) + " de " + number(goal) + " kilocalorías";
  return (
    <View style={styles.ring} accessibilityRole="progressbar" accessibilityLabel="Calorías consumidas"
      accessibilityValue={{ min: 0, max: goal, now: Math.min(value, goal), text }}
      aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-valuetext={text}>
      <Svg width={90} height={90} aria-hidden accessibilityElementsHidden>
        <G rotation="-90" origin="45, 45">
          <Circle cx={45} cy={45} r={39} stroke="#386456" strokeWidth={8} fill="none" />
          {pct > 0 && <Circle cx={45} cy={45} r={39} stroke={shade} strokeWidth={8} fill="none"
            strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - Math.min(1, pct))} strokeLinecap="round" />}
        </G>
      </Svg>
      <View style={styles.ringLabel}>
        <Text style={[styles.percent, { color: shade }]}>{number(pct * 100)}%</Text>
        <Text style={styles.small}>de la meta</Text>
      </View>
    </View>
  );
}

function MealSplit({ balance }: { balance: Nutrients }) {
  const [count, setCount] = useState(2);
  const share = splitRemaining(balance, count);
  return (
    <View style={styles.split} testID="meal-split">
      <Text style={styles.label}>¿Cuántas comidas te quedan?</Text>
      <View style={styles.options}>
        {[1, 2, 3, 4].map(n => (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Repartir en ${n} ${n === 1 ? "comida" : "comidas"}`}
            accessibilityState={{ selected: count === n }} aria-pressed={count === n}
            style={[styles.option, count === n && styles.active]} onPress={() => setCount(n)}>
            <Text style={[styles.label, count === n && { color: colors.forest }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.detail} accessibilityLiveRegion="polite" testID="portion-summary">
        {number(share.calories)} kcal · {share.protein.toLocaleString("es-CL")} g de proteína por comida
      </Text>
      <Text style={styles.note}>Reparto aproximado del saldo en partes iguales. Tus metas y registros siguen iguales.</Text>
    </View>
  );
}

export function DailySummary({ target, consumed, balance, burnedCalories, isMatchDay, activityUnavailable, loadingActivity, onExercisePress }: Props) {
  const [showSplit, setShowSplit] = useState(false);
  const wide = useWindowDimensions().width >= 760;
  const canSplit = Math.round(balance.calories) > 0;
  const over = Math.round(balance.calories) < 0;
  const Toggle = showSplit ? ChevronUp : ChevronDown;
  return (
    <View style={styles.card} testID="daily-summary">
      <View style={[styles.body, wide && styles.wide]}>
        <View style={[styles.energy, wide && styles.column]}>
          <EnergyRing goal={target.calories} value={consumed.calories} />
          <View style={styles.column}>
            <Text style={styles.caption}>{over ? "Sobre la meta" : canSplit ? "Te quedan" : "Meta alcanzada"}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.main} testID="energy-balance">
              {over ? "+" : ""}{number(Math.abs(balance.calories))}<Text style={styles.unit}> kcal</Text>
            </Text>
            <Text style={styles.note}>{number(consumed.calories)} de {number(target.calories)} kcal</Text>
            {isMatchDay && <Text style={styles.match}>Día de carga</Text>}
          </View>
        </View>
        <View style={[styles.macros, wide && styles.column]}>
          {macroList.map(({ key, label, color }) => {
            const value = consumed[key], goal = target[key];
            const pct = goal > 0 ? Math.min(100, 100 * value / goal) : 0;
            const text = `${number(value)} de ${number(goal)} gramos`;
            return (
              <View key={key} style={styles.column}>
                <Text style={styles.label}>{label}</Text>
                <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: goal, now: Math.min(value, goal), text }}
                  aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-valuetext={text}
                  style={styles.track}>
                  <View style={{ width: `${pct}%`, height: "100%", borderRadius: 5, backgroundColor: color }} />
                </View>
                <Text style={styles.grams}>{number(value)}<Text style={styles.small}> / {number(goal)} g</Text></Text>
              </View>
            );
          })}
        </View>
      </View>
      <View style={styles.footer}>
        {canSplit && (
          <Pressable accessibilityRole="button" accessibilityLabel="Repartir saldo entre comidas" aria-expanded={showSplit}
            accessibilityState={{ expanded: showSplit }} onPress={() => setShowSplit(v => !v)} style={styles.link}>
            <Utensils size={15} color={colors.mint} />
            <Text style={styles.linkText}>Repartir saldo</Text>
            <Toggle size={15} color={colors.mint} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={activityUnavailable ? "Reintentar actividad" : "Registrar o ver ejercicio"} disabled={loadingActivity} style={styles.link} onPress={onExercisePress}>
          <Activity size={16} color={colors.mint} />
          <Text style={styles.linkText}>{loadingActivity ? "Cargando…" : activityUnavailable ? "Reintentar actividad" : burnedCalories > 0 ? `${number(burnedCalories)} kcal activas` : "Actividad"}</Text>
        </Pressable>
      </View>
      {showSplit && canSplit && <MealSplit balance={balance} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.forest, borderRadius: 24, paddingHorizontal: 18, paddingTop: 19, paddingBottom: 4, ...shadows.card },
  body: { gap: 19 },
  wide: { flexDirection: "row", gap: 28, alignItems: "center" },
  energy: { flexDirection: "row", gap: 18, alignItems: "center" },
  column: { flex: 1, minWidth: 0 },
  ring: { width: 90, height: 90 },
  ringLabel: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  percent: { fontSize: 20, letterSpacing: -0.6, fontWeight: "800" },
  caption: { color: "#D0E7DB", fontSize: 14, fontWeight: "600" },
  main: { color: "white", fontWeight: "800", fontSize: 36, letterSpacing: -1, marginVertical: 2 },
  unit: { fontWeight: "500", fontSize: 17, letterSpacing: 0, color: colors.mint },
  note: { color: "#D0E7DB", fontSize: 13, lineHeight: 18 },
  match: { color: "#FFD08A", fontSize: 12, marginTop: 4, fontWeight: "700" },
  macros: { flexDirection: "row", gap: 14 },
  label: { color: "#FFF", fontWeight: "600", fontSize: 13 },
  grams: { color: "#FFF", fontSize: 16, fontWeight: "700" },
  small: { fontSize: 11.5, color: "#CEDEDA", fontWeight: "500" },
  track: { width: "100%", height: 6, borderRadius: 5, backgroundColor: "#386456", marginVertical: 8 },
  footer: { marginTop: 15, paddingTop: 2, flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 3, borderTopWidth: 1, borderTopColor: "#386456" },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5 },
  linkText: { color: colors.mint, fontWeight: "700", fontSize: 13 },
  split: { paddingBottom: 14, paddingTop: 6, gap: 9 },
  options: { flexDirection: "row", gap: 8 },
  option: { minHeight: 44, flex: 1, justifyContent: "center", alignItems: "center", borderRadius: 12, backgroundColor: "#285849" },
  active: { backgroundColor: colors.mint },
  detail: { color: "white", fontSize: 16, fontWeight: "700", lineHeight: 21 },
});
