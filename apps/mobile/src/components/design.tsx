import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, Text, View } from "react-native";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { SymbolView } from "expo-symbols";
import type { SymbolViewProps } from "expo-symbols";
import { useAppTheme } from "@/theme/useAppTheme";

const names = {
  info: { ios: "info.circle", android: "info" }, warning: { ios: "exclamationmark.triangle", android: "warning" },
  search: { ios: "magnifyingglass", android: "search" }, bell: { ios: "bell", android: "notifications" },
  chat: { ios: "bubble.left.and.bubble.right", android: "forum" }, edit: { ios: "square.and.pencil", android: "edit_square" },
  refresh: { ios: "arrow.clockwise", android: "refresh" }, lock: { ios: "lock.shield", android: "lock" },
  send: { ios: "paperplane", android: "send" }, heart: { ios: "heart", android: "favorite" },
  comment: { ios: "text.bubble", android: "chat_bubble" }, grid: { ios: "square.grid.2x2", android: "grid_view" },
  trash: { ios: "trash", android: "delete" }, download: { ios: "arrow.down.to.line", android: "download" },
  close: { ios: "xmark", android: "close" }, plus: { ios: "plus", android: "add" },
  home: { ios: "house", android: "home" }, book: { ios: "book.closed", android: "menu_book" },
  person: { ios: "person.crop.circle", android: "account_circle" }, exam: { ios: "doc.text", android: "description" },
  chevron: { ios: "chevron.right", android: "chevron_right" },
  settings: { ios: "slider.horizontal.3", android: "tune" }, moon: { ios: "moon", android: "dark_mode" },
  sun: { ios: "sun.max", android: "light_mode" }, system: { ios: "iphone", android: "devices" },
  sparkle: { ios: "sparkles", android: "auto_awesome" }, check: { ios: "checkmark", android: "check" },
  medal: { ios: "rosette", android: "workspace_premium" }, camera: { ios: "camera", android: "photo_camera" },
  leaf: { ios: "leaf", android: "eco" }, people: { ios: "person.2", android: "group" },
  image: { ios: "photo.badge.plus", android: "add_photo_alternate" },
} satisfies Record<string, SymbolViewProps["name"]>;
export type IconName = keyof typeof names;
export function Icon({ name, color, size = 22 }: { name: IconName; color?: ColorValue | null; size?: number }) {
  const { colors: c } = useAppTheme();
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}><SymbolView name={names[name]} tintColor={color ?? c.textPrimary} size={size} weight="regular" style={{ width: size, height: size }} /></View>;
}
export function useReducedMotionPreference() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  return reduced;
}
export function MotionView({ children, style, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", reduced => { if (reduced) { progress.stopAnimation(); progress.setValue(1); } });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return;
      if (reduced) progress.setValue(1);
      else Animated.timing(progress, { toValue: 1, duration: 360, delay, useNativeDriver: true }).start();
    }).catch(() => progress.setValue(1));
    return () => { active = false; listener.remove(); progress.stopAnimation(); };
  }, [progress, delay]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>{children}</Animated.View>;
}
export function Brand({ small = false }: { small?: boolean }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
    <View style={{ width: small ? 30 : 36, height: small ? 30 : 36, borderRadius: 11, backgroundColor: c.hero, alignItems: "center", justifyContent: "center" }}>
      <Icon name="book" color={c.onHero} size={small ? 17 : 20} />
    </View><Text style={{ color: c.textPrimary, fontSize: small ? 22 : 26, fontWeight: "800", letterSpacing: -1.2 }}>sqb<Text style={{ color: c.primaryDark }}>.</Text></Text>
  </View>;
}
export function Eyebrow({ children }: { children: string }) {
  const { colors: c } = useAppTheme();
  return <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 2.2, color: c.textMuted, flexShrink: 1 }}>{children}</Text>;
}
export function StudyArtwork({ compact = false }: { compact?: boolean }) {
  const { colors: c } = useAppTheme();
  const size = compact ? 76 : 100;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"
    style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
    <View style={{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: c.heroShape }} />
    <View style={{ width: size * 0.64, height: size * 0.76, borderRadius: 12, backgroundColor: c.primary,
      transform: [{ rotate: "-12deg" }], alignItems: "center", justifyContent: "center", borderLeftWidth: 4, borderLeftColor: c.heroMuted }}>
      <Icon name="book" color={c.textOnPrimary} size={compact ? 30 : 40} />
    </View>
    <View style={{ position: "absolute", right: -1, top: 1, width: 27, height: 27, borderRadius: 9, backgroundColor: c.onHero,
      justifyContent: "center", alignItems: "center", transform: [{ rotate: "10deg" }] }}><Icon name="sparkle" size={16} color={c.hero} /></View>
  </View>;
}
export function FocusIcon({ name, focused, color }: { name: IconName; focused: boolean; color: ColorValue | null }) {
  const { colors: c } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { scale.setValue(1); return; }
    Animated.spring(scale, { toValue: focused ? 1.06 : 1, useNativeDriver: true, speed: 22, bounciness: 3 }).start();
    return () => scale.stopAnimation();
  }, [focused, reduced, scale]);
  return <Animated.View style={{ width: 52, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center",
    backgroundColor: focused ? c.primarySoft : c.surface, transform: [{ scale }] }}><Icon name={name} color={color} size={22} /></Animated.View>;
}
