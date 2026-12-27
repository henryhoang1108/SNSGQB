import { Redirect, router, Slot } from "expo-router";
import { Text, View } from "react-native";
import { useAuthStore } from "@/store/auth.store";
import { hasSession } from "@/features/auth/access-policy";
import { useAppTheme } from "@/theme/useAppTheme";
import { AppButton, Feedback, LoadingState, ScreenContainer } from "./ui";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { Icon } from "./design";

export function SessionRequired({ fullSafeArea = true, feature }: { fullSafeArea?: boolean; feature?: string }) {
  const { colors: c } = useAppTheme();
  const { hydrate, restoring, restoreError } = useAuthStore();
  return <ScreenContainer fullSafeArea={fullSafeArea}><View style={{ paddingTop: 36, gap: 28 }}>
    <View style={{ width: 104, height: 104, borderRadius: 36, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center", alignSelf: "center", transform: [{ rotate: "-8deg" }] }}><View style={{ transform: [{ rotate: "8deg" }] }}><Icon name="lock" size={42} color={c.primaryDark} /></View></View>
    <View style={{ gap: 12, alignItems: "center" }}>
      {!!feature && <Text style={{ color: c.primaryDark, fontWeight: "600", fontSize: 14 }}>{feature}</Text>}
      <Text accessibilityRole="header" style={{ fontSize: 29, lineHeight: 36, fontWeight: "700", letterSpacing: -0.7, color: c.textPrimary, textAlign: "center" }}>Cần đăng nhập</Text>
      <Text style={{ color: c.textMuted, lineHeight: 23, textAlign: "center", maxWidth: 300 }}>Mục này cần đăng nhập bằng tài khoản nhà trường. Nếu bạn đã đăng nhập trên máy này, hãy thử khôi phục để tiếp tục.</Text>
    </View>
    <Feedback tone="error" message={restoreError} />
    <View style={{ gap: 10 }}><AppButton icon="refresh" title="Khôi phục đăng nhập" loading={restoring} disabled={restoring} onPress={() => { void hydrate().catch(() => {}); }} />
      <AppButton icon="home" title="Về Trang chủ" variant="secondary" onPress={() => router.replace("/(tabs)")} />
      <AppButton icon="settings" title="Cài đặt" variant="ghost" onPress={() => router.push("/settings")} /></View>
  </View></ScreenContainer>;
}

export function ProtectedLayout({ children }: { children?: React.ReactNode }) {
  const hydrated = useAuthStore(s => s.hydrated);
  const signedIn = useAuthStore(s => hasSession(s));
  if (!hydrated) return <LoadingState message="Đang khôi phục đăng nhập…" />;
  if (!signedIn) return <Redirect href="/(auth)/login" />;
  return <>{children ?? <Slot />}</>;
}
export function LecturerOnly({ children }: { children: React.ReactNode }) {
  const { colors } = useAppTheme();
  const role = useAuthStore(s => s.user?.role);
  if (role !== "LECTURER") return <View style={{ padding: 24 }}><Text style={{ color: colors.textPrimary }}>Chức năng này dành cho giảng viên.</Text></View>;
  return <>{children}</>;
}
