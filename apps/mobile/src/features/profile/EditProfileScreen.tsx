import { canDisplayCachedRead } from "@/api/cache-access";
import { useRef, useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { useMyProfile, useUpdateMyProfile } from "./hooks";
import { editProfileSchema, genderLabels, genderSchema, profileFormUpdate, profileFormValues } from "./model";
import type { EditProfileValues, Profile } from "./model";

function formatBirthDateInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

function EditForm({ profile }: { profile: Profile }) {
  const { colors: c, typography, spacing } = useAppTheme();
  const [values, setValues] = useState(() => profileFormValues(profile));
  const baseline = useRef(values);
  const [errors, setErrors] = useState<Partial<Record<keyof EditProfileValues, string>>>({});
  const [saved, setSaved] = useState(false);
  const update = useUpdateMyProfile();
  const saving = useRef(false);
  const dirty = (Object.keys(values) as (keyof EditProfileValues)[]).some(key => values[key] !== baseline.current[key]);
  useUnsavedChanges(dirty, update.isPending);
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
      baseline.current = profileFormValues(result);
      setValues(baseline.current);
      setSaved(true);
    } catch { /* mutation state renders the error */ }
    finally { saving.current = false; }
  }
  return <>
    <Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>Chỉnh sửa hồ sơ</Text>
    <AppCard>
      <AppTextInput label="Họ và tên" value={values.full_name} editable={!update.isPending} maxLength={100} error={errors.full_name} onChangeText={v => change("full_name", v)} />
      <AppTextInput label="Giới thiệu" value={values.bio} editable={!update.isPending} multiline maxLength={500} error={errors.bio}
        style={{ minHeight: 112 }} onChangeText={v => change("bio", v)} />
      <Text style={{ ...typography.caption, color: c.textMuted }}>{values.bio.length}/500 ký tự</Text>
      <AppTextInput label="Ngày sinh (ngày/tháng/năm)" value={values.date_of_birth} editable={!update.isPending} placeholder="Ví dụ: 25/08/2004"
        maxLength={10} keyboardType="number-pad" autoCorrect={false} error={errors.date_of_birth}
        onChangeText={v => change("date_of_birth", formatBirthDateInput(v))} />
      <Text style={{ ...typography.caption, color: c.textMuted }}>Để trống để giữ ngày sinh đã lưu.</Text>
      <Text style={{ ...typography.caption, color: c.textPrimary, fontWeight: "600" }}>Giới tính</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {genderSchema.options.map(value => <AppButton key={value} title={`${values.gender === value ? "✓ " : ""}${genderLabels[value]}`}
          variant={values.gender === value ? "primary" : "secondary"} disabled={update.isPending} onPress={() => change("gender", value)} />)}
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
    {query.error && query.data && canDisplayCachedRead(query.error) && <Feedback tone="error" message={errorMessage(query.error)} />}
    {query.data && canDisplayCachedRead(query.error) ? <EditForm key={query.data.user_id} profile={query.data} />
      : query.isPending ? <LoadingState message="Đang lấy thông tin hiện tại…" />
      : <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
  </ScreenContainer>;
}
