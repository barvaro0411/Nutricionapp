import React, { useRef, useState } from "react";
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ActivityIndicator } from "react-native";
import { Droplets, Plus, RotateCcw, X } from "lucide-react-native";
import { colors, shadows } from "@/constants/colors";

interface WaterCardProps {
  totalMl: number;
  targetMl: number;
  isToday: boolean;
  onAddWater: (amount: number) => Promise<boolean>;
  onRemoveWater?: () => void;
  lastAmountMl?: number;
  loading?: boolean;
}

export function WaterCard({
  totalMl,
  targetMl,
  onAddWater,
  onRemoveWater,
  lastAmountMl,
  isToday,
  loading,
}: WaterCardProps) {
  const safeTarget = targetMl || 2000;
  const progressPct = Math.min(100, Math.round((totalMl / safeTarget) * 100));

  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState("");
  const submitting = useRef(false);
  const amount = /^\d+$/.test(draft.trim()) ? Number(draft) : 0;
  const valid = amount > 0 && amount <= 5000;

  const add = async (ml: number) => {
    if (loading || submitting.current) return;
    submitting.current = true;
    try {
      if (await onAddWater(ml)) {
        setCustom(false);
        setDraft("");
      }
    } finally {
      submitting.current = false;
    }
  };

  const isAfternoonRisk = isToday && new Date().getHours() >= 15 && progressPct < 50;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.iconWrap}>
            <Droplets size={16} color={colors.water} />
          </View>
          <View style={styles.headerCopy}>
            <Text accessibilityRole="header" style={styles.overline}>Tu hidratación</Text>
            <Text style={styles.valueText}>
              {totalMl.toLocaleString("es-CL")}{" "}
              <Text style={styles.targetText}>/ {safeTarget.toLocaleString("es-CL")} ml</Text>
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {!!lastAmountMl && onRemoveWater && (
            <TouchableOpacity
              style={styles.undoBtn}
              onPress={onRemoveWater}
              disabled={loading}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={"Deshacer último registro de " + lastAmountMl + " ml de agua"}
              hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
            >
              <RotateCcw size={12} color={colors.textSecondary} />
              <Text style={styles.undoText}>−{lastAmountMl} ml</Text>
            </TouchableOpacity>
          )}
          <View style={[styles.pctBadge, isAfternoonRisk && styles.pctBadgeWarning]}>
            <Text style={[styles.pctText, isAfternoonRisk && styles.pctTextWarning]}>{progressPct}%</Text>
          </View>
        </View>
      </View>

      {/* Barra de progreso de agua compacta y sin redundancias */}
      <View style={styles.statusSection}>
        <View style={styles.statusRow}>
          <Text style={[styles.waterMessage, isAfternoonRisk && styles.waterMessageWarning]}>
            {totalMl >= safeTarget
              ? "Meta de agua alcanzada"
              : isAfternoonRisk
              ? "⚠️ Hidratación baja esta tarde"
              : isToday ? "Un vaso a la vez" : "Total del día"}
          </Text>
          <Text style={styles.waterDescription}>
            {totalMl >= safeTarget
              ? "Registro al día"
              : isAfternoonRisk
              ? `Llevas solo ${progressPct}%. Toma un vaso ahora.`
              : `${Math.max(0, safeTarget - totalMl).toLocaleString("es-CL")} ml restantes`}
          </Text>
        </View>
        <View
          style={styles.track}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Agua registrada"
          accessibilityValue={{
            min: 0,
            max: safeTarget,
            now: Math.min(totalMl, safeTarget),
            text: `${totalMl} de ${safeTarget} mililitros`,
          }}
          aria-valuemin={0}
          aria-valuemax={safeTarget}
          aria-valuenow={Math.min(totalMl, safeTarget)}
        >
          <View style={[styles.fill, { width: `${progressPct}%` }]} />
        </View>
      </View>

      <View style={styles.actionsRow}>
        {[250, 500, 750].map((ml, index) => (
          <TouchableOpacity
            key={ml}
            style={styles.pillBtn}
            onPress={() => void add(ml)}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={"Añadir " + ml + " ml de agua"}
          >
            <Text style={styles.pillText}>+{ml} ml</Text>
            <Text style={styles.pillSubtext}>{["Vaso", "Botella", "Shaker"][index]}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.pillBtn, custom && { borderColor: colors.water }]}
          onPress={() => setCustom(!custom)}
          disabled={loading}
          accessibilityRole="button"
          accessibilityState={{ expanded: custom }}
          accessibilityLabel="Otra cantidad de agua"
        >
          {loading ? <ActivityIndicator size="small" color={colors.water} /> : (
            <>
              {custom ? <X size={15} color={colors.water} /> : <Plus size={15} color={colors.water} />}
              <Text style={styles.pillSubtext}>{custom ? "Cerrar" : "Otra"}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      {custom && (
        <View style={styles.customArea}>
          <View style={styles.actionsRow}>
            <View style={styles.inputWrap}>
              <TextInput
                accessibilityLabel="Cantidad de agua en mililitros"
                value={draft}
                onChangeText={setDraft}
                inputMode="numeric"
                keyboardType="number-pad"
                placeholder="Ej. 330"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                editable={!loading}
                onSubmitEditing={() => valid && void add(amount)}
              />
              <Text style={styles.pillText}>ml</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Añadir cantidad de agua"
              style={[styles.submit, (!valid || loading) && { opacity: 0.45 }]}
              disabled={!valid || loading}
              onPress={() => void add(amount)}
            >
              <Text style={styles.submitText}>Añadir</Text>
            </TouchableOpacity>
          </View>
          {!!draft && !valid && (
            <Text accessibilityRole="alert" style={styles.error}>Ingresa un número entero de 1 a 5000 ml.</Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  undoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    minHeight: 34,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  undoText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.waterLight,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.waterTrack,
  },
  headerCopy: { flex: 1, minWidth: 0 },
  overline: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.2,
  },
  valueText: {
    fontSize: 19,
    fontWeight: "900",
    color: colors.text,
    letterSpacing: -0.6,
    marginTop: 1,
  },
  targetText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.textMuted,
  },
  pctBadge: {
    backgroundColor: colors.waterLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.waterTrack,
  },
  pctText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: colors.water,
  },
  statusSection: {
    marginBottom: 14,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: 4,
    marginBottom: 6,
  },
  waterMessage: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: "700",
  },
  waterMessageWarning: {
    color: colors.warning,
  },
  waterDescription: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: "500",
  },
  track: {
    height: 6,
    backgroundColor: colors.waterTrack,
    borderRadius: 3,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: colors.water,
    borderRadius: 3,
  },
  actionsRow: { flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" },
  pillBtn: {
    flex: 1, minWidth: 55, alignItems: "center", justifyContent: "center",
    minHeight: 50, borderRadius: 12, backgroundColor: colors.waterLight,
    borderWidth: 1, borderColor: colors.waterTrack, gap: 2,
  },
  pillText: { fontSize: 12, fontWeight: "700", color: colors.text },
  pillSubtext: { fontSize: 11, fontWeight: "500", color: colors.textSecondary },
  customArea: { marginTop: 10, gap: 6 },
  inputWrap: {
    flexDirection: "row", alignItems: "center", gap: 6, flex: 1,
    borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 12,
    minHeight: 46, paddingHorizontal: 12,
  },
  input: { fontSize: 16, flex: 1, color: colors.text, minWidth: 0 },
  submit: {
    minHeight: 46, paddingHorizontal: 20, borderRadius: 12,
    backgroundColor: colors.primaryDark, justifyContent: "center",
  },
  submitText: { fontSize: 14, color: "#fff", fontWeight: "700" },
  error: { color: colors.danger, fontSize: 13 },
  pctBadgeWarning: {
    backgroundColor: colors.warningLight,
    borderColor: colors.warning,
  },
  pctTextWarning: {
    color: colors.warning,
  },
});
