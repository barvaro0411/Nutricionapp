import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  Barcode,
  CalendarRange,
  Camera,
  ChefHat,
  ChevronRight,
  Mic,
  ShoppingCart,
  Sparkles,
  Star,
} from "lucide-react-native";
import { colors } from "@/constants/colors";

interface DashboardQuickActionsProps {
  onCamera: () => void;
  onTextVoice: () => void;
  onBarcode: () => void;
  onFavorites: () => void;
}

export function DashboardQuickActions({
  onCamera,
  onTextVoice,
  onBarcode,
  onFavorites,
}: DashboardQuickActionsProps) {
  return (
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
          <Camera size={17} color={colors.primary} />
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
          <Mic size={17} color={colors.protein} />
        </View>
        <Text style={styles.quickActionText}>Voz/Texto</Text>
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
          <Barcode size={17} color={colors.fat} />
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
          <Star size={17} color={colors.carbs} />
        </View>
        <Text style={styles.quickActionText}>Frecuentes</Text>
      </TouchableOpacity>
    </View>
  );
}

interface DashboardAssistantBannersProps {
  onOpenCoach?: () => void;
  onOpenRecipes: () => void;
  onOpenPlanner: () => void;
  onOpenShopping: () => void;
}

export function DashboardAssistantBanners({
  onOpenCoach,
  onOpenRecipes,
  onOpenPlanner,
  onOpenShopping,
}: DashboardAssistantBannersProps) {
  return (
    <View style={styles.weekHubWrap}>
      <Text style={styles.weekHubLabel}>TU SEMANA Y HERRAMIENTAS</Text>

      <View style={styles.weekShortcutsRow}>
        <TouchableOpacity
          style={styles.weekTile}
          accessibilityRole="button"
          accessibilityLabel="Explorar recetas"
          onPress={onOpenRecipes}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.weekTileIcon,
              { backgroundColor: colors.carbsLight },
            ]}
          >
            <ChefHat size={17} color={colors.carbs} />
          </View>
          <Text style={styles.weekTileTitle} numberOfLines={1}>
            Recetas IA
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.weekTile}
          accessibilityRole="button"
          accessibilityLabel="Abrir planificador semanal"
          onPress={onOpenPlanner}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.weekTileIcon,
              { backgroundColor: colors.primaryLight },
            ]}
          >
            <CalendarRange size={17} color={colors.primaryDark} />
          </View>
          <Text style={styles.weekTileTitle} numberOfLines={1}>
            Plan semanal
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.weekTile}
          accessibilityRole="button"
          accessibilityLabel="Abrir lista de compras"
          onPress={onOpenShopping}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.weekTileIcon,
              { backgroundColor: colors.waterLight },
            ]}
          >
            <ShoppingCart size={17} color={colors.water} />
          </View>
          <Text style={styles.weekTileTitle} numberOfLines={1}>
            Compras
          </Text>
        </TouchableOpacity>
      </View>

      {onOpenCoach && <TouchableOpacity
        style={styles.coachShortcutRow}
        accessibilityRole="button"
        accessibilityLabel="Hablar con el coach"
        onPress={onOpenCoach}
        activeOpacity={0.8}
      >
        <View style={styles.coachIconBadge}>
          <Sparkles size={17} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.coachTitle}>Coach Nutricional IA</Text>
          <Text style={styles.coachDesc}>
            Pregunta qué comer hoy o ajusta tus macros
          </Text>
        </View>
        <ChevronRight size={16} color={colors.textMuted} />
      </TouchableOpacity>}
    </View>
  );
}

const styles = StyleSheet.create({
  quickActionsBar: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    marginBottom: 18,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 15,
    paddingVertical: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  quickActionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 5,
  },
  quickActionText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.1,
  },
  weekHubWrap: {
    marginBottom: 14,
    gap: 10,
  },
  weekHubLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: colors.textSecondary,
    marginTop: 4,
  },
  weekShortcutsRow: {
    flexDirection: "row",
    gap: 8,
  },
  weekTile: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 15,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 6,
  },
  weekTileIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  weekTileTitle: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.text,
  },
  coachShortcutRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 10,
  },
  coachIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
  },
  coachTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.2,
  },
  coachDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
    fontWeight: "500",
  },
});
