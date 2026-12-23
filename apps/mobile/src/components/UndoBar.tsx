import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { flushUndo, redoUndone, undoPending, UNDO_WINDOW_MS, useUndoStore } from "@/store/undo.store";
import { haptics } from "@/utils/haptics";
import { Icon } from "./design";

/** Bottom bar "Đã xóa bài viết · Hoàn tác", then "Đã hoàn tác · Làm lại", with a shrinking line for the time left. */
export function UndoBar() {
  const waiting = useUndoStore(s => s.pending);
  const undone = useUndoStore(s => s.undone);
  const pending = waiting ?? undone;
  const redo = !waiting && !!undone;
  const { colors: c, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const left = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!pending) return;
    AccessibilityInfo.announceForAccessibility?.(redo ? "Đã hoàn tác. Chọn Làm lại nếu muốn." : `${pending.label}. Chọn Hoàn tác để khôi phục.`);
    left.setValue(Math.max(0, (pending.deadline - Date.now()) / UNDO_WINDOW_MS));
    const animation = Animated.timing(left, { toValue: 0, duration: Math.max(0, pending.deadline - Date.now()), easing: Easing.linear, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [pending?.id, redo, left]);
  // Leaving the app makes the action final, so it is not lost if the system closes the app.
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => { if (state !== "active") flushUndo(); });
    return () => sub.remove();
  }, []);
  if (!pending) return null;
  const act = () => { if (redo ? redoUndone() : undoPending()) haptics.select(); };
  const label = redo ? "Đã hoàn tác" : pending.label;
  const button = redo ? "Làm lại" : "Hoàn tác";
  return <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 84, alignItems: "center", zIndex: 999, elevation: 999 }}>
    <View accessibilityRole="alert" style={{ width: "100%", maxWidth: 420, borderRadius: 16, overflow: "hidden", backgroundColor: isDark ? c.surface : c.textPrimary,
      shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, minHeight: 50 }}>
        <Icon name={redo ? "refresh" : "trash"} size={16} color={isDark ? c.textMuted : c.surfaceMuted} />
        <Text numberOfLines={2} style={{ flex: 1, color: isDark ? c.textPrimary : c.surface, fontSize: 14, fontWeight: "600" }}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={button} hitSlop={8} onPress={act}
          style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: pressed ? "rgba(255,255,255,0.14)" : "transparent" })}>
          <Text style={{ color: c.primary, fontSize: 15, fontWeight: "800" }}>{button}</Text>
        </Pressable>
      </View>
      <Animated.View style={{ height: 3, backgroundColor: c.primary, width: left.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />
    </View>
  </View>;
}
