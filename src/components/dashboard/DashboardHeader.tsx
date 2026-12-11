import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Moon,
  Sun,
  Target,
} from "lucide-react-native";
import { DayStrip } from "@/components/dashboard/DayStrip";
import { StreakBadge } from "@/components/dashboard/StreakBadge";
import { colors, shadows } from "@/constants/colors";
import { APP_TIME_ZONE } from "@/utils/dates";

interface DashboardHeaderProps {
  firstName?: string | null;
  planObjectiveTitle?: string | null;
  isDark: boolean;
  selectedDate: Date;
  formattedDate: string;
  isToday: boolean;
  showDays: boolean;
  onToggleDark: () => void;
  onOpenGuide: () => void;
  onOpenStreak: () => void;
  onOpenMasterPlan: () => void;
  onChangeDay: (delta: number) => void;
  onToggleShowDays: () => void;
  onSelectDate: (date: Date) => void;
  onResetToday: () => void;
}

export function DashboardHeader({
  firstName,
  planObjectiveTitle,
  isDark,
  selectedDate,
  formattedDate,
  isToday,
  showDays,
  onToggleDark,
  onOpenGuide,
  onOpenStreak,
  onOpenMasterPlan,
  onChangeDay,
  onToggleShowDays,
  onSelectDate,
  onResetToday,
}: DashboardHeaderProps) {
  return (
    <>
      {/* Encabezado con Saludo, Guía y Racha */}
      <View style={styles.topHeader}>
        <View style={styles.greetingWrap}>
          <Text style={styles.greetingEyebrow}>TU DIARIO PERSONAL</Text>
          <Text accessibilityRole="header" style={styles.greetingTitle}>
            {firstName ? `Hola, ${firstName}` : "Tu espacio de bienestar"}
          </Text>
          <Text style={styles.greetingSubtitle}>Un día a la vez, a tu ritmo.</Text>
          {planObjectiveTitle && (
            <TouchableOpacity
              onPress={onOpenMasterPlan}
              activeOpacity={0.7}
              style={styles.headerPlanPill}
              accessibilityRole="button"
              accessibilityLabel={`Plan Maestro activo: ${planObjectiveTitle}`}
            >
              <View style={styles.headerPlanDot} />
              <Target size={13} color={colors.primaryDark} />
              <Text style={styles.headerPlanPillText} numberOfLines={1}>
                {planObjectiveTitle}
              </Text>
              <ChevronRight size={13} color={colors.primaryDark} />
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.headerRightActions}>
          <TouchableOpacity
            style={styles.helpGuideBtn}
            onPress={onToggleDark}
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
            onPress={onOpenGuide}
            activeOpacity={0.8}
            accessibilityLabel="¿Cómo funciona la app?"
            accessibilityRole="button"
          >
            <HelpCircle size={18} color={colors.primary} />
          </TouchableOpacity>
          <StreakBadge onPress={onOpenStreak} />
        </View>
      </View>

      {/* Navegador de Fecha */}
      <View style={styles.dateSelector}>
        <View style={styles.dateRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Día anterior"
            style={styles.dateArrow}
            onPress={() => onChangeDay(-1)}
          >
            <ChevronLeft size={18} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.dateCenter}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Elegir fecha del diario"
              accessibilityState={{ expanded: showDays }}
              aria-expanded={showDays}
              onPress={onToggleShowDays}
              style={styles.datePickerButton}
            >
              <CalendarDays size={16} color={colors.primary} />
              <View style={styles.dateCopy}>
                <Text style={styles.dateTitle}>
                  {isToday
                    ? `Hoy, ${selectedDate.toLocaleDateString("es-CL", {
                        timeZone: APP_TIME_ZONE,
                        day: "numeric",
                        month: "short",
                      })}`
                    : formattedDate}
                </Text>
              </View>
              {showDays ? (
                <ChevronUp size={15} color={colors.textSecondary} />
              ) : (
                <ChevronDown size={15} color={colors.textSecondary} />
              )}
            </TouchableOpacity>
            {!isToday && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Volver a hoy"
                onPress={onResetToday}
              >
                <Text style={styles.todayLink}>Volver a hoy</Text>
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Día siguiente"
            style={[styles.dateArrow, isToday && styles.dateArrowDisabled]}
            onPress={() => !isToday && onChangeDay(1)}
            disabled={isToday}
          >
            <ChevronRight
              size={18}
              color={isToday ? colors.textMuted : colors.text}
            />
          </TouchableOpacity>
        </View>
        {showDays && <DayStrip date={selectedDate} onSelect={onSelectDate} />}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    marginTop: 4,
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  helpGuideBtn: {
    width: 44,
    height: 44,
    borderRadius: 17,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  greetingWrap: {
    flex: 1,
    marginRight: 10,
  },
  greetingEyebrow: {
    fontSize: 9,
    letterSpacing: 1.6,
    fontWeight: "700",
    color: colors.primary,
    marginBottom: 7,
  },
  greetingTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.5,
  },
  greetingSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: "500",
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
    borderRadius: 24,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
    maxWidth: 500,
    width: "100%",
    alignSelf: "center",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateArrow: {
    width: 44,
    height: 44,
    borderRadius: 16,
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
  datePickerButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    maxWidth: "100%",
  },
  dateCopy: { flexShrink: 1 },
  todayLink: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: "600",
    minHeight: 44,
    paddingVertical: 12,
  },
});
