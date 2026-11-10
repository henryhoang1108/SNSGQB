import { Alert, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { DEMO_MODE } from "@/demo";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { usePost, useSocialOwner, useSocialWrite } from "./queries";
import { isMine } from "./model";
import { socialError } from "./service";
import { PostBody } from "./components";
export default function PostScreen() {
  const params = useLocalSearchParams<{ postId?: string | string[] }>(); const id = routeId(params.postId); const owner = useSocialOwner();
  const query = usePost(id); const mutation = useSocialWrite(); const userId = useAuthStore(s => s.user?.userId); const { colors: c } = useAppTheme();
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Bài viết cần Live Mode. Không có dữ liệu mẫu thay thế." /></ScreenContainer>;
  const post = query.data;
  return <ScreenContainer>
    {id == null ? <EmptyState title="ID bài viết không hợp lệ" /> : query.isPending ? <LoadingState /> : query.error ? <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /> : post && owner ? <>
      <PostBody post={post} />
      <Text style={{ color: c.textMuted }}>{post.my_reaction ? `Cảm xúc của bạn: ${post.my_reaction}` : post.reacted_by_me === true ? "Bạn đã thả cảm xúc (backend chưa trả loại)" : post.reacted_by_me === false || post.my_reaction === null ? "Bạn chưa thả cảm xúc" : "Chưa có thông tin cảm xúc cá nhân"}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{(["LIKE", "LOVE", "WOW"] as const).map(reaction => <AppButton compact selected={post.my_reaction === reaction} icon={reaction === "WOW" ? "sparkle" : "heart"} key={reaction} title={`${post.my_reaction === reaction ? "✓ " : ""}${reaction}${post.my_reaction === reaction ? " · Bấm để gỡ" : ""}`} variant={post.my_reaction === reaction ? "primary" : "secondary"} disabled={mutation.isPending} onPress={() => mutation.mutate({ owner, action: { kind: "reaction", postId: id!, reaction } })} />)}</View>
      {mutation.data?.kind === "reaction" && mutation.variables?.owner === owner && mutation.data.data.reaction_counts && Object.entries(mutation.data.data.reaction_counts).map(([type, count]) => <Text key={type} style={{ color: c.textMuted }}>{type}: {count}</Text>)}
      <AppButton icon="comment" title="Xem / viết bình luận" onPress={() => router.push({ pathname: "/social/comments", params: { postId: String(id) } })} />
      {!isMine(post.author, userId) && <AppButton icon="warning" title="Báo cáo bài viết" variant="ghost" onPress={() => router.push({ pathname: "/social/report", params: { postId: String(id) } })} />}
      {isMine(post.author, userId) && <>
        <AppButton icon="edit" title="Sửa bài viết" variant="secondary" disabled={mutation.isPending} onPress={() => router.push({ pathname: "/social/compose", params: { postId: String(id) } })} />
        <AppButton icon="trash" title="Xóa bài viết" variant="danger" loading={mutation.isPending && mutation.variables?.action.kind === "deletePost"} disabled={mutation.isPending} onPress={() => Alert.alert("Xóa bài viết?", "Bài và media liên quan sẽ được backend xử lý xóa.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => {
          if (owner !== questionBankScope()) return; mutation.mutate({ owner, action: { kind: "deletePost", postId: id! } }, { onSuccess: () => { if (owner === questionBankScope()) router.replace("/(tabs)"); } });
        } }])} />
      </>}
    </> : null}
    <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null} />
    <AppButton icon="refresh" title="Tải lại bài viết" variant="ghost" disabled={id == null || query.isFetching || DEMO_MODE} onPress={() => void query.refetch()} />
  </ScreenContainer>;
}
