import { useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useComments, useSocialOwner, useSocialWrite } from "./queries";
import { commentWriteSchema, isMine, type Comment } from "./model";
import { countWords } from "./content";
import { socialError } from "./service";
import { AuthorLine, SocialImage } from "./components";
export default function CommentsScreen() {
  const params = useLocalSearchParams<{ postId?: string | string[]; parentId?: string | string[] }>();
  const id = routeId(params.postId); const parent = routeId(params.parentId); const owner = useSocialOwner();
  if (DEMO_MODE || !owner || id == null || (params.parentId != null && parent == null)) return <ScreenContainer><Feedback tone="info" message="Cần Live Mode và ID bài viết/bình luận hợp lệ." /></ScreenContainer>;
  return <CommentList key={`${owner}:${id}:${parent}`} owner={owner} postId={id} parentId={parent ?? undefined} />;
}
function CommentList({ owner, postId, parentId }: { owner: string; postId: number; parentId?: number }) {
  const { colors: c } = useAppTheme(); const query = useComments(postId, parentId); const mutation = useSocialWrite();
  const [content, setContent] = useState(""); const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const seen = new Set<number>();
  const rows = (query.data?.pages.flatMap(p => p.items ?? []) ?? []).filter(row => row.comment_id == null || (!seen.has(row.comment_id) && !!seen.add(row.comment_id)));
  return <ScreenContainer>
    <Text style={{ color: c.textPrimary, fontSize: 20, fontWeight: "600" }}>{parentId == null ? "Bình luận bài viết" : "Phản hồi bình luận"}</Text>
    <AppTextInput label={parentId == null ? "Viết bình luận" : "Viết phản hồi"} multiline value={content} editable={!mutation.isPending} onChangeText={text => { setContent(text); setError(null); mutation.reset(); }} />
    <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 12 }}>{countWords(content)}/500 từ</Text>
    <Feedback tone="error" message={error || (mutation.error ? socialError(mutation.error) : null)} />
    <AppButton icon="send" title="Gửi bình luận" loading={mutation.isPending} disabled={mutation.isPending} onPress={() => {
      if (sending.current || mutation.isPending || owner !== questionBankScope()) return;
      const parsed = commentWriteSchema.safeParse({ content }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
      sending.current = true;
      mutation.mutate({ owner, action: { kind: "comment", postId, parentId, content } }, { onSuccess: () => { if (owner === questionBankScope()) setContent(""); }, onSettled: () => { sending.current = false; } });
    }} />
    {mutation.isSuccess && <Feedback tone="success" message="Server đã xác nhận bình luận." />}
    <AppButton icon="refresh" title="Làm mới bình luận" variant="secondary" disabled={query.isFetching} onPress={() => void query.refetch()} />
    {query.error && <ErrorState message={socialError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}
    {query.isPending ? <LoadingState /> : !query.error && !rows.length ? <EmptyState title="Chưa có bình luận" /> : null}
    {rows.map((comment, i) => <CommentRow key={`${comment.comment_id ?? "missing"}:${i}`} owner={owner} postId={postId} comment={comment} />)}
    {query.hasNextPage && <AppButton icon="plus" title="Tải thêm bình luận" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
  </ScreenContainer>;
}
function CommentRow({ owner, postId, comment }: { owner: string; postId: number; comment: Comment }) {
  const { colors: c } = useAppTheme(); const userId = useAuthStore(s => s.user?.userId); const mutation = useSocialWrite();
  const [editing, setEditing] = useState(false); const [content, setContent] = useState(comment.content ?? ""); const [media, setMedia] = useState(comment.media_url ?? ""); const [error, setError] = useState<string | null>(null);
  const mine = isMine(comment.author, userId) && !comment.deleted && comment.comment_id != null;
  return <AppCard><AuthorLine author={comment.author} date={comment.created_at} />
    {comment.deleted ? <Text style={{ color: c.textMuted }}>Bình luận đã bị xóa</Text> : editing ? <>
      <AppTextInput label="Sửa bình luận" multiline value={content} editable={!mutation.isPending} onChangeText={setContent} />
      <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 12 }}>{countWords(content)}/500 từ</Text>
      <SocialImage uri={media} />{media && <AppButton title="Gỡ ảnh bình luận hiện có" variant="ghost" disabled={mutation.isPending} onPress={() => setMedia("")} />}
      <AppButton icon="check" title="Lưu bình luận" loading={mutation.isPending} disabled={mutation.isPending} onPress={() => {
        const parsed = commentWriteSchema.safeParse({ content, media_url: media }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
        mutation.mutate({ owner, action: { kind: "updateComment", postId, comment, content, mediaUrl: media } }, { onSuccess: () => { if (owner === questionBankScope()) setEditing(false); } });
      }} /><AppButton icon="close" title="Hủy sửa" variant="ghost" disabled={mutation.isPending} onPress={() => setEditing(false)} />
    </> : <><Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>{comment.content}</Text><SocialImage uri={comment.media_url} /></>}
    {comment.comment_id != null && <AppButton title={`Xem / trả lời${comment.reply_count != null ? ` (${comment.reply_count})` : ""}`} variant="secondary" onPress={() => router.push({ pathname: "/social/comments", params: { postId: String(postId), parentId: String(comment.comment_id) } })} />}
    {mine && !editing && <View style={{ gap: 8 }}><AppButton icon="edit" title="Sửa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { setContent(comment.content ?? ""); setMedia(comment.media_url ?? ""); setEditing(true); setError(null); mutation.reset(); }} />
      <AppButton icon="trash" title="Xóa bình luận" variant="danger" loading={mutation.isPending} disabled={mutation.isPending} onPress={() => Alert.alert("Xóa bình luận?", "Chỉ xóa sau khi server xác nhận.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "deleteComment", postId, comment } }); } }])} />
    </View>}
    <Feedback tone="error" message={error || (mutation.error ? socialError(mutation.error) : null)} />
  </AppCard>;
}
