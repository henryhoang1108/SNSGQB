import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { loginSchema } from "@sqb/contracts";
import { AppButton, AppCard, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { ExitApp } from "@/components/ExitApp";
import { Brand, Eyebrow, StudyArtwork } from "@/components/design";

export default function LoginScreen() {
  const { colors: c, typography, spacing, radius } = useAppTheme();
  const { login, hydrate, restoreError, restoring, signingIn } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);
  async function submit() {
    if (submitLock.current || signingIn || restoring) return;
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors({ email: parsed.error.flatten().fieldErrors.email?.[0], password: parsed.error.flatten().fieldErrors.password?.[0] });
      return;
    }
    setErrors({});
    submitLock.current = true;
    try {
      await login(parsed.data.email, parsed.data.password);
      router.replace("/(tabs)");
    }
    catch (e) { setError(errorMessage(e)); }
    finally { submitLock.current = false; }
  }
  const busy = signingIn || restoring;
  return <ScreenContainer fullSafeArea>
    <View style={{ paddingTop: 8, gap: 26 }}>
      <Brand />
      <View style={{ borderRadius: 26, backgroundColor: c.hero, padding: 23, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, gap: 12 }}><Text style={{ color: c.heroMuted, fontSize: 9, letterSpacing: 1.8, fontWeight: "700" }}>YOUR STUDY CIRCLE</Text>
          <Text style={{ color: c.onHero, fontSize: 27, lineHeight: 34, letterSpacing: -0.8, fontWeight: "600" }}>Học cùng nhau.{"\n"}Tiến xa hơn.</Text>
        </View><StudyArtwork compact />
      </View>
    </View>
    <AppCard>
      <View style={{ gap: 8 }}><Eyebrow>CHÀO MỪNG BẠN TRỞ LẠI</Eyebrow>
        <Text accessibilityRole="header" style={{ ...typography.heading, fontSize: 25, letterSpacing: -0.6, color: c.textPrimary }}>Tiếp tục hành trình của bạn</Text>
      </View>
      <AppTextInput label="Email" placeholder="Email được cấp" value={email} editable={!busy}
        keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"
        textContentType="username" error={errors.email} onChangeText={value => { setEmail(value); setErrors(e => ({ ...e, email: undefined })); }} />
      <AppTextInput label="Mật khẩu" placeholder="Nhập mật khẩu" value={password} editable={!busy}
        secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} autoComplete="current-password"
        textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} error={errors.password}
        onChangeText={value => { setPassword(value); setErrors(e => ({ ...e, password: undefined })); }}
        trailing={<Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          disabled={busy} onPress={() => setShowPassword(v => !v)} style={{ padding: spacing.md, minHeight: 48, justifyContent: "center" }}>
          <Text style={{ color: c.primaryDark, fontWeight: "600" }}>{showPassword ? "Ẩn" : "Hiện"}</Text>
        </Pressable>} />
      <Feedback message={error} tone="error" />
      <AppButton title={signingIn ? "Đang đăng nhập…" : "Đăng nhập"} loading={signingIn} disabled={restoring} onPress={() => void submit()} />
      {restoreError && <><Feedback message={restoreError} tone="error" />
        <AppButton title="Thử khôi phục phiên" loading={restoring} disabled={signingIn} variant="secondary" onPress={() => void hydrate()} /></>}
    </AppCard>
    <Text style={{ ...typography.caption, color: c.textMuted, textAlign: "center", marginBottom: spacing.xl }}>
      Sử dụng tài khoản do nhà trường hoặc giảng viên cung cấp. Liên hệ người cấp tài khoản nếu bạn cần hỗ trợ truy cập.
    </Text>
    <ExitApp />
  </ScreenContainer>;
}
