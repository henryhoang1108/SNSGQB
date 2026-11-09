import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { StyleProp, TextInputProps, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { useRef } from "react";
import { MotionView, useReducedMotionPreference } from "./design";

export function AppButton({ title, onPress, loading = false, disabled = false, variant = "primary", style, accessibilityLabel }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost"; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const { colors: c, radius, spacing } = useAppTheme();
  const blocked = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotionPreference();
  useEffect(() => { if (reduced || blocked) scale.setValue(1); return () => scale.stopAnimation(); }, [reduced, blocked, scale]);
  function animate(value: number) {
    if (!reduced) Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 28, bounciness: 2 }).start();
  }
  const bg = blocked ? c.disabled : variant === "primary" ? c.primary : variant === "danger" ? c.danger : variant === "secondary" ? c.surfaceMuted : c.surface;
  const fg = blocked ? c.disabledText : variant === "primary" ? c.textOnPrimary : variant === "danger" ? c.textOnDanger : c.textPrimary;
  return <Animated.View style={[style, { transform: [{ scale }] }]}><Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title}
    onPressIn={() => animate(0.975)} onPressOut={() => animate(1)}
    accessibilityState={{ disabled: blocked, busy: loading }} disabled={blocked} onPress={onPress}
    style={({ pressed }) => [{ minHeight: 52, padding: spacing.lg, borderRadius: radius.sm,
      backgroundColor: bg, borderWidth: variant === "secondary" ? 1 : 0, borderColor: c.border,
      opacity: pressed ? 0.88 : 1, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm }]}>
    {loading && <ActivityIndicator color={fg} />}<Text style={{ fontSize: 15, fontWeight: "600", color: fg, textAlign: "center" }}>{title}</Text>
  </Pressable></Animated.View>;
}

export function AppTextInput({ label, error, trailing, ...props }: TextInputProps & { label: string; error?: string; trailing?: ReactNode }) {
  const { colors: c, mode, spacing, radius, typography } = useAppTheme();
  const [focused, setFocused] = useState(false);
  return <View style={{ gap: spacing.sm }}>
    <Text style={{ ...typography.caption, fontWeight: "600", color: c.textPrimary }}>{label}</Text>
    <View style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: error ? c.danger : focused ? c.primaryDark : c.border,
      borderRadius: radius.sm, backgroundColor: props.editable === false ? c.disabled : focused ? c.surface : c.background }}>
      <TextInput keyboardAppearance={mode} {...props} accessibilityLabel={props.accessibilityLabel ?? label} placeholderTextColor={c.textMuted}
        accessibilityHint={error ?? props.accessibilityHint}
        onFocus={event => { setFocused(true); props.onFocus?.(event); }} onBlur={event => { setFocused(false); props.onBlur?.(event); }}
        selectionColor={c.primary} style={[{ ...typography.body, color: c.textPrimary, padding: spacing.md,
          minHeight: 48, flex: 1, textAlignVertical: props.multiline ? "top" : "center" }, props.style]} />
      {trailing}
    </View>
    {error && <Text accessibilityRole="alert" style={{ ...typography.caption, color: c.danger }}>{error}</Text>}
  </View>;
}

export function AppCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors: c, radius, spacing } = useAppTheme();
  return <View style={[{ padding: spacing.xl, borderRadius: radius.md, borderWidth: 1, borderColor: c.divider,
    shadowColor: c.shadow, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.035, shadowRadius: 15, elevation: 1,
    backgroundColor: c.surface, gap: spacing.lg }, style]}>{children}</View>;
}

export function Avatar({ uri, name, size = 88 }: { uri?: string | null; name?: string | null; size?: number }) {
  const { colors: c } = useAppTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const initials = name?.trim().split(/\s+/).slice(-2).map(word => word.charAt(0)).join("").toUpperCase() || "SQ";
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primarySoft,
    borderWidth: 4, borderColor: c.surface, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
    {uri && !failed ? <Image accessibilityLabel="Ảnh đại diện" source={{ uri }} onError={() => setFailed(true)}
      style={{ width: "100%", height: "100%" }} /> : <Text accessibilityLabel="Ảnh đại diện mặc định" style={{ fontSize: size / 3, fontWeight: "600", color: c.primaryDark }}>{initials}</Text>}
  </View>;
}

export function ScreenContainer({ children, scroll = true, fullSafeArea = false }: { children: ReactNode; scroll?: boolean; fullSafeArea?: boolean }) {
  const { colors: c, spacing } = useAppTheme();
  const content = <MotionView style={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: 20, paddingBottom: 36, gap: spacing.xl }}>{children}</MotionView>;
  return <SafeAreaView edges={fullSafeArea ? ["top", "bottom"] : ["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={fullSafeArea ? 0 : 88}>
      {scroll ? <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1 }}>{content}</ScrollView> : content}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function LoadingState({ message = "Đang tải…" }: { message?: string }) {
  const { colors: c, spacing } = useAppTheme();
  return <View accessibilityRole="progressbar" accessibilityLabel={message} style={{ padding: spacing.xxl, alignItems: "center", gap: spacing.md }}>
    <ActivityIndicator color={c.primaryDark} /><Text style={{ color: c.textMuted }}>{message}</Text>
  </View>;
}
export function EmptyState({ title, description }: { title: string; description?: string }) {
  const { colors: c, typography, spacing } = useAppTheme();
  return <View style={{ padding: spacing.xl, gap: spacing.sm }}><Text style={{ ...typography.subheading, color: c.textPrimary }}>{title}</Text>
    {description && <Text style={{ ...typography.body, color: c.textMuted }}>{description}</Text>}</View>;
}
export function Feedback({ message, tone = "success" }: { message: string | null; tone?: "success" | "error" | "info" }) {
  const { colors: c, spacing, radius } = useAppTheme();
  if (!message) return null;
  return <View style={{ padding: spacing.md, borderRadius: radius.sm, backgroundColor: tone === "error" ? c.dangerSurface : c.primarySoft }}>
    <Text accessibilityRole={tone === "error" ? "alert" : "text"} accessibilityLiveRegion="polite"
      style={{ color: tone === "error" ? c.danger : tone === "success" ? c.success : c.textPrimary, lineHeight: 22 }}>{message}</Text>
  </View>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <AppCard><Feedback message={message} tone="error" />{onRetry && <AppButton title="Thử lại" variant="secondary" onPress={onRetry} />}</AppCard>;
}
export function ConfirmationDialog({ visible, title, message, confirmLabel, loading, onCancel, onConfirm }: {
  visible: boolean; title: string; message: string; confirmLabel: string; loading?: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const { colors: c, typography, spacing } = useAppTheme();
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
    <View accessibilityViewIsModal style={{ flex: 1, justifyContent: "center", padding: spacing.xl, backgroundColor: c.overlay }}>
      <AppCard><Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>{title}</Text>
        <Text style={{ ...typography.body, color: c.textMuted }}>{message}</Text>
        <AppButton title={confirmLabel} variant="danger" loading={loading} onPress={onConfirm} />
        <AppButton title="Hủy" variant="ghost" disabled={loading} onPress={onCancel} />
      </AppCard>
    </View>
  </Modal>;
}
