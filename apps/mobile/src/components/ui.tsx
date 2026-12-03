import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { StyleProp, TextInputProps, ViewStyle } from "react-native";
import Reanimated, { ReduceMotion, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { useRef } from "react";
import { Icon, MotionView, useReducedMotionPreference } from "./design";
import type { IconName } from "./design";
import { softSurface } from "@/theme/surfaces";
import { AnimatedSymbol } from "./AnimatedPopover";
import { userFacingErrorText } from "@/utils/errors";

export function AppButton({ title, onPress, onLongPress, loading = false, disabled = false, variant = "primary", style, accessibilityLabel, icon, symbol, description, compact = false, selected, iconOnly = false }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost"; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; icon?: IconName; description?: string; compact?: boolean; selected?: boolean; iconOnly?: boolean;
  onLongPress?: () => void;
  symbol?: string;
}) {
  const { colors: c, radius, spacing } = useAppTheme();
  const blocked = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotionPreference();
  useEffect(() => { if (reduced || blocked) scale.setValue(1); return () => scale.stopAnimation(); }, [reduced, blocked, scale]);
  function animate(value: number) {
    if (!reduced) Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 28, bounciness: 2 }).start();
  }
  const bg = blocked ? variant === "ghost" ? "transparent" : c.disabled
    : selected ? c.primarySoft : variant === "primary" ? c.primary : variant === "danger" ? c.danger : variant === "ghost" ? "transparent" : c.surface;
  const fg = blocked ? c.disabledText : selected ? c.primaryDark : variant === "primary" ? c.textOnPrimary : variant === "danger" ? c.textOnDanger : c.textPrimary;
  return <Animated.View style={[style, { transform: [{ scale }] }]}><Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (description ? `${title}. ${description}` : title)}
    onPressIn={() => animate(0.975)} onPressOut={() => animate(1)}
    accessibilityState={{ disabled: blocked, busy: loading, ...(selected == null ? {} : { selected }) }} disabled={blocked} onPress={onPress} onLongPress={onLongPress}
    style={({ pressed }) => [{ minHeight: 48, minWidth: iconOnly ? 48 : undefined, paddingVertical: compact ? 10 : 13, paddingHorizontal: iconOnly ? 12 : compact ? 13 : spacing.lg, borderRadius: radius.sm,
      borderWidth: variant === "secondary" ? 0.5 : 0, borderColor: c.border, backgroundColor: pressed && variant === "ghost" && !blocked ? c.surfaceMuted : bg,
      opacity: pressed ? 0.8 : 1, flexDirection: "row", justifyContent: description ? "flex-start" : "center", alignItems: "center", gap: spacing.sm }]}>
    {loading ? <ActivityIndicator color={fg} /> : symbol ? <AnimatedSymbol key={symbol}><Text accessible={false} style={{ fontSize: 23, lineHeight: 28 }}>{symbol}</Text></AnimatedSymbol> : icon ? <Icon name={icon} color={fg} size={20} /> : null}
    {!iconOnly && <View style={{ flexShrink: 1, gap: 4, ...(description ? { flex: 1 } : {}) }}><Text style={{ fontSize: compact ? 13 : 15, fontWeight: "600", color: fg, textAlign: description ? "left" : "center" }}>{title}</Text>
      {!!description && <Text style={{ color: fg, fontSize: 12, lineHeight: 18 }}>{description}</Text>}
    </View>}{!!description && <Icon name="chevron" color={fg} size={17} />}
  </Pressable></Animated.View>;
}

function AnimatedInputFrame({ color, backgroundColor, style, children }: {
  color: string; backgroundColor: string; style: ViewStyle; children: ReactNode;
}) {
  const frame = useAnimatedStyle(() => ({
    borderColor: withTiming(color, { duration: 180, reduceMotion: ReduceMotion.System }),
    backgroundColor: withTiming(backgroundColor, { duration: 180, reduceMotion: ReduceMotion.System }),
  }), [color, backgroundColor]);
  return <Reanimated.View style={[style, frame]}>{children}</Reanimated.View>;
}

export function AppTextInput({ label, error, trailing, status, ...props }: TextInputProps & {
  label: string; error?: string; trailing?: ReactNode; status?: "neutral" | "incomplete" | "complete";
}) {
  const { colors: c, mode, spacing, radius, typography } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const fieldError = error && userFacingErrorText(error, "Giá trị chưa hợp lệ. Vui lòng kiểm tra lại.");
  const color = fieldError ? c.danger : status === "incomplete" ? c.warning : status === "complete" ? c.success : focused ? c.primaryDark : c.border;
  const surface = props.editable === false ? c.disabled : c.surface;
  const backgroundColor = props.editable === false ? surface
    : fieldError ? c.dangerSurface : status === "incomplete" ? c.inputIncomplete : status === "complete" ? c.inputComplete : surface;
  const borderStyle: ViewStyle = {
    flexDirection: "row", alignItems: "center", borderWidth: status !== undefined || error || focused ? 1 : 0.5,
    borderRadius: radius.sm,
  };
  const input = <>
    <TextInput keyboardAppearance={mode} {...props} accessibilityLabel={props.accessibilityLabel ?? label} placeholderTextColor={c.textMuted}
      accessibilityHint={fieldError ?? props.accessibilityHint}
      onFocus={event => { setFocused(true); props.onFocus?.(event); }} onBlur={event => { setFocused(false); props.onBlur?.(event); }}
      selectionColor={c.primary} style={[{ ...typography.body, color: c.textPrimary, padding: spacing.md,
        minHeight: 48, flex: 1, textAlignVertical: props.multiline ? "top" : "center" }, props.style]} />
    {status === "complete" && !fieldError && <View pointerEvents="none" accessible={false} accessibilityElementsHidden style={{ paddingRight: spacing.sm }}>
      <Icon name="check" color={c.success} size={18} />
    </View>}
    {trailing}
  </>;
  return <View style={{ gap: spacing.sm }}>
    <Text style={{ ...typography.caption, fontWeight: "600", color: c.textPrimary }}>{label}</Text>
    {status === undefined ? <View style={[borderStyle, { borderColor: color, backgroundColor: surface }]}>{input}</View>
      : <AnimatedInputFrame color={color} backgroundColor={backgroundColor} style={borderStyle}>{input}</AnimatedInputFrame>}
    {fieldError && <Text accessibilityRole="alert" style={{ ...typography.caption, color: c.danger }}>{fieldError}</Text>}
  </View>;
}

export function AppCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors: c, radius, spacing, isDark } = useAppTheme();
  return <View style={[{ ...softSurface(c, isDark), padding: 20, borderRadius: radius.md,
    backgroundColor: c.surface, gap: spacing.lg }, style]}>{children}</View>;
}

export function Avatar({ uri, name, size = 88 }: { uri?: string | null; name?: string | null; size?: number }) {
  const { colors: c } = useAppTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const initials = name?.trim().split(/\s+/).slice(-2).map(word => word.charAt(0)).join("").toUpperCase() || "SQ";
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primarySoft,
    borderWidth: size >= 72 ? 3 : 1, borderColor: c.surface, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
    {uri && !failed ? <Image accessibilityLabel="Ảnh đại diện" source={{ uri }} onError={() => setFailed(true)}
      style={{ width: "100%", height: "100%" }} /> : <Text accessibilityLabel="Ảnh đại diện mặc định" style={{ fontSize: size / 3, fontWeight: "500", color: c.primaryDark }}>{initials}</Text>}
  </View>;
}

export function ScreenContainer({ children, scroll = true, fullSafeArea = false, refreshControl }: { children: ReactNode; scroll?: boolean; fullSafeArea?: boolean; refreshControl?: ReactElement }) {
  const { colors: c, spacing } = useAppTheme();
  const content = <MotionView style={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: 20, paddingBottom: 36, gap: spacing.xl }}>{children}</MotionView>;
  return <SafeAreaView edges={fullSafeArea ? ["top", "bottom"] : ["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", right: -120, top: -110, width: 410, height: 290, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.55, transform: [{ rotate: "25deg" }] }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={fullSafeArea ? 0 : 88}>
      {scroll ? <ScrollView refreshControl={refreshControl} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1 }}>{content}</ScrollView> : content}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function LoadingState({ message = "Đang tải…" }: { message?: string }) {
  const { colors: c, spacing } = useAppTheme();
  return <View accessibilityRole="progressbar" accessibilityLabel={message} style={{ padding: spacing.xxl, alignItems: "center", gap: spacing.md }}>
    <ActivityIndicator color={c.primaryDark} /><Text style={{ color: c.textMuted }}>{message}</Text>
  </View>;
}
export function EmptyState({ title, description, illustration }: { title: string; description?: string; illustration?: ReactNode }) {
  const { colors: c, typography, spacing } = useAppTheme();
  return <View style={{ padding: spacing.xl, gap: spacing.sm, ...(illustration ? { alignItems: "center" as const, paddingVertical: 40 } : {}) }}>{illustration ?? <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 4 }}><Icon name="grid" color={c.primaryDark} size={24} /></View>}<Text style={{ ...typography.subheading, color: c.textPrimary }}>{title}</Text>
    {description && <Text style={{ ...typography.body, color: c.textMuted }}>{description}</Text>}</View>;
}
export function Feedback({ message, tone = "success" }: { message: string | null; tone?: "success" | "error" | "info" | "warning" }) {
  const { colors: c, spacing, radius } = useAppTheme();
  if (!message) return null;
  const accent = tone === "error" ? c.danger : tone === "warning" ? c.warning : tone === "success" ? c.success : c.primaryDark;
  return <View style={{ padding: spacing.md, borderRadius: radius.sm, backgroundColor: tone === "error" ? c.dangerSurface : c.primarySoft, flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
    <Icon name={tone === "error" || tone === "warning" ? "warning" : tone === "success" ? "check" : "info"} color={accent} size={20} />
    <Text accessibilityRole={tone === "error" ? "alert" : "text"} accessibilityLiveRegion="polite"
      style={{ flex: 1, color: tone === "info" ? c.textPrimary : accent, lineHeight: 22 }}>{tone === "error" ? userFacingErrorText(message) : message}</Text>
  </View>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <AppCard><Feedback message={message} tone="error" />{onRetry && <AppButton icon="refresh" title="Thử lại" variant="secondary" onPress={onRetry} />}</AppCard>;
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
