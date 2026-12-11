import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { useReducedMotionPreference } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";

/** Placeholder cards shown while the feed loads, shaped like real posts. */
export function PostSkeleton({ count = 3 }: { count?: number }) {
  const { colors: c, radius } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduced) { pulse.setValue(0.7); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);
  const bar = (width: number | `${number}%`, height = 12) => <View style={{ width, height, borderRadius: 6, backgroundColor: c.skeleton }} />;
  return <View accessibilityRole="progressbar" accessibilityLabel="Đang tải bảng tin" style={{ gap: 16 }}>
    {Array.from({ length: count }, (_, i) => <Animated.View key={i} style={{ opacity: pulse, padding: 16, gap: 14, borderRadius: radius.md, backgroundColor: c.surface }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.skeleton }} />
        <View style={{ gap: 6, flex: 1 }}>{bar("45%")}{bar("25%", 10)}</View>
      </View>
      <View style={{ gap: 8 }}>{bar("100%")}{bar("92%")}{bar("60%")}</View>
      {i % 2 === 0 && <View style={{ height: 160, borderRadius: 12, backgroundColor: c.skeleton }} />}
      <View style={{ flexDirection: "row", gap: 12 }}>{bar("30%", 28)}{bar("30%", 28)}</View>
    </Animated.View>)}
  </View>;
}
