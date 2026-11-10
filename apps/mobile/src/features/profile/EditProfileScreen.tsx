import { useRef, useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { useMyProfile, useUpdateMyProfile } from "./hooks";
import { editProfileSchema, profileFormUpdate, profileFormValues } from "./model";
import type { EditProfileValues, Profile } from "./model";

function EditForm({ profile }: { profile: Profile }) {
  const { colors: c, typography, spacing } = useAppTheme();
  const [values, setValues] = useState(() => profileFormValues(profile));
  const [errors, setErrors] = useState<Partial<Record<keyof EditProfileValues, string>>>({});
  const [saved, setSaved] = useState(false);
  const update = useUpdateMyProfile();
  const saving = useRef(false);
  function change<K extends keyof EditProfileValues>(key: K, value: EditProfileValues[K]) {
    setValues(v => ({ ...v, [key]: value })); setErrors(e => ({ ...e, [key]: undefined })); setSaved(false); update.reset();
  }
  async function submit() {
    if (update.isPending || saving.current) return;
    setSaved(false);
    const parsed = editProfileSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(issue => [issue.path[0], issue.message])));
      return;
    }
    setErrors({});
    saving.current = true;
    try {
      const result = await update.mutateAsync(profileFormUpdate(parsed.data));
      setValues(profileFormValues(result)); setSaved(true);
    } catch { /* mutation state renders the error */ }
    finally { saving.current = false; }
  }
  return <>
    <Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>Một chút về bạn</Text>
    <Text style={{ ...typography.body, color: c.textMuted }}>Cập nhật thông tin để cộng đồng học tập hiểu bạn hơn.</Text>
    <AppCard>
      <AppTextInput label="Họ và tên" value={values.full_name} editable={!update.isPending} maxLength={100} error={errors.full_name} onChangeText={v => change("full_name", v)} />
      <AppTextInput label="Giới thiệu" value={values.bio} editable={!update.isPending} multiline maxLength={500} error={errors.bio}
        style={{ minHeight: 112 }} onChangeText={v => change("bio", v)} />
      <Text style={{ ...typography.caption, color: c.textMuted }}>{values.bio.length}/500 ký tự</Text>
      <AppTextInput label="Ngày sinh (YYYY-MM-DD)" value={values.date_of_birth} editable={!update.isPending} placeholder="YYYY-MM-DD"
        maxLength={10} autoCorrect={false} error={errors.date_of_birth} onChangeText={v => change("date_of_birth", v)} />
      <Text style={{ ...typography.caption, color: c.textMuted }}>Để trống ngày sinh sẽ giữ giá trị đã lưu. API chưa đặc tả cách xóa trường này.</Text>
      <Text style={{ ...typography.caption, color: c.textPrimary, fontWeight: "600" }}>Giới tính</Text>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {([ ["MALE", "Nam"], ["FEMALE", "Nữ"] ] as const).map(([value, label]) => <AppButton key={value} title={`${values.gender === value ? "✓ " : ""}${label}`}
          variant={values.gender === value ? "primary" : "secondary"} disabled={update.isPending} style={{ flex: 1 }} onPress={() => change("gender", value)} />)}
      </View>
      <AppTextInput label="Múi giờ" value={values.timezone} editable={!update.isPending} placeholder="Ví dụ: Asia/Ho_Chi_Minh"
        autoCapitalize="none" autoCorrect={false} error={errors.timezone} onChangeText={v => change("timezone", v)} />
    </AppCard>
    <Feedback message={update.error ? errorMessage(update.error) : null} tone="error" />
    <Feedback message={saved ? "Đã lưu hồ sơ của bạn." : null} />
    <AppButton icon="check" title="Lưu thay đổi" loading={update.isPending} onPress={() => void submit()} />
    <AppButton title={saved ? "Về hồ sơ" : "Quay lại"} disabled={update.isPending} variant="ghost" onPress={() => router.back()} />
  </>;
}

export default function EditProfileScreen() {
  const query = useMyProfile();
  return <ScreenContainer>
    {DEMO_MODE ? <Feedback tone="info" message="Chế độ demo không lưu hồ sơ. Đăng nhập API thật để chỉnh sửa." />
      : query.data ? <EditForm key={query.data.user_id} profile={query.data} />
      : query.isPending ? <LoadingState message="Đang lấy thông tin hiện tại…" />
      : <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
  </ScreenContainer>;
}
