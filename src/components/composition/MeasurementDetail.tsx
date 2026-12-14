import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Pencil, Trash2 } from "lucide-react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { colors } from "@/constants/colors";
import { decimal, displayDate, Measurement, MetricKey, metrics, series } from "@/utils/bodyComposition";

interface Props {
  history: Measurement[];
  selected: Measurement;
  edit: () => void;
  remove: () => void;
  busy: boolean;
}

function Trend({ points, unit }: { points: ReturnType<typeof series>; unit: string }) {
  if (points.length < 2) {
    return <Text style={styles.muted}>El gráfico aparecerá cuando tengas dos mediciones de este dato con la misma fuente.</Text>;
  }
  const first = points[0];
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const values = points.map(p => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const duration = Date.parse(last.date) - Date.parse(first.date);
  const path = points.map(p => ({
    x: 6 + (Date.parse(p.date) - Date.parse(first.date)) / duration * 288,
    y: high === low ? 44 : 78 - (p.value - low) / (high - low) * 68,
  }));
  const delta = last.value - prev.value;
  const change = delta === 0 ? "Sin cambio" : (delta > 0 ? "+" : "") + decimal(delta) +
    (unit === "%" ? " puntos porcentuales" : unit === "nivel" ? " en nivel" : " " + unit);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.delta}>{change} desde el {displayDate(prev.date)}</Text>
      <Svg width="100%" height={95} viewBox="0 0 300 88" accessibilityLabel={"Evolución en " + unit + ". " +
        points.map(p => displayDate(p.date) + ", " + decimal(p.value)).join(". ")}>
        {[10, 44, 78].map(y => <Line key={y} x1={6} x2={294} y1={y} y2={y} stroke={colors.cardBorder} />)}
        <Polyline points={path.map(p => p.x + "," + p.y).join(" ")} fill="none" stroke={colors.primary} strokeWidth={2.5} strokeLinejoin="round" />
        {path.map((p, i) => <Circle key={points[i].date} cx={p.x} cy={p.y} r={4} fill={colors.card} stroke={colors.primary} strokeWidth={2} />)}
      </Svg>
      <View style={styles.row}>
        {[first, last].map((point, i) => <View key={point.date} style={{ alignItems: i ? "flex-end" : "flex-start" }}>
          <Text style={styles.value}>{decimal(point.value)} {unit === "nivel" ? "" : unit}</Text>
          <Text style={styles.muted}>{displayDate(point.date)}</Text>
        </View>)}
      </View>
    </View>
  );
}

export function MeasurementDetail({ history, selected, edit, remove, busy }: Props) {
  const fields = metrics.filter(m => selected.values[m.key] !== undefined);
  const [metric, setMetric] = useState<MetricKey>(fields[0].key);
  const active = fields.find(m => m.key === metric) ?? fields[0];
  const points = series(history, selected, active.key);
  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{selected.source}</Text>
          <Text style={styles.muted}>{displayDate(selected.date)}</Text>
        </View>
        <Pressable accessibilityLabel="Editar medición" accessibilityRole="button" disabled={busy} onPress={edit} style={styles.action}>
          <Pencil color={colors.primary} size={18} />
        </Pressable>
        <Pressable accessibilityLabel="Eliminar medición" accessibilityRole="button" disabled={busy} onPress={remove} style={styles.action}>
          <Trash2 color={colors.danger} size={18} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {fields.map(({ key, label, unit }) => (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active.key === key }}
            style={[styles.cell, active.key === key && styles.chosen]} onPress={() => setMetric(key)}>
            <Text style={styles.muted}>{label}</Text>
            <Text style={styles.value}>{unit === "nivel" ? "Nivel " + decimal(selected.values[key]!) : decimal(selected.values[key]!) + " " + unit}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>{active.label} · {selected.source}</Text>
      <Trend points={points} unit={active.unit} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 16, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, gap: 12 },
  title: { color: colors.text, fontSize: 20, fontWeight: "800" },
  muted: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  action: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { flexBasis: "46%", flexGrow: 1, minHeight: 70, justifyContent: "space-between", gap: 4, borderRadius: 13, padding: 10, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.background },
  chosen: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  value: { color: colors.text, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  label: { color: colors.text, fontSize: 15, fontWeight: "700", marginTop: 6 },
  delta: { color: colors.primaryDark, fontSize: 14, fontWeight: "600" },
});
