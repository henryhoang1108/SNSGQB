import { canDisplayCachedRead } from "@/api/cache-access";
import { useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { AppButton, AppTextInput, Avatar, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { Chip } from "@/components/Chip";
import { useProfileImage } from "./image";
import { BirthDateField } from "@/components/BirthDateField";
import { applyQueuedProfile, enqueue, useMySyncItems } from "@/offline/sync-queue";
import { useNetworkStore } from "@/store/network.store";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { useMyProfile, useUpdateMyProfile } from "./hooks";
import { editProfileSchema, genderLabels, genderSchema, profileFormUpdate, profileFormValues } from "./model";
import type { EditProfileValues, Profile } from "./model";


function EditForm({ profile }: { profile: Profile }) {
  const { colors: c, typography, spacing } = useAppTheme();
  const [values, setValues] = useState(() => profileFormValues(profile));
  const baseline = useRef(values);
  const [errors, setErrors] = useState<Partial<Record<keyof EditProfileValues, string>>>({});
  const [saved, setSaved] = useState(false);
  const update = useUpdateMyProfile();
  const image = useProfileImage();
  const [imageDone, setImageDone] = useState<string | null>(null);
  const changeImage = async (purpose: "AVATAR" | "COVER") => {
    if (image.isPending || update.isPending) return; setImageDone(null);
    try { const result = await image.mutateAsync(purpose); if (result) setImageDone(purpose === "AVATAR" ? "Đã cập nhật ảnh đại diện." : "Đã cập nhật ảnh bìa."); }
    catch { /* the mutation error is shown below */ }
  };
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
    // Offline: keep only this latest version and send it when the network is back.
    if (offline) {
      const change = profileFormUpdate(parsed.data);
      enqueue({ kind: "profile", update: change }); applyQueuedProfile(change);
      baseline.current = values; setSaved(true); return;
    }
    saving.current = true;
    try {
      const result = await update.mutateAsync(profileFormUpdate(parsed.data));
      baseline.current = profileFormValues(result);
      setValues(baseline.current);
      setSaved(true);
    } catch { /* mutation state renders the error */ }
    finally { saving.current = false; }
  }
  const busy = update.isPending || !!image.isPending;
  const offline = useNetworkStore(state => state.online) === false;
  const queued = useMySyncItems().some(item => item.kind === "profile" && !item.error);
  const cover = profile.cover_url && /^https:\/\//i.test(profile.cover_url) ? profile.cover_url : null;
  return <>
    {/* Pictures first, like the profile itself: tap the cover or the camera badge to change them. */}
    <View style={{ marginHorizontal: -18, marginTop: -18 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh bìa" disabled={busy} onPress={() => void changeImage("COVER")}
        style={{ height: 150, backgroundColor: c.hero, overflow: "hidden" }}>
        {cover ? <Image source={{ uri: cover }} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
          : <View style={{ position: "absolute", right: -50, top: -90, width: 240, height: 240, borderRadius: 120, backgroundColor: c.heroShape, opacity: 0.7 }} />}
        <View style={{ position: "absolute", right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.45)" }}>
          <Icon name="camera" size={14} color="#FFFFFF" /><Text style={{ color: "#FFFFFF", fontSize: 12.5, fontWeight: "600" }}>Đổi ảnh bìa</Text>
        </View>
      </Pressable>
      <View style={{ alignItems: "center", marginTop: -52 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" disabled={busy} onPress={() => void changeImage("AVATAR")}
          style={{ padding: 4, borderRadius: 60, backgroundColor: c.background }}>
          <Avatar uri={profile.avatar_url} frameUri={profile.frame_url} name={values.full_name || profile.full_name} size={100} />
          <View style={{ position: "absolute", right: 4, bottom: 4, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.primaryDark, borderWidth: 3, borderColor: c.background }}>
            <Icon name="camera" size={14} color={c.onPrimaryDark} />
          </View>
        </Pressable>
        <Text style={{ color: c.textPrimary, fontSize: 20, fontWeight: "800", marginTop: 8 }}>{values.full_name.trim() || "Tên của bạn"}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Chọn ảnh đại diện mới" disabled={busy} onPress={() => void changeImage("AVATAR")} hitSlop={8}>
          <Text style={{ color: c.primaryDark, fontSize: 14, fontWeight: "700" }}>Chỉnh sửa ảnh</Text>
        </Pressable>
      </View>
    </View>
    <Feedback tone="error" message={image.error ? errorMessage(image.error) : null} />
    <Feedback message={imageDone} />

    {/* Flat rows grouped by a small caption, like Instagram and Facebook: no boxes around each group. */}
    <Group title="Công khai" hint="Mọi người xem được trên trang cá nhân của bạn">
      <AppTextInput label="Họ và tên" value={values.full_name} editable={!busy} maxLength={100} error={errors.full_name} onChangeText={v => change("full_name", v)} />
      <View style={{ gap: 4 }}>
        <AppTextInput label="Giới thiệu" value={values.bio} editable={!busy} multiline maxLength={500} error={errors.bio} placeholder="Viết vài dòng về bạn"
          style={{ minHeight: 88 }} onChangeText={v => change("bio", v)} />
        <Text style={{ ...typography.caption, color: values.bio.length > 450 ? c.warning : c.textMuted, textAlign: "right" }}>{values.bio.length}/500</Text>
      </View>
    </Group>

    <Group title="Cá nhân">
      <BirthDateField value={values.date_of_birth} disabled={busy} error={errors.date_of_birth} onChange={v => change("date_of_birth", v)} />
      <View style={{ gap: 8 }}>
        <Text style={{ ...typography.caption, color: c.textPrimary, fontWeight: "600" }}>Giới tính</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {genderSchema.options.map(value => <Chip key={value} title={genderLabels[value]} selected={values.gender === value} icon={values.gender === value ? "check" : undefined}
            disabled={busy} onPress={() => change("gender", value)} />)}
        </View>
      </View>
    </Group>

    <Group title="Múi giờ" hint="Dùng để hiển thị giờ của bài viết, tin nhắn và thông báo">
      <AppTextInput label="Múi giờ" value={values.timezone} editable={!busy} placeholder="Asia/Ho_Chi_Minh"
        autoCapitalize="none" autoCorrect={false} error={errors.timezone} onChangeText={v => change("timezone", v)} />
      {values.timezone !== "Asia/Ho_Chi_Minh" && <View style={{ flexDirection: "row" }}><Chip title="Dùng giờ Việt Nam" icon="clock" disabled={busy} onPress={() => change("timezone", "Asia/Ho_Chi_Minh")} /></View>}
    </Group>

    <Feedback message={update.error ? errorMessage(update.error) : null} tone="error" />
    <Feedback message={saved ? (queued ? "Đã lưu trên máy · hồ sơ sẽ được cập nhật khi có mạng." : "Đã lưu hồ sơ của bạn.") : null} />
    {queued && !saved && <Feedback tone="info" message="Có thay đổi hồ sơ đang chờ đồng bộ khi có mạng." />}
    <AppButton icon="check" title={offline ? "Lưu · cập nhật khi có mạng" : "Lưu thay đổi"} loading={update.isPending} disabled={!dirty || !!image.isPending} onPress={() => void submit()} />
  </>;
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const { colors: c } = useAppTheme();
  return <View style={{ gap: 14, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.divider }}>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={{ color: c.textMuted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>{title}</Text>
      {!!hint && <Text style={{ color: c.textMuted, fontSize: 12.5 }}>{hint}</Text>}
    </View>
    {children}
  </View>;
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
