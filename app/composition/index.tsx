import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Camera, ChartNoAxesCombined, Check, ImagePlus, PenLine } from "lucide-react-native";
import { AppButton, PageBackHeader } from "@/components/common/AppUI";
import { MeasurementForm } from "@/components/composition/MeasurementForm";
import { MeasurementDetail } from "@/components/composition/MeasurementDetail";
import { GoalReview } from "@/components/composition/GoalReview";
import { colors, layout } from "@/constants/colors";
import { useAuthStore } from "@/stores/useAuthStore";
import { pickReport, scanReport } from "@/services/compositionScan";
import { readMeasurements, writeMeasurements } from "@/services/compositionStorage";
import { changeEntry, displayDate, Draft, Measurement, sameEntry, toDraft, validateDraft } from "@/utils/bodyComposition";
import { getDateKey } from "@/utils/dates";
import { showAlert, showToast } from "@/utils/alerts";

export default function CompositionScreen() {
  const id = useAuthStore(state => state.user?.id);
  return id ? <Composition key={id} userId={id} /> : null;
}

function Composition({ userId }: { userId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const scan = useRef<AbortController | null>(null);
  const [history, setHistory] = useState<Measurement[] | null>(null);
  const [selected, setSelected] = useState<Measurement | null>(null);
  const [original, setOriginal] = useState<Measurement | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    readMeasurements(userId).then(entries => {
      if (!active) return;
      setHistory(entries);
      setSelected(entries[0] ?? null);
    }).catch(() => {
      if (active) setError("No se pudo abrir tu historial. Comprueba el almacenamiento de este dispositivo.");
    });
    return () => { active = false; scan.current?.abort(); };
  }, [userId, attempt]);

  const top = () => scroll.current?.scrollTo({ y: 0, animated: false });
  function start(entry: Measurement | null = null) {
    setOriginal(entry);
    setDraft(entry ? toDraft(entry) : { date: displayDate(getDateKey()), source: "Manual", fields: {} });
    setNotice("");
    setError("");
    top();
  }
  function cancel() {
    scan.current?.abort();
    setScanning(false);
    setDraft(null);
    setOriginal(null);
    setError("");
    setNotice("");
    top();
  }
  function back() {
    if (draft || scanning) cancel();
    else if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/history");
  }

  async function recognize(file: File) {
    const controller = new AbortController();
    scan.current = controller;
    setScanning(true);
    setError("");
    top();
    try {
      const entry = await scanReport(file, controller.signal);
      if (controller.signal.aborted) return;
      setDraft(toDraft(entry));
      const count = Object.keys(entry.values).length;
      setNotice((count ? "Revisa cada valor antes de guardar." : "No se distinguieron las medidas. Puedes completarlas a mano.") +
        (!entry.date ? " Indica la fecha del informe." : "") + (!entry.source ? " Elige la fuente." : ""));
    } catch {
      if (!controller.signal.aborted) setError("No se pudo leer la imagen. Prueba con otra foto nítida, de frente, o ingresa los datos a mano.");
    } finally {
      if (!controller.signal.aborted) setScanning(false);
    }
  }

  async function save(remove = false) {
    if (!history || saving || (!draft && !remove)) return;
    let entry: Measurement | null;
    let updated: Measurement[];
    try {
      entry = draft && !remove ? validateDraft(draft) : null;
      updated = changeEntry(history, remove ? selected : original, entry);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisa la medición.");
      return;
    }
    setSaving(true);
    try {
      const latest = await readMeasurements(userId);
      if (JSON.stringify(history) !== JSON.stringify(latest)) {
        setError("El historial cambió en otra ventana. Recarga la página para ver los cambios.");
        return;
      }
      await writeMeasurements(userId, updated);
      setHistory(updated);
      setSelected(entry ?? updated[0] ?? null);
      cancel();
      showToast({ type: "success", title: remove ? "Medición eliminada" : "Medición guardada" });
    } catch {
      setError("No se pudo guardar el cambio. Revisa el espacio disponible e inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }
  function remove() {
    if (selected) showAlert("¿Eliminar medición?", selected.source + " · " + displayDate(selected.date) + ". Esta acción no se puede deshacer.", [
      { text: "Cancelar", style: "cancel" }, { text: "Eliminar", style: "destructive", onPress: () => void save(true) },
    ]);
  }

  const actions = (
    <View style={{ gap: 10 }}>
      {Platform.OS === "web" && <>
        <AppButton title="Tomar foto del informe" icon={<Camera color="#fff" size={19} />}
          onPress={() => pickReport(true, recognize)} disabled={saving} />
        <AppButton title="Elegir foto o captura" icon={<ImagePlus color={colors.primary} size={19} />}
          onPress={() => pickReport(false, recognize)} secondary disabled={saving} />
      </>}
      <AppButton title="Ingresar a mano" icon={<PenLine color={colors.primary} size={18} />}
        onPress={() => start()} secondary disabled={saving} />
    </View>
  );
  return (
    <ScrollView ref={scroll} style={styles.root} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[layout.narrowPage, styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 50 }]}>
      <PageBackHeader title={draft ? (original ? "Editar medición" : notice ? "Revisar medición" : "Nueva medición") : "Composición corporal"}
        onBack={back} disabled={saving} />
      {!history ? (error ? <>
        <Text style={styles.error}>{error}</Text>
        <AppButton title="Reintentar" onPress={() => { setError(""); setAttempt(n => n + 1); }} />
      </> : <ActivityIndicator color={colors.primary} />) : scanning ? (
        <View style={styles.intro}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.headline}>Leyendo el informe…</Text>
          <Text style={styles.copy}>La imagen se procesa en tu dispositivo. La primera lectura puede tardar un poco.</Text>
          <AppButton title="Cancelar lectura" secondary onPress={cancel} />
        </View>
      ) : draft ? <>
        {!!notice && <Text style={styles.note}>{notice}</Text>}
        <MeasurementForm draft={draft} previousSources={history.map(item => item.source)} onChange={value => { setDraft(value); setError(""); }}
          error={error} onSave={() => void save()} busy={saving} onCancel={cancel} />
      </> : <>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {selected ? <>
          <MeasurementDetail history={history} selected={selected} edit={() => start(selected)} remove={remove} busy={saving} />
          <Text style={styles.copy}>Toca un dato para ver su evolución hasta la fecha elegida. Solo se comparan mediciones de la misma fuente.</Text>
        </> : (
          <View style={styles.intro}>
            <View style={styles.icon}><ChartNoAxesCombined color={colors.primary} size={28} /></View>
            <Text style={styles.headline}>Tu primera medición</Text>
            <Text style={styles.copy}>Usa tu balanza, una evaluación nutricional, un InBody u otro informe. Puedes empezar con un solo dato.</Text>
          </View>
        )}
        {selected && <Text style={styles.title}>Nueva medición</Text>}
        {actions}
        <Text style={styles.copy}>
          {Platform.OS === "web" ? "La foto se lee aquí y se descarta. El historial queda solo en este navegador y dirección web." :
            "El historial queda solo en este dispositivo. Para leer fotos, abre la versión web."}
        </Text>
        {history.length > 0 && <>
          <Text style={styles.title}>Historial</Text>
          {history.map(item => {
            const active = !!selected && sameEntry(item, selected);
            return <Pressable key={item.date + item.source} accessibilityRole="button" accessibilityState={{ selected: active }}
              style={[styles.row, active && styles.active]} disabled={saving}
              onPress={() => { setSelected(item); top(); }}>
              <Text style={styles.date}>{displayDate(item.date)}</Text>
              <Text style={[styles.copy, { flex: 1 }]}>{item.source}</Text>
              {active && <Check size={18} color={colors.primary} />}
            </Pressable>;
          })}
          {!!selected?.values.weight && selected.date === history.find(entry => entry.values.weight)?.date &&
            <GoalReview weight={selected.values.weight} />}
        </>}
      </>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { gap: 14 },
  intro: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 20, gap: 12 },
  icon: { width: 52, height: 52, borderRadius: 17, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  headline: { color: colors.text, fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.4 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700", marginTop: 6 },
  copy: { fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  note: { color: colors.primaryDark, backgroundColor: colors.primaryLight, padding: 14, borderRadius: 14, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 15, borderRadius: 15, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  active: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  date: { fontSize: 15, fontWeight: "700", color: colors.text },
});
