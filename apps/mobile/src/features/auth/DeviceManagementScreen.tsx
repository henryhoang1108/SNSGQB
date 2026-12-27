import { canDisplayCachedRead } from "@/api/cache-access";
import { useRef, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { AppButton, AppCard, ConfirmationDialog, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { errorMessage } from "@/utils/errors";
import { changeDevice, getDevices, type AccountDevice } from "./device-management";

export default function DeviceManagementScreen() {
  const { colors, typography } = useAppTheme();
  const userId = useAuthStore(s => s.user?.userId);
  const hydrated = useAuthStore(s => s.hydrated);
  const version = getAuthSessionVersion();
  const query = useQuery({
    queryKey: ["devices", version, userId],
    queryFn: ({ signal }) => getDevices(signal),
    enabled: userId != null,
    retry: false,
  });
  const devices = canDisplayCachedRead(query.error) ? query.data : undefined;
  const [pending, setPending] = useState<{ device: AccountDevice; action: "delete" | "logout" }>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: "success" | "error" }>();
  const lock = useRef(false);

  if (!hydrated) return <LoadingState />;
  if (!userId) return <Redirect href="/(auth)/login" />;

  async function confirm() {
    if (!pending || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFeedback(undefined);
    const current = () => version === getAuthSessionVersion();
    try {
      await changeDevice(pending.device, pending.action);
      if (!current()) return;
      const refreshed = await query.refetch();
      if (!current()) return;
      setFeedback(refreshed.isError
        ? { message: "Đã thực hiện thao tác. Chưa tải lại được danh sách thiết bị.", tone: "error" }
        : { message: pending.action === "delete" ? "Đã xóa thiết bị." : "Đã đăng xuất khỏi thiết bị.", tone: "success" });
    } catch (error) {
      if (!current()) return;
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 403 || status === 404) void query.refetch();
      setFeedback({ tone: "error", message: status === 403 ? "Bạn không có quyền thực hiện thao tác trên thiết bị này."
        : status === 404 ? "Thiết bị không còn trong danh sách." : errorMessage(error) });
    } finally {
      lock.current = false;
      if (current()) { setBusy(false); setPending(undefined); }
    }
  }

  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }} />}>
    <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary }}>Quản lý thiết bị</Text>
    <Feedback message={feedback?.message ?? null} tone={feedback?.tone} />
    {query.isPending && <LoadingState />}
    {query.isError && <ErrorState message={errorMessage(query.error)} onRetry={() => { void query.refetch(); }} />}
    {devices?.length === 0 && <EmptyState title="Chưa có thiết bị" />}
    {devices?.map(device => {
      const lastActive = formatDateTime(device.last_active_at);
      return <AppCard key={device.device_id}>
      <Text style={{ ...typography.heading, color: colors.textPrimary }}>{device.device_name || device.platform}</Text>
      <Text style={{ color: colors.textMuted }}>{[device.platform, device.os_version, device.app_version].filter(Boolean).join(" · ")}</Text>
      <Text style={{ color: colors.textMuted }}>{device.is_current_device ? "Thiết bị hiện tại" : device.is_active ? "Đang hoạt động" : "Đã ngừng hoạt động"}</Text>
      {lastActive && <Text style={{ color: colors.textMuted }}>Hoạt động lần cuối lúc {lastActive}</Text>}
      {!device.is_current_device && <View style={{ gap: 8 }}>
        {device.is_active && <AppButton title="Đăng xuất thiết bị" variant="secondary" disabled={busy} onPress={() => setPending({ device, action: "logout" })} />}
        <AppButton title="Xóa thiết bị" variant="danger" disabled={busy} onPress={() => setPending({ device, action: "delete" })} />
      </View>}
    </AppCard>; })}
    <ConfirmationDialog visible={pending != null} loading={busy}
      title={pending?.action === "delete" ? "Xóa thiết bị?" : "Đăng xuất khỏi thiết bị này?"}
      message={pending?.action === "delete" ? "Bản ghi thiết bị sẽ bị xóa vĩnh viễn." : "Thiết bị này sẽ cần đăng nhập lại."}
      confirmLabel={pending?.action === "delete" ? "Xóa thiết bị" : "Đăng xuất thiết bị"}
      onCancel={() => { if (!lock.current) setPending(undefined); }} onConfirm={() => void confirm()} />
  </ScreenContainer>;
}
