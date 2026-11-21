import { useRef, useState } from "react";
import { Text } from "react-native";
import { api, ApiError } from "@/api/client";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { finishOnboarding, useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";

export default function OnboardingForm() {
  const session = useAuthStore(s => s.onboarding);
  const { colors, typography } = useAppTheme();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: "error" | "info" }>();
  const locked = useRef(false);
  if (!session) return null;
  const email = session.state === "EMAIL_VERIFICATION_REQUIRED";
  const current = () => useAuthStore.getState().onboarding === session;

  async function submit(action: "request" | "confirm" | "password") {
    if (locked.current || !current()) return;
    locked.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const options = { onboarding: true };
      if (action === "request") {
        await api.post("/auth/email-verification/request", undefined, options);
        if (current()) setFeedback({ message: "Mã xác minh đã được gửi.", tone: "info" });
        return;
      }
      if (action === "confirm") {
        await api.post("/auth/email-verification/confirm", { verify_code: code.trim() }, options);
      } else {
        await api.post("/auth/change-password", { old_password: oldPassword, new_password: newPassword }, options);
      }
      if (current()) await finishOnboarding(email
        ? "Đã xác minh email. Hãy đăng nhập lại để tiếp tục."
        : "Đã đổi mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.");
    } catch (error) {
      if (!current()) return;
      let message = "Không thể hoàn tất yêu cầu. Kiểm tra kết nối rồi thử lại.";
      if (error instanceof ApiError) {
        if (error.status === 401) message = "Phiên thiết lập đã hết hạn. Hãy đăng nhập lại.";
        if (error.status === 409 && action === "request") message = "Email đã được xác minh hoặc chưa đến lúc gửi lại mã.";
        if (error.status === 400 && action === "confirm") message = "Mã xác minh không đúng hoặc đã hết hạn.";
        if (error.status === 400 && action === "password") message = "Kiểm tra mật khẩu hiện tại và mật khẩu mới.";
      }
      setFeedback({ message, tone: "error" });
    } finally {
      locked.current = false;
      if (current()) setBusy(false);
    }
  }

  return <AppCard>
    <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary }}>
      {email ? "Xác minh email" : "Đổi mật khẩu ban đầu"}
    </Text>
    {email ? <>
      <AppButton title="Gửi mã xác minh" variant="secondary" disabled={busy} onPress={() => void submit("request")} />
      <AppTextInput label="Mã xác minh" value={code} onChangeText={setCode} editable={!busy} autoComplete="one-time-code" autoCapitalize="none" />
      <AppButton title="Xác minh" disabled={busy || !code.trim()} onPress={() => void submit("confirm")} />
    </> : <>
      <AppTextInput label="Mật khẩu hiện tại" value={oldPassword} onChangeText={setOldPassword} editable={!busy} secureTextEntry autoComplete="current-password" autoCapitalize="none" />
      <AppTextInput label="Mật khẩu mới" value={newPassword} onChangeText={setNewPassword} editable={!busy} secureTextEntry autoComplete="new-password" autoCapitalize="none" />
      <AppButton title="Đổi mật khẩu" disabled={busy || !oldPassword || !newPassword} onPress={() => void submit("password")} />
    </>}
    <Feedback message={feedback?.message ?? null} tone={feedback?.tone} />
    <AppButton title="Quay lại đăng nhập" variant="ghost" disabled={busy} onPress={() => {
      if (!locked.current) void finishOnboarding("").catch(() => {});
    }} />
  </AppCard>;
}
