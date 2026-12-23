import { canDisplayCachedRead } from "@/api/cache-access";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, Avatar, ConfirmationDialog, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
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
import { BadgePreview } from "@/features/badges/components";
import { ProfileHighlights } from "./ProfileHighlights";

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
  function navigate(path: "/settings" | "/settings/notifications" | "/settings/devices" | "/settings/sync" | "/settings/data-saver" | "/profile/edit" | "/social/relationships" | "/cosmetics/inventory") {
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
  const joined = p?.created_at && /^\d{4}-\d{2}/.test(p.created_at) ? `Tham gia ${p.created_at.slice(5, 7)}/${p.created_at.slice(0, 4)}` : null;
  const subline = [roleName, p?.class_name || p?.major || p?.school_faculty, joined].filter(Boolean).join(" · ");
  const checklist = p ? [p.avatar_url ?? user?.avatarUrl, cover, p.bio, p.school_faculty || p.major, p.class_name, p.date_of_birth] : [];
  const filled = checklist.filter(Boolean).length;
  const showCompletion = !!p && filled < checklist.length;
  const openStats = (kind: string) => { if (current() && !imageBusy.current && !logoutBusy.current) router.push({ pathname: "/social/relationships", params: { kind } }); };
  const glass = { borderRadius: 20, backgroundColor: "rgba(0,0,0,0.32)" } as const;
  const profileHeader = <View style={{ gap: 18 }}>
    <View style={{ marginHorizontal: -18, marginTop: -18 }}>
      <View style={{ height: 196, backgroundColor: c.hero, overflow: "hidden" }}>
        {cover ? <Image accessibilityLabel="Ảnh bìa" source={{ uri: cover }} resizeMode="cover" onError={() => setCoverFailed(cover)} style={{ width: "100%", height: "100%" }} />
          : <View accessible={false} pointerEvents="none" style={{ flex: 1 }}>
            <View style={{ position: "absolute", right: -60, top: -110, width: 300, height: 300, borderRadius: 150, backgroundColor: c.heroShape, opacity: 0.7 }} />
            <View style={{ position: "absolute", left: -70, bottom: -140, width: 280, height: 260, borderRadius: 140, backgroundColor: c.heroShape, opacity: 0.45 }} />
            <View style={{ position: "absolute", left: "38%", top: 34, width: 70, height: 70, borderRadius: 35, borderWidth: 10, borderColor: c.heroShape, opacity: 0.5 }} />
            {Array.from({ length: 18 }, (_, i) => <View key={i} style={{ position: "absolute", left: 18 + (i % 6) * 22, top: 22 + Math.floor(i / 6) * 22, width: 4, height: 4, borderRadius: 2, backgroundColor: c.onHero, opacity: 0.18 }} />)}
          </View>}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 70, backgroundColor: "rgba(0,0,0,0.12)" }} />
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 34, backgroundColor: "rgba(0,0,0,0.1)" }} />
        <View style={{ position: "absolute", top: 10, right: 12, flexDirection: "row", gap: 8 }}>
          <View style={glass}><AppButton compact iconOnly icon="settings" title="Cài đặt" variant="ghost" tint="#FFFFFF" disabled={busy} onPress={() => navigate("/settings")} /></View>
          <View style={glass}><AppButton compact iconOnly icon="more" title="Tùy chọn hồ sơ cá nhân" variant="ghost" tint="#FFFFFF" disabled={busy} onPress={showMenu} /></View>
        </View>
      </View>
      <View style={{ alignItems: "center", marginTop: -62, paddingHorizontal: 18, gap: 12 }}>
        <View>
          <View style={{ padding: 4, borderRadius: 64, backgroundColor: c.background }}>
            <View style={{ padding: 3, borderRadius: 60, borderWidth: 3, borderColor: c.primary }}>
              <Avatar uri={p?.avatar_url ?? user?.avatarUrl} frameUri={p?.frame_url} name={name} size={104} />
            </View>
          </View>
          {p?.verified === true && <View accessible accessibilityLabel="Tài khoản đã xác minh" style={{ position: "absolute", right: 6, bottom: 8, width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: c.background,
            alignItems: "center", justifyContent: "center", backgroundColor: c.primaryDark }}><Icon name="check" size={13} color={c.onHero} /></View>}
        </View>
        <View style={{ alignItems: "center", gap: 6 }}>
          <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 26, lineHeight: 32, fontWeight: "800", letterSpacing: -0.7, textAlign: "center" }}>{name || "Hồ sơ cá nhân"}</Text>
          {!!subline && <Text style={{ color: c.textMuted, fontSize: 14, textAlign: "center" }}>{subline}</Text>}
          {p?.student_lecturer_code && <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: c.surfaceMuted }}>
            <Icon name="identity" size={12} color={c.textMuted} /><Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{p.student_lecturer_code}</Text></View>}
        </View>
        {stats.some(({ count }) => count != null) && <View style={{ flexDirection: "row", alignSelf: "stretch", paddingVertical: 4 }}>
          {stats.map(({ kind, count }) => count == null ? null : <Pressable key={kind} accessibilityRole="button" accessibilityLabel={listLabels[kind] + " " + count} disabled={busy} onPress={() => openStats(kind)}
            style={({ pressed }) => ({ flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 1, borderRadius: 14, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
            <Text style={{ color: c.textPrimary, fontSize: 21, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{count}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{listLabels[kind]}</Text>
          </Pressable>)}
        </View>}
        {ready && <View style={{ flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
          <AppButton title="Túi đồ" icon="bag" compact style={{ flex: 1 }} disabled={busy} onPress={() => navigate("/cosmetics/inventory")} />
          <AppButton title="Bạn bè" icon="people" variant="secondary" compact style={{ flex: 1 }} disabled={busy} onPress={() => navigate("/social/relationships")} />
        </View>}
      </View>
    </View>
    {showCompletion && <Pressable accessibilityRole="button" accessibilityLabel={`Hoàn thiện hồ sơ, đã xong ${filled} trên ${checklist.length} mục`} disabled={busy} onPress={() => navigate("/profile/edit")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20, backgroundColor: c.hero, opacity: pressed ? 0.85 : 1, overflow: "hidden" })}>
      <View pointerEvents="none" style={{ position: "absolute", right: -30, top: -40, width: 120, height: 120, borderRadius: 60, backgroundColor: c.heroShape, opacity: 0.6 }} />
      <View style={{ width: 50, height: 50, borderRadius: 25, borderWidth: 4, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: c.onHero, fontSize: 13, fontWeight: "800" }}>{Math.round(filled / checklist.length * 100)}%</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ color: c.onHero, fontSize: 15, fontWeight: "800" }}>Hoàn thiện hồ sơ</Text>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.2)", overflow: "hidden" }}>
          <View style={{ width: `${filled / checklist.length * 100}%`, height: "100%", borderRadius: 3, backgroundColor: c.onHero }} />
        </View>
        <Text style={{ color: c.heroMuted, fontSize: 12 }}>Thêm {checklist.length - filled} thông tin để bạn bè dễ nhận ra bạn</Text>
      </View>
      <Icon name="chevron" size={16} color={c.onHero} />
    </Pressable>}
    {ready && owner && <ProfileHighlights owner={owner} lecturer={role === "LECTURER"} points={p?.gamification_points} proposed={p?.total_proposed_questions} badges={p?.badges_count} />}
    {ready && <BadgePreview />}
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
          <ProfileOption icon="leaf" title="Tiết kiệm dữ liệu" disabled={busy} onPress={() => navigate("/settings/data-saver")} />
          <ProfileOption icon="refresh" title="Đang chờ đồng bộ" disabled={busy} onPress={() => navigate("/settings/sync")} />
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
