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
      <View style={{ backgroundColor: c.surface, borderRadius: 20, overflow: "hidden", borderWidth: 0.5, borderColor: c.border }}>
        <View style={{ height: 140, backgroundColor: c.primarySoft, overflow: "hidden" }}>
          {cover ? <Image source={{ uri: cover }} resizeMode="cover" accessibilityLabel="Ảnh bìa" onError={() => setFailedCover(cover)} style={{ width: "100%", height: "100%" }} />
            : <View pointerEvents="none" accessible={false} style={{ flex: 1 }}><View style={{ position: "absolute", right: -35, top: -65, width: 260, height: 230, borderRadius: 110, backgroundColor: c.primary, opacity: 0.42, transform: [{ rotate: "-20deg" }] }} /><View style={{ position: "absolute", left: -35, bottom: -100, width: 270, height: 160, borderRadius: 90, backgroundColor: c.surface, opacity: 0.5, transform: [{ rotate: "15deg" }] }} /></View>}
        </View>
        <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: -38 }}>
            <Avatar uri={profile!.avatar_url} name={profile!.full_name} size={84} />
            <AppButton compact iconOnly icon="more" title="Tùy chọn hồ sơ" variant="ghost" onPress={openMenu} />
          </View>
          <View style={{ gap: 7 }}><Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 24, lineHeight: 31, fontWeight: "700", letterSpacing: -0.5 }}>{profile!.full_name ?? "Người dùng"}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              {role && <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: c.primarySoft }}><Icon name="school" size={12} color={c.primaryDark} /><Text style={{ fontSize: 11, fontWeight: "600", color: c.primaryDark }}>{role}</Text></View>}
              {relationships?.is_following === true && <Text style={{ color: c.textMuted, fontSize: 12 }}>Theo dõi bạn</Text>}
            </View>
            {profile!.bio ? <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 22 }}>{profile!.bio}</Text> : null}
          </View>
          {stats.length > 0 && <View style={{ flexDirection: "row", borderTopWidth: 0.5, borderTopColor: c.divider, paddingTop: 14 }}>{stats.map((item, index) => <View key={item.label} accessible accessibilityLabel={`${item.value} ${item.label}`} style={{ flex: 1, gap: 4, alignItems: "center", paddingHorizontal: 4, borderLeftWidth: index ? 0.5 : 0, borderLeftColor: c.divider }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: c.textPrimary, fontSize: 20, fontWeight: "700" }}>{item.value}</Text><Text style={{ color: c.textMuted, fontSize: 11, textAlign: "center" }}>{item.label}</Text>
          </View>)}</View>}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {actions.includes("request") && <RelationshipButtons key={`friendship:${owner}:${id}`} owner={owner!} userId={id!} actions={["request"]} compact style={{ flex: 1, minWidth: 130 }} />}
          {relationships?.is_friend === true && <AppButton compact selected icon="people" title="Bạn bè" variant="secondary" style={{ flex: 1, minWidth: 130 }} onPress={openMenu} />}
          {relationships?.is_friend !== true && relationships?.friend_request_status === "PENDING" && <AppButton compact icon="clock" title="Lời mời đang chờ" variant="secondary" style={{ flex: 1, minWidth: 130 }} onPress={openMenu} />}
          <View style={{ flex: 1, minWidth: 130 }}><DirectChatButton key={`direct-chat:${owner}:${id}`} owner={owner!} userId={id!} compact onFeedback={setDirectFeedback} /></View>
        </View>
        {focused && directFeedback?.owner === owner && directFeedback.userId === id && <Feedback tone={directFeedback.tone} message={directFeedback.message} />}
        {follow.length > 0 && <RelationshipButtons key={`following:${owner}:${id}`} owner={owner!} userId={id!} actions={follow} compact />}
      </View>
      {details.some(item => !!item.value) && <AppCard style={{ padding: 16, gap: 14 }}><Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>Thông tin</Text>
        {details.filter(item => !!item.value).map(item => <View key={item.label} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Icon name={item.icon} size={18} color={c.textMuted} /><View style={{ flex: 1, gap: 2 }}><Text style={{ color: c.textMuted, fontSize: 11 }}>{item.label}</Text><Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}>{item.value}</Text></View></View>)}
      </AppCard>}
    </> : <EmptyState title="Không tìm thấy hồ sơ" />}
  </View>;
  return <PostList collection={{ kind: "user", userId: id ?? 0 }} title="Bài viết" profileHeader={profileHeader} enabled={ready}
    refreshing={query.isRefetching || blocks.isRefetching} onRefresh={refresh}>
    {showingMenu && owner && id != null && <SocialSheet title="Tùy chọn hồ sơ" compact onClose={() => setMenu(null)}>
      <RelationshipButtons key={`menu:${owner}:${id}`} owner={owner} userId={id} actions={menuActions} appearance="menu" onSuccess={() => setMenu(current => current?.owner === owner && current.id === id ? null : current)} />
      <View style={{ height: 0.5, backgroundColor: c.divider, marginVertical: 6 }} />
      <ProfileMenuLink icon="people" title="Lời mời đã nhận" onPress={() => { setMenu(null); openRelationships("received"); }} />
      <ProfileMenuLink icon="send" title="Lời mời đã gửi" onPress={() => { setMenu(null); openRelationships("sent"); }} />
      <ProfileMenuLink icon="lock" title="Danh sách đã chặn" onPress={() => { setMenu(null); openRelationships("blocked"); }} />
      <ProfileMenuLink icon="refresh" title="Làm mới hồ sơ" onPress={() => { setMenu(null); refresh(); }} />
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
