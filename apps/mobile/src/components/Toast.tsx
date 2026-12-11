import { userFacingErrorText } from "@/utils/errors";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { useAppTheme } from "@/theme/useAppTheme";
import { haptics } from "@/utils/haptics";
import { Icon, type IconName } from "./design";

export type ToastTone = "success" | "info" | "error";
type Toast = { id: number; message: string; tone: ToastTone; icon?: IconName };
const useToasts = create<{ current: Toast | null }>(() => ({ current: null }));
let seq = 0;

/** Short confirmation that disappears by itself, e.g. "Đã đăng bài viết". */
export function showToast(message: string, tone: ToastTone = "success", icon?: IconName) {
  if (tone === "error") message = userFacingErrorText(message);
  seq += 1;
  useToasts.setState({ current: { id: seq, message, tone, icon } });
  if (tone === "success") haptics.success(); else if (tone === "error") haptics.error();
  AccessibilityInfo.announceForAccessibility?.(message);
}

const DURATION = 2600;

export function ToastHost() {
  const toast = useToasts(s => s.current);
  const { colors: c, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!toast) return;
    progress.setValue(0);
    Animated.spring(progress, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 7 }).start();
    const timer = setTimeout(() => {
      Animated.timing(progress, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true })
        .start(({ finished }) => { if (finished && useToasts.getState().current?.id === toast.id) useToasts.setState({ current: null }); });
    }, DURATION);
    return () => clearTimeout(timer);
  }, [toast?.id, progress]);
  if (!toast) return null;
  const accent = toast.tone === "error" ? c.danger : toast.tone === "info" ? c.primaryDark : c.success;
  const icon: IconName = toast.icon ?? (toast.tone === "error" ? "warning" : toast.tone === "info" ? "info" : "check");
  return <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: insets.top + 8, alignItems: "center", zIndex: 1000, elevation: 1000 }}>
    <Animated.View style={{ opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
      <Pressable accessibilityRole="alert" accessibilityLabel={toast.message} onPress={() => useToasts.setState({ current: null })}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, maxWidth: 360, minHeight: 46, paddingLeft: 8, paddingRight: 16, borderRadius: 23,
          backgroundColor: isDark ? c.surface : c.textPrimary, shadowColor: "#000", shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: accent, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={15} color="#fff" /></View>
        <Text numberOfLines={2} style={{ flexShrink: 1, color: isDark ? c.textPrimary : c.surface, fontSize: 14, fontWeight: "600" }}>{toast.message}</Text>
      </Pressable>
    </Animated.View>
  </View>;
}
