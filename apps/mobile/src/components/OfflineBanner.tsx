import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon } from "./design";
import { useOfflineCache } from "@/offline/storage";
import { Pressable } from "react-native";
import { router } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { useSyncQueue } from "@/offline/sync-queue";
import { useOutbox } from "@/features/chat/outbox";

/** "14:30" today, "14:30 10/12" on another day. */
export function savedLabel(at: number, now = Date.now()) {
  const d = new Date(at), n = new Date(now);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return d.toDateString() === n.toDateString() ? time : `${time} ${d.getDate()}/${d.getMonth() + 1}`;
}

/** Slides in when the connection drops, and briefly says "Đã kết nối lại" when it comes back. */
export function OfflineBanner({ online }: { online: boolean | null }) {
  const { colors: c } = useAppTheme();
  const savedAt = useOfflineCache(s => s.savedAt);
  const userId = useAuthStore(s => s.user?.userId);
  const pending = useSyncQueue(s => s.items.filter(i => i.userId === userId).length) + useOutbox(s => s.items.filter(i => i.userId === userId).length);
  const height = useRef(new Animated.Value(online === false ? 1 : 0)).current;
  const [back, setBack] = useState(false);
  const was = useRef(online);
  useEffect(() => {
    const prev = was.current; was.current = online;
    if (online === false) { setBack(false); Animated.timing(height, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); return; }
    if (prev === false && online === true) {
      setBack(true);
      const t = setTimeout(() => Animated.timing(height, { toValue: 0, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: false }).start(() => setBack(false)), 1400);
      return () => clearTimeout(t);
    }
  }, [online, height]);
  if (online !== false && !back) return null;
  const offline = online === false;
  return <SafeAreaView edges={["top"]} style={{ backgroundColor: offline ? c.textPrimary : c.success }}>
    <Animated.View style={{ height: height.interpolate({ inputRange: [0, 1], outputRange: [0, 34] }), overflow: "hidden", justifyContent: "center" }}>
      <Pressable accessibilityRole={pending ? "button" : undefined} disabled={!pending} onPress={() => router.push("/settings/sync")} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
        <Icon name={offline ? "warning" : "check"} size={13} color={c.surface} />
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ color: c.surface, fontSize: 13, fontWeight: "600" }}>{offline ? (pending ? `Mất mạng · ${pending} thao tác chờ đồng bộ ›` : savedAt ? `Mất mạng · đang xem dữ liệu lúc ${savedLabel(savedAt)}` : "Không có kết nối mạng")
          : pending ? `Đã kết nối lại · đang đồng bộ ${pending} thao tác` : "Đã kết nối lại"}</Text>
      </Pressable>
    </Animated.View>
  </SafeAreaView>;
}
