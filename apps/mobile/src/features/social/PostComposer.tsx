import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { LeafSprig } from "@/components/ReferenceArtwork";
import { router, useIsFocused, useLocalSearchParams, usePreventRemove } from "expo-router";
import { AppButton, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { usePost, useSocialOwner, useSocialWrite } from "./queries";
import { createPostSchema, isMine, postWriteSchema, type Media, type Post, type PostWrite } from "./model";
import { socialError } from "./service";
import { MAX_POST_IMAGES, pickAndUploadPostImages, type ImageSource } from "./media";
import { PostBody } from "./components";
import { ComposerAttachments } from "./ComposerAttachments";
import { PostAudience, postAudiences } from "./PostAudience";
import { SocialSheet } from "./SocialSheet";
import { countWords, SOCIAL_WORD_LIMIT } from "./content";
import { LectureVideoPicker } from "./LectureVideoPicker";
export default function PostComposer() {
  const params = useLocalSearchParams<{ postId?: string | string[]; subjectId?: string | string[] }>();
  const id = routeId(params.postId); const subjectId = routeId(params.subjectId); const owner = useSocialOwner(); const query = usePost(id);
  const userId = useAuthStore(s => s.user?.userId);
  const role = useAuthStore(s => s.user?.role);
  if (params.postId != null && id == null) return <ScreenContainer><Feedback tone="error" message="ID bài viết không hợp lệ" /></ScreenContainer>;
  if (params.subjectId != null && (!subjectId || id != null || role !== "LECTURER")) return <ScreenContainer><Feedback tone="error" message="Cần chọn môn học và đăng nhập giảng viên để đăng video." /></ScreenContainer>;
  if (id != null && query.isPending) return <LoadingState />;
  if (id != null && query.error) return <ScreenContainer><ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /></ScreenContainer>;
  if (id != null && (!query.data || !isMine(query.data.author, userId) || !query.data.visibility)) return <ScreenContainer><Feedback tone="error" message="Không đủ quyền hoặc dữ liệu để sửa an toàn." /></ScreenContainer>;
  return owner ? <Composer key={`${owner}:${id ?? "new"}:${subjectId ?? ""}`} owner={owner} id={id} subjectId={subjectId} post={id == null ? undefined : query.data} /> : <LoadingState />;
}
function Composer({ owner, id, subjectId, post }: { owner: string; id: number | null; subjectId: number | null; post?: Post }) {
  const { colors: c } = useAppTheme(); const mutation = useSocialWrite();
  const viewer = useAuthStore(s => s.user); const focused = useIsFocused(); const active = useRef(focused); active.current = focused;
  const [content, setContent] = useState(post?.content ?? ""); const [visibility, setVisibility] = useState<PostWrite["visibility"]>(post?.visibility ?? "PUBLIC");
  const [media, setMedia] = useState<Media[]>(post?.media_urls ?? []); const [uploading, setUploading] = useState(false); const busy = useRef(false);
  const submitting = useRef(false); const choosingSource = useRef(false);
  const [preview, setPreview] = useState<PostWrite | null>(null);
  const reviewed = useRef<PostWrite | null>(null);
  const [error, setError] = useState<string | null>(null); const [dirty, setDirty] = useState(false); const [leaving, setLeaving] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current = focused;
    const unsub = useAuthStore.subscribe(() => { if (owner !== questionBankScope()) { reviewed.current = null; controller.current?.abort(); } });
    return () => { active.current = false; reviewed.current = null; unsub(); controller.current?.abort(); };
  }, [owner, focused]);
  usePreventRemove(dirty && !leaving && !mutation.isSuccess, ({ repeat }) => {
    if (owner !== questionBankScope()) { setLeaving(true); repeat(); return; }
    Alert.alert("Bài viết chưa lưu", "Rời màn hình sẽ bỏ nội dung đang soạn.", [{ text: "Ở lại", style: "cancel" }, { text: "Rời màn hình", onPress: () => { setLeaving(true); repeat(); } }]);
  });
  const disabled = uploading || mutation.isPending || mutation.isSuccess;
  const current = () => active.current && owner === questionBankScope();
  const lecture = subjectId != null || post?.post_type === "LEARNING_VIDEO";
  const createBody = (body: PostWrite) => subjectId == null ? body : { ...body, post_type: "LEARNING_VIDEO" as const, subject_id: subjectId };
  const closePreview = () => { reviewed.current = null; setPreview(null); };
  const changed = () => { setDirty(true); closePreview(); setError(null); mutation.reset(); };
  const imageCount = media.filter(item => item.type === "IMAGE").length;
  const words = countWords(content);
  const hasContent = !!content.trim() || media.length > 0;
  const wordHint = words > SOCIAL_WORD_LIMIT ? "Vượt giới hạn" : words === SOCIAL_WORD_LIMIT ? "Đã đạt giới hạn" :
    words >= SOCIAL_WORD_LIMIT * 0.9 ? "Gần giới hạn" : hasContent ? "Trong giới hạn" : "Chưa có nội dung";
  const wordColor = words > SOCIAL_WORD_LIMIT ? c.danger : words === SOCIAL_WORD_LIMIT ? c.success :
    words >= SOCIAL_WORD_LIMIT * 0.9 ? c.warning : hasContent ? c.success : c.textMuted;
  const canAddImage = !disabled && imageCount < MAX_POST_IMAGES;
  const addImage = (source: ImageSource) => {
    if (!current() || busy.current || !canAddImage) return;
    busy.current = true; setUploading(true); closePreview(); setError(null);
    const abort = new AbortController(); controller.current = abort;
    void pickAndUploadPostImages(owner, imageCount, abort.signal, source).then(images => {
      if (images.length && current() && !abort.signal.aborted) { setMedia(values => [...values, ...images]); changed(); }
    }).catch(e => { if (current() && !abort.signal.aborted) setError(socialError(e)); }).finally(() => {
      busy.current = false; if (controller.current === abort) controller.current = null;
      if (current()) setUploading(false);
    });
  };
  const chooseSource = () => {
    if (!current() || !canAddImage || busy.current || choosingSource.current) return;
    choosingSource.current = true; Keyboard.dismiss();
    const choose = (source: ImageSource) => { choosingSource.current = false; addImage(source); };
    Alert.alert("Thêm ảnh", `Có thể thêm ${MAX_POST_IMAGES - imageCount} ảnh · 4 MB/ảnh`, [
      { text: "Chọn ảnh từ thư viện", onPress: () => choose("library") },
      { text: "Chụp ảnh", onPress: () => choose("camera") },
      { text: "Hủy", style: "cancel", onPress: () => { choosingSource.current = false; } },
    ], { cancelable: true, onDismiss: () => { choosingSource.current = false; } });
  };
  const submit = () => {
    if (!current() || disabled || busy.current || submitting.current || !preview || reviewed.current !== preview) return;
    const parsed = postWriteSchema.safeParse(preview);
    if (!parsed.success) { setError(socialError(parsed.error)); return; }
    submitting.current = true;
    mutation.mutate({ owner, action: id == null ? { kind: "createPost", body: createBody(parsed.data) } : { kind: "updatePost", postId: id, body: parsed.data } }, {
      onSuccess: result => {
        if (!current()) return;
        setDirty(false); setLeaving(true); closePreview();
        const postId = id ?? (result.kind === "createPost" ? result.data.post_id : undefined);
        if (postId != null) router.replace({ pathname: "/social/post", params: { postId: String(postId) } });
      },
      onSettled: () => { submitting.current = false; },
    });
  };
  const mutationError = mutation.error ? socialError(mutation.error) : null;
  if (!viewer || !current()) return <LoadingState />;
  return <ScreenContainer>
    <PostAudience value={visibility} disabled={disabled} onChange={value => { if (current() && !disabled) { setVisibility(value); changed(); } }} />
    <AppTextInput label="Nội dung bài viết" placeholder="Chia sẻ câu hỏi hoặc bài viết…" style={{ minHeight: 150 }} multiline value={content} editable={!disabled} onChangeText={text => { if (current() && !disabled) { setContent(text); changed(); } }} />
    <Text accessibilityLiveRegion="polite" style={{ color: wordColor, textAlign: "right", fontSize: 12 }}>{words}/{SOCIAL_WORD_LIMIT} từ · {wordHint}</Text>
    {!!media.length && <ComposerAttachments media={media} disabled={disabled} onRemove={index => { if (current() && !disabled) { setMedia(values => values.filter((_, i) => i !== index)); changed(); } }} />}
    {lecture && viewer.role === "LECTURER" && <LectureVideoPicker owner={owner} disabled={mutation.isPending || mutation.isSuccess} hasVideo={media.some(item => item.type === "VIDEO")}
      onPending={value => { busy.current = value; setUploading(value); if (value) closePreview(); }}
      onReady={video => {
        setMedia(items => {
          const index = items.findIndex(item => item.type === "VIDEO");
          return index < 0 ? [...items, video] : items.map((item, i) => i === index ? video : item);
        });
        changed();
      }} />}
    {!lecture && <Pressable accessibilityRole="button" accessibilityLabel="Thêm ảnh (tối đa 4 ảnh, 4 MB/ảnh)" accessibilityState={{ disabled: !canAddImage, busy: uploading }} disabled={!canAddImage}
      style={{ minHeight: imageCount ? 76 : 150, padding: 16, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: c.primary, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", gap: 8, overflow: "hidden", opacity: canAddImage ? 1 : 0.55 }} onPress={chooseSource}>
      <View pointerEvents="none" style={{ position: "absolute", bottom: -14, left: -16 }}><LeafSprig /></View>
      <View pointerEvents="none" style={{ position: "absolute", top: 6, right: -18 }}><LeafSprig /></View>
      {uploading ? <ActivityIndicator color={c.primaryDark} /> : <Icon name="image" size={imageCount ? 24 : 32} color={c.primaryDark} />}
      <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{uploading ? "Đang thêm ảnh…" : imageCount === MAX_POST_IMAGES ? "Đã đủ 4 ảnh" : "Thêm ảnh"}</Text>
      {!imageCount && <Text style={{ color: c.textMuted, fontSize: 12 }}>Chọn nhiều ảnh hoặc chụp ảnh · Tối đa 4 ảnh</Text>}
    </Pressable>}
    <Feedback tone="error" message={error || mutationError} />
    {mutation.isSuccess && <Feedback tone="success" message="Đã lưu bài viết. Bạn có thể xem lại trong Bảng tin." />}
    <AppButton icon="eye" title="Xem trước bài viết" disabled={disabled} onPress={() => {
      if (!current() || disabled || busy.current || submitting.current) return;
      const parsed = postWriteSchema.safeParse({ content, visibility, media_urls: media });
      if (!parsed.success) { setError(socialError(parsed.error)); return; }
      if (subjectId != null) {
        const create = createPostSchema.safeParse(createBody(parsed.data));
        if (!create.success) { setError(socialError(create.error)); return; }
      } else if (lecture && !media.some(item => item.type === "VIDEO")) {
        setError("Bài giảng cần có video."); return;
      }
      Keyboard.dismiss(); setError(null); reviewed.current = parsed.data; setPreview(parsed.data);
    }} />
    <AppButton title="Về bảng tin" variant="ghost" onPress={() => router.replace("/(tabs)")} />
    {preview && <SocialSheet title="Xem trước bài viết" busy={mutation.isPending || submitting.current} onClose={() => { if (!submitting.current && !mutation.isPending) closePreview(); }}>
      <View style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
          <Text style={{ fontSize: 13, color: c.textMuted }}>{postAudiences.find(option => option.value === preview.visibility)?.label}</Text>
          <PostBody preview collapse={false} post={{ ...post, ...preview, author: post?.author ?? { user_id: viewer.userId, full_name: viewer.fullName, avatar_url: viewer.avatarUrl } }} />
          <Feedback tone="error" message={error || mutationError} />
        </ScrollView>
        <View style={{ padding: 16, gap: 8, borderTopWidth: 0.5, borderTopColor: c.divider }}>
          <AppButton icon="send" title={id == null ? "Đăng bài" : "Lưu bài viết"} loading={mutation.isPending} disabled={disabled} onPress={submit} />
          <AppButton icon="edit" title="Tiếp tục chỉnh sửa" variant="ghost" disabled={mutation.isPending} onPress={() => { if (!submitting.current) closePreview(); }} />
        </View>
      </View>
    </SocialSheet>}
  </ScreenContainer>;
}
