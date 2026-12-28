import { useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, FlatList, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from "react-native";
import { dismissReactionPickers } from "@/features/social/reaction-dismiss";

/** FlatList whose scroll position can drive a native-driver animation. */
export const CollapsingList = Animated.FlatList as unknown as typeof FlatList;

/**
 * Social-app style header: it slides away while scrolling down through content and
 * comes back as soon as the user scrolls up, wherever they are in the list.
 */
export function useCollapsingHeader(listener?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void) {
  const latest = useRef(listener); latest.current = listener;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(0);
  const translateY = useMemo(() => {
    if (!height) return 0;
    // Ignore iOS overscroll at the top so the bounce never hides the header.
    const positive = scrollY.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: "clamp" });
    return Animated.diffClamp(positive, 0, height).interpolate({ inputRange: [0, height], outputRange: [0, -height], extrapolate: "clamp" });
  }, [height, scrollY]);
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      dismissReactionPickers();
      latest.current?.(event);
    },
  }), [scrollY]);
  const onHeaderLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    if (next !== height) setHeight(next);
  };
  return { onScroll, height, translateY, onHeaderLayout };
}

export function CollapsingHeader({ translateY, onLayout, style, children }: {
  translateY: Animated.AnimatedInterpolation<number> | number; onLayout: (event: LayoutChangeEvent) => void;
  style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  return <Animated.View onLayout={onLayout} style={[{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, transform: [{ translateY }] }, style]}>
    {children}
  </Animated.View>;
}

/** Floats just under the collapsing header and rides up with it, so it stays visible either way. */
export function FollowHeader({ translateY, height, children }: { translateY: Animated.AnimatedInterpolation<number> | number; height: number; children: ReactNode }) {
  return <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: height + 10, left: 0, right: 0, alignItems: "center", zIndex: 15, transform: [{ translateY }] }}>
    {children}
  </Animated.View>;
}
