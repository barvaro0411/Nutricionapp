import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  ArrowUpRight,
  Barcode,
  Camera,
  ChefHat,
  ChevronRight,
  Mic,
  Plus,
  Sparkles,
  Star,
} from "lucide-react-native";
import { colors, shadows } from "@/constants/colors";

interface DashboardQuickActionsProps {
  onAddMeal: () => void;
  onCamera: () => void;
  onTextVoice: () => void;
  onBarcode: () => void;
  onFavorites: () => void;
}

export function DashboardQuickActions({
  onAddMeal,
  onCamera,
  onTextVoice,
  onBarcode,
  onFavorites,
}: DashboardQuickActionsProps) {
  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Añadir comida a este día"
        activeOpacity={0.85}
        onPress={onAddMeal}
        style={styles.addMealAction}
      >
        <View style={styles.addMealIcon}>
          <Plus size={20} color={colors.primary} />
        </View>
        <View style={styles.addMealCopy}>
          <Text style={styles.addMealTitle}>Añadir comida</Text>
          <Text style={styles.addMealDescription}>
            Busca alimentos, usa la cámara IA o dicta con tu voz
          </Text>
        </View>
        <View style={styles.addMealArrowWrap}>
          <ArrowUpRight size={18} color={colors.primary} />
        </View>
      </TouchableOpacity>

      <View style={styles.quickActionsBar}>
        <TouchableOpacity
          style={styles.quickActionBtn}
          accessibilityRole="button"
          accessibilityLabel="Registrar con foto"
          onPress={onCamera}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.quickActionIconWrap,
              { backgroundColor: colors.primaryLight },
            ]}
          >
            <Camera size={18} color={colors.primary} />
          </View>
          <Text style={styles.quickActionText}>Foto IA</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickActionBtn}
          accessibilityRole="button"
          accessibilityLabel="Registrar con texto o voz"
          onPress={onTextVoice}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.quickActionIconWrap,
              { backgroundColor: colors.proteinLight },
            ]}
          >
            <Mic size={18} color={colors.protein} />
          </View>
          <Text style={styles.quickActionText}>Texto/Voz</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickActionBtn}
          accessibilityRole="button"
          accessibilityLabel="Registrar con código de barras"
          onPress={onBarcode}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.quickActionIconWrap,
              { backgroundColor: colors.fatLight },
            ]}
          >
            <Barcode size={18} color={colors.fat} />
          </View>
          <Text style={styles.quickActionText}>Código</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickActionBtn}
          accessibilityRole="button"
          accessibilityLabel="Registrar comida frecuente"
          onPress={onFavorites}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.quickActionIconWrap,
              { backgroundColor: colors.carbsLight },
            ]}
          >
            <Star size={18} color={colors.carbs} />
          </View>
          <Text style={styles.quickActionText}>Frecuentes</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

interface DashboardAssistantBannersProps {
  stacked: boolean;
  onOpenCoach: () => void;
  onOpenRecipes: () => void;
}

export function DashboardAssistantBanners({
  stacked,
  onOpenCoach,
  onOpenRecipes,
}: DashboardAssistantBannersProps) {
  return (
    <View
      style={[
        styles.assistantBannersRow,
        stacked && styles.assistantBannersStack,
      ]}
    >
      <TouchableOpacity
        style={styles.bannerCard}
        accessibilityRole="button"
        accessibilityLabel="Hablar con el coach"
        onPress={onOpenCoach}
        activeOpacity={0.85}
      >
        <View style={styles.bannerIconBadge}>
          <Sparkles size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle}>Coach IA</Text>
          <Text style={styles.bannerDesc}>¿Qué comer hoy?</Text>
        </View>
        <ChevronRight size={16} color={colors.textMuted} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.bannerCard}
        accessibilityRole="button"
        accessibilityLabel="Explorar recetas"
        onPress={onOpenRecipes}
        activeOpacity={0.85}
      >
        <View
          style={[
            styles.bannerIconBadge,
            { backgroundColor: colors.carbsLight },
          ]}
        >
          <ChefHat size={18} color={colors.carbs} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle}>Recetas y Plan</Text>
          <Text style={styles.bannerDesc}>Plan semanal y feria</Text>
        </View>
        <ChevronRight size={16} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  addMealAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    backgroundColor: colors.card,
    borderRadius: 24,
    marginTop: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  addMealIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  addMealCopy: { flex: 1, minWidth: 0 },
  addMealTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  addMealDescription: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  addMealArrowWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  quickActionsBar: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  quickActionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  quickActionText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.1,
  },
  assistantBannersRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  assistantBannersStack: {
    flexDirection: "column",
  },
  bannerCard: {
    flex: 1,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  bannerIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.2,
  },
  bannerDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
    fontWeight: "500",
  },
});
