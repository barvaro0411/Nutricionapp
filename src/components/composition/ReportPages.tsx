import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Camera, ImagePlus, ScanLine, X } from "lucide-react-native";
import { AppButton } from "@/components/common/AppUI";
import { colors } from "@/constants/colors";
import { reportThumbnail } from "@/services/compositionScan";
import { displayDate } from "@/utils/bodyComposition";
import type { ScannedPage } from "@/utils/compositionReader";

export type PhotoPage = { file: File; result?: ScannedPage | null };

type Props = {
  pages: PhotoPage[];
  error: string;
  add: (camera: boolean) => void;
  remove: (index: number) => void;
  read: () => void;
  manual: () => void;
};

function pageLabel({ file, result }: PhotoPage) {
  if (result === undefined) return file.name;
  if (result === null) return "No se pudo leer";
  const label = result.kind === "history" ? "Historial" :
    result.kind === "guide" ? "Explicaciones" :
    result.kind === "multipleDates" ? "Varias fechas" :
    Object.keys(result.values).length ? "Resultados" : "Sin medidas";
  return result.date ? label + " · " + displayDate(result.date) : label;
}

export function ReportPages({ pages, add, remove, read, error, manual }: Props) {
  const [thumbs, setThumbs] = useState(() => new Map<File, string>());
  useEffect(() => {
    // Decode one original at a time. Keep only small previews while editing.
    let active = true;
    async function prepare() {
      const next = new Map<File, string>();
      for (const { file } of pages) {
        const thumbnail = thumbs.get(file) ?? await reportThumbnail(file).catch(() => "");
        if (!active) return;
        next.set(file, thumbnail);
      }
      if (next.size !== thumbs.size || pages.some(p => !thumbs.has(p.file))) setThumbs(next);
    }
    void prepare();
    return () => { active = false; };
  }, [pages, thumbs]);

  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.copy}>Usa fotos de una misma evaluación. Puedes incluir las tres páginas del InBody en cualquier orden.</Text>
      <View style={styles.panel}>
        {pages.map((page, index) => {
          const thumb = thumbs.get(page.file);
          return (
            <View key={index} style={styles.row}>
              <View style={styles.preview}>
                {thumb === undefined ? <ActivityIndicator color={colors.primary} /> :
                  thumb ? <Image resizeMode="contain" style={styles.preview} source={{ uri: thumb }} /> :
                    <ImagePlus size={19} color={colors.textMuted} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.label}>Página {index + 1}</Text>
                <Text numberOfLines={1} style={styles.meta}>{pageLabel(page)}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={"Quitar página " + (index + 1)}
                style={styles.remove} onPress={() => remove(index)}>
                <X size={19} color={colors.textSecondary} />
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={styles.addRow}>
        <Pressable accessibilityRole="button" style={styles.add} onPress={() => add(true)}>
          <Camera size={19} color={colors.primary} />
          <Text style={styles.addLabel}>Tomar otra foto</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.add} onPress={() => add(false)}>
          <ImagePlus size={19} color={colors.primary} />
          <Text style={styles.addLabel}>Agregar fotos</Text>
        </Pressable>
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <AppButton title={pages.length === 1 ? "Leer 1 página" : "Leer " + pages.length + " páginas"}
        icon={<ScanLine size={19} color="#fff" />} onPress={read} />
      {!!error && <AppButton title="Ingresar a mano" secondary onPress={manual} />}
      <Text style={styles.meta}>Las fotos se procesan en tu dispositivo. Confirma los datos antes de guardarlos.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { fontSize: 15, lineHeight: 22, color: colors.textSecondary },
  panel: { padding: 12, gap: 10, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  preview: { width: 48, height: 60, overflow: "hidden", borderRadius: 7, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" },
  label: { color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: "700" },
  meta: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  addRow: { flexDirection: "row", gap: 8 },
  add: { flex: 1, padding: 9, gap: 6, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.primaryLight, minHeight: 50 },
  addLabel: { color: colors.primaryDark, fontSize: 14, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  error: { fontSize: 14, color: colors.danger, fontWeight: "600", lineHeight: 20 },
});
