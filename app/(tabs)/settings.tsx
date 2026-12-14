import { DetailSection } from "@/components/common/DetailSection";
import { useQuery } from "@tanstack/react-query";
import { readMeasurements } from "@/services/compositionStorage";
import { decimal, displayDate } from "@/utils/bodyComposition";
import { matchingProposal } from "@/utils/compositionPlan";
import { usePersonalPlan } from "@/hooks/usePersonalPlan";
import { waterGoalMlFor } from "@/utils/waterGoal";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import {
  Pencil,
  CheckCircle2,
  Sparkles,
  Moon,
  Sun,
  Smartphone,
} from "lucide-react-native";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { useDietaryPreferences } from "@/hooks/useDietaryPreferences";
import { useAiConsent } from "@/hooks/useAiConsent";
import { DietaryPreferencesSection } from "@/components/common/DietaryPreferencesSection";
import { useWeightTracker } from "@/hooks/useWeightTracker";
import { useDailyNutrition } from "@/hooks/useDailyNutrition";
import { useThemeStore, ThemeMode } from "@/stores/useThemeStore";
import {
  getReminderPreferences,
  toggleReminder,
  updateReminderTime,
  sendTestNotification,
  getWebNotificationStatus,
  buildRemindersIcs,
  MealReminderConfig,
  DEFAULT_CHILEAN_REMINDERS,
} from "@/services/notificationService";
import { showAlert, showToast } from "@/utils/alerts";
import {
  calculateBMR,
  calculateTDEE,
  calculateNutritionGoals,
} from "@/utils/nutritionCalculator";
import { QuickWeightModal } from "@/components/profile/QuickWeightModal";
import { CustomGoalsModal } from "@/components/profile/CustomGoalsModal";
import { SettingsBodyMetricsSection } from "@/components/settings/SettingsBodyMetricsSection";
import { SettingsRemindersSection } from "@/components/settings/SettingsRemindersSection";
import { SettingsPrivacyAccountSection } from "@/components/settings/SettingsPrivacyAccountSection";
import { PageHeading, AppButton, FormField } from "@/components/common/AppUI";
import { colors, layout } from "@/constants/colors";

export default function SettingsScreen() {
  const router = useRouter();
  const { user, profile, signOut, updateProfile, deleteAccount, loading } = useAuth();
  const { isPro, scansRemaining, maxFreeScans } = useSubscription();
  const {
    restrictions,
    customAllergies,
    toggleRestriction,
    addCustomAllergy,
    removeCustomAllergy,
    isSaving: isSavingDietary,
  } = useDietaryPreferences();
  const { hasConsent, setConsent, isUpdating: isUpdatingConsent } = useAiConsent();
  const { stats, logWeight, updateTargetWeight } = useWeightTracker();
  const { data: dailyNutrition } = useDailyNutrition();
  const { data: measurements } = useQuery({
    queryKey: ["composition", user?.id],
    queryFn: () => readMeasurements(user!.id),
    enabled: !!user?.id,
  });
  const applied = matchingProposal(measurements ?? [], profile, dailyNutrition?.standardGoal);
  const { mode: themeMode, isDark, setMode: setThemeMode } = useThemeStore();

  const [reminders, setReminders] = useState<MealReminderConfig[]>(
    DEFAULT_CHILEAN_REMINDERS
  );
  const [busyReminder, setBusyReminder] = useState<string | null>(null);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [webNotifStatus, setWebNotifStatus] = useState(() =>
    Platform.OS === "web" ? getWebNotificationStatus() : "granted"
  );
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [showCustomGoalsModal, setShowCustomGoalsModal] = useState(false);

  useEffect(() => {
    let active = true;
    getReminderPreferences(user?.id).then((prefs) => {
      if (active) setReminders(prefs);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const toggle = async (id: string, enabled: boolean) => {
    if (busyReminder) return;
    setBusyReminder(id);
    try {
      setReminders(await toggleReminder(id, enabled));
      if (Platform.OS === "web") {
        setWebNotifStatus(getWebNotificationStatus());
      }
    } catch (error) {
      if (Platform.OS === "web") {
        setWebNotifStatus(getWebNotificationStatus());
      }
      showAlert(
        "Recordatorios",
        error instanceof Error
          ? error.message
          : "No se pudo guardar el cambio."
      );
    } finally {
      setBusyReminder(null);
    }
  };

  const shiftReminderTime = async (rem: MealReminderConfig, deltaMinutes: number) => {
    if (busyReminder) return;
    const total = ((rem.hour * 60 + rem.minute + deltaMinutes) % 1440 + 1440) % 1440;
    const nextHour = Math.floor(total / 60);
    const nextMinute = total % 60;
    setBusyReminder(rem.id);
    try {
      setReminders(await updateReminderTime(rem.id, nextHour, nextMinute));
    } catch (error) {
      showAlert(
        "Horario",
        error instanceof Error ? error.message : "No se pudo actualizar la hora."
      );
    } finally {
      setBusyReminder(null);
    }
  };

  const handleTestReminder = async () => {
    try {
      await sendTestNotification();
      if (Platform.OS === "web") setWebNotifStatus(getWebNotificationStatus());
      showToast({
        type: "success",
        title: "Aviso enviado",
        message: "Tu recordatorio de prueba llegó correctamente.",
      });
    } catch (error) {
      if (Platform.OS === "web") setWebNotifStatus(getWebNotificationStatus());
      showAlert(
        "Notificaciones",
        error instanceof Error ? error.message : "No se pudo enviar el aviso de prueba."
      );
    }
  };

  const handleDownloadIcs = () => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const ics = buildRemindersIcs(reminders);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Recordatorios_Nutricion_IA.ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast({
      type: "success",
      title: "Calendario descargado",
      message: "Importa el archivo .ics para activar tus alarmas diarias.",
    });
  };

  const saveName = async () => {
    if (!name.trim()) {
      setEditError("Ingresa tu nombre.");
      return;
    }
    setEditError(null);
    const result = await updateProfile({ full_name: name.trim() });
    if (result.success) setEditing(false);
    else setEditError(result.error || "No se pudo guardar el nombre.");
  };

  const handleSaveQuickWeight = async (newWeightKg: number, newTargetKg?: number) => {
    await logWeight({ weightKg: newWeightKg });
    if (newTargetKg !== undefined) {
      await updateTargetWeight(newTargetKg);
    }
    await updateProfile({
      current_weight_kg: newWeightKg,
      ...(newTargetKg !== undefined ? { target_weight_kg: newTargetKg } : {}),
    });
  };

  const leave = () =>
    showAlert(
      "Cerrar sesión",
      "Tus registros seguirán guardados en tu cuenta.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Cerrar sesión",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut();
              router.replace("/(auth)/login");
            } catch {
              showAlert(
                "No se pudo cerrar la sesión",
                "Reintenta para continuar."
              );
            }
          },
        },
      ]
    );

  const objectives: Record<string, string> = {
    lose_weight: "Reducir grasa corporal",
    maintain: "Mantener mi peso",
    gain_muscle: "Ganar masa muscular",
  };

  const activityLabels: Record<string, string> = {
    sedentary: "Sedentaria",
    light: "Ligera (1-3 días)",
    moderate: "Moderada (3-5 días)",
    active: "Activa (6-7 días)",
    very_active: "Muy activa",
  };

  // Cálculos de composición corporal
  const currentWeight = profile?.current_weight_kg ?? stats?.latestWeightKg ?? null;
  const heightCm = profile?.height_cm ?? null;
  const targetWeight = profile?.target_weight_kg ?? stats?.targetWeightKg ?? null;

  let bmi: number | null = null;
  let bmiCategory = { label: "Por calcular", color: colors.textSecondary, bg: colors.surfaceMuted };
  if (currentWeight && heightCm && heightCm > 0) {
    const heightM = heightCm / 100;
    bmi = Math.round((currentWeight / (heightM * heightM)) * 10) / 10;
    if (bmi < 18.5) {
      bmiCategory = { label: "Bajo peso", color: colors.warning, bg: colors.warningLight };
    } else if (bmi < 25) {
      bmiCategory = { label: "Rango saludable", color: colors.primaryDark, bg: colors.primaryLight };
    } else if (bmi < 30) {
      bmiCategory = { label: "Sobrepeso leve", color: colors.warning, bg: colors.warningLight };
    } else {
      bmiCategory = { label: "Obesidad", color: colors.danger, bg: colors.dangerLight };
    }
  }

  let bmr: number | null = null;
  let tdee: number | null = null;
  if (currentWeight && heightCm) {
    const age = profile?.age ?? 30;
    const gender = profile?.gender ?? "other";
    bmr = applied?.proposal.bmr ?? calculateBMR(currentWeight, heightCm, age, gender);
    tdee = calculateTDEE(bmr, profile?.activity_level ?? "moderate");
  }

  // Meta de agua recomendada según peso corporal (aprox. 35 ml / kg)
  const { data: plan } = usePersonalPlan();
  const waterGoalMl = waterGoalMlFor(plan?.dailyGoals.waterMl, currentWeight);

  // Metas nutricionales activas
  const activeGoal = dailyNutrition?.goal;
  const caloriesGoal = activeGoal?.calories ?? (tdee || 2000);
  const proteinGoal = activeGoal?.protein_g ?? (currentWeight ? Math.round(currentWeight * 1.8) : 130);
  const carbsGoal = activeGoal?.carbs_g ?? 200;
  const fatGoal = activeGoal?.fat_g ?? 60;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <PageHeading
        eyebrow="A tu medida"
        title="Tu espacio"
        description="Administra tu perfil, tus metas y los hábitos que quieres mantener."
      />

      {/* Tarjeta de Identidad / Avatar */}
      <View style={styles.profileCard}>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile?.full_name || user?.email || "U")
                .charAt(0)
                .toUpperCase()}
            </Text>
          </View>
          <View style={styles.identity}>
            <Text style={styles.name}>{profile?.full_name || "Tu perfil"}</Text>
            <Text selectable style={styles.email}>
              {user?.email}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Editar mi nombre"
            style={styles.editButton}
            onPress={() => {
              setName(profile?.full_name || "");
              setEditing(true);
              setEditError(null);
            }}
          >
            <Pencil size={17} color={colors.mint} />
          </Pressable>
        </View>
        {user?.email_confirmed_at && (
          <View style={styles.verified}>
            <CheckCircle2 size={13} color={colors.mint} />
            <Text style={styles.verifiedText}>Correo verificado</Text>
          </View>
        )}
      </View>

      {/* Tarjeta de Suscripción NutriIA Pro */}
      <View style={styles.proCard}>
        <View style={styles.proCardHeader}>
          <View style={styles.proCardHeaderLeft}>
            <View style={styles.proIconBadge}>
              <Sparkles size={16} color="#4F46E5" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.proCardTitle}>
                {isPro ? "NutriIA Pro Activo 🌟" : "Plan Básico (Gratuito)"}
              </Text>
              <Text style={styles.proCardSub}>
                {isPro
                  ? "Escaneos y coach en vivo sin restricciones."
                  : `${scansRemaining} de ${maxFreeScans} escaneos disponibles hoy`}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPro ? "Ver detalles de mi plan Pro" : "Mejorar a NutriIA Pro"}
            style={[styles.proActionBtn, isPro && styles.proActionBtnActive]}
            onPress={() => router.push("/paywall")}
          >
            <Text style={[styles.proActionBtnText, isPro && styles.proActionBtnTextActive]}>
              {isPro ? "Ver plan" : "Mejorar"}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Editor de Nombre en Modal/Inline */}
      {editing && (
        <View style={styles.editor}>
          <FormField
            label="Nombre completo"
            value={name}
            onChangeText={setName}
            maxLength={80}
            editable={!loading}
          />
          {editError && (
            <Text accessibilityRole="alert" style={styles.error}>
              {editError}
            </Text>
          )}
          <View style={styles.editorActions}>
            <View style={styles.editorButton}>
              <AppButton
                title="Cancelar"
                onPress={() => setEditing(false)}
                secondary
                disabled={loading}
              />
            </View>
            <View style={styles.editorButton}>
              <AppButton
                title="Guardar nombre"
                onPress={() => void saveName()}
                loading={loading}
              />
            </View>
          </View>
        </View>
      )}

      <SettingsBodyMetricsSection
        currentWeight={currentWeight}
        targetWeight={targetWeight}
        heightCm={heightCm}
        activityLabel={
          profile?.activity_level
            ? activityLabels[profile.activity_level]
            : "Nivel de actividad"
        }
        objectiveLabel={
          objectives[profile?.objective || ""] || "Mantener hábitos saludables"
        }
        objectiveBadgeLabel={
          profile?.objective ? objectives[profile.objective] : "Plan Personalizado"
        }
        bmi={bmi}
        bmiCategory={bmiCategory}
        bmr={bmr}
        tdee={tdee}
        caloriesGoal={caloriesGoal}
        proteinGoal={proteinGoal}
        carbsGoal={carbsGoal}
        fatGoal={fatGoal}
        waterGoalMl={waterGoalMl}
        onOpenWeightModal={() => setShowWeightModal(true)}
        onOpenProfileSetup={() =>
          router.push({
            pathname: "/(onboarding)/profile-setup",
            params: { fromSettings: "true" },
          })
        }
        onOpenHistory={() => router.push({ pathname: "/(tabs)/history", params: { section: "weight" } })}
        onOpenCustomGoals={() => setShowCustomGoalsModal(true)}
      />

      <Pressable accessibilityRole="button" accessibilityLabel="Abrir composición corporal"
        style={styles.composition} onPress={() => router.push("/composition")}>
        <Text style={styles.compositionTitle}>Composición corporal</Text>
        <Text style={styles.compositionText}>
          {applied ? [applied.entry.source, displayDate(applied.entry.date),
            applied.entry.values.skeletal && decimal(applied.entry.values.skeletal) + " kg de músculo esquelético",
            applied.entry.values.fatPercent && decimal(applied.entry.values.fatPercent) + " % de grasa",
          ].filter(Boolean).join(" · ") : "Revisar metas con una medición de tu cuerpo"}
        </Text>
      </Pressable>

      <DetailSection title="Apariencia" summary="Claro, oscuro o automático">
      {/* SECCIÓN: APARIENCIA Y MODO OSCURO */}
      <Text style={styles.sectionTitle}>Apariencia y Confort Visual</Text>
      <Text style={styles.sectionDescription}>
        Elige entre el tema claro o el modo Bosque Nocturno para registrar la once o la cena sin cansar la vista.
      </Text>
      <View style={styles.themeCard}>
        <View style={styles.themeOptionsRow}>
          {(
            [
              { key: "light" as ThemeMode, label: "Claro", desc: "Fresco y luminoso", Icon: Sun },
              { key: "dark" as ThemeMode, label: "Oscuro", desc: "Bosque nocturno", Icon: Moon },
              { key: "system" as ThemeMode, label: "Automático", desc: "Según tu equipo", Icon: Smartphone },
            ]
          ).map(({ key, label, desc, Icon }) => {
            const active = themeMode === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`Tema ${label}`}
                accessibilityState={{ selected: active }}
                onPress={() => setThemeMode(key)}
                style={[styles.themeOptionBtn, active && styles.themeOptionBtnActive]}
              >
                <View style={[styles.themeIconCircle, active && styles.themeIconCircleActive]}>
                  <Icon size={18} color={active ? "#FFFFFF" : colors.primary} />
                </View>
                <Text style={[styles.themeOptionTitle, active && styles.themeOptionTitleActive]}>
                  {label}
                </Text>
                <Text style={styles.themeOptionDesc}>{desc}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.themeStatusHint}>
          {isDark
            ? "🌙 Modo Bosque Nocturno activo · Descanso visual activado"
            : "☀️ Modo Claro activo · Contraste diurno"}
        </Text>
      </View>
      </DetailSection>

      <DetailSection title="Preferencias y alérgenos" summary="Restricciones e ingredientes a evitar">
      {/* 3. SECCIÓN: PREFERENCIAS Y ALÉRGENOS */}
      <Text style={styles.sectionTitle}>Preferencias y Alérgenos</Text>
      <Text style={styles.sectionDescription}>
        Sincronizado con tu cuenta: te alertaremos al registrar comidas, filtraremos recetas y tu Coach evitará estos ingredientes.
      </Text>
      <DietaryPreferencesSection
        restrictions={restrictions}
        customAllergies={customAllergies}
        onToggleRestriction={toggleRestriction}
        onAddCustomAllergy={addCustomAllergy}
        onRemoveCustomAllergy={removeCustomAllergy}
        disabled={isSavingDietary}
      />
      </DetailSection>

      <DetailSection title="Recordatorios" summary="Comidas, agua y calendario">
      <SettingsRemindersSection
        reminders={reminders}
        busyReminder={busyReminder}
        editingReminderId={editingReminderId}
        webNotifStatus={webNotifStatus}
        onToggleEditingReminder={(id) =>
          setEditingReminderId((prev) => (prev === id ? null : id))
        }
        onToggleReminder={(id, value) => void toggle(id, value)}
        onShiftReminderTime={(rem, delta) => void shiftReminderTime(rem, delta)}
        onTestReminder={() => void handleTestReminder()}
        onDownloadIcs={handleDownloadIcs}
      />
      </DetailSection>

      <DetailSection title="Privacidad y cuenta" summary="Consentimiento, exportar datos y cerrar sesión">
      <SettingsPrivacyAccountSection
        hasUser={!!user}
        hasConsent={hasConsent}
        isUpdatingConsent={isUpdatingConsent}
        loading={loading}
        onToggleConsent={(val) => {
          void setConsent(val).catch((err) => {
            showAlert("Error", err?.message || "No se pudo guardar tu preferencia.");
          });
        }}
        onOpenExport={() => router.push("/export")}
        onOpenLegal={() => router.push("/legal" as any)}
        onSignOut={leave}
        onDeleteAccount={() =>
          showAlert(
            "Eliminar mi cuenta permanentemente",
            "Esta acción borrará de forma irreversible tu perfil, comidas, hidratación, peso, fotos y conversaciones. ¿Estás seguro?",
            [
              { text: "Cancelar", style: "cancel" },
              {
                text: "Sí, eliminar mi cuenta",
                style: "destructive",
                onPress: async () => {
                  const res = await deleteAccount();
                  if (res.success) {
                    showAlert(
                      "Cuenta eliminada",
                      "Tu cuenta y todos tus datos han sido eliminados."
                    );
                    router.replace("/(auth)/login");
                  } else {
                    showAlert(
                      "Error al eliminar cuenta",
                      res.error || "Reintenta más tarde."
                    );
                  }
                },
              },
            ]
          )
        }
      />
      </DetailSection>

      {/* Modal Rápido de Peso */}
      <QuickWeightModal
        visible={showWeightModal}
        onClose={() => setShowWeightModal(false)}
        currentWeightKg={currentWeight}
        targetWeightKg={targetWeight}
        onSave={handleSaveQuickWeight}
        onRecalculateGoals={() => {
          setShowWeightModal(false);
          router.push({
            pathname: "/(onboarding)/profile-setup",
            params: { fromSettings: "true" },
          });
        }}
      />

      {/* Modal de Metas Personalizadas */}
      <CustomGoalsModal
        visible={showCustomGoalsModal}
        initialCalories={caloriesGoal}
        initialProtein={proteinGoal}
        initialCarbs={carbsGoal}
        initialFat={fatGoal}
        autoSuggested={
          applied?.proposal.goals ?? (currentWeight && heightCm
            ? calculateNutritionGoals({
                fullName: profile?.full_name || "Usuario",
                gender: profile?.gender ?? "other",
                age: profile?.age ?? 30,
                heightCm,
                weightKg: currentWeight,
                activityLevel: profile?.activity_level ?? "moderate",
                objective: profile?.objective ?? "maintain",
              })
            : null)
        }
        onClose={() => setShowCustomGoalsModal(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  composition: { borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, padding: 15, gap: 5, marginBottom: 14 },
  compositionTitle: { color: colors.primaryDark, fontSize: 15, fontWeight: "700" },
  compositionText: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  root: { flex: 1, backgroundColor: colors.background },
  content: { ...layout.narrowPage, paddingBottom: 48 },
  profileCard: {
    backgroundColor: colors.forest,
    padding: 20,
    borderRadius: 24,
    marginBottom: 16,
  },
  proCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.protein,
    marginBottom: 26,
  },
  proCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  proCardHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  proIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.proteinLight,
    alignItems: "center",
    justifyContent: "center",
  },
  proCardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  proCardSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  proActionBtn: {
    backgroundColor: "#4F46E5",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  proActionBtnActive: {
    backgroundColor: colors.surfaceMuted,
  },
  proActionBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  proActionBtnTextActive: {
    color: colors.textSecondary,
  },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 24, fontWeight: "800", color: colors.forest },
  identity: { flex: 1, minWidth: 0 },
  name: { fontSize: 18, fontWeight: "700", color: "#FFFFFF" },
  email: { fontSize: 12, lineHeight: 18, color: "#CEE1D6", marginTop: 2 },
  editButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#2C5B45",
  },
  verified: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  verifiedText: { fontSize: 11, color: colors.mint, fontWeight: "600" },
  editor: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
  },
  editorActions: { flexDirection: "row", gap: 10 },
  editorButton: { flex: 1 },
  error: { fontSize: 13, color: colors.danger, marginBottom: 16 },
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
  pressed: { opacity: 0.75 },
  themeCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 24,
    gap: 12,
  },
  themeOptionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  themeOptionBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 15,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    gap: 6,
  },
  themeOptionBtnActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  themeIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  themeIconCircleActive: {
    backgroundColor: colors.primary,
  },
  themeOptionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  themeOptionTitleActive: {
    color: colors.primaryDark,
    fontWeight: "800",
  },
  themeOptionDesc: {
    fontSize: 10,
    color: colors.textSecondary,
    textAlign: "center",
  },
  themeStatusHint: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
    textAlign: "center",
  },
});
