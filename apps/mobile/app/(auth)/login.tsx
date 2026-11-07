import { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { loginSchema } from "@sqb/contracts";
import { ExitApp } from "@/components/ExitApp";

import { useAuthStore } from "@/store/auth.store";
import { colors } from "@/theme/colors";

export default function LoginScreen() {
  const login = useAuthStore((s) => s.login);
  const { hydrate, restoreError, restoring } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit() {
    setError(null);

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Thông tin không hợp lệ.");
      return;
    }

    setSubmitting(true);
    try {
      await login(result.data.email, result.data.password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Đăng nhập thất bại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>SQB</Text>
      <Text style={styles.subtitle}>Ngân hàng câu hỏi sinh viên</Text>
      {restoreError && <View><Text style={styles.error}>{restoreError}</Text>
        <TouchableOpacity accessibilityRole="button" disabled={restoring} onPress={() => void hydrate()}>
          <Text style={styles.subtitle}>{restoring ? "Đang kết nối…" : "Thử khôi phục phiên"}</Text>
        </TouchableOpacity></View>}

      <TextInput
        style={styles.input}
        placeholder="Email trường cấp"
        accessibilityLabel="Email trường cấp"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Mật khẩu"
        accessibilityLabel="Mật khẩu"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity
        style={[styles.button, submitting && styles.buttonDisabled]}
        onPress={onSubmit}
        accessibilityRole="button"
        disabled={submitting || restoring}>
        <Text style={styles.buttonText}>{submitting ? "Đang đăng nhập…" : "Đăng nhập"}</Text>
      </TouchableOpacity>
      <ExitApp />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: colors.background },
  title: { fontSize: 32, fontWeight: "700", color: colors.primary, textAlign: "center" },
  subtitle: { fontSize: 14, color: colors.textSecondary, textAlign: "center", marginBottom: 24 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    color: colors.textPrimary,
  },
  error: { color: colors.danger, marginBottom: 12 },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: colors.textOnPrimary, fontWeight: "600", fontSize: 16 },
});
