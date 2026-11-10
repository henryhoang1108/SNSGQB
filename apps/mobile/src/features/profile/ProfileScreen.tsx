import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, AppCard, Avatar, ConfirmationDialog, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { ExitApp } from "@/components/ExitApp";
import { useMyProfile } from "./hooks";
import { useProfileImage } from "./image";
import { Brand, Eyebrow, Icon, StudyArtwork } from "@/components/design";
import { softSurface } from "@/theme/surfaces";

export default function ProfileScreen() {
  const { colors: c, typography, spacing, radius, isDark } = useAppTheme();
  const user = useAuthStore(s => s.user);
  const logout = useAuthStore(s => s.logout);
  const query = useMyProfile();
  const image = useProfileImage();
  const [confirm, setConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [coverFailed, setCoverFailed] = useState<string | null>(null);
  const p = query.data;
  const cover = p?.cover_url ?? user?.coverUrl;
  const name = p?.full_name ?? user?.fullName;
  async function changeImage(purpose: "AVATAR" | "COVER") {
    if (image.isPending || DEMO_MODE) return;
    setFeedback(null);
    try { const result = await image.mutateAsync(purpose); if (result) setFeedback(purpose === "AVATAR" ? "Đã cập nhật ảnh đại diện." : "Đã cập nhật ảnh bìa."); }
    catch { /* mutation error is displayed below */ }
  }
  async function signOut() {
    if (loggingOut) return;
    setLoggingOut(true); setLogoutError(null);
    try { await logout(); if (router.canDismiss()) router.dismissAll(); router.replace("/(auth)/login"); }
    catch (e) { setLogoutError(errorMessage(e)); }
    finally { setLoggingOut(false); setConfirm(false); }
  }
  const fields = [
    ["Email", p?.email], ["Vai trò", p?.role === "LECTURER" ? "Giảng viên" : p?.role === "STUDENT" ? "Sinh viên" : undefined],
    ["Mã sinh viên / giảng viên", p?.student_lecturer_code], ["Khoa / trường", p?.school_faculty],
    ["Chuyên ngành", p?.major], ["Lớp", p?.class_name],
    ["Ngày sinh", p?.date_of_birth], ["Giới tính", p?.gender === "MALE" ? "Nam" : p?.gender === "FEMALE" ? "Nữ" : undefined],
    ["Múi giờ", p?.timezone],
  ].filter(([, value]) => value != null && value !== "");
  return <ScreenContainer fullSafeArea>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Brand small /><Pressable accessibilityRole="button" accessibilityLabel="Mở cài đặt giao diện" onPress={() => router.push("/settings")}
        style={{ width: 42, height: 42, backgroundColor: c.surface, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.divider }}><Icon name="settings" size={20} /></Pressable>
    </View>
    <View style={{ gap: 8 }}><Text accessibilityRole="header" style={{ ...typography.heading, fontSize: 26, color: c.textPrimary }}>Hồ sơ cá nhân</Text></View>
    <View style={{ ...softSurface(c, isDark), borderRadius: radius.lg, backgroundColor: c.surface, overflow: "hidden" }}>
      <View style={{ height: 150, backgroundColor: c.hero, justifyContent: "center", overflow: "hidden" }}>
        <View pointerEvents="none" accessible={false} style={{ position: "absolute", left: -32, top: -84, width: 240, height: 150, borderRadius: 95, backgroundColor: c.primary, opacity: 0.65, transform: [{ rotate: "20deg" }] }} />
        <View pointerEvents="none" accessible={false} style={{ position: "absolute", right: -60, bottom: -100, width: 260, height: 210, borderRadius: 120, backgroundColor: c.heroShape, transform: [{ rotate: "-20deg" }] }} />
        {cover && coverFailed !== cover ? <Image source={{ uri: cover }} accessibilityLabel="Ảnh bìa" onError={() => setCoverFailed(cover)}
          style={{ width: "100%", height: "100%" }} /> : <View style={{ flexDirection: "row", paddingHorizontal: 25, gap: 12, alignItems: "center", paddingBottom: 10 }}>
          <View style={{ flex: 1 }} /><StudyArtwork compact />
        </View>}
      </View>
      <View style={{ padding: 18, paddingTop: 0, gap: 13 }}>
        <View style={{ marginTop: -39, alignSelf: "flex-start" }}><Avatar uri={p?.avatar_url ?? user?.avatarUrl} name={name} size={94} /></View>
        <View style={{ gap: 9 }}><Text accessibilityRole="header" style={{ ...typography.heading, fontSize: 25, letterSpacing: -0.7, color: c.textPrimary }}>{name || "Hồ sơ cá nhân"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: c.primarySoft, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Icon name="leaf" size={12} color={c.primaryDark} /><Text style={{ fontSize: 10, fontWeight: "600", color: c.primaryDark }}>{DEMO_MODE ? "Đang khám phá SQB" : p?.role === "LECTURER" ? "Giảng viên" : "Thành viên SQB"}</Text>
          </View>
        </View>
        {p?.bio ? <Text style={{ ...typography.body, color: c.textMuted }}>{p.bio}</Text> : null}
        <AppButton icon="edit" title={DEMO_MODE ? "Cá nhân hóa giao diện" : "Chỉnh sửa hồ sơ"} disabled={!DEMO_MODE && (!p || image.isPending)} onPress={() => router.push(DEMO_MODE ? "/settings" : "/profile/edit")} />
        {!DEMO_MODE && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <AppButton compact icon="camera" title="Đổi avatar" variant="secondary" style={{ flexGrow: 1 }} disabled={DEMO_MODE || !p || image.isPending} loading={image.isPending && image.variables === "AVATAR"} onPress={() => void changeImage("AVATAR")} />
          <AppButton compact icon="camera" title="Đổi ảnh bìa" variant="secondary" style={{ flexGrow: 1 }} disabled={DEMO_MODE || !p || image.isPending} loading={image.isPending && image.variables === "COVER"} onPress={() => void changeImage("COVER")} />
        </View>}
      </View>
    </View>
    {DEMO_MODE && <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 4 }}><Icon name="sparkle" size={17} color={c.primaryDark} /><Text style={{ flex: 1, fontSize: 12, lineHeight: 19, color: c.textMuted }}>Chế độ xem thử · Hồ sơ mẫu. Bạn có thể khám phá giao diện mà chưa cần tài khoản.</Text></View>}
    {query.isPending && !DEMO_MODE && <LoadingState message="Đang tải hồ sơ…" />}
    {query.error && <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
    {image.error && <Feedback message={errorMessage(image.error)} tone="error" />}
    <Feedback message={feedback} />
    {p && <AppCard>
      <Eyebrow>THÔNG TIN CÁ NHÂN</Eyebrow>
      {fields.map(([label, value]) => <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.divider }}>
        <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}><Icon name={label === "Vai trò" ? "medal" : "person"} size={19} color={c.primaryDark} /></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ ...typography.caption, color: c.textMuted }}>{label}</Text>
        <Text selectable style={{ ...typography.body, color: c.textPrimary }}>{value}</Text></View>
      </View>)}
      {p.verified != null && <Text style={{ ...typography.caption, color: c.textMuted }}>{p.verified ? "Tài khoản đã xác minh" : "Tài khoản chưa xác minh"}</Text>}
    </AppCard>}
    <AppCard>
      <Pressable accessibilityRole="button" onPress={() => router.push("/settings")} style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 13 }}>
        <View style={{ padding: 11, backgroundColor: c.primarySoft, borderRadius: 14 }}><Icon name="settings" color={c.primaryDark} size={21} /></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ ...typography.subheading, fontSize: 15, color: c.textPrimary }}>Giao diện của bạn</Text>
        <Text style={{ ...typography.caption, fontSize: 11, color: c.textMuted }}>Sáng, tối hoặc theo thiết bị</Text></View><Icon name="chevron" size={17} color={c.textMuted} />
      </Pressable>
      {!DEMO_MODE && <AppButton title="Đăng xuất" variant="secondary" disabled={image.isPending} onPress={() => setConfirm(true)} />}
      {!DEMO_MODE && <AppButton icon="bell" title="Cài đặt thông báo đẩy" variant="ghost" onPress={() => router.push("/settings/notifications")} />}
    </AppCard>
    <ExitApp />
    <Feedback message={logoutError} tone="error" />
    <ConfirmationDialog visible={confirm} title="Đăng xuất?" message="Phiên trên thiết bị sẽ được xóa. Bạn cần đăng nhập lại để sử dụng dữ liệu từ backend."
      confirmLabel="Đăng xuất" loading={loggingOut} onCancel={() => { if (!loggingOut) setConfirm(false); }} onConfirm={() => void signOut()} />
  </ScreenContainer>;
}
