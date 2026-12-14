import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Check } from "lucide-react-native";
import { AppButton } from "@/components/common/AppUI";
import { colors } from "@/constants/colors";
import { Draft, metrics, sources } from "@/utils/bodyComposition";

interface Props {
  draft: Draft;
  previousSources: string[];
  onChange: (draft: Draft) => void;
  error?: string;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
}

// Mobile numeric keyboards don't include slashes. Accept pasted dates as well.
function maskDate(value: string) {
  if (/^\d{4}[.-]/.test(value)) return value;
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

export function MeasurementForm({ draft, previousSources, onChange, onSave, onCancel, busy, error }: Props) {
  const options = [...new Set([...sources, ...previousSources.filter(s => s !== "Otra")])];
  const [custom, setCustom] = useState(!!draft.source && !options.includes(draft.source));
  return (
    <View style={{ gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.label}>Fecha de medición</Text>
        <TextInput accessibilityLabel="Fecha de medición" style={styles.input} value={draft.date}
          keyboardType="number-pad" maxLength={10} placeholder="DD/MM/AAAA" placeholderTextColor={colors.textMuted}
          onChangeText={value => onChange({ ...draft, date: maskDate(value) })} />
        <Text style={[styles.label, { marginTop: 8 }]}>Fuente</Text>
        <View style={styles.options}>
          {[...options, "Otra"].map(source => {
            const other = source === "Otra";
            const chosen = other ? custom : !custom && draft.source === source;
            return (
              <Pressable accessibilityRole="button" accessibilityState={{ selected: chosen }} key={source}
                style={[styles.chip, chosen && styles.selected]}
                onPress={() => {
                  setCustom(other);
                  onChange({ ...draft, source: other ? (custom ? draft.source : "") : source });
                }}>
                <Text style={[styles.chipText, chosen && { color: colors.primaryDark }]}>{source}</Text>
              </Pressable>
            );
          })}
        </View>
        {custom && <TextInput style={styles.input} accessibilityLabel="Nombre de la fuente" maxLength={32}
          placeholder="Ej. DEXA o modelo de balanza" placeholderTextColor={colors.textMuted}
          value={draft.source} onChangeText={source => onChange({ ...draft, source })} />}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Medidas</Text>
        <Text style={styles.hint}>Completa solo las que tengas. Revisa las unidades y las comas decimales.</Text>
        {metrics.map(({ key, label, unit }) => (
          <View key={key} style={styles.row}>
            <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
            <TextInput style={[styles.input, styles.number]} keyboardType="decimal-pad"
              placeholder="—" placeholderTextColor={colors.textMuted} maxLength={7}
              accessibilityLabel={label + " (" + unit + ")"} value={draft.fields[key] ?? ""}
              onChangeText={value => onChange({ ...draft, fields: { ...draft.fields, [key]: value } })} />
            <Text style={[styles.hint, { width: 38 }]}>{unit}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.hint}>Guardas la medición en este dispositivo. Si incluyes tu peso, podrás revisar una propuesta antes de cambiar tus metas.</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <AppButton title="Guardar medición" icon={<Check color="#fff" size={20} />} onPress={onSave} loading={busy} />
      <AppButton title="Cancelar" onPress={onCancel} disabled={busy} secondary />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1, padding: 16, gap: 10 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  label: { color: colors.text, fontSize: 16, fontWeight: "700" },
  text: { color: colors.text, fontSize: 14, lineHeight: 19, fontWeight: "500" },
  hint: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  input: { borderWidth: 1, borderRadius: 12, borderColor: colors.cardBorder, backgroundColor: colors.background, paddingHorizontal: 12, minHeight: 46, color: colors.text, fontSize: 16 },
  number: { width: 90, textAlign: "right", fontVariant: ["tabular-nums"] },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { maxWidth: "100%", minHeight: 42, justifyContent: "center", paddingHorizontal: 13, borderRadius: 24, borderWidth: 1, borderColor: colors.cardBorder },
  chipText: { fontSize: 14, color: colors.textSecondary, fontWeight: "600" },
  selected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  error: { color: colors.danger, fontWeight: "600", fontSize: 14, lineHeight: 20 },
});
