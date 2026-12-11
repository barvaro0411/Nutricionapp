import React from "react";
import { Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Bell, CalendarPlus, Clock } from "lucide-react-native";
import { colors } from "@/constants/colors";
import type { MealReminderConfig } from "@/services/notificationService";

interface SettingsRemindersSectionProps {
  reminders: MealReminderConfig[];
  busyReminder: string | null;
  editingReminderId: string | null;
  webNotifStatus: string;
  onToggleEditingReminder: (id: string) => void;
  onToggleReminder: (id: string, value: boolean) => void;
  onShiftReminderTime: (rem: MealReminderConfig, deltaMinutes: number) => void;
  onTestReminder: () => void;
  onDownloadIcs: () => void;
}

export function SettingsRemindersSection({
  reminders,
  busyReminder,
  editingReminderId,
  webNotifStatus,
  onToggleEditingReminder,
  onToggleReminder,
  onShiftReminderTime,
  onTestReminder,
  onDownloadIcs,
}: SettingsRemindersSectionProps) {
  return (
    <>
      <Text style={styles.sectionTitle}>Un recordatorio a tiempo</Text>
      <Text style={styles.sectionDescription}>
        Toca cualquier horario para ajustarlo a tu rutina en Chile y activa avisos en tu navegador o calendario.
      </Text>

      <View style={styles.reminders}>
        {Platform.OS === "web" && (
          <View style={styles.webReminderNotice}>
            <Text style={styles.noticeText}>
              {webNotifStatus === "granted"
                ? "✅ Notificaciones permitidas. En Web/PWA suenan mientras la app está abierta; para alertas con la app cerrada usa Calendario (.ics)."
                : webNotifStatus === "denied"
                  ? "⚠️ Permiso bloqueado en este navegador. Habilítalo en el candado de la barra de dirección o usa Calendario (.ics)."
                  : "🔔 Activa cualquier recordatorio para autorizar avisos PWA (con la app abierta), o descárgalos en tu Calendario (.ics) con alarma diaria."}
            </Text>
            <View style={styles.webReminderActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Probar aviso ahora"
                onPress={onTestReminder}
                style={styles.webActionBtn}
              >
                <Bell size={13} color={colors.primaryDark} />
                <Text style={styles.webActionBtnText}>Probar aviso</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Agregar recordatorios a mi calendario"
                onPress={onDownloadIcs}
                style={styles.webActionBtn}
              >
                <CalendarPlus size={13} color={colors.primaryDark} />
                <Text style={styles.webActionBtnText}>Calendario (.ics)</Text>
              </Pressable>
            </View>
          </View>
        )}

        {reminders.map((rem, index) => {
          const isEditingTime = editingReminderId === rem.id;
          const timeFormatted = `${String(rem.hour).padStart(2, "0")}:${String(rem.minute).padStart(2, "0")}`;
          const mealLabel =
            rem.mealType === "breakfast"
              ? "Desayuno"
              : rem.mealType === "lunch"
                ? "Almuerzo"
                : rem.mealType === "water"
                  ? "Hidratación"
                  : "Once / Cena";

          return (
            <View
              key={rem.id}
              style={index > 0 || Platform.OS === "web" ? styles.reminderBorder : undefined}
            >
              <View style={styles.reminder}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Cambiar hora de ${mealLabel}, actual ${timeFormatted}`}
                  onPress={() => onToggleEditingReminder(rem.id)}
                  style={[styles.reminderTime, isEditingTime && styles.reminderTimeActive]}
                >
                  <Clock size={12} color={isEditingTime ? "#FFFFFF" : colors.primary} />
                  <Text style={[styles.timeText, isEditingTime && { color: "#FFFFFF" }]}>
                    {timeFormatted}
                  </Text>
                </Pressable>
                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>{mealLabel}</Text>
                  <Text style={styles.actionDescription}>
                    {rem.enabled
                      ? "Activado · Toca la hora para editar"
                      : "Desactivado · Toca la hora para editar"}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel={"Recordatorio de " + rem.mealType}
                  disabled={!!busyReminder}
                  value={rem.enabled}
                  onValueChange={(value) => onToggleReminder(rem.id, value)}
                  trackColor={{ false: colors.cardBorder, true: colors.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {isEditingTime && (
                <View style={styles.timeEditorRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Restar una hora"
                    disabled={!!busyReminder}
                    onPress={() => onShiftReminderTime(rem, -60)}
                    style={styles.timeStepBtn}
                  >
                    <Text style={styles.timeStepText}>-1h</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Restar quince minutos"
                    disabled={!!busyReminder}
                    onPress={() => onShiftReminderTime(rem, -15)}
                    style={styles.timeStepBtn}
                  >
                    <Text style={styles.timeStepText}>-15m</Text>
                  </Pressable>
                  <Text style={styles.timeEditorValue}>{timeFormatted}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sumar quince minutos"
                    disabled={!!busyReminder}
                    onPress={() => onShiftReminderTime(rem, 15)}
                    style={styles.timeStepBtn}
                  >
                    <Text style={styles.timeStepText}>+15m</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sumar una hora"
                    disabled={!!busyReminder}
                    onPress={() => onShiftReminderTime(rem, 60)}
                    style={styles.timeStepBtn}
                  >
                    <Text style={styles.timeStepText}>+1h</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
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
  reminders: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 24,
  },
  webReminderNotice: { padding: 14, backgroundColor: colors.primaryLight, gap: 10 },
  noticeText: { fontSize: 12, lineHeight: 18, color: colors.primaryDark, fontWeight: "600" },
  webReminderActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  webActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  webActionBtnText: { fontSize: 11, fontWeight: "700", color: colors.primaryDark },
  reminder: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  reminderBorder: { borderTopWidth: 1, borderTopColor: colors.cardBorder },
  reminderTime: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  reminderTimeActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  timeText: { fontSize: 12, fontWeight: "800", color: colors.text },
  actionCopy: { flex: 1, minWidth: 0 },
  actionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    lineHeight: 20,
  },
  actionDescription: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.textSecondary,
    marginTop: 2,
  },
  timeEditorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  timeStepBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  timeStepText: { fontSize: 12, fontWeight: "700", color: colors.text },
  timeEditorValue: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primaryDark,
    minWidth: 50,
    textAlign: "center",
  },
});
