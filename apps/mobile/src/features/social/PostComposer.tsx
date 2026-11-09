import { useEffect, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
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
import { pickAndUploadPostImage } from "./media";
import { PostMedia } from "./components";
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
  return <ScreenContainer>
    <AppTextInput label="Nội dung bài viết" multiline value={content} editable={!disabled} onChangeText={text => { setContent(text); changed(); }} />
    <View style={{ gap: 8 }}>{(["PUBLIC", "FRIENDS", "ONLY_ME"] as const).map(value => <AppButton key={value} title={`${visibility === value ? "✓ " : ""}${value}`} variant="secondary" disabled={disabled} onPress={() => { setVisibility(value); changed(); }} />)}</View>
    <PostMedia media={media} />
    {media.map((m, i) => <AppButton key={i} title={`Gỡ tệp ${i + 1}${m.name ? `: ${m.name}` : ""}`} variant="ghost" disabled={disabled} onPress={() => { setMedia(values => values.filter((_, j) => j !== i)); changed(); }} />)}
    <AppButton title="Thêm ảnh (tối đa 4 ảnh, 4 MB/ảnh)" variant="secondary" loading={uploading} disabled={disabled || media.filter(m => m.type === "IMAGE").length >= 4} onPress={() => {
      if (busy.current || disabled) return; busy.current = true; setUploading(true); setError(null); const abort = new AbortController(); controller.current = abort;
      void pickAndUploadPostImage(owner, media.filter(m => m.type === "IMAGE").length, abort.signal).then(image => { if (image && owner === questionBankScope()) { setMedia(values => [...values, image]); changed(); } })
        .catch(e => { if (owner === questionBankScope()) setError(socialError(e)); }).finally(() => { busy.current = false; setUploading(false); });
    }} />
    <Feedback tone="error" message={error || (mutation.error ? socialError(mutation.error) : null)} />
    {mutation.isSuccess && <Feedback tone="success" message="Server đã xác nhận lưu bài viết. Mở bảng tin để kiểm tra; không gửi lại." />}
    <AppButton title={id == null ? "Đăng bài" : "Lưu bài viết"} loading={mutation.isPending} disabled={disabled} onPress={() => {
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
    <Text style={{ color: c.textMuted, fontSize: 12 }}>Bài mới là SOCIAL_POST. Ảnh phải upload và verify hoàn tất trước khi đăng. Video bài giảng không nằm trong form tạo này.</Text>
    <AppButton title="Về bảng tin" variant="ghost" onPress={() => router.replace("/(tabs)")} />
  </ScreenContainer>;
}
