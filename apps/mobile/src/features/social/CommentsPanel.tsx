import { useRef, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { AppButton, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { resetCommentSort, useComments, useLinkedCommentParent, useSocialWrite } from "./queries";
import { commentWriteSchema, isMine, isUnavailableComment, matchesCommentTarget, type Comment, type CommentTarget, type CommentSort } from "./model";
import { countWords } from "./content";
import { socialError } from "./service";
import { AuthorLine, SocialImage } from "./components";
import { CommentAttachment, useCommentUpload } from "./CommentAttachment";

export function CommentsPanel({ owner, target, initialParentId }: { owner: string; target: CommentTarget; initialParentId?: number }) {
  const [threads, setThreads] = useState<{ id: number; comment?: Comment }[]>(initialParentId == null ? [] : [{ id: initialParentId }]);
  const [sort, setSort] = useState<CommentSort>("newest");
  const [drafts, setDrafts] = useState<Record<string, { content?: string; media?: string }>>({});
  const thread = threads.at(-1);
  const linkedParent = useLinkedCommentParent(owner, target, thread && !thread.comment ? thread.id : undefined);
  const parent = thread?.comment ?? linkedParent.data ?? undefined;
  const draftKey = String(thread?.id ?? "root");
  const { colors: c } = useAppTheme();
  function selectSort(value: CommentSort) {
    if (value === sort || owner !== questionBankScope()) return;
    void resetCommentSort(owner, target, thread?.id, value);
    setSort(value);
  }
  return <View style={{ flex: 1 }}>
    {thread && <View style={{ padding: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: c.divider }}>
      <AppButton compact icon="comment" title={threads.length === 1 ? "Quay lại tất cả bình luận" : "Quay lại phản hồi trước"} variant="ghost" onPress={() => setThreads(previous => previous.slice(0, -1))} />
      {parent?.content && !isUnavailableComment(parent) && <Text numberOfLines={3} style={{ paddingHorizontal: 12, color: c.textMuted }}>{parent.content}</Text>}
    </View>}
    <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 14 }}>
      <AppButton compact title="Mới nhất" variant="ghost" selected={sort === "newest"} onPress={() => selectSort("newest")} />
      <AppButton compact title="Cũ nhất" variant="ghost" selected={sort === "oldest"} onPress={() => selectSort("oldest")} />
    </View>
    <CommentThread key={draftKey} owner={owner} target={target} parentId={thread?.id} parent={parent} resolvingParent={!!thread && !thread.comment && linkedParent.isLoading} sort={sort}
      draft={drafts[draftKey]?.content ?? ""} draftMedia={drafts[draftKey]?.media ?? ""}
      onDraftChange={content => setDrafts(values => ({ ...values, [draftKey]: { ...values[draftKey], content } }))}
      onDraftMediaChange={media => setDrafts(values => ({ ...values, [draftKey]: { ...values[draftKey], media } }))}
      onReply={comment => {
        if (comment.comment_id != null && matchesCommentTarget(comment, target)) {
          const id = comment.comment_id;
          setThreads(previous => previous.some(entry => entry.id === id) ? previous : [...previous, { id, comment }]);
        }
      }} />
  </View>;
}

export function CommentThread({ owner, target, parentId, parent, resolvingParent = false, sort = "newest", onReply, draft, onDraftChange, draftMedia, onDraftMediaChange }: {
  owner: string; target: CommentTarget; parentId?: number; parent?: Comment; resolvingParent?: boolean; sort?: CommentSort; onReply: (comment: Comment) => void;
  draft?: string; onDraftChange?: (value: string) => void; draftMedia?: string; onDraftMediaChange?: (value: string) => void;
}) {
  const { colors: c } = useAppTheme(); const query = useComments(target, parentId, sort, parent, !resolvingParent); const mutation = useSocialWrite();
  const [localContent, setLocalContent] = useState(""); const [error, setError] = useState<string | null>(null); const sending = useRef(false);
  const content = draft ?? localContent;
  const setContent = (value: string) => { if (onDraftChange) onDraftChange(value); else setLocalContent(value); };
  const [localMedia, setLocalMedia] = useState("");
  const media = draftMedia ?? localMedia;
  const setMedia = onDraftMediaChange ?? setLocalMedia;
  const upload = useCommentUpload(owner, setMedia, setError);
  const seen = new Set<number>();
  const denied = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0);
  const canWrite = !denied && (parentId == null || (parent?.comment_id === parentId && matchesCommentTarget(parent, target) && !isUnavailableComment(parent)));
  const busy = mutation.isPending || upload.uploading;
  const rows = denied ? [] : (query.data?.pages.flatMap(p => p.items ?? []) ?? (query.error || sort !== "newest" ? [] : parent?.replies ?? [])).filter(row => row.comment_id == null || (!seen.has(row.comment_id) && !!seen.add(row.comment_id)));
  return <View style={{ flex: 1 }}>
    <FlatList data={rows} keyExtractor={(comment, i) => comment.comment_id?.toString() ?? `missing:${i}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingBottom: 14 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
      ListHeaderComponent={query.error ? <ErrorState message={socialError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} /> : undefined}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={parentId == null ? "Chưa có bình luận" : "Chưa có phản hồi"} />}
      renderItem={({ item }) => <CommentRow owner={owner} target={target} comment={item} onReply={onReply} />}
      ListFooterComponent={query.hasNextPage ? <AppButton compact icon="plus" title="Tải thêm bình luận" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <View style={{ padding: 14, gap: 7, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.divider }}>
      {parentId != null && !parent && !denied && !resolvingParent && <Feedback tone="info" message="Mở bình luận cha từ danh sách để gửi phản hồi." />}
      {canWrite && <CommentAttachment uri={media} busy={busy} uploading={upload.uploading} onChoose={upload.choose} onRemove={() => setMedia("")} />}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}><View style={{ flex: 1 }}><AppTextInput label={parentId == null ? "Viết bình luận" : "Viết phản hồi"} placeholder={parentId == null ? "Chia sẻ ý kiến của bạn…" : "Nhập phản hồi…"} multiline scrollEnabled style={{ maxHeight: 110 }} value={content} editable={!busy && canWrite} onChangeText={value => { setContent(value); setError(null); mutation.reset(); }} /></View>
        <AppButton compact iconOnly icon="send" title="Gửi bình luận" loading={mutation.isPending} disabled={busy || !canWrite || (!content.trim() && !media)} onPress={() => {
          if (sending.current || busy || upload.pending.current || !canWrite || owner !== questionBankScope()) return;
          const parsed = commentWriteSchema.safeParse({ content, media_url: media || undefined }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
          sending.current = true;
          mutation.mutate({ owner, action: { kind: "comment", target, parent, content, ...(media ? { mediaUrl: media } : {}) } }, { onSuccess: () => { if (owner === questionBankScope()) { setContent(""); setMedia(""); } }, onSettled: () => { sending.current = false; } });
        }} />
      </View>
      <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 11, textAlign: "right" }}>{countWords(content)}/500 từ</Text>
      <Feedback tone="error" message={error || (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
    </View>
  </View>;
}

export function CommentRow({ owner, target, comment, onReply }: { owner: string; target: CommentTarget; comment: Comment; onReply: (comment: Comment) => void }) {
  const { colors: c } = useAppTheme(); const userId = useAuthStore(s => s.user?.userId); const mutation = useSocialWrite();
  const [menu, setMenu] = useState(false); const [editing, setEditing] = useState(false); const [content, setContent] = useState(comment.content ?? ""); const [media, setMedia] = useState(comment.media_url ?? ""); const [error, setError] = useState<string | null>(null); const saving = useRef(false);
  const upload = useCommentUpload(owner, setMedia, setError);
  const unavailable = isUnavailableComment(comment);
  const mine = isMine(comment.author, userId) && !unavailable && comment.comment_id != null;
  const busy = mutation.isPending || upload.uploading;
  return <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 9 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><AuthorLine author={comment.author} date={comment.created_at} /></View>
      {mine && !editing && <AppButton compact iconOnly icon="more" title="Tùy chọn bình luận" variant="ghost" onPress={() => setMenu(value => !value)} />}
    </View>
    <View style={{ marginLeft: 46, padding: 14, backgroundColor: c.surfaceMuted, borderRadius: 20, gap: 8 }}>
      {unavailable ? <Text style={{ color: c.textMuted }}>{comment.deleted ? "Bình luận đã bị xóa" : "Bình luận đã bị ẩn"}</Text> : editing ? <>
        <AppTextInput label="Sửa bình luận" multiline value={content} editable={!mutation.isPending} onChangeText={setContent} />
        <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 12 }}>{countWords(content)}/500 từ</Text>
        <CommentAttachment uri={media} busy={busy} uploading={upload.uploading} onChoose={upload.choose} onRemove={() => setMedia("")} />
        <AppButton compact icon="check" title="Lưu bình luận" loading={mutation.isPending} disabled={busy} onPress={() => {
          if (saving.current || busy || upload.pending.current || !mine || owner !== questionBankScope()) return;
          const parsed = commentWriteSchema.safeParse({ content, media_url: media }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
          saving.current = true;
          mutation.mutate({ owner, action: { kind: "updateComment", target, comment, content, ...(media === (comment.media_url ?? "") ? {} : { mediaUrl: media }) } }, { onSuccess: () => { if (owner === questionBankScope()) setEditing(false); }, onSettled: () => { saving.current = false; } });
        }} /><AppButton compact icon="close" title="Hủy sửa" variant="ghost" disabled={busy} onPress={() => setEditing(false)} />
      </> : <><Text selectable style={{ color: c.textPrimary, lineHeight: 23 }}>{comment.content}</Text><SocialImage uri={comment.media_url} /></>}
    </View>
    {menu && mine && !editing && <View accessibilityLabel="Thao tác bình luận" style={{ marginLeft: 46, borderWidth: 1, borderColor: c.divider, borderRadius: 18, padding: 6, gap: 4 }}>
      <AppButton compact icon="edit" title="Sửa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { if (owner !== questionBankScope()) return; setMenu(false); setContent(comment.content ?? ""); setMedia(comment.media_url ?? ""); setEditing(true); setError(null); mutation.reset(); }} />
      <AppButton compact icon="trash" title="Xóa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { setMenu(false); Alert.alert("Xóa bình luận?", "Chỉ xóa sau khi server xác nhận.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "deleteComment", target, comment } }); } }]); }} />
    </View>}
    {comment.comment_id != null && (!unavailable || !!comment.reply_count || !!comment.replies?.length) && !editing && <AppButton compact iconOnly icon="reply" title={`${unavailable ? "Xem phản hồi" : "Trả lời"}${comment.reply_count != null ? ` (${comment.reply_count})` : ""}`} variant="ghost" style={{ alignSelf: "flex-start", marginLeft: 46 }} onPress={() => onReply(comment)} />}
    <Feedback tone="error" message={error || (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
  </View>;
}
