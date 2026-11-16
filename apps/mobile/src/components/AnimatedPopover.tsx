import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { Easing, FadeInDown, FadeOut, ReduceMotion, ZoomIn } from "react-native-reanimated";

const enter = FadeInDown.duration(200).easing(Easing.out(Easing.cubic))
  .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] }).reduceMotion(ReduceMotion.System);
const exit = FadeOut.duration(140).reduceMotion(ReduceMotion.System);
const symbolEnter = ZoomIn.duration(180).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);

export function AnimatedPopover({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Animated.View collapsable={false} entering={enter} exiting={exit} style={style}>{children}</Animated.View>;
}
export function AnimatedSymbol({ children }: { children: ReactNode }) {
  return <Animated.View entering={symbolEnter}>{children}</Animated.View>;
}
