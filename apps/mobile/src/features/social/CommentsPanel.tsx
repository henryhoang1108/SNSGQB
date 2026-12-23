import { useRef, useState } from "react";
import { scheduleUndoable, useUndoHidden } from "@/store/undo.store";
import { enqueue, removeSyncItem, retrySyncItem, useMySyncItems } from "@/offline/sync-queue";
import { useNetworkStore } from "@/store/network.store";
import { showToast } from "@/components/Toast";
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, AppTextInput, Avatar, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { Icon } from "@/components/design";
import { formatDateTime, formatRelativeTime } from "@/utils/date-time";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { resetCommentSort, useComments, useLinkedCommentParent, useSocialWrite } from "./queries";
import { commentWriteSchema, isMine, isUnavailableComment, matchesCommentTarget, type Comment, type CommentTarget, type CommentSort } from "./model";
import { countWords } from "./content";
import { socialError } from "./service";
import { SocialImage } from "./components";
import { CommentAttachment, CommentImageButton, CommentImagePreview, useCommentUpload } from "./CommentAttachment";
import { confirmDiscardChanges } from "@/hooks/useUnsavedChanges";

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
    {thread && <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: c.divider }}>
      <AppButton compact icon="back" title={threads.length === 1 ? "Quay lại tất cả bình luận" : "Quay lại phản hồi trước"} variant="ghost" style={{ alignSelf: "flex-start" }} onPress={() => setThreads(previous => previous.slice(0, -1))} />
      {parent && <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 4 }}>
        <Avatar uri={parent.author?.avatar_url} name={parent.author?.full_name} size={30} />
        <View style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: c.surfaceMuted, gap: 2 }}>
          <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 13, fontWeight: "700" }}>{parent.author?.full_name ?? "Thành viên"}</Text>
          <Text numberOfLines={3} style={{ color: isUnavailableComment(parent) ? c.textMuted : c.textPrimary, fontSize: 14, lineHeight: 20, fontStyle: isUnavailableComment(parent) ? "italic" : "normal" }}>
            {isUnavailableComment(parent) ? (parent.deleted ? "Bình luận đã bị xóa" : "Bình luận đã bị ẩn") : parent.content || "Bình luận có ảnh"}</Text>
        </View>
      </View>}
    </View>}
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 4 }}>
      <Text style={{ flex: 1, color: c.textMuted, fontSize: 12, fontWeight: "600" }}>{thread ? "PHẢN HỒI" : "BÌNH LUẬN"}</Text>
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

/** Comments written offline for this thread, shown above the list until they are sent. */
function QueuedComments({ target, parentId }: { target: CommentTarget; parentId?: number }) {
  const { colors: c } = useAppTheme(); const me = useAuthStore(state => state.user);
  const items = useMySyncItems().filter(item => item.kind === "comment" && item.target.type === target.type && item.target.id === target.id
    && (item.parent?.comment_id ?? undefined) === parentId);
  if (!items.length) return null;
  return <View style={{ gap: 8, paddingHorizontal: 14, paddingVertical: 8 }}>
    {items.map(item => item.kind === "comment" && <View key={item.id} style={{ flexDirection: "row", gap: 10, opacity: item.error ? 1 : 0.65 }}>
      <Avatar uri={me?.avatarUrl} name={me?.fullName} size={32} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ padding: 10, borderRadius: 16, backgroundColor: c.surfaceMuted, gap: 3 }}>
          <Text style={{ color: c.textPrimary, fontWeight: "700", fontSize: 13 }}>{me?.fullName ?? "Bạn"}</Text>
          {!!item.content && <Text style={{ color: c.textPrimary, fontSize: 14.5, lineHeight: 20 }}>{item.content}</Text>}
          {!!item.mediaUrl && <Text style={{ color: c.textMuted, fontSize: 12 }}>Kèm 1 ảnh</Text>}
        </View>
        <Text style={{ color: item.error ? c.danger : c.textMuted, fontSize: 12 }}>{item.error ? `Chưa gửi được · ${item.error}` : "Đang chờ mạng · sẽ tự gửi"}</Text>
        {item.error && <View style={{ flexDirection: "row", gap: 4 }}>
          <AppButton compact title="Thử lại" variant="ghost" onPress={() => retrySyncItem(item.id)} />
          <AppButton compact title="Xóa" variant="ghost" onPress={() => Alert.alert("Xóa bình luận chưa gửi?", "Bình luận này sẽ không được gửi nữa.", [
            { text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => removeSyncItem(item.id) }])} />
        </View>}
      </View>
    </View>)}
  </View>;
}

export function CommentThread({ owner, target, parentId, parent, resolvingParent = false, sort = "newest", onReply, draft, onDraftChange, draftMedia, onDraftMediaChange }: {
  owner: string; target: CommentTarget; parentId?: number; parent?: Comment; resolvingParent?: boolean; sort?: CommentSort; onReply: (comment: Comment) => void;
  draft?: string; onDraftChange?: (value: string) => void; draftMedia?: string; onDraftMediaChange?: (value: string) => void;
}) {
  const { colors: c } = useAppTheme(); const query = useComments(target, parentId, sort, parent, !resolvingParent); const mutation = useSocialWrite();
  const me = useAuthStore(state => state.user);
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
  const offline = useNetworkStore(state => state.online) === false;
  const rows = denied ? [] : (query.data?.pages.flatMap(p => p.items ?? []) ?? (query.error || sort !== "newest" ? [] : parent?.replies ?? [])).filter(row => row.comment_id == null || (!seen.has(row.comment_id) && !!seen.add(row.comment_id)));
  return <View style={{ flex: 1 }}>
    <FlatList data={rows} keyExtractor={(comment, i) => comment.comment_id?.toString() ?? `missing:${i}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingTop: 4, paddingBottom: 14 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
      ListHeaderComponent={query.error && !(offline && query.data) ? <ErrorState message={socialError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />
        : <QueuedComments target={target} parentId={parentId} />}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={parentId == null ? "Chưa có bình luận" : "Chưa có phản hồi"} description={canWrite ? (parentId == null ? "Hãy là người đầu tiên chia sẻ ý kiến." : "Viết phản hồi đầu tiên ở ô bên dưới.") : undefined} />}
      renderItem={({ item }) => <CommentRow owner={owner} target={target} comment={item} onReply={onReply} />}
      ListFooterComponent={query.hasNextPage ? <AppButton compact icon="plus" title="Tải thêm bình luận" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, gap: 8, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.divider }}>
      {parentId != null && !parent && !denied && !resolvingParent && <Feedback tone="info" message="Mở bình luận cha từ danh sách để gửi phản hồi." />}
      {canWrite && <CommentImagePreview uri={media} busy={busy} onRemove={() => setMedia("")} />}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
        <Avatar uri={me?.avatarUrl} name={me?.fullName} size={34} />
        <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", minHeight: 40, paddingLeft: 14, paddingRight: 3, borderRadius: 20, backgroundColor: c.surfaceMuted }}>
          <View style={{ flex: 1 }}><AppTextInput bare label={parentId == null ? "Viết bình luận" : "Viết phản hồi"} placeholder={!canWrite ? "Không thể bình luận lúc này" : parentId == null ? "Viết bình luận…" : `Trả lời ${parent?.author?.full_name ?? ""}…`.replace(" …", "…")}
            multiline scrollEnabled style={{ fontSize: 15, lineHeight: 20, minHeight: 40, maxHeight: 110, paddingVertical: 10 }} value={content} editable={!busy && canWrite}
            onChangeText={value => { setContent(value); setError(null); mutation.reset(); }} /></View>
          {canWrite && <View style={{ paddingBottom: 3 }}><CommentImageButton uploading={upload.uploading} disabled={busy} hasImage={!!media} onChoose={upload.choose} /></View>}
        </View>
        <AppButton compact iconOnly icon="send" title={offline ? "Gửi khi có mạng" : "Gửi bình luận"} loading={mutation.isPending} disabled={busy || !canWrite || (!content.trim() && !media)} style={{ borderRadius: 20 }} onPress={() => {
          if (sending.current || busy || upload.pending.current || !canWrite || owner !== questionBankScope()) return;
          const parsed = commentWriteSchema.safeParse({ content, media_url: media || undefined }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
          // Offline: keep it on this device and send it, once, when the network is back.
          if (offline) {
            enqueue({ kind: "comment", target, content: parsed.data.content ?? content, ...(parent ? { parent } : {}), ...(media ? { mediaUrl: media } : {}) });
            setContent(""); setMedia(""); setError(null); showToast("Đã lưu bình luận · sẽ gửi khi có mạng", "info"); return;
          }
          sending.current = true;
          mutation.mutate({ owner, action: { kind: "comment", target, parent, content, ...(media ? { mediaUrl: media } : {}) } }, { onSuccess: () => { if (owner === questionBankScope()) { setContent(""); setMedia(""); } }, onSettled: () => { sending.current = false; } });
        }} />
      </View>
      {countWords(content) > 400 && <Text style={{ color: countWords(content) > 500 ? c.danger : c.warning, fontSize: 11, textAlign: "right" }}>{countWords(content)}/500 từ</Text>}
      <Feedback tone="error" message={error || (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
    </View>
  </View>;
}

export function CommentRow({ owner, target, comment, onReply }: { owner: string; target: CommentTarget; comment: Comment; onReply: (comment: Comment) => void }) {
  const { colors: c } = useAppTheme(); const userId = useAuthStore(s => s.user?.userId); const mutation = useSocialWrite();
  const undoHidden = useUndoHidden(comment.comment_id != null ? `comment:${comment.comment_id}` : null);
  const [menu, setMenu] = useState(false); const [editing, setEditing] = useState(false); const [content, setContent] = useState(comment.content ?? ""); const [media, setMedia] = useState(comment.media_url ?? ""); const [error, setError] = useState<string | null>(null); const saving = useRef(false);
  const upload = useCommentUpload(owner, setMedia, setError);
  const unavailable = isUnavailableComment(comment);
  const mine = isMine(comment.author, userId) && !unavailable && comment.comment_id != null;
  const canReport = !mine && !unavailable && comment.comment_id != null && userId != null;
  const busy = mutation.isPending || upload.uploading;
  const author = comment.author;
  const openAuthor = author?.user_id != null && author.user_id > 0 ? () => router.push({ pathname: "/social/user", params: { userId: String(author.user_id) } }) : undefined;
  const replies = comment.reply_count ?? comment.replies?.length ?? 0;
  const time = formatRelativeTime(comment.created_at);
  if (undoHidden) return null;
  return <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 14, paddingVertical: 7 }}>
    <Pressable accessibilityRole={openAuthor ? "button" : undefined} accessibilityLabel={`Xem hồ sơ ${author?.full_name ?? "tác giả"}`} disabled={!openAuthor} onPress={openAuthor}>
      <Avatar uri={author?.avatar_url} frameUri={author?.frame_url} name={author?.full_name} size={34} />
    </Pressable>
    <View style={{ flex: 1, gap: 4 }}>
      {editing ? <View style={{ padding: 12, borderRadius: 16, gap: 8, borderWidth: 1, borderColor: c.primaryDark, backgroundColor: c.surface }}>
        <AppTextInput label="Sửa bình luận" multiline value={content} editable={!mutation.isPending} onChangeText={setContent} />
        <Text style={{ color: countWords(content) > 500 ? c.danger : c.textMuted, fontSize: 12 }}>{countWords(content)}/500 từ</Text>
        <CommentAttachment uri={media} busy={busy} uploading={upload.uploading} onChoose={upload.choose} onRemove={() => setMedia("")} />
        <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}>
          <AppButton compact icon="close" title="Hủy sửa" variant="ghost" disabled={busy} onPress={() => confirmDiscardChanges(content !== (comment.content ?? "") || media !== (comment.media_url ?? ""), () => { setEditing(false); setContent(comment.content ?? ""); setMedia(comment.media_url ?? ""); })} />
          <AppButton compact icon="check" title="Lưu bình luận" loading={mutation.isPending} disabled={busy} onPress={() => {
            if (saving.current || busy || upload.pending.current || !mine || owner !== questionBankScope()) return;
            const parsed = commentWriteSchema.safeParse({ content, media_url: media }); if (!parsed.success) { setError(socialError(parsed.error)); return; }
            saving.current = true;
            mutation.mutate({ owner, action: { kind: "updateComment", target, comment, content, ...(media === (comment.media_url ?? "") ? {} : { mediaUrl: media }) } }, { onSuccess: () => { if (owner === questionBankScope()) setEditing(false); }, onSettled: () => { saving.current = false; } });
          }} />
        </View>
      </View> : <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
        <Pressable accessibilityLabel={unavailable ? undefined : `${author?.full_name ?? "Thành viên"}: ${comment.content ?? "ảnh"}`} disabled={!mine && !canReport} delayLongPress={350} onLongPress={() => setMenu(true)}
          style={{ flexShrink: 1, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: c.surfaceMuted, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, color: c.textPrimary, fontSize: 13, fontWeight: "700" }}>{author?.full_name ?? "Thành viên"}</Text>
            {author?.role === "LECTURER" && <View style={{ flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 5, height: 16, borderRadius: 8, backgroundColor: c.primarySoft }}>
              <Icon name="school" size={10} color={c.primaryDark} /><Text style={{ color: c.primaryDark, fontSize: 9, fontWeight: "700" }}>Giảng viên</Text>
            </View>}
          </View>
          {unavailable ? <Text style={{ color: c.textMuted, fontSize: 14, fontStyle: "italic" }}>{comment.deleted ? "Bình luận đã bị xóa" : "Bình luận đã bị ẩn"}</Text>
            : comment.content ? <Text selectable style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}>{comment.content}</Text> : null}
        </Pressable>
        {(mine || canReport) && <AppButton compact iconOnly icon="more" title="Tùy chọn bình luận" variant="ghost" onPress={() => setMenu(value => !value)} />}
      </View>}
      {!editing && !unavailable && comment.media_url && <View style={{ width: 200, borderRadius: 14, overflow: "hidden" }}><SocialImage uri={comment.media_url} /></View>}
      {!editing && <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingLeft: 10 }}>
        {time && <Text accessibilityLabel={formatDateTime(comment.created_at) ?? time} style={{ color: c.textMuted, fontSize: 12 }}>{time}</Text>}
        {comment.comment_id != null && !unavailable && <TextAction title={`Trả lời${comment.reply_count != null ? ` (${comment.reply_count})` : ""}`} label="Trả lời" onPress={() => onReply(comment)} />}
      </View>}
      {menu && canReport && !editing && <View accessibilityLabel="Thao tác bình luận" style={{ flexDirection: "row", alignSelf: "flex-start", gap: 4, padding: 4, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider }}>
        <AppButton compact icon="warning" title="Báo cáo bình luận" variant="ghost" onPress={() => { setMenu(false); router.push({ pathname: "/social/report", params: { targetType: "COMMENT", targetId: String(comment.comment_id), ...(author?.user_id != null ? { authorId: String(author.user_id) } : {}) } }); }} />
      </View>}
      {menu && mine && !editing && <View accessibilityLabel="Thao tác bình luận" style={{ flexDirection: "row", alignSelf: "flex-start", gap: 4, padding: 4, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider }}>
        <AppButton compact icon="edit" title="Sửa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { if (owner !== questionBankScope()) return; setMenu(false); setContent(comment.content ?? ""); setMedia(comment.media_url ?? ""); setEditing(true); setError(null); mutation.reset(); }} />
        <AppButton compact icon="trash" title="Xóa bình luận" variant="ghost" disabled={mutation.isPending} onPress={() => { setMenu(false); Alert.alert("Xóa bình luận?", "Bình luận sẽ bị xóa vĩnh viễn.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => {
          if (owner !== questionBankScope() || comment.comment_id == null) return;
          scheduleUndoable({ key: `comment:${comment.comment_id}`, label: "Đã xóa bình luận",
            commit: () => mutation.mutateAsync({ owner, action: { kind: "deleteComment", target, comment } }).then(() => true, () => false),
            onFail: () => showToast("Chưa xóa được bình luận. Vui lòng thử lại.", "error") });
        } }]); }} />
      </View>}
      {comment.comment_id != null && !editing && (unavailable ? (!!comment.reply_count || !!comment.has_more_replies || !!comment.replies?.length) : replies > 0 || !!comment.has_more_replies) &&
        <TextAction title={unavailable ? `Xem phản hồi${comment.reply_count != null ? ` (${comment.reply_count})` : ""}` : `Xem ${replies > 0 ? `${replies} ` : ""}phản hồi`}
          label={`↳ Xem ${replies > 0 ? `${replies} ` : ""}phản hồi`} strong onPress={() => onReply(comment)} />}
      <Feedback tone="error" message={error || (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
    </View>
  </View>;
}

function TextAction({ title, label, onPress, strong = false }: { title: string; label?: string; onPress: () => void; strong?: boolean }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingLeft: strong ? 10 : 0 })}>
    <Text style={{ color: strong ? c.primaryDark : c.textMuted, fontSize: 12, fontWeight: "700" }}>{label ?? title}</Text>
  </Pressable>;
}
