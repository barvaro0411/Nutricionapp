import React, { useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Check, ChevronDown, ChevronUp } from "lucide-react-native";
import { AppButton } from "@/components/common/AppUI";
import { colors } from "@/constants/colors";
import { useDailyNutrition } from "@/hooks/useDailyNutrition";
import { usePersonalPlan } from "@/hooks/usePersonalPlan";
import { useWeeklyStats } from "@/hooks/useWeeklyStats";
import { useChileToday } from "@/hooks/useChileToday";
import { applyComposition } from "@/services/applyComposition";
import { useAuthStore } from "@/stores/useAuthStore";
import type { ActivityLevel, Objective } from "@/types/profile";
import { decimal, displayDate, Measurement } from "@/utils/bodyComposition";
import { activities, makeProposal, objectives, trendNote } from "@/utils/compositionPlan";
import { dateForMealRoute, getWeekday } from "@/utils/dates";
import { getMatchDayWeekdays } from "@/utils/personalPlan";
import { shiftDateKey } from "@/utils/progressStats";

type Props = {
  entry: Measurement;
  history: Measurement[];
  busy: boolean;
  onBusy: (saving: boolean) => void;
  onApplied: (updated: Measurement[]) => void;
  onClose: () => void;
  top: () => void;
};

const activityHints: Record<ActivityLevel, string> = {
  sedentary: "Trabajo sentado y poco ejercicio",
  light: "1 o 2 días de ejercicio por semana",
  moderate: "3 a 5 días de entrenamiento por semana",
  active: "6 o 7 días intensos o trabajo activo",
  very_active: "Trabajo físico pesado o sesiones dobles",
};

const links = [
  ["Proteína y ejercicio", "https://pubmed.ncbi.nlm.nih.gov/28642676/"],
  ["Energía y fuerza", "https://pubmed.ncbi.nlm.nih.gov/37914977/"],
  ["Mediciones comparables", "https://inbodyusa.com/general/inbody-test/"],
];

export function GoalReview({ entry, history, busy, onBusy, onApplied, onClose, top }: Props) {
  const router = useRouter();
  const client = useQueryClient();
  const profile = useAuthStore(state => state.profile);
  const userId = useAuthStore(state => state.user?.id);
  const [objective, setObjective] = useState<Objective | null>(profile?.objective ?? null);
  const [activity, setActivity] = useState<ActivityLevel | null>(profile?.activity_level ?? null);
  const [expanded, setExpanded] = useState(false);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<string[] | null>(null);
  const lock = useRef(false);
  const today = useChileToday();
  const daily = useDailyNutrition(dateForMealRoute(today));
  const plan = usePersonalPlan();
  const { data: week } = useWeeklyStats(7, shiftDateKey(today, -1));

  if (result) {
    return <View style={styles.panel}>
      <Text style={styles.title}>Perfil y metas actualizados</Text>
      <Text style={styles.copy}>El diario ya usa las nuevas metas. Tus comidas se mantienen.</Text>
      {!!result.length && <Text accessibilityRole="alert" style={styles.error}>
        No pudimos sincronizar {result.join(" y ")}. Revisa la conexión y vuelve a aplicar la propuesta.
      </Text>}
      <AppButton title="Ver mi diario" onPress={() => router.replace({ pathname: "/(tabs)", params: { date: today } })} />
      <AppButton secondary title="Ver mis mediciones" onPress={onClose} />
    </View>;
  }

  if (!profile || profile.id !== userId || !profile.age || !profile.height_cm || !profile.gender || profile.age < 18) {
    const underage = !!profile?.age && profile.age < 18;
    return <View style={styles.panel}>
      <Text style={styles.copy}>{underage ? "El cálculo automático de metas es solo para adultos." :
        "Completa tu perfil para preparar metas basadas en tu medición."}</Text>
      {!underage && <AppButton title="Completar mi perfil" onPress={() => router.push({ pathname: "/(onboarding)/profile-setup", params: { fromSettings: "true" } })} />}
      <AppButton title="Volver a la medición" secondary onPress={onClose} />
    </View>;
  }

  const proposal = activity && objective ? makeProposal(profile, entry, objective, activity) : null;
  const goal = daily.data?.standardGoal;
  const specialDays = getMatchDayWeekdays(plan.data);
  const specialToday = specialDays.includes(getWeekday(dateForMealRoute(today)));
  const current = proposal && !("error" in proposal) ? proposal : null;
  const meals = plan.data?.mealSchedule.length || 4;
  const change = current ? current.goals.calories - current.maintenance : 0;
  const proteinGap = current && week?.loggedDays ? current.goals.proteinG - week.averages.protein : 0;
  const Chevron = expanded ? ChevronUp : ChevronDown;

  async function apply() {
    if (!current || !profile || !userId || !goal || !plan.isSuccess || lock.current) return;
    lock.current = true;
    onBusy(true);
    setError("");
    try {
      const { pending, updated } = await applyComposition(profile, entry, current, plan.data);
      if (updated) {
        onApplied(updated);
        client.setQueryData(["composition", userId], updated);
      }
      await Promise.all(["personalPlan", "dailyNutrition", "weeklyStats", "weightTracker"].map(key =>
        client.invalidateQueries({ queryKey: [key, userId] })));
      setResult(pending);
      top();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron actualizar tus metas.");
    } finally {
      lock.current = false;
      onBusy(false);
    }
  }

  return <>
    <View style={styles.panel}>
      <Text style={styles.kicker}>{entry.source} · {displayDate(entry.date)} · {decimal(entry.values.weight!)} kg</Text>
      <Text style={styles.title}>¿Qué quieres lograr?</Text>
      <View style={styles.options}>
        {(Object.keys(objectives) as Objective[]).map(key => (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: objective === key }}
            disabled={busy} onPress={() => { setObjective(key); setError(""); }}
            style={[styles.choice, objective === key && styles.selected]}>
            <Text style={[styles.choiceLabel, objective === key && styles.chosenText]}>{objectives[key]}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.row}
        onPress={() => setExpanded(!expanded)} disabled={busy}>
        <Text style={[styles.label, { flex: 1 }]}>Actividad habitual</Text>
        <Text style={styles.link}>{activity ? activities[activity] : "Elegir"}</Text>
        <Chevron size={16} color={colors.primary} />
      </Pressable>
      {expanded && <View style={{ gap: 6 }}>
        {(Object.keys(activities) as ActivityLevel[]).map(key => (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={activities[key]}
            accessibilityHint={activityHints[key]} accessibilityState={{ selected: activity === key }}
            disabled={busy} onPress={() => { setActivity(key); setExpanded(false); setError(""); }}
            style={[styles.activity, activity === key && styles.selected]}>
            <Text style={[styles.label, activity === key && styles.chosenText]}>{activities[key]}</Text>
            <Text style={styles.copy}>{activityHints[key]}</Text>
          </Pressable>
        ))}
      </View>}
      <Text style={styles.copy}>{!proposal ? "Elige tu objetivo y tu nivel de actividad para ver la propuesta." :
        "error" in proposal ? proposal.error : trendNote(history, entry, proposal.objective)}</Text>
    </View>

    {current && <>
      <View style={styles.panel}>
        <Text style={styles.title}>Tus metas diarias</Text>
        <Text style={styles.copy}>Mantenimiento estimado de {current.maintenance} kcal.
          {change === 0 ? " La propuesta mantiene ese valor." : " La propuesta " +
            (change > 0 ? "suma " : "resta ") + Math.abs(change) + " kcal al día."}</Text>
        {daily.isPending || plan.isPending ? <ActivityIndicator color={colors.primary} /> :
          !goal || daily.isError || plan.isError ? <>
            <Text style={styles.error}>No pudimos comprobar tus metas actuales. La medición está guardada.</Text>
            <AppButton secondary title="Reintentar" onPress={() => { void daily.refetch(); void plan.refetch(); }} />
          </> : <>
            <View style={styles.table}>
              <View style={styles.line}>
                <Text style={styles.name}>Día estándar</Text>
                <Text style={styles.before}>Antes</Text>
                <Text style={styles.after}>Propuesta</Text>
              </View>
              {([
                ["Energía", goal.calories, current.goals.calories, "kcal"],
                ["Proteína", goal.protein_g, current.goals.proteinG, "g"],
                ["Carbohidratos", goal.carbs_g, current.goals.carbsG, "g"],
                ["Grasas", goal.fat_g, current.goals.fatG, "g"],
              ] as const).map(([name, before, after, unit]) => (
                <View key={name} style={styles.line}>
                  <Text style={styles.name}>{name}</Text>
                  <Text style={styles.before}>{before} {unit}</Text>
                  <Text style={styles.after}>{after} {unit}</Text>
                </View>
              ))}
            </View>
            {!!specialDays.length && plan.data && <Text style={styles.copy}>
              {specialToday ? "Hoy es día de carga. " : ""}Los días de carga de tu Plan Maestro mantienen sus {plan.data.dailyGoals.matchDay.calories} kcal.
            </Text>}
          </>}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: details }} style={styles.row}
          onPress={() => setDetails(!details)}>
          <Text style={styles.link}>Cómo se calculó</Text>
          {details ? <ChevronUp color={colors.primary} size={16} /> : <ChevronDown color={colors.primary} size={16} />}
        </Pressable>
        {details && <>
          <Text style={styles.copy}>Usamos {current.bmr} kcal de metabolismo basal {current.basalSource === "report" ? "del informe" :
            "estimado con tu edad, estatura, sexo y peso"} y tu actividad habitual. {current.objective === "gain_muscle" ? "Para ganar músculo proponemos un 5 % adicional." :
              current.objective === "maintain" ? "Para mantener tu peso usamos ese gasto estimado." :
                "Para reducir grasa proponemos restar un 10 %, con un máximo de 300 kcal."} El músculo y la grasa se usan para comparar tu evolución.</Text>
          {links.map(([label, url]) => <Pressable key={url} accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
            <Text style={styles.link}>{label} ↗</Text>
          </Pressable>)}
        </>}
        {current.basalSource === "fallback" && <Text style={styles.copy}>La tasa basal del informe difiere más del 20 % del cálculo del perfil. Usamos el cálculo del perfil. Verifica el dato antes de aplicar.</Text>}
      </View>
      <View style={styles.tip}>
        <Text style={styles.label}>Una idea para tus comidas</Text>
        <Text style={styles.copy}>Si haces {meals} comidas al día, puedes repartir la proteína en unas {Math.round(current.goals.proteinG / meals)} g por comida.</Text>
        {!!week?.loggedDays && <Text style={styles.copy}>En los últimos 7 días registraste {week.averages.protein} g diarios en promedio ({week.loggedDays} de 7 días con comidas).
          {proteinGap > 0 ? " Son " + proteinGap + " g menos que la propuesta. Revisa si anotaste todas tus comidas." :
            " Tu promedio registrado ya alcanza la propuesta de proteína."}</Text>}
      </View>
      <Text style={styles.copy}>Son estimaciones para adultos sanos. Si estás en embarazo, lactancia o sigues una pauta clínica, revisa los cambios con tu nutricionista.</Text>
      {goal && !daily.isError && plan.isSuccess && <>
        <Text style={styles.copy}>Al aplicar, actualizarás tu peso, actividad, objetivo y metas estándar. El pesaje del {displayDate(entry.date)} reemplazará cualquier otro de ese día.
          {plan.data ? " Tu Plan Maestro actualizará los datos corporales disponibles y ajustará las calorías y la proteína de cada comida. Mantendrás tus horarios y tu rutina." : ""}</Text>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <AppButton title="Aplicar a mi perfil y diario" icon={<Check size={19} color="#fff" />} onPress={apply} loading={busy} />
      </>}
    </>}
    <AppButton title="Solo conservar la medición" secondary disabled={busy} onPress={onClose} />
  </>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, padding: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  kicker: { fontSize: 14, fontWeight: "700", color: colors.primaryDark },
  copy: { fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, justifyContent: "space-between" },
  label: { color: colors.text, fontSize: 15, fontWeight: "700" },
  link: { color: colors.primaryDark, fontWeight: "700", fontSize: 14, paddingVertical: 6 },
  options: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  choice: { flex: 1, minHeight: 56, justifyContent: "center", borderRadius: 13, borderWidth: 1, borderColor: colors.cardBorder, padding: 6 },
  activity: { justifyContent: "center", borderRadius: 12, minHeight: 44, borderColor: colors.cardBorder, borderWidth: 1, padding: 10 },
  selected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  choiceLabel: { color: colors.textSecondary, textAlign: "center", fontSize: 14, lineHeight: 18, fontWeight: "600" },
  chosenText: { color: colors.primaryDark, fontWeight: "800" },
  table: { gap: 4 },
  line: { flexDirection: "row", minHeight: 35, alignItems: "center", gap: 2, borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
  name: { flex: 1.25, color: colors.text, fontSize: 13, fontWeight: "600" },
  before: { flex: 1, textAlign: "right", color: colors.textSecondary, fontSize: 13 },
  after: { flex: 1.1, textAlign: "right", color: colors.primaryDark, fontSize: 14, fontWeight: "800" },
  tip: { backgroundColor: colors.primaryLight, padding: 16, borderRadius: 16, gap: 6 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
});
