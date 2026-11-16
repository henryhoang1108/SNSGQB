import { useRef, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { AppButton, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useComments, useSocialWrite } from "./queries";
import { commentWriteSchema, isMine, type Comment } from "./model";
import { countWords } from "./content";
import { socialError } from "./service";
import { AuthorLine, SocialImage } from "./components";

export function CommentsPanel({ owner, postId, initialParentId }: { owner: string; postId: number; initialParentId?: number }) {
  const [thread, setThread] = useState<{ id: number; comment?: Comment } | null>(initialParentId == null ? null : { id: initialParentId });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftKey = String(thread?.id ?? "root");
  const { colors: c } = useAppTheme();
  return <View style={{ flex: 1 }}>
    {thread && <View style={{ padding: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: c.divider }}><AppButton compact icon="comment" title="Quay lại tất cả bình luận" variant="ghost" onPress={() => setThread(null)} />{thread.comment?.content && <Text numberOfLines={3} style={{ paddingHorizontal: 12, color: c.textMuted, lineHeight: 21 }}>{thread.comment.author?.full_name ? `${thread.comment.author.full_name}: ` : ""}{thread.comment.content}</Text>}</View>}
    <CommentThread key={`${owner}:${postId}:${thread?.id ?? "root"}`} owner={owner} postId={postId} parentId={thread?.id} draft={drafts[draftKey] ?? ""} onDraftChange={value => setDrafts(values => ({ ...values, [draftKey]: value }))} onReply={comment => { if (comment.comment_id != null) setThread({ id: comment.comment_id, comment }); }} />
  </View>;
}

export function CommentThread({ owner, postId, parentId, onReply, draft, onDraftChange }: { owner: string; postId: number; parentId?: number; onReply: (comment: Comment) => void; draft?: string; onDraftChange?: (value: string) => void }) {
  const { colors: c } = useAppTheme(); const query = useComments(postId, parentId); const mutation = useSocialWrite();
  const [localContent, setLocalContent] = useState(""); const [error, setError] = useState<string | null>(null); const sending = useRef(false);
  const content = draft ?? localContent;
  const setContent = (value: string) => { if (onDraftChange) onDraftChange(value); else setLocalContent(value); };
  const seen = new Set<number>();
  const denied = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0);
  const rows = denied ? [] : (query.data?.pages.flatMap(p => p.items ?? []) ?? []).filter(row => row.comment_id == null || (!seen.has(row.comment_id) && !!seen.add(row.comment_id)));
  return <View style={{ flex: 1 }}>
    <FlatList data={rows} keyExtractor={(comment, i) => `${comment.comment_id ?? "missing"}:${i}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingBottom: 14 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
      ListHeaderComponent={query.error ? <ErrorState message={socialError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} /> : undefined}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={parentId == null ? "Chưa có bình luận" : "Chưa có phản hồi"} />}
      renderItem={({ item }) => <CommentRow owner={owner} postId={postId} comment={item} onReply={onReply} />}
      ListFooterComponent={query.hasNextPage ? <AppButton compact icon="plus" title="Tải thêm bình luận" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <View style={{ padding: 14, gap: 7, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.divider }}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}><View style={{ flex: 1 }}><AppTextInput label={parentId == null ? "Viết bình luận" : "Viết phản hồi"} placeholder={parentId == null ? "Chia sẻ ý kiến của bạn…" : "Nhập phản hồi…"} multiline scrollEnabled style={{ maxHeight: 110 }} value={content} editable={!mutation.isPending && !denied} onChangeText={value => { setContent(value); setError(null); mutation.reset(); }} /></View>
        <AppButton compact iconOnly icon="send" title="Gửi bình luận" loading={mutation.isPending} disabled={mutation.isPending || denied || !content.trim()} onPress={() => {
          if (sending.current || mutation.isPending || denied || owner !== questionBankScope()) return;
          const parsed = commentWriteSchema.safeParse({ content }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
          sending.current = true;
          mutation.mutate({ owner, action: { kind: "comment", postId, parentId, content } }, { onSuccess: () => { if (owner === questionBankScope()) setContent(""); }, onSettled: () => { sending.current = false; } });
        }} />
      </View>
      <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 11, textAlign: "right" }}>{countWords(content)}/500 từ</Text>
      <Feedback tone="error" message={error || (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
    </View>
  </View>;
}

export function CommentRow({ owner, postId, comment, onReply }: { owner: string; postId: number; comment: Comment; onReply: (comment: Comment) => void }) {
  const { colors: c } = useAppTheme(); const userId = useAuthStore(s => s.user?.userId); const mutation = useSocialWrite();
  const [menu, setMenu] = useState(false); const [editing, setEditing] = useState(false); const [content, setContent] = useState(comment.content ?? ""); const [media, setMedia] = useState(comment.media_url ?? ""); const [error, setError] = useState<string | null>(null); const saving = useRef(false);
  const mine = isMine(comment.author, userId) && !comment.deleted && comment.comment_id != null;
  return <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 9 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><AuthorLine author={comment.author} date={comment.created_at} /></View>
      {mine && !editing && <AppButton compact iconOnly icon="more" title="Tùy chọn bình luận" variant="ghost" onPress={() => setMenu(value => !value)} />}
    </View>
    <View style={{ marginLeft: 46, padding: 14, backgroundColor: c.surfaceMuted, borderRadius: 20, gap: 8 }}>
      {comment.deleted ? <Text style={{ color: c.textMuted }}>Bình luận đã bị xóa</Text> : editing ? <>
        <AppTextInput label="Sửa bình luận" multiline value={content} editable={!mutation.isPending} onChangeText={setContent} />
        <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 12 }}>{countWords(content)}/500 từ</Text>
        <SocialImage uri={media} />{media && <AppButton compact title="Gỡ ảnh bình luận hiện có" variant="ghost" disabled={mutation.isPending} onPress={() => setMedia("")} />}
        <AppButton compact icon="check" title="Lưu bình luận" loading={mutation.isPending} disabled={mutation.isPending} onPress={() => {
          if (saving.current || mutation.isPending || owner !== questionBankScope()) return;
          const parsed = commentWriteSchema.safeParse({ content, media_url: media }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
          saving.current = true;
          mutation.mutate({ owner, action: { kind: "updateComment", postId, comment, content, mediaUrl: media } }, { onSuccess: () => { if (owner === questionBankScope()) setEditing(false); }, onSettled: () => { saving.current = false; } });
        }} /><AppButton compact icon="close" title="Hủy sửa" variant="ghost" disabled={mutation.isPending} onPress={() => setEditing(false)} />
      </> : <><Text selectable style={{ color: c.textPrimary, lineHeight: 23 }}>{comment.content}</Text><SocialImage uri={comment.media_url} /></>}
    </View>
    {menu && mine && !editing && <View accessibilityLabel="Thao tác bình luận" style={{ marginLeft: 46, borderWidth: 1, borderColor: c.divider, borderRadius: 18, padding: 6, gap: 4 }}>
      <AppButton compact icon="edit" title="Sửa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { if (owner !== questionBankScope()) return; setMenu(false); setContent(comment.content ?? ""); setMedia(comment.media_url ?? ""); setEditing(true); setError(null); mutation.reset(); }} />
      <AppButton compact icon="trash" title="Xóa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { setMenu(false); Alert.alert("Xóa bình luận?", "Chỉ xóa sau khi server xác nhận.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "deleteComment", postId, comment } }); } }]); }} />
    </View>}
    {comment.comment_id != null && !comment.deleted && !editing && <AppButton compact iconOnly icon="reply" title={`Trả lời${comment.reply_count != null ? ` (${comment.reply_count})` : ""}`} variant="ghost" style={{ alignSelf: "flex-start", marginLeft: 46 }} onPress={() => onReply(comment)} />}
    <Feedback tone="error" message={error || (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
  </View>;
}
