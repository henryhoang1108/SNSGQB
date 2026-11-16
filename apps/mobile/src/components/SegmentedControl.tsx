import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import { Icon, useReducedMotionPreference } from "./design";
import type { IconName } from "./design";
import { useAppTheme } from "@/theme/useAppTheme";

export function SegmentedControl<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly { value: T; label: string; icon?: IconName }[];
  onChange: (value: T) => void; label: string;
}) {
  const { colors: c } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const index = Math.max(0, options.findIndex(option => option.value === value));
  const position = useRef(new Animated.Value(index)).current;
  const [width, setWidth] = useState(0);
  const cellWidth = Math.max(0, (width - 8) / Math.max(1, options.length));
  useEffect(() => {
    position.stopAnimation();
    if (reduced) position.setValue(index);
    else Animated.timing(position, { toValue: index, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => position.stopAnimation();
  }, [index, position, reduced]);
  return <View accessibilityRole="tablist" accessibilityLabel={label} onLayout={event => setWidth(event.nativeEvent.layout.width)}
    style={{ flexDirection: "row", padding: 4, borderRadius: 13, backgroundColor: c.surfaceMuted }}>
    {width > 0 && <Animated.View pointerEvents="none" accessible={false} style={{ position: "absolute", top: 4, bottom: 4, left: 4, width: cellWidth, borderRadius: 9,
      backgroundColor: c.surface, borderWidth: 0.5, borderColor: c.divider,
      transform: [{ translateX: position.interpolate({ inputRange: [0, 1], outputRange: [0, cellWidth], extrapolate: "extend" }) }] }} />}
    {options.map(option => <Pressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.label} accessibilityState={{ selected: value === option.value }}
      onPress={() => { if (value !== option.value) onChange(option.value); }}
      style={({ pressed }) => ({ flex: 1, minHeight: 44, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 9, opacity: pressed ? 0.65 : 1,
        flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 7 })}>
      {option.icon && <Icon name={option.icon} size={18} color={value === option.value ? c.primaryDark : c.textMuted} />}
      <Text style={{ color: value === option.value ? c.primaryDark : c.textMuted, fontSize: 13, fontWeight: value === option.value ? "600" : "400", textAlign: "center", flexShrink: 1 }}>{option.label}</Text>
    </Pressable>)}
  </View>;
}
