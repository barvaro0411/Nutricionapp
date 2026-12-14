import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { isLatestWeight } from "@/utils/compositionPlan";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Camera, ChartNoAxesCombined, Check, ImagePlus, PenLine } from "lucide-react-native";
import { AppButton, PageBackHeader } from "@/components/common/AppUI";
import { combinePages } from "@/utils/compositionReader";
import { PhotoPage, ReportPages } from "@/components/composition/ReportPages";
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
  const client = useQueryClient();
  const age = useAuthStore(state => state.profile?.age);
  const [planning, setPlanning] = useState(false);
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const scan = useRef<AbortController | null>(null);
  const [history, setHistory] = useState<Measurement[] | null>(null);
  const [selected, setSelected] = useState<Measurement | null>(null);
  const [original, setOriginal] = useState<Measurement | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pages, setPages] = useState<PhotoPage[]>([]);
  const [reading, setReading] = useState(0);
  const [corrected, setCorrected] = useState(false);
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
    setPages([]);
    setOriginal(entry);
    setDraft(entry ? toDraft(entry) : { date: displayDate(getDateKey()), source: "Manual", fields: {} });
    setNotice("");
    setError("");
    top();
  }
  function cancel() {
    scan.current?.abort();
    setReading(0);
    setPages([]);
    setCorrected(false);
    setDraft(null);
    setOriginal(null);
    setError("");
    setNotice("");
    top();
  }
  function stopReading() {
    scan.current?.abort();
    setReading(0);
  }

  function editPages() {
    const returnToPhotos = () => {
      setDraft(null);
      setNotice("");
      setError("");
      setCorrected(false);
      top();
    };
    if (!corrected) returnToPhotos();
    else showAlert("¿Volver a las fotos?", "Al volver a leer las páginas perderás las correcciones que hiciste a mano.", [
      { text: "Seguir revisando", style: "cancel" }, { text: "Volver a las fotos", onPress: returnToPhotos },
    ]);
  }

  function back() {
    if (planning) { setPlanning(false); top(); }
    else if (reading) stopReading();
    else if (draft && pages.length) editPages();
    else if (draft || pages.length) cancel();
    else if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/history");
  }

  function addPages(camera: boolean) {
    pickReport(camera, files => {
      setPages(previous => [...previous, ...files.map(file => ({ file }))]);
      setError("");
      top();
    });
  }

  async function recognize() {
    const controller = new AbortController();
    scan.current = controller;
    setError("");
    top();
    // Never decode multiple full-size camera files in parallel on mobile Safari.
    const reviewed: PhotoPage[] = [];
    for (const [index, page] of pages.entries()) {
      setReading(index + 1);
      const result = page.result ?? await scanReport(page.file, controller.signal).catch(() => null);
      if (controller.signal.aborted) return;
      reviewed.push({ file: page.file, result });
    }
    setReading(0);
    setPages(reviewed);
    const report = combinePages(reviewed.map(page => page.result ?? null));
    if ("error" in report) {
      setError(report.error);
      return;
    }
    setDraft(toDraft(report.entry));
    setNotice(report.notice);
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
      client.setQueryData(["composition", userId], updated);
      setPlanning(!!entry && !!age && age >= 18 && isLatestWeight(updated, entry));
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
          onPress={() => addPages(true)} disabled={saving} />
        <AppButton title="Elegir fotos o capturas" icon={<ImagePlus color={colors.primary} size={19} />}
          onPress={() => addPages(false)} secondary disabled={saving} />
      </>}
      <AppButton title="Ingresar a mano" icon={<PenLine color={colors.primary} size={18} />}
        onPress={() => start()} secondary disabled={saving} />
    </View>
  );
  return (
    <ScrollView ref={scroll} style={styles.root} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[layout.narrowPage, styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 50 }]}>
      <PageBackHeader title={planning ? "Ajustar mi plan" : draft ? (original ? "Editar medición" : notice ? "Revisar medición" : "Nueva medición") : pages.length ? "Páginas del informe" : "Composición corporal"}
        onBack={back} disabled={saving} />
      {!history ? (error ? <>
        <Text style={styles.error}>{error}</Text>
        <AppButton title="Reintentar" onPress={() => { setError(""); setAttempt(n => n + 1); }} />
      </> : <ActivityIndicator color={colors.primary} />) : planning && selected ? (
        <GoalReview entry={selected} history={history} busy={saving} onBusy={setSaving} onApplied={setHistory} onClose={back} top={top} />
      ) : reading ? (
        <View style={styles.intro}>
          <ActivityIndicator color={colors.primary} />
          <Text accessibilityLiveRegion="polite" style={styles.headline}>Leyendo página {reading} de {pages.length}…</Text>
          <Text style={styles.copy}>Procesamos las fotos en tu dispositivo. La primera lectura puede tardar un poco.</Text>
          <AppButton title="Cancelar lectura" secondary onPress={stopReading} />
        </View>
      ) : draft ? <>
        {!!notice && <View style={styles.note}>
          <Text style={styles.noteText}>{notice}</Text>
          <Pressable accessibilityRole="button" onPress={editPages} style={styles.editPhotos}>
            <ImagePlus size={17} color={colors.primary} />
            <Text style={styles.editLabel}>Cambiar o agregar fotos</Text>
          </Pressable>
        </View>}
        <MeasurementForm draft={draft} previousSources={history.map(item => item.source)} onChange={value => { setDraft(value); setCorrected(true); setError(""); }}
          error={error} onSave={() => void save()} busy={saving} onCancel={cancel} />
      </> : pages.length ? (
        <ReportPages pages={pages} add={addPages} read={() => void recognize()} manual={() => start()}
          error={error} remove={index => { setPages(prev => prev.filter((_, i) => i !== index)); setError(""); }} />
      ) : <>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {selected ? <>
          {isLatestWeight(history, selected) &&
            <AppButton title="Ajustar plan con esta medición" onPress={() => { setPlanning(true); top(); }} disabled={saving} />}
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
          {Platform.OS === "web" ? "Las fotos se procesan aquí. El historial queda en este navegador. Tú decides si aplicas los cambios a tu cuenta." :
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
  note: { backgroundColor: colors.primaryLight, paddingHorizontal: 14, paddingTop: 13, borderRadius: 14 },
  noteText: { color: colors.primaryDark, fontSize: 14, lineHeight: 21 },
  editPhotos: { flexDirection: "row", gap: 8, alignItems: "center", minHeight: 46 },
  editLabel: { color: colors.primaryDark, fontWeight: "700", fontSize: 14 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 15, borderRadius: 15, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  active: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  date: { fontSize: 15, fontWeight: "700", color: colors.text },
});
