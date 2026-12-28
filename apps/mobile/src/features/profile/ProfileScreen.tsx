import { canDisplayCachedRead } from "@/api/cache-access";
import { queryClient } from "@/api/query-client";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { AppButton, Avatar, ConfirmationDialog, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { ExitApp } from "@/components/ExitApp";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage, isOfflineError } from "@/utils/errors";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { PostList } from "@/features/social/PostCollectionsScreen";
import { SocialSheet } from "@/features/social/SocialSheet";
import { useSocialOwner } from "@/features/social/queries";
import { useMyRelationshipStats } from "@/features/relationships/queries";
import { listLabels } from "@/features/relationships/model";
import { useMyProfile } from "./hooks";
import { useProfileImage } from "./image";
import { ProfileDetails } from "./ProfileDetails";
import { ProfileHighlights } from "./ProfileHighlights";
import { PhotoViewer } from "@/features/chat/MediaViewer";

export default function ProfileScreen() {
  const owner = useSocialOwner();
  return <PersonalProfile key={owner ?? "no-session"} owner={owner} />;
}
function PersonalProfile({ owner }: { owner: string | null }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused(); const online = useNetworkStore(s => s.online);
  const user = useAuthStore(state => state.user); const logout = useAuthStore(state => state.logout);
  const query = useMyProfile(); const image = useProfileImage();
  const p = canDisplayCachedRead(query.error) && query.data?.user_id === user?.userId ? query.data : undefined;
  const needsStats = !!p && (p.friends_count == null || p.followers_count == null || p.following_count == null);
  const statsQuery = useMyRelationshipStats(needsStats);
  const [panel, setPanel] = useState<"menu" | "details" | null>(null);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [closingMenu, setClosingMenu] = useState(false);
  const [confirm, setConfirm] = useState(false); const [loggingOut, setLoggingOut] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null); const [logoutError, setLogoutError] = useState<string | null>(null);
  const [coverFailed, setCoverFailed] = useState<string | null>(null);
  const mounted = useRef(true); const active = useRef(focused); active.current = focused;
  const imageBusy = useRef(false); const logoutBusy = useRef(false);
  const queuedImage = useRef<"AVATAR" | "COVER" | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (!focused) { setPanel(null); setViewerUri(null); setConfirm(false); setClosingMenu(false); queuedImage.current = null; imageBusy.current = false; } }, [focused]);
  const current = () => mounted.current && active.current && !!owner && owner === questionBankScope();
  const statsData = needsStats && canDisplayCachedRead(statsQuery.error) ? statsQuery.data : undefined;
  const stats = [
    { kind: "friends", count: p?.friends_count ?? statsData?.friends_count },
    { kind: "followers", count: p?.followers_count ?? statsData?.followers_count },
    { kind: "following", count: p?.following_count ?? statsData?.following_count },
  ] as const;
  const coverUrl = p?.cover_url ?? user?.coverUrl;
  const cover = coverUrl && /^https:\/\//i.test(coverUrl) && coverUrl !== coverFailed ? coverUrl : null;
  const avatarUrl = p?.avatar_url ?? user?.avatarUrl;
  const avatar = avatarUrl && /^https:\/\//i.test(avatarUrl) ? avatarUrl : null;
  const name = p?.full_name ?? user?.fullName;
  const role = p?.role ?? user?.role;
  const roleName = role === "LECTURER" ? "Giảng viên" : role === "STUDENT" ? "Sinh viên" : null;
  const busy = image.isPending || loggingOut;
  const ready = !!p && !!owner;
  const showMenu = () => { if (current() && !imageBusy.current && !logoutBusy.current) setPanel("menu"); };
  function navigate(path: "/settings" | "/help" | "/profile/edit" | "/social/relationships" | "/cosmetics/inventory") {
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
  // Only what the user can fill in themselves: faculty and class come from the school.
  const checklist = p ? [
    { label: "Ảnh đại diện", done: !!(p.avatar_url ?? user?.avatarUrl) }, { label: "Ảnh bìa", done: !!cover },
    { label: "Giới thiệu", done: !!p.bio?.trim() }, { label: "Ngày sinh", done: !!p.date_of_birth }, { label: "Giới tính", done: !!p.gender },
  ] : [];
  const filled = checklist.filter(item => item.done).length;
  const showCompletion = !!p && filled < checklist.length;
  const openStats = (kind: string) => { if (current() && !imageBusy.current && !logoutBusy.current) router.push({ pathname: "/social/relationships", params: { kind } }); };
  const glass = { borderRadius: 20, backgroundColor: "rgba(0,0,0,0.32)" } as const;
  const profileHeader = <View style={{ gap: 18 }}>
    <View style={{ marginHorizontal: -18, marginTop: -18 }}>
      <View style={{ height: 196, backgroundColor: c.hero, overflow: "hidden" }}>
        {cover ? <Pressable accessibilityRole="imagebutton" accessibilityLabel="Xem ảnh bìa" disabled={busy} onPress={() => setViewerUri(cover)} style={{ width: "100%", height: "100%" }}>
            <ExpoImage accessibilityLabel="Ảnh bìa" source={{ uri: cover }} cachePolicy="memory-disk" contentFit="cover" transition={150} onError={() => setCoverFailed(cover)} style={{ width: "100%", height: "100%" }} />
          </Pressable>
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
        <Pressable accessibilityRole={avatar ? "imagebutton" : undefined} accessibilityLabel={avatar ? "Xem ảnh đại diện" : undefined} disabled={!avatar || busy} onPress={() => { if (avatar) setViewerUri(avatar); }}
          style={({ pressed }) => ({ padding: 4, borderRadius: 64, backgroundColor: c.background, opacity: avatar && pressed ? 0.88 : 1 })}>
          <View style={{ padding: 3, borderRadius: 60, borderWidth: 3, borderColor: c.primary }}>
            <Avatar uri={avatarUrl} frameUri={p?.frame_url} name={name} size={104} />
          </View>
        </Pressable>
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
      </View>
    </View>
    {showCompletion && <Pressable accessibilityRole="button" accessibilityLabel={`Hoàn thiện hồ sơ, đã xong ${filled} trên ${checklist.length} mục`} disabled={busy} onPress={() => navigate("/profile/edit")}
      style={({ pressed }) => ({ gap: 10, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.divider, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>Hoàn thiện hồ sơ</Text>
        <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "600" }}>{filled}/{checklist.length}</Text>
        <Icon name="chevron" size={14} color={c.textMuted} />
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surfaceMuted, overflow: "hidden" }}>
        <View style={{ width: `${filled / checklist.length * 100}%`, height: "100%", borderRadius: 2, backgroundColor: c.primary }} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {checklist.filter(item => !item.done).map(item => <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.surfaceMuted }}>
          <Icon name="plus" size={12} color={c.textSecondary} /><Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: "600" }}>{item.label}</Text>
        </View>)}
      </View>
    </Pressable>}
    {ready && owner && <ProfileHighlights owner={owner} lecturer={role === "LECTURER"} points={p?.gamification_points} proposed={p?.total_proposed_questions} badges={p?.badges_count} />}
    {needsStats && statsQuery.error && online !== false && !isOfflineError(statsQuery.error) && <ErrorState message="Chưa tải được số liệu quan hệ." onRetry={() => { void statsQuery.refetch(); }} />}
    {query.isPending && online !== false && <LoadingState message="Đang tải hồ sơ…" />}
    {query.error && online !== false && !isOfflineError(query.error) && <ErrorState message="Chưa tải được hồ sơ. Vui lòng thử lại." onRetry={() => void query.refetch()} />}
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
        <ProfileOption icon="settings" title="Cài đặt" disabled={busy} onPress={() => navigate("/settings")} />
        <ProfileOption icon="info" title="Trợ giúp" disabled={busy} onPress={() => navigate("/help")} />
          <ProfileOption icon="logout" title="Đăng xuất" danger disabled={busy} onPress={requestLogout} />
        <ExitApp />
      </ScrollView>}
    </SocialSheet>}
    {focused && viewerUri && <PhotoViewer uris={[viewerUri]} start={0} onClose={() => setViewerUri(null)} />}
    <ConfirmationDialog visible={confirm && focused} title="Đăng xuất?" message="Bạn cần đăng nhập lại để sử dụng tài khoản trên thiết bị này." confirmLabel="Đăng xuất" loading={loggingOut}
      onCancel={() => { if (!logoutBusy.current) setConfirm(false); }} onConfirm={() => void signOut()} />
  </>;
  return <PostList fullSafeArea showBackToTop={false} collection={{ kind: "mine" }} title="Bài viết" profileHeader={profileHeader} enabled={ready} refreshing={query.isRefetching || (needsStats && statsQuery.isRefetching)} onRefresh={() => { void query.refetch(); if (needsStats) void statsQuery.refetch(); if (owner) void queryClient.invalidateQueries({ queryKey: ["relationships", owner, "list", "received"] }); }}>{overlays}</PostList>;
}
function ProfileOption({ icon, title, danger = false, disabled = false, onPress }: { icon: IconName; title: string; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10, opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name={icon} size={20} color={danger ? c.danger : c.textMuted} /><Text style={{ flex: 1, color: danger ? c.danger : c.textPrimary, fontSize: 15 }}>{title}</Text>
  </Pressable>;
}
