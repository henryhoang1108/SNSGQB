import { useEffect, useRef, useState, type ReactNode } from "react";
import { useIsFocused } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { AppButton, AppTextInput, Avatar, Feedback, ScreenContainer } from "@/components/ui";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { pickAndUploadGroupAvatar } from "@/features/social/media";
import { useAppTheme } from "@/theme/useAppTheme";
import { chatError } from "./service";

export function GroupInfoEditor({ owner, pending, creating = false, children, onSave, memberCount, minimumMembers = 0 }: {
  owner: string; pending: boolean;
  creating?: boolean; children?: ReactNode; memberCount?: number; minimumMembers?: number;
  onSave: (updates: { name?: string; avatarUrl?: string }, onSaved: () => void) => void;
}) {
  const { colors: c } = useAppTheme();
  const [name, setName] = useState<string>();
  const [avatarUrl, setAvatarUrl] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = useRef<AbortController | null>(null);
  const focused = useIsFocused();
  const active = useRef(focused);
  active.current = focused;
  useEffect(() => {
    active.current = focused;
    if (!focused) setUploading(false);
    return () => { active.current = false; upload.current?.abort(); };
  }, [owner, focused]);

  const current = () => active.current && owner === questionBankScope();
  async function choose() {
    if (!current() || upload.current || pending) return;
    const controller = new AbortController();
    upload.current = controller;
    setError(null);
    setUploading(true);
    try {
      const image = await pickAndUploadGroupAvatar(owner, controller.signal);
      if (image?.url && current() && !controller.signal.aborted) setAvatarUrl(image.url);
    } catch (error) {
      if (current() && !controller.signal.aborted) setError(chatError(error));
    } finally {
      if (upload.current === controller) upload.current = null;
      if (current()) setUploading(false);
    }
  }

  const disabled = pending || uploading || !focused;
  const avatarAction = avatarUrl ? "Đổi ảnh đại diện nhóm" : "Chọn ảnh đại diện nhóm";
  const save = () => {
    if (!current() || disabled || upload.current || (!creating && name === undefined && !avatarUrl)) return;
    onSave({ name, avatarUrl }, () => { if (current()) { setName(undefined); setAvatarUrl(undefined); } });
  };

  if (creating) {
    const missing = memberCount != null && memberCount < minimumMembers ? minimumMembers - memberCount : 0;
    const bar = <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 8, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.divider }}>
      {memberCount != null && <Text accessibilityLiveRegion="polite" style={{ color: missing ? c.textMuted : c.primaryDark, fontSize: 12, fontWeight: "600", textAlign: "center" }}>
        {missing ? `Chọn thêm ${missing} người nữa để tạo nhóm` : `Nhóm gồm bạn và ${memberCount} người`}</Text>}
      <AppButton title="Tạo nhóm" icon="people" disabled={disabled || missing > 0} loading={pending} onPress={save} />
    </View>;
    return <ScreenContainer backToTop={{ bottom: 96 }} overlay={bar}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={avatarAction} accessibilityState={{ disabled, busy: uploading }}
          disabled={disabled} onPress={() => void choose()} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
          <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {avatarUrl ? <Avatar uri={avatarUrl} size={84} name={name || "Ảnh đại diện nhóm"} />
              : <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center", borderWidth: 2, borderStyle: "dashed", borderColor: c.primary }}>
                <Icon name="people" color={c.primaryDark} size={32} />
              </View>}
            <View style={{ position: "absolute", right: -2, bottom: -1, width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: c.background,
              alignItems: "center", justifyContent: "center", backgroundColor: c.hero }}>
              {uploading ? <ActivityIndicator size="small" color={c.onHero} /> : <Icon name="camera" color={c.onHero} size={15} />}
            </View>
          </View>
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <AppTextInput label="Tên nhóm" placeholder="Đặt tên cho nhóm" maxLength={100} value={name ?? ""} editable={!disabled} onChangeText={setName} />
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{uploading ? "Đang tải ảnh…" : avatarUrl ? "Chạm ảnh để đổi" : "Ảnh và tên đều có thể đổi sau"}</Text>
        </View>
      </View>
      {avatarUrl && <View style={{ alignSelf: "flex-start", marginTop: -12 }}><AppButton compact title="Bỏ ảnh vừa chọn" variant="ghost" disabled={disabled} onPress={() => setAvatarUrl(undefined)} /></View>}
      <Feedback message={error} tone="error" />
      {children}
    </ScreenContainer>;
  }

  return <View style={{ gap: 18 }}>
    <View style={{ alignItems: "center", gap: 8, paddingTop: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={avatarAction} accessibilityState={{ disabled, busy: uploading }} disabled={disabled} onPress={() => void choose()}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {avatarUrl ? <Avatar uri={avatarUrl} size={96} name="Ảnh đại diện nhóm" />
            : <View style={{ width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name="people" color={c.primaryDark} size={36} /></View>}
          <View style={{ position: "absolute", right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: c.background, alignItems: "center", justifyContent: "center", backgroundColor: c.hero }}>
            {uploading ? <ActivityIndicator size="small" color={c.onHero} /> : <Icon name="camera" color={c.onHero} size={15} />}
          </View>
        </View>
      </Pressable>
      <Text style={{ color: c.textMuted, fontSize: 12.5 }}>{uploading ? "Đang tải ảnh…" : avatarUrl ? "Ảnh mới sẽ được dùng khi bạn lưu" : "Chạm vào ảnh để đổi ảnh nhóm"}</Text>
      {avatarUrl && <AppButton compact title="Bỏ ảnh vừa chọn" variant="ghost" disabled={disabled} onPress={() => setAvatarUrl(undefined)} />}
    </View>
    <Feedback message={error} tone="error" />
    <AppTextInput label="Tên nhóm mới" placeholder="Để trống nếu giữ tên cũ" maxLength={100} value={name ?? ""} editable={!disabled} onChangeText={setName} />
    {children}
    <AppButton title="Lưu thay đổi" disabled={disabled || (name === undefined && !avatarUrl)} loading={pending} onPress={save} />
  </View>;
}
