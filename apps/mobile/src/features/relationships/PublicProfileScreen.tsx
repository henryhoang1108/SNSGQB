import { canDisplayCachedRead } from "@/api/cache-access";
import { Image, Pressable, Text, View } from "react-native";
import { useEffect, useState } from "react";
import { Redirect, router, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { SocialSheet } from "@/features/social/SocialSheet";
import { PostList } from "@/features/social/PostCollectionsScreen";
import { usePublicUser, useRelationList, useRelationOwner } from "./queries";
import { profileActions, type RelationAction, type RelationList } from "./model";
import { RelationshipButtons } from "./components";
import { DirectChatButton } from "@/features/chat/DirectChatButton";
import type { DirectChatFeedback } from "@/features/chat/DirectChatButton";
import { useBlockState } from "./block-state";
import { BadgePreview } from "@/features/badges/components";

export default function PublicProfileScreen() {
  const params = useLocalSearchParams<{ userId?: string | string[] }>(); const id = routeId(params.userId); const owner = useRelationOwner();
  const user = useAuthStore(state => state.user); const query = usePublicUser(id); const { colors: c } = useAppTheme(); const focused = useIsFocused();
  const [menu, setMenu] = useState<{ owner: string; id: number } | null>(null); const [failedCover, setFailedCover] = useState<string | null>(null);
  const [directFeedback, setDirectFeedback] = useState<DirectChatFeedback | null>(null);
  const blocks = useRelationList("blocked", id != null && id !== user?.userId);
  const blockRevision = useBlockState(state => state.revision);
  const blockedByAck = useBlockState(state => state.owner === owner && id != null && state.blocked[id] === true);
  const knownBlocked = blockedByAck || blocks.data?.pages.some(page => page.kind === "blocked" && page.blockRevision === blockRevision && page.data.items?.some(row => row.user_id === id)) === true;
  // Keep the full block-list check before displaying profile content.
  useEffect(() => { if (blocks.hasNextPage && !blocks.isFetching && !blocks.error) void blocks.fetchNextPage(); }, [blocks.hasNextPage, blocks.isFetching, blocks.error, blocks.data]);
  useEffect(() => { if (!focused) setMenu(null); }, [focused]);
  useEffect(() => { setDirectFeedback(null); }, [owner, id, focused]);
  if (user?.userId === id) return <Redirect href="/(tabs)/profile" />;
  const profile = query.data;
  const hasBlockSnapshot = !!blocks.data && !blocks.hasNextPage && !blocks.error && !blocks.blockListIncomplete;
  const ready = !knownBlocked && id != null && hasBlockSnapshot && !query.isPending && canDisplayCachedRead(query.error) && !!profile && !!owner && !!user;
  const actions = ready ? profileActions(profile!, user!) : [];
  const follow = actions.filter(action => action === "follow" || action === "unfollow");
  const menuActions: RelationAction[] = knownBlocked ? ["unblock"] : actions.filter(action => action === "block" || action === "unfriend");
  const openMenu = () => { if (focused && owner && id != null && owner === questionBankScope()) setMenu({ owner, id }); };
  const refresh = () => { if (id != null) { void query.refetch(); void blocks.refetch(); } };
  const relationships = profile?.relationships;
  const cover = profile?.cover_url && /^https:\/\//i.test(profile.cover_url) && profile.cover_url !== failedCover ? profile.cover_url : null;
  const role = profile?.role === "STUDENT" ? "Sinh viên" : profile?.role === "LECTURER" ? "Giảng viên" : profile?.role === "ADMIN" ? "Quản trị viên" : null;
  const details: { label: string; value?: string | null; icon: IconName }[] = [
    { label: profile?.role === "STUDENT" ? "Mã sinh viên" : profile?.role === "LECTURER" ? "Mã giảng viên" : "Mã định danh", value: profile?.student_lecturer_code ?? profile?.code, icon: "identity" },
    { label: "Khoa / Trường", value: profile?.school_faculty, icon: "school" },
    { label: "Chuyên ngành", value: profile?.major, icon: "book" }, { label: "Lớp", value: profile?.class_name, icon: "people" },
  ];
  const subline = [role, profile?.class_name || profile?.major || profile?.school_faculty].filter(Boolean).join(" · ");
  const stats = [{ label: "Bạn bè", value: profile?.friends_count }, { label: "Người theo dõi", value: profile?.followers_count }, { label: "Đang theo dõi", value: profile?.following_count }].filter(item => item.value != null);
  const showingMenu = focused && menu?.owner === owner && menu?.id === id && (ready || knownBlocked);
  const profileHeader = <View style={{ gap: 16 }}>
    {knownBlocked && owner && id != null ? <AppCard style={{ alignItems: "center", gap: 12, paddingVertical: 32 }}>
      <Icon name="lock" size={32} color={c.textMuted} /><Text style={{ color: c.textPrimary, fontSize: 20, fontWeight: "700", textAlign: "center" }}>Bạn đã chặn tài khoản này</Text>
      <Text style={{ color: c.textMuted, textAlign: "center", lineHeight: 21 }}>Bỏ chặn để xem lại hồ sơ.</Text>
      <RelationshipButtons key={`unblock:${owner}:${id}`} owner={owner} userId={id} compact actions={["unblock"]} />
    </AppCard> : id == null ? <EmptyState title="Không tìm thấy người dùng" /> : (blocks.error || blocks.blockListIncomplete) && !hasBlockSnapshot ? <ErrorState message="Chưa xác minh được danh sách chặn. Vui lòng thử lại." onRetry={refresh} />
      : !blocks.data || blocks.hasNextPage || query.isPending ? <LoadingState message="Đang tải hồ sơ…" /> : query.error && !ready ? <ErrorState message={profileError(query.error)} onRetry={refresh} /> : ready ? <>
      {query.error && <ErrorState message={profileError(query.error)} onRetry={refresh} />}
      <View style={{ marginHorizontal: -18, marginTop: -18 }}>
        <View style={{ height: 196, backgroundColor: c.hero, overflow: "hidden" }}>
          {cover ? <Image source={{ uri: cover }} resizeMode="cover" accessibilityLabel="Ảnh bìa" onError={() => setFailedCover(cover)} style={{ width: "100%", height: "100%" }} />
            : <View pointerEvents="none" accessible={false} style={{ flex: 1 }}>
              <View style={{ position: "absolute", right: -60, top: -110, width: 300, height: 300, borderRadius: 150, backgroundColor: c.heroShape, opacity: 0.7 }} />
              <View style={{ position: "absolute", left: -70, bottom: -140, width: 280, height: 260, borderRadius: 140, backgroundColor: c.heroShape, opacity: 0.45 }} />
              <View style={{ position: "absolute", left: "38%", top: 34, width: 70, height: 70, borderRadius: 35, borderWidth: 10, borderColor: c.heroShape, opacity: 0.5 }} />
              {Array.from({ length: 18 }, (_, i) => <View key={i} style={{ position: "absolute", left: 18 + (i % 6) * 22, top: 22 + Math.floor(i / 6) * 22, width: 4, height: 4, borderRadius: 2, backgroundColor: c.onHero, opacity: 0.18 }} />)}
            </View>}
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 70, backgroundColor: "rgba(0,0,0,0.12)" }} />
          <View style={{ position: "absolute", top: 10, right: 12, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.32)" }}>
            <AppButton compact iconOnly icon="more" title="Tùy chọn hồ sơ" variant="ghost" tint="#FFFFFF" onPress={openMenu} />
          </View>
        </View>
        <View style={{ alignItems: "center", marginTop: -62, paddingHorizontal: 18, gap: 12 }}>
          <View style={{ padding: 4, borderRadius: 64, backgroundColor: c.background }}>
            <View style={{ padding: 3, borderRadius: 60, borderWidth: 3, borderColor: relationships?.is_friend ? c.accent : c.primary }}>
              <Avatar uri={profile!.avatar_url} frameUri={profile!.frame_url} name={profile!.full_name} size={104} />
            </View>
          </View>
          <View style={{ alignItems: "center", gap: 6 }}>
            <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 26, lineHeight: 32, fontWeight: "800", letterSpacing: -0.7, textAlign: "center" }}>{profile!.full_name ?? "Người dùng"}</Text>
            {!!subline && <Text style={{ color: c.textMuted, fontSize: 14, textAlign: "center" }}>{subline}</Text>}
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
              {relationships?.is_friend === true && pill(c, "people", "Bạn bè", true)}
              {relationships?.is_following === true && pill(c, "person", "Theo dõi bạn")}
              {relationships?.is_followed === true && relationships?.is_friend !== true && pill(c, "check", "Bạn đang theo dõi")}
            </View>
            {profile!.bio ? <Text style={{ color: c.textPrimary, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 4, maxWidth: 420 }}>{profile!.bio}</Text> : null}
          </View>
          {stats.length > 0 && <View style={{ flexDirection: "row", alignSelf: "stretch", paddingVertical: 4 }}>{stats.map(item => <View key={item.label} accessible accessibilityLabel={`${item.value} ${item.label}`}
            style={{ flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 1 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: c.textPrimary, fontSize: 21, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{item.value}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{item.label}</Text>
          </View>)}</View>}
          <View style={{ alignSelf: "stretch", gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {actions.includes("request") && <RelationshipButtons key={`friendship:${owner}:${id}`} owner={owner!} userId={id!} actions={["request"]} compact style={{ flex: 1 }} />}
              {relationships?.is_friend === true && <AppButton compact selected icon="people" title="Bạn bè" variant="secondary" style={{ flex: 1 }} onPress={openMenu} />}
              {relationships?.is_friend !== true && relationships?.friend_request_status === "PENDING" && <AppButton compact icon="clock" title="Lời mời đang chờ" variant="secondary" style={{ flex: 1 }} onPress={openMenu} />}
              <View style={{ flex: 1 }}><DirectChatButton key={`direct-chat:${owner}:${id}`} owner={owner!} userId={id!} compact onFeedback={setDirectFeedback} /></View>
            </View>
            {follow.length > 0 && <RelationshipButtons key={`following:${owner}:${id}`} owner={owner!} userId={id!} actions={follow} compact />}
            {focused && directFeedback?.owner === owner && directFeedback.userId === id && <Feedback tone={directFeedback.tone} message={directFeedback.message} />}
          </View>
        </View>
      </View>
      {details.some(item => !!item.value) && <View style={{ gap: 10 }}>
        <Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 }}>Giới thiệu</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {details.filter(item => !!item.value).map(item => <View key={item.label} accessible accessibilityLabel={`${item.label}: ${item.value}`}
            style={{ flexGrow: 1, flexBasis: "45%", minHeight: 72, gap: 8, padding: 14, borderRadius: 18, backgroundColor: c.surface, borderWidth: 0.5, borderColor: c.border }}>
            <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name={item.icon} size={15} color={c.primaryDark} /></View>
            <View style={{ gap: 2 }}>
              <Text style={{ color: c.textMuted, fontSize: 11, fontWeight: "600" }}>{item.label}</Text>
              <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{item.value}</Text>
            </View>
          </View>)}
        </View>
      </View>}
      <BadgePreview userId={id!} />
    </> : <EmptyState title="Không tìm thấy hồ sơ" />}
  </View>;
  return <PostList collection={{ kind: "user", userId: id ?? 0 }} title="Bài viết" profileHeader={profileHeader} enabled={ready}
    refreshing={query.isRefetching || blocks.isRefetching} onRefresh={refresh}>
    {showingMenu && owner && id != null && <SocialSheet title="Tùy chọn hồ sơ" compact onClose={() => setMenu(null)}>
      <RelationshipButtons key={`menu:${owner}:${id}`} owner={owner} userId={id} actions={menuActions} appearance="menu" onSuccess={() => setMenu(current => current?.owner === owner && current.id === id ? null : current)} />
      <View style={{ height: 0.5, backgroundColor: c.divider, marginVertical: 6 }} />
      {/* Invitation lists belong to the viewer, so they only appear here while a request with this person is pending. */}
      {relationships?.is_friend !== true && relationships?.friend_request_status === "PENDING" && <>
        <ProfileMenuLink icon="people" title="Lời mời đã nhận" onPress={() => { setMenu(null); openRelationships("received"); }} />
        <ProfileMenuLink icon="send" title="Lời mời đã gửi" onPress={() => { setMenu(null); openRelationships("sent"); }} />
      </>}
      <ProfileMenuLink icon="refresh" title="Làm mới hồ sơ" onPress={() => { setMenu(null); refresh(); }} />
      {id !== user?.userId && <ProfileMenuLink icon="warning" title="Báo cáo tài khoản" onPress={() => { setMenu(null); router.push({ pathname: "/social/report", params: { targetType: "USER", targetId: String(id) } }); }} />}
    </SocialSheet>}
  </PostList>;
}
function openRelationships(kind: RelationList) { router.push({ pathname: "/social/relationships", params: { kind } }); }
function profileError(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return status === 403 ? "Hồ sơ này hiện không khả dụng." : status === 404 ? "Không tìm thấy hồ sơ." : status === 401 ? "Phiên đăng nhập đã hết hạn." : "Không tải được hồ sơ. Kiểm tra kết nối và thử lại.";
}
function ProfileMenuLink({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => ({ minHeight: 50, padding: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name={icon} size={20} color={c.textMuted} /><Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }}>{title}</Text>
  </Pressable>;
}

/** Plain render helper (not a component) so relationship labels stay in the profile's own tree. */
function pill(c: ReturnType<typeof useAppTheme>["colors"], icon: IconName, label: string, accent = false) {
  const fg = accent ? c.onHero : c.textSecondary;
  return <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: accent ? c.accent : c.surfaceMuted }}>
    <Icon name={icon} size={12} color={fg} /><Text style={{ color: fg, fontSize: 12, fontWeight: "700" }}>{label}</Text>
  </View>;
}
