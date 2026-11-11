import { RefreshControl, Text } from "react-native";
import { useEffect } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { routeId } from "@/features/questionbank/model";
import { SocialImage } from "@/features/social/components";
import { usePublicUser, useRelationList, useRelationOwner } from "./queries";
import { profileActions } from "./model";
import { relationshipError } from "./service";
import { RelationshipButtons } from "./components";
import { DirectChatButton } from "@/features/chat/DirectChatButton";
import { useBlockState } from "./block-state";
export default function PublicProfileScreen() {
  const params = useLocalSearchParams<{ userId?: string | string[] }>(); const id = routeId(params.userId); const owner = useRelationOwner();
  const user = useAuthStore(s => s.user); const query = usePublicUser(id); const { colors: c, typography } = useAppTheme();
  const blocks = useRelationList("blocked", id != null && id !== user?.userId);
  // Positive membership is authoritative; absence in a partial page does not mean unblocked.
  const blockedByAck = useBlockState(s => s.owner === owner && id != null && s.blocked[id] === true);
  const knownBlocked = blockedByAck || blocks.data?.pages.some(page => page.kind === "blocked" && page.data.items?.some(row => row.user_id === id)) === true;
  useEffect(() => { if (!knownBlocked && blocks.hasNextPage && !blocks.isFetching && !blocks.error) void blocks.fetchNextPage(); }, [knownBlocked, blocks.hasNextPage, blocks.isFetching, blocks.error, blocks.data]);
  if (user?.userId === id) return <Redirect href="/(tabs)/profile" />;
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Hồ sơ người khác cần Live Mode. Không dùng thông tin giả." /></ScreenContainer>;
  const profile = query.data;
  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching || blocks.isRefetching} onRefresh={() => { if (id != null) { void query.refetch(); void blocks.refetch(); } }} tintColor={c.primaryDark} />}>
    {knownBlocked && owner && id != null ? <><Feedback tone="info" message="Bạn đã chặn tài khoản này. Hồ sơ được ẩn và không thể mở chat. Bỏ chặn không tự khôi phục bạn bè hoặc theo dõi." /><RelationshipButtons key={`relationships:${owner}:${id}`} owner={owner} userId={id} actions={["unblock"]} /></> : id == null ? <EmptyState title="ID người dùng không hợp lệ" /> : blocks.error ? <ErrorState message="Chưa xác minh được danh sách chặn. Hồ sơ tạm ẩn." onRetry={() => void blocks.refetch()} /> : !blocks.data || blocks.hasNextPage || query.isPending ? <LoadingState /> : query.error ? <ErrorState message={relationshipError(query.error)} onRetry={() => void query.refetch()} /> : profile && owner && user ? <>
      <SocialImage uri={profile.cover_url} /><Avatar uri={profile.avatar_url} name={profile.full_name} size={80} />
      <Text style={{ ...typography.title, color: c.textPrimary }}>{profile.full_name ?? "Chưa có tên người dùng"}</Text>
      <AppCard>{[profile.role, profile.bio, profile.school_faculty, profile.major, profile.class_name, profile.student_lecturer_code].filter(Boolean).map((value, i) => <Text key={i} style={{ color: c.textPrimary, lineHeight: 24 }}>{value}</Text>)}
        {profile.friends_count != null && <Text style={{ color: c.textMuted }}>Bạn bè: {profile.friends_count}</Text>}
        {profile.followers_count != null && <Text style={{ color: c.textMuted }}>Người theo dõi: {profile.followers_count}</Text>}
        {profile.following_count != null && <Text style={{ color: c.textMuted }}>Đang theo dõi: {profile.following_count}</Text>}
      </AppCard>
      <Feedback tone="info" message={`Bạn bè: ${profile.relationships?.is_friend === true ? "Có" : profile.relationships?.is_friend === false ? "Chưa là bạn" : "Chưa xác định"}. Lời mời: ${profile.relationships?.friend_request_status ?? "Chưa xác định"}.`} />
      <Text style={{ color: c.textMuted }}>Bạn theo dõi người này: {profile.relationships?.is_followed === true ? "Có" : profile.relationships?.is_followed === false ? "Không" : "Chưa xác định"}</Text>
      <Text style={{ color: c.textMuted }}>Người này theo dõi bạn: {profile.relationships?.is_following === true ? "Có" : profile.relationships?.is_following === false ? "Không" : "Chưa xác định"}</Text>
      {profile.relationships?.friend_request_status === "PENDING" && <Feedback tone="info" message="Lời mời đang chờ, nhưng DTO hồ sơ không chỉ ra chiều gửi. Mở danh sách lời mời nhận/gửi để chấp nhận, từ chối hoặc rút đúng lời mời." />}
      {profile.role != null && profile.role !== user.role && <Feedback tone="info" message="Backend chỉ cho kết bạn cùng vai trò. Theo dõi vẫn do backend kiểm tra riêng." />}
      {knownBlocked && <Feedback tone="info" message="Backend đang liệt kê người này trong danh sách bạn đã chặn. Chỉ có thể bỏ chặn tại đây; không tự khôi phục bạn bè/theo dõi." />}
      <RelationshipButtons key={`relationships:${owner}:${id}`} owner={owner} userId={id!} actions={knownBlocked ? ["unblock"] : profileActions(profile, user)} />
      {!knownBlocked && <DirectChatButton key={`direct-chat:${owner}:${id}`} owner={owner} userId={id!} />}
      {!knownBlocked && <Feedback tone="info" message="DTO hồ sơ không trả trạng thái chặn. Không thấy trong trang chặn đã tải chưa chứng minh là chưa chặn. Xem danh sách đã chặn để xác định và bỏ chặn; lỗi403 hồ sơ không tự được hiểu là bạn đã chặn người này." />}
    </> : null}
    <AppButton title="Lời mời đã nhận" variant="secondary" onPress={() => router.push({ pathname: "/social/relationships", params: { kind: "received" } })} />
    <AppButton title="Lời mời đã gửi" variant="secondary" onPress={() => router.push({ pathname: "/social/relationships", params: { kind: "sent" } })} />
    <AppButton title="Danh sách đã chặn / Bỏ chặn" variant="secondary" onPress={() => router.push({ pathname: "/social/relationships", params: { kind: "blocked" } })} />
    <AppButton title="Tải lại hồ sơ" variant="ghost" disabled={id == null || query.isFetching || blocks.isFetching} onPress={() => { void query.refetch(); void blocks.refetch(); }} />
  </ScreenContainer>;
}
