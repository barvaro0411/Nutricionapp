import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  TextInputProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Eye, EyeOff, AlertCircle, ArrowLeft } from "lucide-react-native";
import { colors, radius } from "@/constants/colors";

export function ChoiceBar<Key extends string | number>({
  options,
  value,
  onChange,
  label,
  style,
  disabled,
}: {
  options: readonly { value: Key; label: string; accessibilityLabel?: string }[];
  value: Key;
  onChange: (value: Key) => void;
  label: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <View role="group" accessibilityLabel={label} style={[styles.choiceBar, style]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            aria-pressed={selected}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [styles.choice, selected && styles.choiceSelected, pressed && styles.pressed]}
          >
            <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PageBackHeader({ title, onBack, backLabel = "Volver", trailing, disabled }: {
  title: string; onBack: () => void; backLabel?: string; trailing?: React.ReactNode; disabled?: boolean;
}) {
  return (
    <View style={styles.backHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} disabled={disabled}
        style={({ pressed }) => [styles.backControl, disabled && styles.disabled, pressed && styles.pressed]}>
        <ArrowLeft size={20} color={colors.primary} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.backTitle}>{title}</Text>
      {trailing}
    </View>
  );
}

export function PageHeading({
  title,
  description,
  eyebrow,
  action,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.headingRow}>
      <View style={styles.headingText}>
        {eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
        <Text accessibilityRole="header" style={styles.heading}>
          {title}
        </Text>
        {description && <Text style={styles.description}>{description}</Text>}
      </View>
      {action}
    </View>
  );
}

export function AppButton({
  title,
  onPress,
  loading,
  disabled,
  secondary,
  icon,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  secondary?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{
        disabled: !!disabled || !!loading,
        busy: !!loading,
      }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? colors.primary : "#FFFFFF"} />
      ) : (
        <>
          {icon}
          <Text style={[styles.buttonText, secondary && styles.secondaryText]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function FormField({
  label,
  hint,
  secureTextEntry,
  style,
  ...props
}: TextInputProps & { label: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputFocused]}>
        <TextInput
          autoCapitalize={secureTextEntry ? "none" : undefined}
          autoCorrect={secureTextEntry ? false : undefined}
          {...props}
          accessibilityLabel={props.accessibilityLabel || label}
          secureTextEntry={secureTextEntry && !visible}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, style]}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              visible ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            onPress={() => setVisible((value) => !value)}
            style={styles.eyeButton}
          >
            {visible ? (
              <EyeOff color={colors.textSecondary} size={20} />
            ) : (
              <Eye color={colors.textSecondary} size={20} />
            )}
          </Pressable>
        )}
      </View>
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

export function StateCard({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View
      style={styles.stateCard}
      accessibilityRole={onRetry ? "alert" : undefined}
    >
      <View style={styles.stateIcon}>
        <AlertCircle size={22} color={colors.primary} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateMessage}>{message}</Text>
      {onRetry && <AppButton title="Reintentar" onPress={onRetry} secondary />}
    </View>
  );
}

const styles = StyleSheet.create({
  choiceBar: {
    flexDirection: "row",
    gap: 3,
    padding: 3,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.md,
  },
  choice: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 5,
    paddingVertical: 5,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "transparent",
  },
  choiceSelected: { backgroundColor: colors.card, borderColor: colors.cardBorder },
  choiceText: { color: colors.textSecondary, fontSize: 12, lineHeight: 16, fontWeight: "600", textAlign: "center" },
  choiceTextSelected: { color: colors.primaryDark, fontWeight: "800" },
  backHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20, minHeight: 44 },
  backControl: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  backTitle: { flex: 1, minWidth: 0, fontSize: 20, lineHeight: 26, fontWeight: "800", letterSpacing: -0.4, color: colors.text },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 17,
  },
  headingText: { flex: 1, minWidth: 0 },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.primary,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  heading: {
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -1,
    fontWeight: "800",
    color: colors.text,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
    marginTop: 5,
  },
  button: {
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: colors.forest,
    borderRadius: radius.md,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  buttonText: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
  },
  secondaryButton: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  secondaryText: { color: colors.primaryDark },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.85 },
  field: { marginBottom: 18 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 8,
  },
  inputWrap: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.card },
  input: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  eyeButton: {
    width: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
    marginTop: 6,
  },
  stateCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 24,
    borderRadius: 20,
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
  },
  stateIcon: {
    width: 44,
    height: 44,
    backgroundColor: colors.primaryLight,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  stateMessage: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
    textAlign: "center",
    maxWidth: 440,
  },
});
