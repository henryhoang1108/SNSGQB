import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Pressable, Text, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useScrollToTop } from "expo-router";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useUndoStore } from "@/store/undo.store";

type Scrollable = { scrollToOffset?: (options: { offset: number; animated?: boolean }) => void; scrollTo?: (options: { y: number; animated?: boolean }) => void };

/**
 * Long lists: tapping the active tab again jumps to the top (as in every social app), and a
 * "Lên đầu" pill appears once the user is far enough down that scrolling back would be tedious.
 */
export function useBackToTop(threshold = 1400) {
  const ref = useRef<Scrollable | null>(null);
  useScrollToTop(ref as never);
  const [show, setShow] = useState(false);
  const shown = useRef(false);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > threshold;
    if (next !== shown.current) { shown.current = next; setShow(next); }
  };
  const scrollTop = () => {
    const list = ref.current;
    if (list?.scrollToOffset) list.scrollToOffset({ offset: 0, animated: true }); else list?.scrollTo?.({ y: 0, animated: true });
  };
  return { ref, onScroll, show, scrollTop };
}

export function BackToTopButton({ visible: wanted, onPress, label = "Lên đầu", bottom = 18 }: { visible: boolean; onPress: () => void; label?: string; bottom?: number }) {
  // The undo bar sits in the same spot above the tab bar: hide this pill while it shows.
  const undoing = useUndoStore(state => !!state.pending || !!state.undone);
  const visible = wanted && !undoing;
  const { colors: c } = useAppTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) setMounted(true);
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (cancelled) return;
      Animated.timing(progress, { toValue: visible ? 1 : 0, duration: reduced ? 0 : 180, useNativeDriver: true })
        .start(({ finished }) => { if (finished && !visible && !cancelled) setMounted(false); });
    });
    return () => { cancelled = true; };
  }, [visible, progress]);
  if (!mounted) return null;
  return <Animated.View pointerEvents={visible ? "box-none" : "none"} style={{ position: "absolute", alignSelf: "center", bottom, zIndex: 20, opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label === "Lên đầu" ? "Cuộn lên đầu trang" : label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: c.hero,
        shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6, opacity: pressed ? 0.85 : 1 })}>
      <Icon name="arrowUp" size={15} color={c.onHero} />
      <Text style={{ color: c.onHero, fontSize: 13, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  </Animated.View>;
}
