import { canDisplayCachedRead } from "@/api/cache-access";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, Avatar, ConfirmationDialog, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Brand, Icon, type IconName } from "@/components/design";
import { ExitApp } from "@/components/ExitApp";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { PostList } from "@/features/social/PostCollectionsScreen";
import { SocialSheet } from "@/features/social/SocialSheet";
import { useSocialOwner } from "@/features/social/queries";
import { useMyRelationshipStats } from "@/features/relationships/queries";
import { listLabels } from "@/features/relationships/model";
import { useMyProfile } from "./hooks";
import { useProfileImage } from "./image";
import { ProfileDetails } from "./ProfileDetails";

export default function ProfileScreen() {
  const owner = useSocialOwner();
  return <PersonalProfile key={owner ?? "no-session"} owner={owner} />;
}
function PersonalProfile({ owner }: { owner: string | null }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused();
  const user = useAuthStore(state => state.user); const logout = useAuthStore(state => state.logout);
  const query = useMyProfile(); const image = useProfileImage();
  const p = canDisplayCachedRead(query.error) && query.data?.user_id === user?.userId ? query.data : undefined;
  const needsStats = !!p && (p.friends_count == null || p.followers_count == null || p.following_count == null);
  const statsQuery = useMyRelationshipStats(needsStats);
  const [panel, setPanel] = useState<"menu" | "details" | null>(null);
  const [closingMenu, setClosingMenu] = useState(false);
  const [confirm, setConfirm] = useState(false); const [loggingOut, setLoggingOut] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null); const [logoutError, setLogoutError] = useState<string | null>(null);
  const [coverFailed, setCoverFailed] = useState<string | null>(null);
  const mounted = useRef(true); const active = useRef(focused); active.current = focused;
  const imageBusy = useRef(false); const logoutBusy = useRef(false);
  const queuedImage = useRef<"AVATAR" | "COVER" | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (!focused) { setPanel(null); setConfirm(false); setClosingMenu(false); queuedImage.current = null; imageBusy.current = false; } }, [focused]);
  const current = () => mounted.current && active.current && !!owner && owner === questionBankScope();
  const statsData = needsStats && canDisplayCachedRead(statsQuery.error) ? statsQuery.data : undefined;
  const stats = [
    { kind: "friends", count: p?.friends_count ?? statsData?.friends_count },
    { kind: "followers", count: p?.followers_count ?? statsData?.followers_count },
    { kind: "following", count: p?.following_count ?? statsData?.following_count },
  ] as const;
  const coverUrl = p?.cover_url ?? user?.coverUrl;
  const cover = coverUrl && /^https:\/\//i.test(coverUrl) && coverUrl !== coverFailed ? coverUrl : null;
  const name = p?.full_name ?? user?.fullName;
  const role = p?.role ?? user?.role;
  const roleName = role === "LECTURER" ? "Giảng viên" : role === "STUDENT" ? "Sinh viên" : null;
  const busy = image.isPending || loggingOut;
  const ready = !!p && !!owner;
  const showMenu = () => { if (current() && !imageBusy.current && !logoutBusy.current) setPanel("menu"); };
  function navigate(path: "/settings" | "/settings/notifications" | "/settings/devices" | "/profile/edit" | "/social/relationships") {
    if (!current() || imageBusy.current || logoutBusy.current) return;
    setPanel(null); router.push(path);
  }
  function changeImage(purpose: "AVATAR" | "COVER") {
    if (!current() || !p || imageBusy.current || image.isPending || logoutBusy.current) return;
    imageBusy.current = true; queuedImage.current = purpose; setClosingMenu(true); setFeedback(null);
  }
  async function closePanel() {
    const purpose = queuedImage.current; queuedImage.current = null;
    setPanel(null); setClosingMenu(false);
    if (!purpose) return;
    if (!current() || !p || logoutBusy.current) { imageBusy.current = false; return; }
    try { const result = await image.mutateAsync(purpose); if (result && current()) { if (purpose === "COVER") setCoverFailed(null); setFeedback(purpose === "AVATAR" ? "Đã cập nhật ảnh đại diện." : "Đã cập nhật ảnh bìa."); } }
    catch { /* existing mutation supplies the actionable error */ }
    finally { imageBusy.current = false; }
  }
  function requestLogout() {
    if (!current() || imageBusy.current || image.isPending || logoutBusy.current) return;
    setPanel(null); setConfirm(true); setLogoutError(null);
  }
  async function signOut() {
    if (!current() || logoutBusy.current || imageBusy.current || image.isPending) return;
    logoutBusy.current = true; setLoggingOut(true); setLogoutError(null);
    try {
      await logout();
      // A late logout must not navigate a newly signed-in account back to Login.
      if (questionBankScope() == null) { if (router.canDismiss()) router.dismissAll(); router.replace("/(auth)/login"); }
    } catch (error) { if (current()) setLogoutError(errorMessage(error)); }
    finally { logoutBusy.current = false; if (mounted.current) { setLoggingOut(false); setConfirm(false); } }
  }
  const profileHeader = <View style={{ gap: 14 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Brand small /><AppButton compact iconOnly icon="more" title="Tùy chọn hồ sơ cá nhân" variant="ghost" disabled={busy} onPress={showMenu} /></View>
    <View style={{ backgroundColor: c.surface, borderRadius: 18, overflow: "hidden", borderWidth: 0.5, borderColor: c.border }}>
      <View style={{ height: 112, backgroundColor: c.primarySoft, overflow: "hidden" }}>
        {cover ? <Image accessibilityLabel="Ảnh bìa" source={{ uri: cover }} resizeMode="cover" onError={() => setCoverFailed(cover)} style={{ width: "100%", height: "100%" }} />
          : <View accessible={false} pointerEvents="none" style={{ flex: 1 }}><View style={{ position: "absolute", right: -45, top: -105, width: 280, height: 250, borderRadius: 120, backgroundColor: c.primary, opacity: 0.38, transform: [{ rotate: "-18deg" }] }} /><View style={{ position: "absolute", left: -35, bottom: -100, width: 240, height: 150, borderRadius: 85, backgroundColor: c.surface, opacity: 0.5, transform: [{ rotate: "18deg" }] }} /></View>}
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 11 }}>
        <View style={{ marginTop: -32, alignSelf: "flex-start" }}><Avatar uri={p?.avatar_url ?? user?.avatarUrl} name={name} size={76} /></View>
        <View style={{ gap: 7 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Text accessibilityRole="header" style={{ flexShrink: 1, color: c.textPrimary, fontSize: 22, lineHeight: 29, fontWeight: "700", letterSpacing: -0.4 }}>{name || "Hồ sơ cá nhân"}</Text>
          {p?.verified === true && <View accessible accessibilityLabel="Tài khoản đã xác minh"><Icon name="check" size={16} color={c.primaryDark} /></View>}
        </View>
          {roleName && <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: c.primarySoft }}><Icon name="school" size={12} color={c.primaryDark} /><Text style={{ color: c.primaryDark, fontSize: 11, fontWeight: "600" }}>{roleName}</Text></View>}
          {(p?.student_lecturer_code || p?.class_name || p?.school_faculty) && <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            {p.student_lecturer_code && <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="identity" size={14} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 12 }}>{p.student_lecturer_code}</Text></View>}
            {(p.class_name || p.school_faculty) && <View style={{ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 }}><Icon name="school" size={14} color={c.textMuted} /><Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12, flexShrink: 1 }}>{p.class_name || p.school_faculty}</Text></View>}
          </View>}
        </View>
        {stats.some(({ count }) => count != null) && <View style={{ flexDirection: "row", gap: 8 }}>
          {stats.map(({ kind, count }) => count == null ? null : <Pressable key={kind} accessibilityRole="button"
            accessibilityLabel={listLabels[kind] + " " + count} disabled={busy}
            onPress={() => { if (current() && !imageBusy.current && !logoutBusy.current) router.push({ pathname: "/social/relationships", params: { kind } }); }}
            style={({ pressed }) => ({ flex: 1, minHeight: 48, paddingVertical: 8, alignItems: "center", justifyContent: "center", gap: 3, opacity: pressed ? 0.65 : 1 })}>
            <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: "700" }}>{count}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12, textAlign: "center" }}>{listLabels[kind]}</Text>
          </Pressable>)}
        </View>}
      </View>
    </View>
    {needsStats && statsQuery.error && <ErrorState message="Chưa tải được số liệu quan hệ." onRetry={() => { void statsQuery.refetch(); }} />}
    {query.isPending && <LoadingState message="Đang tải hồ sơ…" />}
    {query.error && <ErrorState message="Chưa tải được hồ sơ. Vui lòng thử lại." onRetry={() => void query.refetch()} />}
    {image.isPending && <Feedback tone="info" message="Đang cập nhật ảnh…" />}
    {image.error && <Feedback message={errorMessage(image.error, "Không cập nhật được ảnh. Vui lòng thử lại.")} tone="error" />}
    <Feedback message={feedback} /><Feedback message={logoutError} tone="error" />
  </View>;
  const overlays = <>
    {focused && panel && <SocialSheet key={panel} title={panel === "menu" ? "Tùy chọn hồ sơ" : "Thông tin cá nhân"} compact={panel === "menu"} busy={busy} closeRequested={closingMenu} onClose={() => void closePanel()}>
      {panel === "details" ? p ? <ProfileDetails profile={p} /> : <LoadingState /> : <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
        <ProfileOption icon="edit" title="Chỉnh sửa hồ sơ" disabled={!p || busy} onPress={() => { if (p && !busy) navigate("/profile/edit"); }} />
        <ProfileOption icon="person" title="Thông tin cá nhân" disabled={!p || busy || closingMenu} onPress={() => { if (current() && p && !imageBusy.current && !logoutBusy.current) setPanel("details"); }} />

          <ProfileOption icon="camera" title="Đổi ảnh đại diện" disabled={!p || busy} onPress={() => void changeImage("AVATAR")} />
          <ProfileOption icon="image" title="Đổi ảnh bìa" disabled={!p || busy} onPress={() => void changeImage("COVER")} />

        <View style={{ height: 0.5, backgroundColor: c.divider, marginVertical: 6 }} />
        <ProfileOption icon="people" title="Bạn bè và lời mời" disabled={busy} onPress={() => navigate("/social/relationships")} />
        <ProfileOption icon="settings" title="Giao diện" disabled={busy} onPress={() => navigate("/settings")} />
        <ProfileOption icon="bell" title="Cài đặt thông báo" disabled={busy} onPress={() => navigate("/settings/notifications")} />
          <ProfileOption icon="lock" title="Quản lý thiết bị" disabled={busy} onPress={() => navigate("/settings/devices")} />
          <ProfileOption icon="logout" title="Đăng xuất" danger disabled={busy} onPress={requestLogout} />
        <ExitApp />
      </ScrollView>}
    </SocialSheet>}
    <ConfirmationDialog visible={confirm && focused} title="Đăng xuất?" message="Bạn cần đăng nhập lại để sử dụng tài khoản trên thiết bị này." confirmLabel="Đăng xuất" loading={loggingOut}
      onCancel={() => { if (!logoutBusy.current) setConfirm(false); }} onConfirm={() => void signOut()} />
  </>;
  return <PostList fullSafeArea collection={{ kind: "mine" }} title="Bài viết" profileHeader={profileHeader} enabled={ready} refreshing={query.isRefetching || (needsStats && statsQuery.isRefetching)} onRefresh={() => { void query.refetch(); if (needsStats) void statsQuery.refetch(); }}>{overlays}</PostList>;
}
function ProfileOption({ icon, title, danger = false, disabled = false, onPress }: { icon: IconName; title: string; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10, opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name={icon} size={20} color={danger ? c.danger : c.textMuted} /><Text style={{ flex: 1, color: danger ? c.danger : c.textPrimary, fontSize: 15 }}>{title}</Text>
  </Pressable>;
}
