import { useTabBarInset } from "@/components/TabBarInset";
import { useNetworkStore } from "@/store/network.store";
import { useEffect, useState, type ComponentRef, type Ref } from "react";
import type { ReactElement, ReactNode } from "react";
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent, StyleProp, TextInputProps, ViewProps, ViewStyle } from "react-native";
import Reanimated, { ReduceMotion, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { Image as ExpoImage } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { useRef } from "react";
import { Icon, MotionView, useReducedMotionPreference } from "./design";
import type { IconName } from "./design";
import { softSurface } from "@/theme/surfaces";
import { AnimatedSymbol } from "./AnimatedPopover";
import { userFacingErrorText } from "@/utils/errors";
import { haptics } from "@/utils/haptics";
import { useTabBarAutoHide } from "./TabBarAutoHide";
import { BackToTopButton, useScrollTopState } from "./BackToTop";

export function AppButton({ title: label, onPress, onLongPress, loading = false, disabled: off = false, variant = "primary", style, accessibilityLabel, icon: iconName, symbol, description, compact = false, selected, iconOnly = false, tint, requiresNetwork = false }: {
  /** Greys out with "Cần kết nối mạng" while offline, instead of failing after the tap. */
  requiresNetwork?: boolean;
  /** Overrides the icon and label colour, e.g. the colour of the chosen reaction. */
  tint?: string;
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost"; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; icon?: IconName; description?: string; compact?: boolean; selected?: boolean; iconOnly?: boolean;
  onLongPress?: () => void;
  symbol?: string;
}) {
  const { colors: c, radius, spacing, isDark } = useAppTheme();
  const offline = useNetworkStore(s => s.online === false) && requiresNetwork;
  const disabled = off || offline;
  const title = offline && !iconOnly ? `${label} · cần mạng` : label;
  const icon: IconName | undefined = offline ? "warning" : iconName;
  const blocked = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotionPreference();
  useEffect(() => { if (reduced || blocked) scale.setValue(1); return () => scale.stopAnimation(); }, [reduced, blocked, scale]);
  function animate(value: number) {
    if (!reduced) Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 28, bounciness: 2 }).start();
  }
  const bg = blocked ? variant === "ghost" ? "transparent" : c.disabled
    : selected ? c.primarySoft : variant === "primary" ? c.primaryDark : variant === "danger" ? c.danger : variant === "ghost" ? "transparent" : c.surface;
  const fg = blocked ? c.disabledText : tint ? tint : selected ? c.primaryDark : variant === "primary" ? (isDark ? c.textOnPrimary : c.onHero) : variant === "danger" ? c.textOnDanger : c.textPrimary;
  return <Animated.View style={[style, { transform: [{ scale }] }]}><Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? (description ? `${title}. ${description}` : title)}
    onPressIn={() => animate(0.96)} onPressOut={() => animate(1)}
    accessibilityState={{ disabled: blocked, busy: loading, ...(selected == null ? {} : { selected }) }} disabled={blocked}
    onPress={() => { if (variant === "primary" || variant === "danger") haptics.tap(); else if (selected != null) haptics.select(); onPress(); }}
    onLongPress={onLongPress ? () => { haptics.pop(); onLongPress(); } : undefined}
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

export function AppTextInput({ label, error, trailing, status, bare = false, ...props }: TextInputProps & {
  label: string; error?: string; trailing?: ReactNode; status?: "neutral" | "incomplete" | "complete";
  /** Borderless, large text with the label kept only for screen readers (e.g. a post composer). */
  bare?: boolean;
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
  if (bare) return <View style={{ gap: spacing.sm }}>
    <TextInput keyboardAppearance={mode} {...props} accessibilityLabel={props.accessibilityLabel ?? label} placeholderTextColor={c.textMuted}
      accessibilityHint={fieldError ?? props.accessibilityHint} selectionColor={c.primary}
      style={[{ fontSize: 18, lineHeight: 26, color: c.textPrimary, paddingVertical: spacing.sm, minHeight: 48, textAlignVertical: props.multiline ? "top" : "center" }, props.style]} />
    {fieldError && <Text accessibilityRole="alert" style={{ ...typography.caption, color: c.danger }}>{fieldError}</Text>}
  </View>;
  return <View style={{ gap: spacing.sm }}>
    <Text style={{ ...typography.caption, fontWeight: "600", color: c.textPrimary }}>{label}</Text>
    {status === undefined ? <View style={[borderStyle, { borderColor: color, backgroundColor: surface }]}>{input}</View>
      : <AnimatedInputFrame color={color} backgroundColor={backgroundColor} style={borderStyle}>{input}</AnimatedInputFrame>}
    {fieldError && <Text accessibilityRole="alert" style={{ ...typography.caption, color: c.danger }}>{fieldError}</Text>}
  </View>;
}

export function AppCard({ children, style, onLayout }: { children: ReactNode; style?: StyleProp<ViewStyle>; onLayout?: ViewProps["onLayout"] }) {
  // Flat block: no border or shadow, a small radius — content sections, not stacked "cards".
  const { colors: c, spacing } = useAppTheme();
  return <View onLayout={onLayout} style={[{ padding: 16, borderRadius: 12,
    backgroundColor: c.surface, gap: spacing.md }, style]}>{children}</View>;
}

export function Avatar({ uri, frameUri, name, size = 88 }: { uri?: string | null; frameUri?: string | null; name?: string | null; size?: number }) {
  const { colors: c } = useAppTheme();
  const [failed, setFailed] = useState(false);
  const [failedFrame, setFailedFrame] = useState<string>();
  useEffect(() => setFailed(false), [uri]);
  const initials = name?.trim().split(/\s+/).slice(-2).map(word => word.charAt(0)).join("").toUpperCase() || "SQ";
  const portrait = <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primarySoft,
    borderWidth: size >= 72 ? 3 : 1, borderColor: c.surface, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
    {uri && !failed ? <ExpoImage accessibilityLabel="Ảnh đại diện" source={{ uri }} cachePolicy="memory-disk" contentFit="cover" transition={120} onError={() => setFailed(true)}
      style={{ width: "100%", height: "100%" }} /> : <Text accessibilityLabel="Ảnh đại diện mặc định" style={{ fontSize: size / 3, fontWeight: "500", color: c.primaryDark }}>{initials}</Text>}
  </View>;
  const frame = frameUri?.trim();
  if (!frame || !/^https:\/\//i.test(frame) || frame === failedFrame) return portrait;
  return <View style={{ width: size, height: size }}>{portrait}
    <ExpoImage source={{ uri: frame }} accessible={false} accessibilityElementsHidden pointerEvents="none" cachePolicy="memory-disk" contentFit="contain"
      onError={() => setFailedFrame(frame)} style={{ position: "absolute", width: size + 6, height: size + 6, left: -3, top: -3 }} />
  </View>;
}

export function ScreenContainer({ children, scroll = true, fullSafeArea = false, refreshControl, onScroll, overlay, scrollRef, backToTop = true }: { children: ReactNode; scroll?: boolean; fullSafeArea?: boolean; refreshControl?: ReactElement;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void; overlay?: ReactNode; scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /** Long screens get the round "back to top" arrow; pass false where the screen has its own way to jump (e.g. the question number strip), or a bottom offset to sit above a bottom bar. */
  backToTop?: boolean | { bottom: number } }) {
  const { colors: c, spacing } = useAppTheme(); const tab = useTabBarInset();
  const autoHide = useTabBarAutoHide();
  const top = useScrollTopState();
  const arrow = scroll && backToTop !== false;
  const handleScroll = arrow ? (event: NativeSyntheticEvent<NativeScrollEvent>) => { onScroll?.(event); top.onScroll(event); }
    : tab.inTabs ? (event: NativeSyntheticEvent<NativeScrollEvent>) => { onScroll?.(event); autoHide(event); } : onScroll;
  const setScrollRef = (node: ComponentRef<typeof ScrollView> | null) => {
    top.ref.current = node as never;
    if (typeof scrollRef === "function") scrollRef(node); else if (scrollRef) (scrollRef as { current: unknown }).current = node;
  };
  const content = <MotionView style={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: 20, paddingBottom: 36 + tab.space, gap: spacing.xl }}>{children}</MotionView>;
  return <SafeAreaView edges={tab.edges(fullSafeArea)} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", right: -120, top: -110, width: 410, height: 290, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.55, transform: [{ rotate: "25deg" }] }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={fullSafeArea ? 0 : 88}>
      {scroll ? <ScrollView ref={setScrollRef} refreshControl={refreshControl} onScroll={handleScroll} scrollEventThrottle={handleScroll ? 16 : undefined} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1 }}>{content}</ScrollView> : content}
      {overlay}
      {arrow && <BackToTopButton visible={top.show} onPress={top.scrollTop} bottom={(typeof backToTop === "object" ? backToTop.bottom : 18) + tab.space} />}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

/** Shimmering placeholder rows instead of a lone spinner, so the layout does not jump when data arrives. */
export function LoadingState({ message = "Đang tải…", rows = 3 }: { message?: string; rows?: number }) {
  const { colors: c, spacing, radius } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { pulse.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [reduced, pulse]);
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const bar = (width: number | `${number}%`, height = 11) => <View style={{ width, height, borderRadius: height / 2, backgroundColor: c.surfaceMuted }} />;
  return <View accessibilityRole="progressbar" accessibilityLabel={message} style={{ paddingVertical: spacing.lg, gap: spacing.md }}>
    <Animated.View style={{ gap: spacing.md, opacity }}>
      {Array.from({ length: rows }, (_, i) => <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 14, borderRadius: radius.md, backgroundColor: c.surface }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceMuted }} />
        <View style={{ flex: 1, gap: 8 }}>{bar(i % 2 ? "55%" : "70%", 12)}{bar("92%")}{bar(i % 2 ? "40%" : "62%")}</View>
      </View>)}
    </Animated.View>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <ActivityIndicator size="small" color={c.primaryDark} /><Text style={{ color: c.textMuted, fontSize: 13 }}>{message}</Text>
    </View>
  </View>;
}
export function EmptyState({ title, description, illustration, icon = "grid" }: { title: string; description?: string; illustration?: ReactNode; icon?: IconName }) {
  const { colors: c, typography, spacing } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1600, useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1600, useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [reduced, float]);
  const art = illustration ?? <View style={{ width: 96, height: 96, alignItems: "center", justifyContent: "center" }}>
    <View style={{ position: "absolute", width: 96, height: 96, borderRadius: 48, backgroundColor: c.primarySoft, opacity: 0.55 }} />
    <View style={{ position: "absolute", top: 6, right: 10, width: 12, height: 12, borderRadius: 6, backgroundColor: c.accentSoft }} />
    <View style={{ position: "absolute", bottom: 10, left: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, opacity: 0.35 }} />
    <Animated.View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", ...softSurface(c, false),
      transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [3, -4] }) }, { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ["-4deg", "4deg"] }) }] }}>
      <Icon name={icon} color={c.primaryDark} size={28} />
    </Animated.View>
  </View>;
  return <View style={{ padding: spacing.xl, paddingVertical: 36, gap: spacing.sm, alignItems: "center" }}>
    {art}
    <Text style={{ ...typography.subheading, color: c.textPrimary, textAlign: "center", marginTop: 6 }}>{title}</Text>
    {description && <Text style={{ ...typography.body, color: c.textMuted, textAlign: "center", maxWidth: 320 }}>{description}</Text>}</View>;
}
export function Feedback({ message: raw, tone = "success" }: { message: string | null; tone?: "success" | "error" | "info" | "warning" }) {
  const { colors: c, spacing, radius } = useAppTheme();
  // Last line of defence: an error never shows codes, ids or backend wording, whatever the caller passed in.
  const message = raw && (tone === "error" || tone === "warning") ? userFacingErrorText(raw) : raw;
  if (!message) return null;
  const accent = tone === "error" ? c.danger : tone === "warning" ? c.warning : tone === "success" ? c.success : c.primaryDark;
  return <View style={{ padding: spacing.md, borderRadius: radius.sm, backgroundColor: tone === "error" ? c.dangerSurface : c.primarySoft, flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
    <Icon name={tone === "error" || tone === "warning" ? "warning" : tone === "success" ? "check" : "info"} color={accent} size={20} />
    <Text accessibilityRole={tone === "error" ? "alert" : "text"} accessibilityLiveRegion="polite"
      style={{ flex: 1, color: tone === "info" ? c.textPrimary : accent, lineHeight: 22 }}>{tone === "error" ? userFacingErrorText(message) : message}</Text>
  </View>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  // Quiet, centred notice: what went wrong in plain words, and one way out.
  const { colors: c } = useAppTheme();
  return <View style={{ alignItems: "center", gap: 10, paddingVertical: 28, paddingHorizontal: 24 }}>
    <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name="warning" size={22} color={c.textMuted} /></View>
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: c.textSecondary, fontSize: 15, lineHeight: 21, textAlign: "center" }}>{userFacingErrorText(message)}</Text>
    {onRetry && <AppButton compact icon="refresh" title="Thử lại" variant="secondary" onPress={onRetry} />}
  </View>;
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
