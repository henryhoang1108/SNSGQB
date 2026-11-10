import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { LeafSprig } from "@/components/ReferenceArtwork";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { AppButton, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { usePost, useSocialOwner, useSocialWrite } from "./queries";
import { isMine, postWriteSchema, type Media, type Post } from "./model";
import { socialError } from "./service";
import { pickAndUploadPostImage, type ImageSource } from "./media";
import { PostMedia } from "./components";
import { countWords, SOCIAL_WORD_LIMIT } from "./content";
export default function PostComposer() {
  const params = useLocalSearchParams<{ postId?: string | string[] }>(); const id = routeId(params.postId); const owner = useSocialOwner(); const query = usePost(id);
  const userId = useAuthStore(s => s.user?.userId);
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Đăng/sửa bài viết cần Live Mode và tài khoản backend." /></ScreenContainer>;
  if (params.postId != null && id == null) return <ScreenContainer><Feedback tone="error" message="ID bài viết không hợp lệ" /></ScreenContainer>;
  if (id != null && query.isPending) return <LoadingState />;
  if (id != null && query.error) return <ScreenContainer><ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /></ScreenContainer>;
  if (id != null && (!query.data || !isMine(query.data.author, userId) || !query.data.visibility)) return <ScreenContainer><Feedback tone="error" message="Không đủ quyền hoặc dữ liệu để sửa an toàn." /></ScreenContainer>;
  return owner ? <Composer key={`${owner}:${id ?? "new"}`} owner={owner} id={id} post={id == null ? undefined : query.data} /> : <LoadingState />;
}
function Composer({ owner, id, post }: { owner: string; id: number | null; post?: Post }) {
  const { colors: c } = useAppTheme(); const mutation = useSocialWrite();
  const [content, setContent] = useState(post?.content ?? ""); const [visibility, setVisibility] = useState<"PUBLIC" | "FRIENDS" | "ONLY_ME">(post?.visibility ?? "PUBLIC");
  const [media, setMedia] = useState<Media[]>(post?.media_urls ?? []); const [uploading, setUploading] = useState(false); const busy = useRef(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null); const [dirty, setDirty] = useState(false); const [leaving, setLeaving] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const unsub = useAuthStore.subscribe(() => { if (owner !== questionBankScope()) controller.current?.abort(); });
    return () => { unsub(); controller.current?.abort(); };
  }, [owner]);
  usePreventRemove(dirty && !leaving && !mutation.isSuccess, ({ repeat }) => {
    if (owner !== questionBankScope()) { setLeaving(true); repeat(); return; }
    Alert.alert("Bài viết chưa lưu", "Rời màn hình sẽ bỏ nội dung đang soạn.", [{ text: "Ở lại", style: "cancel" }, { text: "Rời màn hình", onPress: () => { setLeaving(true); repeat(); } }]);
  });
  const disabled = uploading || mutation.isPending || mutation.isSuccess;
  const changed = () => { setDirty(true); setError(null); mutation.reset(); };
  const addImage = (source: ImageSource) => {
    if (busy.current || disabled) return; busy.current = true; setUploading(true); setError(null); const abort = new AbortController(); controller.current = abort;
    void pickAndUploadPostImage(owner, media.filter(m => m.type === "IMAGE").length, abort.signal, source).then(image => { if (image && owner === questionBankScope()) { setMedia(values => [...values, image]); changed(); } })
      .catch(e => { if (owner === questionBankScope()) setError(socialError(e)); }).finally(() => { busy.current = false; setUploading(false); });
  };
  return <ScreenContainer>
    <AppTextInput label="Nội dung bài viết" placeholder="Chia sẻ câu hỏi hoặc bài viết…" style={{ minHeight: 150 }} multiline value={content} editable={!disabled} onChangeText={text => { setContent(text); changed(); }} />
    <Text accessibilityLiveRegion="polite" style={{ color: countWords(content) > SOCIAL_WORD_LIMIT ? c.danger : c.textMuted, textAlign: "right", fontSize: 12 }}>{countWords(content)}/{SOCIAL_WORD_LIMIT} từ</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{(["PUBLIC", "FRIENDS", "ONLY_ME"] as const).map(value => <AppButton compact selected={visibility === value} icon={visibility === value ? "check" : value === "FRIENDS" ? "people" : "lock"} key={value} title={({ PUBLIC: "Công khai", FRIENDS: "Bạn bè", ONLY_ME: "Chỉ mình tôi" })[value]} variant={visibility === value ? "primary" : "secondary"} disabled={disabled} onPress={() => { setVisibility(value); changed(); }} />)}</View>
    <PostMedia media={media} />
    {media.map((m, i) => <AppButton key={i} title={`Gỡ tệp ${i + 1}${m.name ? `: ${m.name}` : ""}`} variant="ghost" disabled={disabled} onPress={() => { setMedia(values => values.filter((_, j) => j !== i)); changed(); }} />)}
    <Pressable accessibilityRole="button" accessibilityLabel="Thêm ảnh (tối đa 4 ảnh, 4 MB/ảnh)" accessibilityState={{ disabled: disabled || media.filter(m => m.type === "IMAGE").length >= 4, busy: uploading }} disabled={disabled || media.filter(m => m.type === "IMAGE").length >= 4} style={{ minHeight: 205, borderRadius: 26, borderWidth: 1, borderStyle: "dashed", borderColor: c.primary, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", gap: 10, overflow: "hidden", opacity: disabled ? 0.55 : 1 }} onPress={() => {
      addImage("library");
    }}>
      <View pointerEvents="none" style={{ position: "absolute", bottom: -14, left: -16 }}><LeafSprig /></View>
      <View pointerEvents="none" style={{ position: "absolute", top: 6, right: -18 }}><LeafSprig /></View>
      {uploading ? <ActivityIndicator color={c.primaryDark} /> : <Icon name="image" size={40} color={c.primaryDark} />}
      <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: "600" }}>{uploading ? "Đang tải ảnh…" : "Thêm ảnh"}</Text>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>Tối đa 4 ảnh · 4 MB/ảnh</Text>
    </Pressable>
    <AppButton icon="camera" title="Chụp ảnh" variant="secondary" disabled={disabled || media.filter(m => m.type === "IMAGE").length >= 4} onPress={() => addImage("camera")} />
    <Feedback tone="error" message={error || (mutation.error ? socialError(mutation.error) : null)} />
    {mutation.isSuccess && <Feedback tone="success" message="Server đã xác nhận lưu bài viết. Mở bảng tin để kiểm tra; không gửi lại." />}
    <AppButton icon="send" title={id == null ? "Đăng bài" : "Lưu bài viết"} loading={mutation.isPending} disabled={disabled} onPress={() => {
      if (disabled || submitting.current || owner !== questionBankScope()) return;
      const parsed = postWriteSchema.safeParse({ content, visibility, media_urls: media });
      if (!parsed.success) { setError(socialError(parsed.error)); return; }
      submitting.current = true;
      mutation.mutate({ owner, action: id == null ? { kind: "createPost", body: { content, visibility, media_urls: media } } : { kind: "updatePost", postId: id, body: { content, visibility, media_urls: media } } }, {
        onSuccess: result => {
          if (owner !== questionBankScope()) return; setDirty(false); setLeaving(true);
          const postId = id ?? (result.kind === "createPost" ? result.data.post_id : undefined);
          if (postId != null) router.replace({ pathname: "/social/post", params: { postId: String(postId) } });
        },
        onSettled: () => { submitting.current = false; },
      });
    }} />
    <Feedback tone="info" message="Ảnh cần tải lên và xác minh hoàn tất trước khi đăng." />
    <AppButton title="Về bảng tin" variant="ghost" onPress={() => router.replace("/(tabs)")} />
  </ScreenContainer>;
}
