import type { MasterPlanData } from "@/data/masterPlan";
import { useAuthStore } from "@/stores/useAuthStore";
import { Measurement, sameEntry } from "@/utils/bodyComposition";
import { getDateKey } from "@/utils/dates";
import { isLatestWeight, Profile, Proposal, updatePlan } from "@/utils/compositionPlan";
import { readMeasurements, writeMeasurements } from "./compositionStorage";
import { getPersonalPlan, savePersonalPlan } from "./personalPlanService";
import { supabase } from "./supabase";
import { hasNewerWeight } from "./weightService";

function requireUser(id: string) {
  if (useAuthStore.getState().user?.id !== id) throw new Error("La sesión cambió. Vuelve a abrir la medición.");
}

export async function applyComposition(profile: Profile, entry: Measurement, proposal: Proposal, plan: MasterPlanData | null) {
  const id = profile.id;
  requireUser(id);
  const history = await readMeasurements(id);
  const latest = history.find(item => sameEntry(item, entry));
  if (!isLatestWeight(history, entry) || !latest || JSON.stringify(latest.values) !== JSON.stringify(entry.values) ||
      entry.date > getDateKey() || entry.values.weight !== proposal.weight) {
    throw new Error("Revisa la última medición antes de actualizar tu plan.");
  }
  if (await hasNewerWeight(id, entry.date)) {
    throw new Error("Hay un pesaje más reciente. Conservamos este informe como histórico. Usa una medición actual para ajustar el plan.");
  }
  if (plan) {
    const current = await getPersonalPlan(id);
    if (JSON.stringify(plan) !== JSON.stringify(current)) {
      throw new Error("El Plan Maestro cambió. Recarga la página antes de aplicar las metas.");
    }
  }
  requireUser(id);
  const { objective, activity, weight, goals } = proposal;
  // The existing RPC saves the profile and active targets in one transaction.
  // Omitting dietary fields preserves allergies and food preferences.
  const { data, error } = await supabase.rpc("complete_onboarding", {
    p_profile: {
      age: profile.age, gender: profile.gender, height_cm: profile.height_cm,
      current_weight_kg: weight, objective, activity_level: activity,
    },
    p_goals: {
      calories: goals.calories, protein_g: goals.proteinG, carbs_g: goals.carbsG, fat_g: goals.fatG,
    },
  });
  if (error || !data || data.id !== id) throw new Error("No pudimos confirmar los cambios. Tu medición sigue guardada.");
  requireUser(id);
  useAuthStore.getState().setProfile(data);

  // These two records are outside the RPC. Report partial failure explicitly.
  const pending: string[] = [];
  try {
    const { error: logError } = await supabase.from("weight_logs").upsert({
      user_id: id, logged_date: entry.date, weight_kg: Math.round(weight * 10) / 10,
      logged_at: new Date().toISOString(),
    }, { onConflict: "user_id,logged_date" });
    if (logError) pending.push("el historial de peso");
  } catch {
    pending.push("el historial de peso");
  }
  if (plan) {
    try {
      requireUser(id);
      await savePersonalPlan(updatePlan(plan, entry, proposal), { syncGoals: false });
    } catch {
      pending.push("el Plan Maestro");
    }
  }
  // Only the confirmed report may supply the body measurements shown in
  // Settings. A later scan can have the exact same weight and targets.
  let updated: Measurement[] | null = null;
  try {
    requireUser(id);
    const stored = await readMeasurements(id);
    if (JSON.stringify(stored) !== JSON.stringify(history)) throw new Error();
    const marked = stored.map(item => {
      if (sameEntry(item, entry)) item.applied = true;
      else delete item.applied;
      return item;
    });
    await writeMeasurements(id, marked);
    updated = marked;
  } catch {
    pending.push("la referencia local del informe");
  }
  return { pending, updated };
}
