import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { flushUndo, undoPending, useUndoStore } from "@/store/undo.store";
import { haptics } from "@/utils/haptics";
import { showToast } from "./Toast";
import { Icon } from "./design";

/** Bottom bar "Đã xóa bài viết · Hoàn tác" with a shrinking line that shows the time left. */
export function UndoBar() {
  const pending = useUndoStore(s => s.pending);
  const { colors: c, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const left = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!pending) return;
    AccessibilityInfo.announceForAccessibility?.(`${pending.label}. Chọn Hoàn tác để khôi phục.`);
    left.setValue(Math.max(0, (pending.deadline - Date.now()) / 5000));
    const animation = Animated.timing(left, { toValue: 0, duration: Math.max(0, pending.deadline - Date.now()), easing: Easing.linear, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [pending?.id, left]);
  // Leaving the app makes the action final, so it is not lost if the system closes the app.
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => { if (state !== "active") flushUndo(); });
    return () => sub.remove();
  }, []);
  if (!pending) return null;
  const undo = () => { if (undoPending()) { haptics.select(); showToast("Đã hoàn tác", "info", "refresh"); } };
  return <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 84, alignItems: "center", zIndex: 999, elevation: 999 }}>
    <View accessibilityRole="alert" style={{ width: "100%", maxWidth: 420, borderRadius: 16, overflow: "hidden", backgroundColor: isDark ? c.surface : c.textPrimary,
      shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, minHeight: 50 }}>
        <Icon name="trash" size={16} color={isDark ? c.textMuted : c.surfaceMuted} />
        <Text numberOfLines={2} style={{ flex: 1, color: isDark ? c.textPrimary : c.surface, fontSize: 14, fontWeight: "600" }}>{pending.label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Hoàn tác" hitSlop={8} onPress={undo}
          style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: pressed ? "rgba(255,255,255,0.14)" : "transparent" })}>
          <Text style={{ color: c.primary, fontSize: 15, fontWeight: "800" }}>Hoàn tác</Text>
        </Pressable>
      </View>
      <Animated.View style={{ height: 3, backgroundColor: c.primary, width: left.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />
    </View>
  </View>;
}
