import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { colors } from "@/constants/colors";

export function DetailSection({ title, summary, initiallyOpen = false, children }: React.PropsWithChildren<{
  title: string;
  summary?: string;
  initiallyOpen?: boolean;
}>) {
  const [open, setOpen] = useState(initiallyOpen);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.section}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen(value => !value)} style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{title}</Text>
          {!open && !!summary && <Text style={styles.summary}>{summary}</Text>}
        </View>
        <Chevron size={18} color={colors.primary} />
      </Pressable>
      {open && <View style={{ marginTop: 10 }}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 12 },
  header: { flexDirection: "row", alignItems: "center", padding: 15, gap: 12,
    borderRadius: 16, backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1 },
  title: { fontSize: 15, fontWeight: "700", color: colors.text },
  summary: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 4 },
});
