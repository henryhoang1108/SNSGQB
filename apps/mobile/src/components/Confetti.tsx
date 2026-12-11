import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";
import { useReducedMotionPreference } from "./design";

/** One-shot burst of coloured pieces. Purely decorative; hidden from screen readers and skipped with Reduce Motion. */
export function Confetti({ pieces = 22, burstKey }: { pieces?: number; burstKey?: string | number }) {
  const { colors: c } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const progress = useRef(new Animated.Value(0)).current;
  const palette = [c.primaryDark, c.accent, c.success, c.warning, c.primary, "#E9C46A"];
  const seeds = useMemo(() => Array.from({ length: pieces }, (_, i) => ({
    angle: (Math.PI * 2 * i) / pieces + (i % 3) * 0.2,
    distance: 70 + ((i * 37) % 60),
    size: 6 + (i % 4) * 2,
    round: i % 3 === 0,
    spin: (i % 2 ? 1 : -1) * (180 + (i * 47) % 360),
    color: palette[i % palette.length],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [pieces, burstKey]);
  useEffect(() => {
    if (reduced) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [burstKey, reduced, progress]);
  if (reduced) return null;
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", overflow: "visible" }}>
    {seeds.map((s, i) => <Animated.View key={i} style={{ position: "absolute", width: s.size, height: s.round ? s.size : s.size * 0.5, borderRadius: s.round ? s.size / 2 : 2, backgroundColor: s.color,
      opacity: progress.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(s.angle) * s.distance] }) },
        { translateY: progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, Math.sin(s.angle) * s.distance - 18, Math.sin(s.angle) * s.distance + 30] }) },
        { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${s.spin}deg`] }) },
      ] }} />)}
  </View>;
}
