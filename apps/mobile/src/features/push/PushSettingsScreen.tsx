import { useState } from "react";
import { Text } from "react-native";
import { AppButton, AppCard, Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { syncDeviceFid } from "@/store/auth.store";
import { errorMessage } from "@/utils/errors";
import { nativePushAvailable, requestPushPermission } from "./native";
import { questionBankScope } from "@/features/questionbank/selection.store";
export default function PushSettingsScreen() {
  const { colors: c } = useAppTheme(); const [busy, setBusy] = useState(false); const [message, setMessage] = useState<string | null>(null);
  return <ScreenContainer><AppCard><Text style={{ color: c.textPrimary, fontSize: 23, fontWeight: "700" }}>Thông báo đẩy</Text>
    <Feedback tone="info" message={nativePushAvailable() ? "Đã có cấu hình Firebase native. Việc gửi từ backend tới thiết bị vẫn cần kiểm chứng." : "Push cần bản native có Firebase đúng project. Trong Expo Go, danh sách thông báo vẫn cập nhật qua REST."} />
    <AppButton icon="bell" title="Cho phép thông báo" disabled={!nativePushAvailable() || busy} loading={busy} onPress={() => {
      const owner = questionBankScope(); if (busy || !owner) return; setBusy(true);
      void requestPushPermission().then(async allowed => { if (owner !== questionBankScope()) return; if (!allowed) { setMessage("Bạn chưa cấp quyền thông báo. Có thể thay đổi trong cài đặt thiết bị."); return; } await syncDeviceFid(); if (owner === questionBankScope()) setMessage("Đã cấp quyền và đồng bộ FID. Chưa xác minh backend gửi push tới thiết bị này."); }).catch(e => { if (owner === questionBankScope()) setMessage(errorMessage(e)); }).finally(() => setBusy(false));
    }} /><Feedback tone="info" message={message} />
    <Text style={{ color: c.textMuted, lineHeight: 22 }}>FID khác FCM registration token. API hiện có chỉ nhận FID; app không tự tạo endpoint đăng ký token. Nhấn thông báo mở danh sách để tải dữ liệu đúng tài khoản.</Text>
  </AppCard></ScreenContainer>;
}
