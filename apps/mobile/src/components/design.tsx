import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Text, View } from "react-native";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { SymbolView } from "expo-symbols";
import type { SymbolViewProps } from "expo-symbols";
import lightSymbolWeight from "expo-symbols/androidWeights/light";
import { useAppTheme } from "@/theme/useAppTheme";

const names = {
  info: { ios: "info.circle", android: "info" }, warning: { ios: "exclamationmark.triangle", android: "warning" },
  search: { ios: "magnifyingglass", android: "search" }, bell: { ios: "bell", android: "notifications" },
  chat: { ios: "bubble.left.and.bubble.right", android: "forum" }, edit: { ios: "square.and.pencil", android: "edit_square" },
  refresh: { ios: "arrow.clockwise", android: "refresh" }, lock: { ios: "lock", android: "lock" },
  send: { ios: "paperplane", android: "send" }, heart: { ios: "heart", android: "favorite" },
  attachment: { ios: "paperclip", android: "attach_file" },
  comment: { ios: "bubble.left", android: "chat_bubble" }, grid: { ios: "square.grid.2x2", android: "grid_view" },
  trash: { ios: "trash", android: "delete" }, download: { ios: "arrow.down.to.line", android: "download" },
  close: { ios: "xmark", android: "close" }, plus: { ios: "plus", android: "add" },
  home: { ios: "house", android: "home" }, book: { ios: "book.closed", android: "menu_book" },
  person: { ios: "person", android: "person" }, exam: { ios: "doc.text", android: "description" },
  chevron: { ios: "chevron.right", android: "chevron_right" },
  back: { ios: "chevron.left", android: "arrow_back" }, chevronLeft: { ios: "chevron.left", android: "chevron_left" },
  arrowUp: { ios: "arrow.up", android: "arrow_upward" },
  chevronDown: { ios: "chevron.down", android: "keyboard_arrow_down" },
  filter: { ios: "line.3.horizontal.decrease", android: "filter_list" },
  eye: { ios: "eye", android: "visibility" },
  settings: { ios: "slider.horizontal.3", android: "tune" }, moon: { ios: "moon", android: "dark_mode" },
  sun: { ios: "sun.max", android: "light_mode" }, system: { ios: "iphone", android: "devices" },
  sparkle: { ios: "sparkles", android: "auto_awesome" }, check: { ios: "checkmark", android: "check" },
  medal: { ios: "rosette", android: "workspace_premium" }, bag: { ios: "bag", android: "shopping_bag" },
  trophy: { ios: "trophy", android: "emoji_events" },
  camera: { ios: "camera", android: "photo_camera" },
  leaf: { ios: "leaf", android: "eco" }, people: { ios: "person.2", android: "group" },
  image: { ios: "photo.badge.plus", android: "add_photo_alternate" },
  more: { ios: "ellipsis", android: "more_horiz" }, like: { ios: "hand.thumbsup", android: "thumb_up" },
  likeFill: { ios: "hand.thumbsup.fill", android: "thumb_up" }, heartFill: { ios: "heart.fill", android: "favorite" },
  globe: { ios: "globe", android: "public" }, groupAdd: { ios: "person.2.badge.plus", android: "group_add" },
  reply: { ios: "arrowshape.turn.up.left", android: "reply" },
  mail: { ios: "envelope", android: "mail" }, calendar: { ios: "calendar", android: "calendar_today" },
  identity: { ios: "person.text.rectangle", android: "badge" }, school: { ios: "graduationcap", android: "school" },
  clock: { ios: "clock", android: "schedule" },
  flame: { ios: "flame.fill", android: "local_fire_department" }, target: { ios: "scope", android: "target" },
  play: { ios: "play.fill", android: "play_arrow" }, video: { ios: "video.badge.plus", android: "video_call" },
  logout: { ios: "rectangle.portrait.and.arrow.right", android: "logout" },
} satisfies Record<string, SymbolViewProps["name"]>;
export type IconName = keyof typeof names | "wow";
const symbolWeight = { ios: "light", android: lightSymbolWeight } satisfies SymbolViewProps["weight"];

/** Facebook-style surprised "Wow" face drawn with pure geometry so iOS and Android render identically. */
export function WowFace({ size = 20, ring }: { size?: number; ring?: string }) {
  const ink = "#2E1F0F";
  const eyeW = Math.max(2, size * 0.12);
  const eyeH = Math.max(2.5, size * 0.16);
  const browW = Math.max(3, size * 0.19);
  const browH = Math.max(1.2, size * 0.065);
  const mouthW = Math.max(3.5, size * 0.24);
  const mouthH = Math.max(4.5, size * 0.34);
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#F7B928", alignItems: "center", justifyContent: "center",
      ...(ring ? { borderWidth: Math.max(1.5, size / 12), borderColor: ring } : {}) }}>
    <View style={{ flexDirection: "row", gap: size * 0.16, marginBottom: size * 0.04 }}>
      <View style={{ width: browW, height: browH, borderRadius: browH, backgroundColor: ink, transform: [{ rotate: "-14deg" }] }} />
      <View style={{ width: browW, height: browH, borderRadius: browH, backgroundColor: ink, transform: [{ rotate: "14deg" }] }} />
    </View>
    <View style={{ flexDirection: "row", gap: size * 0.22, marginBottom: size * 0.07 }}>
      <View style={{ width: eyeW, height: eyeH, borderRadius: eyeW, backgroundColor: ink }} />
      <View style={{ width: eyeW, height: eyeH, borderRadius: eyeW, backgroundColor: ink }} />
    </View>
    <View style={{ width: mouthW, height: mouthH, borderRadius: mouthW, backgroundColor: ink }} />
  </View>;
}

export function Icon({ name, color, size = 20 }: { name: IconName; color?: ColorValue | null; size?: number }) {
  const { colors: c } = useAppTheme();
  if (name === "wow") return <WowFace size={size} />;
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}><SymbolView name={names[name]} tintColor={color ?? c.textPrimary} size={size} weight={symbolWeight} style={{ width: size, height: size }} /></View>;
}
/**
 * "Reduce motion" is read once for the whole app and kept up to date, so screens and list rows
 * never sit invisible waiting for the system to answer before they fade in.
 */
let reducedMotion: boolean | null = null;
const motionListeners = new Set<() => void>();
const setReducedMotion = (value: boolean) => { if (reducedMotion === value) return; reducedMotion = value; motionListeners.forEach(listener => listener()); };
try {
  void AccessibilityInfo.isReduceMotionEnabled?.().then(value => { if (reducedMotion == null) setReducedMotion(value); }).catch(() => setReducedMotion(false));
  AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReducedMotion);
} catch { reducedMotion = false; }
const subscribeMotion = (listener: () => void) => { motionListeners.add(listener); return () => { motionListeners.delete(listener); }; };
/** True while the system has not answered yet, so nothing animates by surprise. */
export function useReducedMotionPreference() {
  return useSyncExternalStore(subscribeMotion, () => reducedMotion ?? true, () => true);
}
/**
 * A short fade-and-rise when content first appears. `animate={false}` shows it straight away:
 * list rows that scroll into view must not blink in after the first screenful.
 */
export function MotionView({ children, style, delay = 0, trigger, animate = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number; trigger?: string; animate?: boolean }) {
  const progress = useRef(new Animated.Value(animate && reducedMotion === false ? 0 : 1)).current;
  const first = useRef(true);
  useEffect(() => {
    const wasFirst = first.current; first.current = false;
    // Only a known "motion is fine" plays the animation; unknown or reduced shows the content at once.
    if (!animate || reducedMotion !== false) { progress.stopAnimation(); progress.setValue(1); return; }
    if (!wasFirst) progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 1, duration: 180, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [progress, delay, trigger, animate]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>{children}</Animated.View>;
}
export function Brand({ small = false }: { small?: boolean }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
    <View style={{ width: small ? 30 : 36, height: small ? 30 : 36, borderRadius: 10, backgroundColor: c.hero, alignItems: "center", justifyContent: "center" }}>
      <Icon name="book" color={c.onHero} size={small ? 17 : 20} />
    </View><Text style={{ color: c.textPrimary, fontSize: small ? 22 : 26, fontWeight: "700", letterSpacing: -1 }}>sqb<Text style={{ color: c.primaryDark }}>.</Text></Text>
  </View>;
}
export function Eyebrow({ children }: { children: string }) {
  const { colors: c } = useAppTheme();
  return <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 2.2, color: c.textMuted, flexShrink: 1 }}>{children}</Text>;
}
export function StudyArtwork({ compact = false }: { compact?: boolean }) {
  const { colors: c } = useAppTheme();
  const size = compact ? 68 : 88;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"
    style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
    <View style={{ position: "absolute", width: size, height: size * 0.82, borderRadius: size / 2, backgroundColor: c.primarySoft, opacity: 0.65, transform: [{ rotate: "-16deg" }] }} />
    <View style={{
      width: size * 0.64, height: size * 0.76, borderRadius: 9, backgroundColor: c.primary,
      transform: [{ rotate: "-9deg" }], alignItems: "center", justifyContent: "center", borderLeftWidth: 2, borderLeftColor: c.heroMuted
    }}>
      <Icon name="book" color={c.textOnPrimary} size={compact ? 27 : 34} />
    </View>
    <View style={{
      position: "absolute", right: 0, top: 1, width: 23, height: 23, borderRadius: 8, backgroundColor: c.onHero,
      justifyContent: "center", alignItems: "center", transform: [{ rotate: "8deg" }]
    }}><Icon name="leaf" size={13} color={c.hero} /></View>
  </View>;
}
export function FocusIcon({ name, focused, color }: { name: IconName; focused: boolean; color: ColorValue | null }) {
  const { colors: c } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { progress.setValue(focused ? 1 : 0); return; }
    Animated.timing(progress, { toValue: focused ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => progress.stopAnimation();
  }, [focused, reduced, progress]);
  return <View style={{ width: 44, height: 36, alignItems: "center", justifyContent: "center" }}>
    <Animated.View pointerEvents="none" style={{
      position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: 12, backgroundColor: c.primarySoft,
      opacity: progress, transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }]
    }} />
    <Animated.View style={{ transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) }] }}><Icon name={name} color={color} size={23} /></Animated.View>
  </View>;
}
