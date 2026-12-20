import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/colors";
import type { WeeklyStats } from "@/utils/progressStats";

const date = (value: string) => new Date(value + "T12:00:00Z")
  .toLocaleDateString("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
const fmt = (n: number) => n.toLocaleString("es-CL");
const count = (n: number) => n === 1 ? "1 día" : n + " días";

export function PeriodComparison({ current, previous }: { current: WeeklyStats; previous: WeeklyStats }) {
  if (!current.loggedDays || !previous?.loggedDays) return null;
  const start = previous.days[0].date;
  const end = previous.days[previous.days.length - 1].date;
  return (
    <View style={styles.card} testID="period-comparison">
      <Text style={styles.heading} accessibilityRole="header">Cambio del promedio diario</Text>
      <Text style={styles.note}>Período anterior · {date(start)}{start !== end ? " – " + date(end) : ""}</Text>
      <View style={styles.row}>
        {(["calories", "protein"] as const).map(key => {
          const before = previous.averages[key];
          const now = current.averages[key];
          const change = now - before;
          const energy = key === "calories";
          return (
            <View style={styles.metric} key={key}>
              <Text style={styles.label}>{energy ? "Energía" : "Proteína"}</Text>
              <Text style={styles.value}>{change > 0 ? "+" : ""}{fmt(change)} {energy ? "kcal" : "g"}</Text>
              <Text style={styles.note}>De {fmt(before)} a {fmt(now)}</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.note}>Con comidas registradas en {count(current.loggedDays)} del período actual y {count(previous.loggedDays)} del anterior.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, borderColor: colors.cardBorder, borderWidth: 1, padding: 16, marginBottom: 12, gap: 5 },
  heading: { fontSize: 16, fontWeight: "800", color: colors.text },
  row: { flexDirection: "row", gap: 10, marginVertical: 7, flexWrap: "wrap" },
  metric: { flex: 1, minWidth: 105, gap: 2 },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  value: { fontSize: 21, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] },
  note: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
});
