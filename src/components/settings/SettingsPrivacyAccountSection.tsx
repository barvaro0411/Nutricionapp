import React from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import {
  ChevronRight,
  FileText,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import { colors } from "@/constants/colors";

interface SettingsPrivacyAccountSectionProps {
  hasUser: boolean;
  hasConsent: boolean;
  isUpdatingConsent: boolean;
  loading: boolean;
  onToggleConsent: (value: boolean) => void;
  onOpenExport: () => void;
  onOpenLegal: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
}

export function SettingsPrivacyAccountSection({
  hasUser,
  hasConsent,
  isUpdatingConsent,
  loading,
  onToggleConsent,
  onOpenExport,
  onOpenLegal,
  onSignOut,
  onDeleteAccount,
}: SettingsPrivacyAccountSectionProps) {
  return (
    <>
      <Text style={styles.sectionTitle}>Privacidad, Datos e IA</Text>
      <View style={styles.actions}>
        <View style={styles.action}>
          <View style={styles.actionIcon}>
            <Sparkles size={20} color={colors.primary} />
          </View>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>Consentimiento de Análisis con IA</Text>
            <Text style={styles.actionDescription}>
              {hasConsent
                ? "Autorizado para foto, voz y Coach IA (sin datos personales)."
                : "Desactivado. Solo registro manual y catálogos locales."}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Consentimiento de análisis con IA"
            disabled={isUpdatingConsent || !hasUser}
            value={hasConsent}
            onValueChange={onToggleConsent}
            trackColor={{ false: colors.cardBorder, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.divider} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Exportar mis registros"
          onPress={onOpenExport}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <View style={styles.actionIcon}>
            <FileText size={20} color={colors.primary} />
          </View>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>Exportar mis registros</Text>
            <Text style={styles.actionDescription}>
              Genera un informe en PDF o CSV para tu nutricionista o médico.
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>

        <View style={styles.divider} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Política de Privacidad y Términos de Uso"
          onPress={onOpenLegal}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <View style={styles.actionIcon}>
            <ShieldCheck size={20} color={colors.primary} />
          </View>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>Privacidad y Términos de Uso</Text>
            <Text style={styles.actionDescription}>
              Ley 19.628, retención de fotos (14 días), uso de IA y tus derechos.
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>
      </View>

      <View style={styles.privacy}>
        <LockKeyhole size={20} color={colors.primary} />
        <View style={styles.actionCopy}>
          <Text style={styles.actionTitle}>Tu cuenta, tu progreso</Text>
          <Text style={styles.actionDescription}>
            Tus registros se guardan cifrados en tu cuenta. Cerrar sesión no los elimina.
          </Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar sesión"
        disabled={loading}
        onPress={onSignOut}
        style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
      >
        <LogOut size={18} color={colors.danger} />
        <Text style={styles.logoutText}>Cerrar sesión</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Eliminar mi cuenta permanentemente"
        disabled={loading}
        onPress={onDeleteAccount}
        style={({ pressed }) => [styles.deleteAccountBtn, pressed && styles.pressed]}
      >
        <Trash2 size={16} color={colors.textSecondary} />
        <Text style={styles.deleteAccountText}>Eliminar mi cuenta y datos</Text>
      </Pressable>

      <Text style={styles.footer}>Nutrición IA · Un día a la vez</Text>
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
  actions: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 24,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    minHeight: 74,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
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
  divider: {
    height: 1,
    backgroundColor: colors.cardBorder,
    marginHorizontal: 16,
  },
  privacy: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    backgroundColor: colors.primaryLight,
    borderRadius: 18,
    marginBottom: 20,
  },
  logout: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 14,
    backgroundColor: colors.card,
  },
  logoutText: { fontSize: 14, fontWeight: "600", color: colors.danger },
  deleteAccountBtn: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    marginTop: 10,
    borderRadius: 14,
  },
  deleteAccountText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
    textDecorationLine: "underline",
  },
  footer: {
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 20,
  },
  pressed: { opacity: 0.75 },
});
