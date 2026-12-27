import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { api, ApiError } from "@/api/client";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { finishOnboarding, useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";

const resendDelayMs = 30_000;

export default function OnboardingForm() {
  const session = useAuthStore(s => s.onboarding);
  const { colors, typography } = useAppTheme();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: "error" | "info" }>();
  const locked = useRef(false);
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setResendAt(0);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  if (!session) return null;
  const email = session.state === "EMAIL_VERIFICATION_REQUIRED";
  const current = () => useAuthStore.getState().onboarding === session;

  async function submit(action: "request" | "confirm" | "password") {
    if (locked.current || !current() || (action === "request" && Date.now() < resendAt)) return;
    locked.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const options = { onboarding: true };
      if (action === "request") {
        await api.post("/auth/email-verification/request", undefined, options);
        if (current()) {
          setResendAt(Date.now() + resendDelayMs); setSeconds(resendDelayMs / 1000);
          setFeedback({ message: "Đã gửi mã xác minh. Kiểm tra hộp thư đến và thư rác.", tone: "info" });
        }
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
        if (error.status === 401) message = "Thời gian thiết lập đã hết. Hãy đăng nhập lại.";
        if (error.status === 409 && action === "request") message = "Chưa gửi được mã mới. Nếu vừa nhận mã, hãy dùng mã đó. Nếu đã xác minh email, hãy quay lại đăng nhập.";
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
      <AppButton title={seconds ? `Gửi lại sau ${seconds} giây` : "Gửi mã xác minh"} variant="secondary" disabled={busy || seconds > 0} onPress={() => void submit("request")} />
      <AppTextInput label="Mã xác minh" value={code} onChangeText={setCode} editable={!busy} autoComplete="one-time-code" autoCapitalize="none" />
      <AppButton title="Xác minh" disabled={busy || !code.trim()} onPress={() => void submit("confirm")} />
    </> : <>
      <AppTextInput label="Mật khẩu hiện tại" value={oldPassword} onChangeText={setOldPassword} editable={!busy} secureTextEntry autoComplete="current-password" autoCapitalize="none"
        status={oldPassword ? "complete" : "neutral"} />
      <AppTextInput label="Mật khẩu mới" value={newPassword} onChangeText={setNewPassword} editable={!busy} secureTextEntry autoComplete="new-password" autoCapitalize="none"
        status={newPassword ? "complete" : oldPassword ? "incomplete" : "neutral"} />
      <AppButton title="Đổi mật khẩu" disabled={busy || !oldPassword || !newPassword} onPress={() => void submit("password")} />
    </>}
    <Feedback message={feedback?.message ?? null} tone={feedback?.tone} />
    <AppButton title="Quay lại đăng nhập" variant="ghost" disabled={busy} onPress={() => {
      if (!locked.current) void finishOnboarding("").catch(() => {});
    }} />
  </AppCard>;
}
