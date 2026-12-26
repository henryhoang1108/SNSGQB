import { useEffect, useRef, useState } from "react";
import { showToast } from "@/components/Toast";
import { clearPostDraft, loadPostDraft, savePostDraft } from "@/offline/drafts";
import { enqueue } from "@/offline/sync-queue";
import { useNetworkStore } from "@/store/network.store";
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { router, useIsFocused, useLocalSearchParams, usePreventRemove } from "expo-router";
import { AppButton, AppCard, AppTextInput, Avatar, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { usePost, useSocialOwner, useSocialWrite } from "./queries";
import { createPostSchema, isMine, postWriteSchema, type Media, type Post, type PostWrite } from "./model";
import { socialError } from "./service";
import { MAX_POST_IMAGES, MAX_POST_VIDEO_MB, pickAndUploadPostImages, pickAndUploadPostVideo, type ImageSource } from "./media";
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
  if (params.postId != null && id == null) return <ScreenContainer><Feedback tone="error" message="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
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
  const [videoStep, setVideoStep] = useState<"reading" | "uploading" | "checking" | null>(null);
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
  // A new post is kept as a draft on this device, so closing the app or losing the network loses nothing.
  const keepsDraft = id == null && subjectId == null;
  useEffect(() => {
    if (!keepsDraft) return;
    let live = true;
    void loadPostDraft().then(saved => {
      if (!live || !saved || owner !== questionBankScope()) return;
      setContent(v => v || saved.content);
      if (saved.visibility === "PUBLIC" || saved.visibility === "FRIENDS" || saved.visibility === "ONLY_ME") setVisibility(saved.visibility as PostWrite["visibility"]);
      setMedia(v => v.length ? v : saved.media as Media[]);
      showToast("Đã mở lại bản nháp bài viết", "info", "edit");
    });
    return () => { live = false; };
  }, [keepsDraft, owner]);
  useEffect(() => { if (keepsDraft && dirty && !mutation.isSuccess) savePostDraft({ content, visibility, media }); }, [keepsDraft, dirty, content, visibility, media, mutation.isSuccess]);
  useEffect(() => { if (keepsDraft && mutation.isSuccess) clearPostDraft(); }, [keepsDraft, mutation.isSuccess]);
  usePreventRemove(dirty && !leaving && !mutation.isSuccess, ({ repeat }) => {
    if (owner !== questionBankScope()) { setLeaving(true); repeat(); return; }
    Alert.alert("Bài viết chưa đăng", keepsDraft ? "Nội dung đang soạn được giữ làm bản nháp trên máy, lần sau mở lại vẫn còn." : "Rời màn hình sẽ bỏ nội dung đang soạn.", [{ text: "Ở lại", style: "cancel" }, { text: "Rời màn hình", onPress: () => { setLeaving(true); repeat(); } }]);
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
  const hasVideo = media.some(item => item.type === "VIDEO");
  const canAddVideo = !disabled && !hasVideo;
  const addVideo = () => {
    if (!current() || busy.current || !canAddVideo) return;
    Keyboard.dismiss();
    busy.current = true; setUploading(true); setVideoStep("reading"); closePreview(); setError(null);
    const abort = new AbortController(); controller.current = abort;
    void pickAndUploadPostVideo(owner, abort.signal, step => { if (current() && !abort.signal.aborted) setVideoStep(step); }).then(video => {
      if (video && current() && !abort.signal.aborted) { setMedia(values => values.some(item => item.type === "VIDEO") ? values : [...values, video]); changed(); }
    }).catch(e => { if (current() && !abort.signal.aborted) setError(socialError(e)); }).finally(() => {
      busy.current = false; if (controller.current === abort) controller.current = null;
      if (current()) { setUploading(false); setVideoStep(null); }
    });
  };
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
  // A new ordinary post can wait for the network; edits and lecture videos still need to be online.
  const offline = useNetworkStore(state => state.online) === false;
  const canQueue = offline && keepsDraft;
  const submit = () => {
    if (!current() || disabled || busy.current || submitting.current || !preview || reviewed.current !== preview) return;
    const parsed = postWriteSchema.safeParse(preview);
    if (!parsed.success) { setError(socialError(parsed.error)); return; }
    if (canQueue) {
      enqueue({ kind: "post", body: createBody(parsed.data) });
      clearPostDraft(); setDirty(false); setLeaving(true); closePreview();
      showToast("Đã lưu bài viết · sẽ tự đăng khi có mạng", "info");
      // Leave after the "not dirty" state has rendered, so the unsaved-changes guard does not ask.
      setTimeout(() => { if (router.canGoBack()) router.back(); else router.replace("/"); }, 50);
      return;
    }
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
  const firstName = viewer.fullName?.trim().split(/\s+/).pop();
  const nearLimit = words >= SOCIAL_WORD_LIMIT * 0.8;
  return <ScreenContainer>
    <AppCard style={{ gap: 14, padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar uri={viewer.avatarUrl} name={viewer.fullName} size={44} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>{viewer.fullName}</Text>
          <PostAudience compact value={visibility} disabled={disabled} onChange={value => { if (current() && !disabled) { setVisibility(value); changed(); } }} />
        </View>
      </View>
      <AppTextInput bare label="Nội dung bài viết" placeholder={lecture ? "Giới thiệu video bài giảng…" : firstName ? `Bạn đang nghĩ gì, ${firstName}?` : "Bạn đang nghĩ gì?"}
        style={{ minHeight: media.length ? 90 : 160 }} multiline value={content} editable={!disabled} onChangeText={text => { if (current() && !disabled) { setContent(text); changed(); } }} />
      {!!media.length && <ComposerAttachments media={media} disabled={disabled} onRemove={index => { if (current() && !disabled) { setMedia(values => values.filter((_, i) => i !== index)); changed(); } }} />}
      <Text accessibilityLiveRegion="polite" accessibilityLabel={`${words}/${SOCIAL_WORD_LIMIT} từ · ${wordHint}`}
        style={{ color: nearLimit ? wordColor : c.textMuted, textAlign: "right", fontSize: 12, fontWeight: nearLimit ? "600" : "400" }}>
        {nearLimit ? `${words}/${SOCIAL_WORD_LIMIT} từ · ${wordHint}` : `${words}/${SOCIAL_WORD_LIMIT}`}</Text>
    </AppCard>
    {lecture && viewer.role === "LECTURER" && <LectureVideoPicker owner={owner} disabled={mutation.isPending || mutation.isSuccess} hasVideo={media.some(item => item.type === "VIDEO")}
      onPending={value => { busy.current = value; setUploading(value); if (value) closePreview(); }}
      onReady={video => {
        setMedia(items => {
          const index = items.findIndex(item => item.type === "VIDEO");
          return index < 0 ? [...items, video] : items.map((item, i) => i === index ? video : item);
        });
        changed();
      }} />}
    {!lecture && <AppCard style={{ padding: 12, gap: 0 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Thêm ảnh (tối đa 4 ảnh, 4 MB/ảnh)" accessibilityState={{ disabled: !canAddImage, busy: uploading }} disabled={!canAddImage}
        onPress={chooseSource} style={({ pressed }) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 6, borderRadius: 12,
          backgroundColor: pressed ? c.surfaceMuted : "transparent", opacity: canAddImage || uploading ? 1 : 0.5 })}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}>
          {uploading && !videoStep ? <ActivityIndicator color={c.primaryDark} /> : <Icon name="image" size={21} color={c.primaryDark} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{uploading && !videoStep ? "Đang thêm ảnh…" : imageCount === MAX_POST_IMAGES ? "Đã đủ 4 ảnh" : "Ảnh"}</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>Thư viện hoặc máy ảnh · {imageCount}/{MAX_POST_IMAGES} ảnh</Text>
        </View>
        <Icon name="plus" size={18} color={c.textMuted} />
      </Pressable>
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4, marginLeft: 56 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Thêm video (1 video, tối đa ${MAX_POST_VIDEO_MB} MB)`} accessibilityState={{ disabled: !canAddVideo, busy: !!videoStep }} disabled={!canAddVideo}
        onPress={addVideo} style={({ pressed }) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 6, borderRadius: 12,
          backgroundColor: pressed ? c.surfaceMuted : "transparent", opacity: canAddVideo || videoStep ? 1 : 0.5 })}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" }}>
          {videoStep ? <ActivityIndicator color={c.primaryDark} /> : <Icon name="video" size={21} color={c.primaryDark} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{videoStep === "reading" ? "Đang đọc video…" : videoStep === "uploading" ? "Đang tải video lên…" : videoStep === "checking" ? "Đang kiểm tra video…" : hasVideo ? "Đã thêm video" : "Video"}</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{videoStep ? "Video lớn có thể mất vài phút · đừng tắt app" : `1 video mỗi bài · tối đa ${MAX_POST_VIDEO_MB} MB`}</Text>
        </View>
        <Icon name="plus" size={18} color={c.textMuted} />
      </Pressable>
    </AppCard>}
    <Feedback tone="error" message={error || mutationError} />
    {mutation.isSuccess && <Feedback tone="success" message="Đã lưu bài viết. Bạn có thể xem lại trong Bảng tin." />}
    <AppButton icon="eye" title="Xem trước bài viết" disabled={disabled || !hasContent} onPress={() => {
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
    {preview && <SocialSheet title={id == null ? "Xác nhận đăng bài" : "Xác nhận lưu thay đổi"} busy={mutation.isPending || submitting.current} onClose={() => { if (!submitting.current && !mutation.isPending) closePreview(); }}>
      <View style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
          <ConfirmSummary visibility={preview.visibility} images={preview.media_urls?.filter(item => item.type !== "VIDEO").length ?? 0}
            videos={preview.media_urls?.filter(item => item.type === "VIDEO").length ?? 0} editing={id != null} />
          <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>BÀI VIẾT SẼ HIỆN NHƯ SAU</Text>
          <PostBody preview collapse={false} post={{ ...post, ...preview, author: post?.author ?? { user_id: viewer.userId, full_name: viewer.fullName, avatar_url: viewer.avatarUrl } }} />
          <Feedback tone="error" message={error || mutationError} />
        </ScrollView>
        <View style={{ padding: 16, gap: 8, borderTopWidth: 0.5, borderTopColor: c.divider }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <AppButton icon="edit" title="Tiếp tục chỉnh sửa" variant="secondary" style={{ flex: 1 }} disabled={mutation.isPending} onPress={() => { if (!submitting.current) closePreview(); }} />
            <AppButton requiresNetwork={!canQueue} icon="send" title={canQueue ? "Đăng khi có mạng" : id == null ? "Đăng bài" : "Lưu bài viết"} style={{ flex: 1 }} loading={mutation.isPending} disabled={disabled} onPress={submit} />
          </View>
        </View>
      </View>
    </SocialSheet>}
  </ScreenContainer>;
}

const audienceReach = { PUBLIC: "Mọi người trong SQB đều thấy", FRIENDS: "Chỉ bạn bè của bạn thấy", ONLY_ME: "Chỉ mình bạn thấy" } as const;

/** What the reader should double-check before publishing: who will see it and what is attached. */
function ConfirmSummary({ visibility, images, videos, editing }: { visibility: PostWrite["visibility"]; images: number; videos: number; editing: boolean }) {
  const { colors: c } = useAppTheme();
  const audience = postAudiences.find(option => option.value === visibility) ?? postAudiences[0];
  const attached = [images ? `${images} ảnh` : null, videos ? `${videos} video` : null].filter(Boolean).join(" · ") || "Không đính kèm";
  return <View accessible accessibilityLabel={`${editing ? "Lưu thay đổi" : "Đăng"} với quyền xem ${audience.label}. ${audienceReach[audience.value]}. ${attached}`}
    style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: c.primarySoft }}>
    <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "800" }}>{editing ? "Lưu thay đổi cho bài viết này?" : "Đăng bài viết này?"}</Text>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.surface }}><Icon name={audience.icon} size={16} color={c.primaryDark} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: "700" }}>{audience.label}</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>{audienceReach[audience.value]}</Text>
      </View>
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.surface }}><Icon name="image" size={16} color={c.primaryDark} /></View>
      <Text style={{ flex: 1, color: c.textPrimary, fontSize: 14 }}>{attached}</Text>
    </View>
  </View>;
}
