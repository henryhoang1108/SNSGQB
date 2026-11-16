import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { MotionView } from "@/components/design";

export function SocialSheet({ title, children, onClose, compact = false, busy = false, closeRequested = false }: { title: string; children: ReactNode; onClose: () => void; compact?: boolean; busy?: boolean; closeRequested?: boolean }) {
  const { colors: c } = useAppTheme();
  const { height } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;
  const mounted = useRef(false); const reducing = useRef(true); const closing = useRef(false); const finished = useRef(false); const dismissingNative = useRef(false);
  const onClosed = useRef(onClose); onClosed.current = onClose;
  const [dismissing, setDismissing] = useState(false);
  const [visible, setVisible] = useState(true);
  const completeClose = () => {
    if (mounted.current && dismissingNative.current && !finished.current) { finished.current = true; onClosed.current(); }
  };
  const finishClose = () => {
    if (!mounted.current || dismissingNative.current) return;
    dismissingNative.current = true; setVisible(false);
    // iOS cannot present the photo picker from a controller still being dismissed.
    // Keep Modal mounted until its native onDismiss event, rather than guessing a delay.
    if (Platform.OS !== "ios") completeClose();
  };
  useEffect(() => {
    mounted.current = true;
    let preferenceChanged = false;
    const animateIn = (reduced: boolean) => {
      if (!mounted.current || closing.current) return;
      reducing.current = reduced;
      if (reduced) progress.setValue(1);
      else Animated.timing(progress, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (!preferenceChanged) animateIn(value); }).catch(() => { if (!preferenceChanged) animateIn(true); });
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", reduced => {
      preferenceChanged = true;
      reducing.current = reduced;
      if (reduced) { progress.stopAnimation(); progress.setValue(closing.current ? 0 : 1); if (closing.current) finishClose(); }
    });
    return () => { mounted.current = false; listener.remove(); progress.stopAnimation(); };
  }, [progress]);
  const close = () => {
    if (busy || closing.current) return;
    closing.current = true; setDismissing(true); Keyboard.dismiss(); progress.stopAnimation();
    if (reducing.current) { progress.setValue(0); finishClose(); return; }
    Animated.timing(progress, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true })
      .start(({ finished: completed }) => { if (completed) finishClose(); });
  };
  useEffect(() => { if (closeRequested) close(); }, [closeRequested, busy]);
  return <Modal transparent visible={visible} animationType="none" presentationStyle="overFullScreen" statusBarTranslucent onRequestClose={close} onDismiss={completeClose}>
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.overlay, opacity: progress }} />
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end" }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng thao tác" disabled={busy || dismissing} onPress={close} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
        <Animated.View pointerEvents={dismissing ? "none" : "auto"} style={{ maxHeight: "96%", ...(compact ? {} : { height: "88%" }), transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }}>
        <SafeAreaView edges={["bottom"]} accessibilityViewIsModal onAccessibilityEscape={close} style={{ backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden", ...(compact ? {} : { flex: 1 }) }}>
          <View style={{ alignItems: "center", paddingTop: 9 }}><View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: c.border }} /></View>
          <View style={{ paddingLeft: 20, paddingRight: 8, flexDirection: "row", alignItems: "center", minHeight: 58, borderBottomWidth: 1, borderBottomColor: c.divider }}><Text accessibilityRole="header" style={{ flex: 1, fontSize: 18, fontWeight: "700", color: c.textPrimary }}>{title}</Text><AppButton compact iconOnly icon="close" title="Đóng" variant="ghost" disabled={busy} onPress={close} /></View>
          <MotionView trigger={title} style={compact ? { padding: 12, gap: 5 } : { flex: 1 }}>{children}</MotionView>
        </SafeAreaView>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
