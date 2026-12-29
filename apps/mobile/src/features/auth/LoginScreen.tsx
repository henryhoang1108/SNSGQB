import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { loginSchema } from "@sqb/contracts";
import { AppButton, AppCard, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import OnboardingForm from "./OnboardingForm";
import { Brand, MotionView } from "@/components/design";

export default function LoginScreen() {
  const { colors: c, typography, spacing } = useAppTheme();
  const { login, hydrate, restoreError, restoring, signingIn, onboarding, loginNotice } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);
  const parsed = loginSchema.safeParse({ email, password });
  const ready = parsed.success;
  const emailValid = loginSchema.shape.email.safeParse(email).success;
  const readiness = ready ? { tone: "success", message: "Đã đủ thông tin. Bạn có thể đăng nhập." } as const
    : emailValid ? { tone: "warning", message: "Còn thiếu mật khẩu." } as const
    : !email.trim() ? { tone: "info", message: password ? "Còn thiếu email." : "Nhập email và mật khẩu để tiếp tục." } as const
    : { tone: "warning", message: email.includes("@") ? "Email chưa đúng định dạng. Kiểm tra phần trước và sau dấu @." : "Email còn thiếu dấu @ và tên miền." } as const;
  async function submit() {
    if (!parsed.success || submitLock.current || signingIn || restoring) return;
    setError(null);
    submitLock.current = true;
    try { await login(parsed.data.email, parsed.data.password); setPassword(""); }
    catch (e) { setError(errorMessage(e instanceof Error && e.name === "ZodError" ? new Error("Phản hồi đăng nhập không hợp lệ.") : e)); }
    finally { submitLock.current = false; }
  }
  const busy = signingIn || restoring;
  return <ScreenContainer fullSafeArea>
    <View style={{ paddingTop: 8, gap: 26 }}>
      <Brand />
    </View>
    {onboarding ? <OnboardingForm /> : <AppCard>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ ...typography.heading, fontSize: 25, letterSpacing: -0.6, color: c.textPrimary }}>Đăng nhập</Text>
      </View>
      <AppTextInput label="Email" placeholder="Email được cấp" value={email} editable={!busy}
        status={emailValid ? "complete" : email.trim() ? "incomplete" : "neutral"}
        keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"
        textContentType="username" onFocus={() => setTouched(true)} onChangeText={value => { setTouched(true); setEmail(value); setError(null); }} />
      <AppTextInput label="Mật khẩu" placeholder="Nhập mật khẩu" value={password} editable={!busy}
        status={password ? "complete" : emailValid ? "incomplete" : "neutral"}
        accessibilityHint={password ? "Đã nhập mật khẩu." : "Nhập mật khẩu của tài khoản đã được cấp."}
        secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} autoComplete="current-password"
        textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()}
        onFocus={() => setTouched(true)} onChangeText={value => { setTouched(true); setPassword(value); setError(null); }}
        trailing={<Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          disabled={busy} onPress={() => setShowPassword(v => !v)} style={{ padding: spacing.md, minHeight: 48, justifyContent: "center" }}>
          <Text style={{ color: c.primaryDark, fontWeight: "600" }}>{showPassword ? "Ẩn" : "Hiện"}</Text>
        </Pressable>} />
      <Feedback message={loginNotice || null} tone="info" />
      {!error && touched && <MotionView trigger={readiness.message}><Feedback {...readiness} /></MotionView>}
      <Feedback message={error} tone="error" />
      <AppButton icon="lock" title={signingIn ? "Đang đăng nhập…" : "Đăng nhập"} loading={signingIn} disabled={restoring || !ready} onPress={() => void submit()} />
      {restoreError && <><Feedback message={restoreError} tone="error" />
        <AppButton title="Thử khôi phục đăng nhập" loading={restoring} disabled={signingIn} variant="secondary" onPress={() => void hydrate()} /></>}
    </AppCard>}
    <Text style={{ ...typography.caption, color: c.textMuted, textAlign: "center", marginBottom: spacing.xl }}>
      Sử dụng tài khoản do nhà trường hoặc giảng viên cung cấp. Liên hệ người cấp tài khoản nếu bạn cần hỗ trợ truy cập.
    </Text>
  </ScreenContainer>;
}
