import { useEffect, useRef, useState, type ReactNode } from "react";
import { useIsFocused } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { AppButton, AppCard, AppTextInput, Avatar, Feedback } from "@/components/ui";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { pickAndUploadGroupAvatar } from "@/features/social/media";
import { useAppTheme } from "@/theme/useAppTheme";
import { chatError } from "./service";

export function GroupInfoEditor({ owner, pending, creating = false, children, onSave }: {
  owner: string; pending: boolean;
  creating?: boolean; children?: ReactNode;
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
  return <AppCard>
    {creating && <View style={{ alignItems: "center", gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={avatarAction} accessibilityState={{ disabled, busy: uploading }}
        disabled={disabled} onPress={() => void choose()}
        style={({ pressed }) => ({ alignItems: "center", gap: 8, opacity: pressed ? 0.75 : 1 })}>
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {avatarUrl ? <Avatar uri={avatarUrl} size={84} name={name || "Ảnh đại diện nhóm"} />
            : <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}>
              <Icon name="people" color={c.primaryDark} size={32} />
            </View>}
          <View style={{ position: "absolute", right: -2, bottom: -1, width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: c.surface,
            alignItems: "center", justifyContent: "center", backgroundColor: c.hero }}>
            {uploading ? <ActivityIndicator size="small" color={c.onHero} /> : <Icon name="camera" color={c.onHero} size={15} />}
          </View>
        </View>
        <Text style={{ color: c.primaryDark, fontWeight: "600", fontSize: 13 }}>{uploading ? "Đang tải ảnh…" : avatarAction}</Text>
      </Pressable>
      {avatarUrl && <AppButton compact title="Bỏ ảnh vừa chọn" variant="ghost" disabled={disabled} onPress={() => setAvatarUrl(undefined)} />}
    </View>}
    <Feedback message={error} tone="error" />
    <AppTextInput label={creating ? "Tên nhóm" : "Tên nhóm mới"} maxLength={100} value={name ?? ""} editable={!disabled} onChangeText={setName} />
    {!creating && <>
      {avatarUrl && <Avatar uri={avatarUrl} size={64} name="Ảnh đại diện nhóm" />}
      <AppButton title={uploading ? "Đang tải ảnh…" : "Chọn ảnh đại diện nhóm"} icon="image" variant="secondary"
        loading={uploading} disabled={disabled} onPress={() => void choose()} />
      {avatarUrl && <AppButton compact title="Bỏ ảnh vừa chọn" variant="ghost" disabled={disabled} onPress={() => setAvatarUrl(undefined)} />}
    </>}
    {children}
    <AppButton title={creating ? "Tạo nhóm" : "Lưu thông tin nhóm"} disabled={disabled || (!creating && name === undefined && !avatarUrl)} loading={pending} onPress={() => {
      if (!current() || disabled || upload.current || (!creating && name === undefined && !avatarUrl)) return;
      onSave({ name, avatarUrl }, () => { if (current()) { setName(undefined); setAvatarUrl(undefined); } });
    }} />
  </AppCard>;
}
