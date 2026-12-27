import type { ReactNode } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { useThemeStore } from "@/theme/theme.store";
import { useDataSaverStore } from "@/store/data-saver.store";
import { usePrefsStore } from "@/store/prefs.store";
import { useAuthStore } from "@/store/auth.store";
import { hasSession } from "@/features/auth/access-policy";
import { useSyncQueue } from "@/offline/sync-queue";

const themeLabel = { light: "Sáng", dark: "Tối", system: "Theo thiết bị" } as const;
const saverLabel = { off: "Tắt", cellular: "Khi dùng 4G/5G", always: "Luôn bật" } as const;

/** One place for every setting: the gear on Trang chủ and "Cài đặt" on Cá nhân both open it. */
export default function SettingsHubScreen() {
  const { colors: c, typography } = useAppTheme();
  const theme = useThemeStore(s => s.preference);
  const saver = useDataSaverStore(s => s.mode);
  const { shakeEnabled, setShakeEnabled, openTour } = usePrefsStore();
  const auth = useAuthStore();
  const signedIn = hasSession(auth);
  const userId = auth.user?.userId;
  const waiting = useSyncQueue(s => s.items.filter(i => i.userId === userId).length);
  return <ScreenContainer>
    <View style={{ gap: 6, paddingTop: 8 }}>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>Cài đặt</Text>
      <Text style={{ color: c.textMuted, fontSize: 14 }}>Mọi tùy chọn của app ở cùng một chỗ.</Text>
    </View>
    <Group title="Chung">
      <Row icon="moon" title="Giao diện" value={themeLabel[theme] ?? ""} href="/settings/appearance" />
      <Row icon="leaf" title="Tiết kiệm dữ liệu" value={saverLabel[saver] ?? ""} href="/settings/data-saver" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
        <RowIcon name="refresh" />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>Lắc máy</Text>
          <Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 17 }}>Lắc để hoàn tác thao tác xóa vừa làm, hoặc mở Trợ giúp</Text>
        </View>
        <Switch accessibilityLabel="Lắc máy để hoàn tác hoặc mở Trợ giúp" value={shakeEnabled} onValueChange={value => void setShakeEnabled(value)} />
      </View>
    </Group>
    {signedIn && <Group title="Tài khoản">
      <Row icon="bell" title="Thông báo" href="/settings/notifications" />
      <Row icon="lock" title="Quản lý thiết bị" href="/settings/devices" />
      <Row icon="refresh" title="Đang chờ đồng bộ" value={waiting ? `${waiting} thao tác` : "Không có"} href="/settings/sync" />
    </Group>}
    <Group title="Trợ giúp">
      <Row icon="info" title="Trợ giúp và câu hỏi thường gặp" href="/help" />
      {signedIn && <Row icon="sparkle" title="Xem lại hướng dẫn nhanh" onPress={openTour} />}
    </Group>
  </ScreenContainer>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const { colors: c, isDark } = useAppTheme();
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={{ color: c.textMuted, fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4, paddingHorizontal: 4 }}>{title}</Text>
    <View style={{ ...softSurface(c, isDark), borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider, overflow: "hidden" }}>{children}</View>
  </View>;
}
function RowIcon({ name }: { name: IconName }) {
  const { colors: c } = useAppTheme();
  return <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}><Icon name={name} size={17} color={c.primaryDark} /></View>;
}
function Row({ icon, title, value, href, onPress }: { icon: IconName; title: string; value?: string; href?: Href; onPress?: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title} onPress={onPress ?? (() => { if (href) router.push(href); })}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <RowIcon name={icon} />
    <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{title}</Text>
    {!!value && <Text style={{ color: c.textMuted, fontSize: 13 }}>{value}</Text>}
    <Icon name="chevron" size={14} color={c.textMuted} />
  </Pressable>;
}
