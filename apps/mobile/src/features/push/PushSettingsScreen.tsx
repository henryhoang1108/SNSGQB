import { useRef, useState } from "react";
import { Text } from "react-native";
import * as Clipboard from "expo-clipboard";
import { AppButton, AppCard, Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { enableDeviceFid, unregisterDeviceFid } from "@/store/auth.store";
import { errorMessage } from "@/utils/errors";
import { getNativePushToken, nativePushAvailable, requestPushPermission } from "./native";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useDiscoveryOwner } from "@/features/discovery/queries";
import PushPreferences from "./PushPreferences";
import { confirmAction } from "@/utils/confirm";

export default function PushSettingsScreen() {
  const { colors, typography } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: "info" | "error" }>();
  const lock = useRef(false);
  const available = nativePushAvailable();
  const scope = useDiscoveryOwner();
  const canCopyToken = available && (__DEV__ || process.env.EXPO_PUBLIC_PUSH_DEBUG === "true");

  async function update(enable: boolean) {
    const owner = questionBankScope();
    if (!available || !owner || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFeedback(undefined);
    const current = () => owner === questionBankScope();
    try {
      if (enable && !await requestPushPermission()) {
        if (current()) setFeedback({ message: "Bạn chưa cấp quyền thông báo. Có thể thay đổi trong cài đặt thiết bị.", tone: "info" });
        return;
      }
      if (!current()) return;
      const updated = await (enable ? enableDeviceFid() : unregisterDeviceFid());
      if (!current()) return;
      if (!updated) {
        setFeedback({ message: "Không lấy được mã cài đặt Firebase của thiết bị.", tone: "error" });
        return;
      }
      setFeedback({ message: enable ? "Đã đồng bộ thiết bị để nhận thông báo đẩy." : "Đã hủy liên kết thông báo đẩy trên thiết bị này.", tone: "info" });
    } catch (error) {
      if (current()) setFeedback({ message: errorMessage(error), tone: "error" });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function copyFcmToken() {
    if (!available || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const token = await getNativePushToken();
      if (!token) throw new Error("Chưa lấy được mã FCM của thiết bị.");
      await Clipboard.setStringAsync(token);
      setFeedback({ message: "Đã sao chép mã FCM. Dán vào Firebase Console → Messaging để gửi thử.", tone: "info" });
    } catch (error) {
      setFeedback({ message: errorMessage(error), tone: "error" });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <ScreenContainer>{scope && <PushPreferences key={scope} owner={scope} />}<AppCard>
    <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary }}>Thông báo trên thiết bị này</Text>
    {!available && <Feedback tone="info" message="Thông báo đẩy cần bản native có cấu hình Firebase." />}
    <AppButton icon="bell" title="Cho phép thông báo" disabled={!available || busy} onPress={() => void update(true)} />
    <AppButton title="Hủy liên kết thông báo đẩy" variant="secondary" disabled={!available || busy} onPress={() => confirmAction("Hủy liên kết thông báo đẩy?", "Thiết bị này sẽ không nhận thông báo đẩy nữa.", "Hủy liên kết", () => void update(false))} />
    {canCopyToken && <AppButton title="Sao chép mã FCM để thử" variant="secondary" disabled={busy} onPress={() => void copyFcmToken()} />}
    <Feedback tone={feedback?.tone} message={feedback?.message ?? null} />
  </AppCard></ScreenContainer>;
}
