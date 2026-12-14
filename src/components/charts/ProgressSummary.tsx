import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowUpRight, Check, Flame, Plus } from "lucide-react-native";
import { colors, shadows } from "@/constants/colors";
import { APP_TIME_ZONE } from "@/utils/dates";
import { calendarWeek, ProgressPeriod, WeeklyStats } from "@/utils/progressStats";

const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const dateLabel = new Intl.DateTimeFormat("es-CL", {
  timeZone: APP_TIME_ZONE, day: "numeric", month: "short",
});

function shortDate(key: string) {
  return dateLabel.format(new Date(key + "T12:00:00Z"));
}

function countMeals(count: number) {
  return count === 1 ? "1 comida" : count + " comidas";
}

interface Props {
  today: string;
  period: ProgressPeriod;
  stats: WeeklyStats;
  currentStreak: number;
  openDay: (date: string) => void;
  addToday: () => void;
}

export function ProgressSummary({ today, period, stats, currentStreak, openDay, addToday }: Props) {
  const { days, loggedDays, totalMeals } = stats;
  const dates = period === "week" ? calendarWeek(today) : days.map(day => day.date);
  const byDate = new Map(days.map(day => [day.date, day.mealCount]));
  const todayCount = byDate.get(today) ?? 0;
  const lastMeal = [...days].reverse().find(day => day.mealCount > 0);
  const label = period === "week" ? "Esta semana" : "Últimos " + period + " días";
  const ActionIcon = todayCount ? ArrowUpRight : Plus;

  return (
    <View style={styles.card} testID="progress-summary">
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>{label}</Text>
          <Text style={styles.range}>{shortDate(dates[0])} – {shortDate(dates[dates.length - 1])}</Text>
        </View>
        {currentStreak > 0 && (
          <View style={styles.streak}>
            <Flame size={14} color="#FFB46B" fill="#FFB46B" />
            <Text style={styles.streakText}>
              {currentStreak} {currentStreak === 1 ? "día" : "días"} {todayCount ? "de racha" : "hasta ayer"}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.number} testID="progress-logged-days">
            {loggedDays}<Text style={styles.denominator}> / {dates.length}</Text>
          </Text>
          <Text style={styles.label}>{loggedDays === 1 ? "día con comidas" : "días con comidas"}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metric}>
          <Text style={styles.number}>{totalMeals}</Text>
          <Text style={styles.label}>{totalMeals === 1 ? "comida guardada" : "comidas guardadas"}</Text>
        </View>
      </View>
      {period === 30 ? (
        <View style={styles.month}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(loggedDays / 30) * 100}%` }]} />
          </View>
          {lastMeal && (
            <Pressable accessibilityRole="button" onPress={() => openDay(lastMeal.date)} style={styles.lastMeal}>
              <Text style={styles.link}>Última comida · {lastMeal.date === today ? "Hoy" : shortDate(lastMeal.date)}</Text>
              <ArrowUpRight size={15} color={colors.mint} />
            </Pressable>
          )}
        </View>
      ) : (
        <View style={styles.week}>
          {dates.map(key => {
            const isToday = key === today;
            const future = key > today;
            const count = byDate.get(key) ?? 0;
            const label = isToday ? "Hoy" : weekdays[new Date(key + "T12:00:00Z").getUTCDay()];
            const status = future ? "Próximo día" : count ? countMeals(count) : "Sin comidas";
            return (
              <Pressable
                key={key}
                testID={"progress-day-" + key}
                accessibilityRole="button"
                accessibilityLabel={label + " " + shortDate(key) + " · " + status}
                disabled={future}
                onPress={() => openDay(key)}
                style={({ pressed }) => [
                  styles.day, isToday && styles.today, future && styles.future, pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.weekday, isToday && styles.todayText]}>{label}</Text>
                <Text style={[styles.date, isToday && styles.todayText]}>{Number(key.slice(8))}</Text>
                <View style={styles.mark}>
                  {count > 0 && <Check size={14} strokeWidth={3} color={isToday ? colors.forest : colors.mint} />}
                  {!count && !future && <View style={[styles.dot, isToday && styles.todayDot]} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      <View style={styles.footer}>
        <Text style={styles.status} testID="progress-today">
          {"Hoy · " + countMeals(todayCount)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={todayCount ? "Ver diario de hoy" : "Registrar comida de hoy"}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          onPress={todayCount ? () => openDay(today) : addToday}
        >
          <ActionIcon size={16} color={colors.forest} />
          <Text style={styles.actionText}>{todayCount ? "Ver diario" : "Registrar"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.forest, borderRadius: 24, padding: 18, marginBottom: 16, ...shadows.card },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  range: { color: "#CEE1D6", fontSize: 13, marginTop: 4 },
  streak: { flexDirection: "row", gap: 5, alignItems: "center", backgroundColor: "rgba(255,255,255,0.11)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16 },
  streakText: { color: "#FFE2BB", fontSize: 12, fontWeight: "600" },
  metrics: { flexDirection: "row", alignItems: "center", marginTop: 18, gap: 16 },
  metric: { flex: 1 },
  number: { color: "#FFF", fontWeight: "800", fontSize: 32, letterSpacing: -1 },
  denominator: { fontSize: 18, fontWeight: "400", color: "#CEE1D6" },
  label: { fontSize: 12, color: "#CEE1D6", marginTop: 3 },
  divider: { width: 1, height: 42, backgroundColor: "#426456" },
  week: { flexDirection: "row", marginTop: 16, gap: 3 },
  day: { flex: 1, minWidth: 0, paddingVertical: 7, alignItems: "center", gap: 3, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.07)" },
  weekday: { color: "#CEE1D6", fontSize: 11, fontWeight: "600" },
  date: { color: "white", fontSize: 16, fontWeight: "700" },
  mark: { height: 14, justifyContent: "center" },
  dot: { height: 5, width: 5, backgroundColor: "#91B3A8", borderRadius: 3 },
  today: { backgroundColor: colors.mint },
  todayText: { color: colors.forest },
  todayDot: { backgroundColor: colors.forest },
  future: { opacity: 0.48 },
  pressed: { opacity: 0.75 },
  month: { marginTop: 18 },
  track: { height: 6, borderRadius: 3, backgroundColor: "#426456", overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.mint },
  lastMeal: { minHeight: 44, flexDirection: "row", gap: 6, alignItems: "center" },
  link: { color: colors.mint, fontSize: 13, fontWeight: "600" },
  footer: { marginTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  status: { flex: 1, fontSize: 14, fontWeight: "600", color: "#FFF" },
  action: { minHeight: 44, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.mint, flexDirection: "row", gap: 5, alignItems: "center" },
  actionText: { fontSize: 13, fontWeight: "700", color: colors.forest },
});
