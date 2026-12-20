import React, { useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput } from "react-native";
import { colors } from "@/constants/colors";
import { isLiquidFood } from "@/utils/liquidUnits";
import { ManualFoodDraft, readManualFood } from "@/utils/manualFood";
import type { DetectedFoodItem } from "@/types/meal";

interface Props {
  draft: ManualFoodDraft;
  onChangeDraft: (patch: Partial<ManualFoodDraft>) => void;
  onCancel: () => void;
  onSubmit: (item: DetectedFoodItem) => void;
}

const number = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 1 });

export function ManualAddFoodForm({ draft, onChangeDraft: change, onCancel, onSubmit }: Props) {
  const [attempted, setAttempted] = useState(false);
  const [pickedUnit, setPickedUnit] = useState(false);
  const result = readManualFood(draft);
  const unit = draft.unit;
  const field = (key: "grams" | "reference" | "calories" | "protein" | "carbs" | "fat", label: string, accessibilityLabel: string, hint = "") => (
    <View style={styles.column}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} keyboardType="decimal-pad" value={draft[key]}
        placeholder={hint} placeholderTextColor={colors.textMuted} accessibilityLabel={accessibilityLabel}
        onChangeText={text => change({ [key]: text })} />
    </View>
  );
  const choice = (label: string, selected: boolean, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected}
      style={[styles.choice, selected && styles.selected]} onPress={onPress}>
      <Text style={[styles.label, selected && { color: colors.primaryDark }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Calcular mi porción</Text>
      <TextInput style={styles.input} accessibilityLabel="Nombre del alimento manual" placeholder="Nombre del alimento"
        placeholderTextColor={colors.textMuted} value={draft.name} onChangeText={name =>
          change(pickedUnit ? { name } : { name, unit: isLiquidFood(name) ? "ml" : "g" })} />
      <View style={styles.row}>
        {(["g", "ml"] as const).map(value => choice(value === "g" ? "Gramos" : "Mililitros", unit === value,
          () => { setPickedUnit(true); change({ unit: value }); }))}
      </View>
      <Text style={styles.label}>¿A qué cantidad corresponden los nutrientes?</Text>
      <View style={styles.row}>
        {choice("Lo que comí", draft.basis === "portion", () => change({ basis: "portion" }))}
        {choice("100 " + unit, draft.basis === "hundred", () => change({ basis: "hundred" }))}
        {choice("Otra porción", draft.basis === "label", () => change({ basis: "label" }))}
      </View>
      <View style={styles.row}>
        {draft.basis === "label" && field("reference", "Etiqueta (" + unit + ")", "Cantidad de referencia de la etiqueta", "Ej. 30")}
        {field("grams", "Consumí (" + unit + ")", "Cantidad del alimento manual")}
        {draft.basis !== "label" && field("calories", "Energía (kcal)", "Calorías de la porción manual", "Automática")}
      </View>
      {draft.basis === "label" && <View style={styles.row}>{field("calories", "Energía (kcal)", "Calorías de la porción manual", "Automática")}</View>}
      <View style={styles.row}>
        {field("protein", "Proteína (g)", "Proteína de la porción manual")}
        {field("carbs", "Carbos (g)", "Carbohidratos de la porción manual")}
        {field("fat", "Grasas (g)", "Grasas de la porción manual")}
      </View>
      {"item" in result ? (
        <View style={styles.preview} testID="label-preview" accessibilityLiveRegion="polite">
          <Text style={styles.total}>{number(result.item.grams)} {unit} · {number(result.item.calories)} kcal{result.estimated ? " estimadas" : ""}</Text>
          <Text style={styles.note}>{number(result.item.protein)} g proteína · {number(result.item.carbs)} g carbos · {number(result.item.fat)} g grasas</Text>
        </View>
      ) : attempted ? (
        <Text accessibilityRole="alert" style={styles.error}>{result.error}</Text>
      ) : (
        <Text style={styles.note}>Copia los datos de la etiqueta. Si dejas las kcal en blanco, se estiman a partir de los tres macros.</Text>
      )}
      <View style={styles.row}>
        <Pressable accessibilityRole="button" style={styles.choice} onPress={onCancel}>
          <Text style={styles.label}>Cancelar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Añadir alimento manual" style={[styles.choice, styles.submit]}
          onPress={() => { if ("item" in result) onSubmit(result.item); else setAttempted(true); }}>
          <Text style={styles.submitLabel}>Añadir alimento</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, padding: 14, gap: 12, marginBottom: 18, backgroundColor: colors.card },
  title: { color: colors.text, fontWeight: "800", fontSize: 18 },
  row: { flexDirection: "row", alignItems: "stretch", gap: 7 },
  column: { flex: 1, minWidth: 0, gap: 6 },
  input: { minHeight: 46, backgroundColor: colors.background, color: colors.text, fontSize: 16,
    paddingHorizontal: 10, borderWidth: 1, borderRadius: 12, borderColor: colors.cardBorder },
  choice: { flex: 1, minWidth: 0, padding: 6, justifyContent: "center", alignItems: "center", minHeight: 44,
    borderWidth: 1, borderRadius: 12, borderColor: colors.cardBorder },
  selected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  label: { color: colors.text, fontSize: 13, fontWeight: "600" },
  preview: { padding: 12, gap: 5, borderRadius: 14, backgroundColor: colors.primaryLight },
  total: { color: colors.primaryDark, fontSize: 16, fontWeight: "800" },
  note: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 19 },
  submit: { flex: 1.5, backgroundColor: colors.primary, borderColor: colors.primary },
  submitLabel: { color: "white", fontSize: 14, fontWeight: "700" },
});
