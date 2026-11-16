import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, AppCard, Avatar } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon } from "@/components/design";
import { AnimatedPopover } from "@/components/AnimatedPopover";
import { PostImageGallery } from "./PostImageGallery";
import { PostVideo } from "./PostVideo";
import { formatDateTime } from "@/utils/date-time";
import type { ReactNode } from "react";
import type { Media, Post } from "./model";
export function SocialImage({ uri, ratio }: { uri?: string | null; ratio?: number }) {
  const { colors: c } = useAppTheme(); const [aspect, setAspect] = useState(ratio && ratio > 0 ? ratio : 1); const [failed, setFailed] = useState(false);
  if (!uri || !/^https:\/\//i.test(uri)) return null;
  return failed ? <Text style={{ color: c.textMuted }}>Không tải được ảnh</Text> : <Image accessibilityLabel="Ảnh đính kèm" source={{ uri }} resizeMode="contain"
    onLoad={event => { const { width, height } = event.nativeEvent.source; if (width > 0 && height > 0) setAspect(width / height); }} onError={() => setFailed(true)} style={{ width: "100%", aspectRatio: aspect, backgroundColor: c.surfaceMuted, borderRadius: 12 }} />;
}
export function PostMedia({ media, active = true }: { media?: Media[] | null; active?: boolean }) {
  const { colors: c } = useAppTheme();
  const images = media?.filter(item => item.type === "IMAGE") ?? [];
  return <>{images.length > 0 && <PostImageGallery images={images} />}{media?.map((m, i) => m.type === "IMAGE" ? null : m.type === "VIDEO" ? <PostVideo key={`${m.url}:${i}`} media={m} active={active} /> : <View key={`${m.url}:${i}`} style={{ gap: 6 }}>
    <SocialImage uri={m.thumbnail_url} /><Text style={{ color: c.textMuted }}>{m.type === "DOCUMENT" ? "Tài liệu" : "Tệp đính kèm"}{m.name ? ` · ${m.name}` : ""}</Text>
  </View>)}</>;
}
export function AuthorLine({ author, date, interactive = true }: { author: Post["author"]; date?: string | null; interactive?: boolean }) {
  const { colors: c } = useAppTheme();
  const displayDate = formatDateTime(date);
  return <Pressable accessibilityRole={interactive ? "button" : undefined} accessibilityLabel={interactive ? `Xem hồ sơ ${author?.full_name ?? "tác giả"}` : author?.full_name ?? "Tác giả"} disabled={!interactive || author?.user_id == null || author.user_id <= 0}
    onPress={() => { if (interactive && author?.user_id != null && author.user_id > 0) router.push({ pathname: "/social/user", params: { userId: String(author.user_id) } }); }}
    style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><Avatar uri={author?.avatar_url} name={author?.full_name} size={40} />
    <View style={{ flex: 1, gap: 3 }}><Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: "600" }}>{author?.full_name ?? "Chưa có thông tin tác giả"}</Text>{displayDate && <Text style={{ color: c.textMuted, fontSize: 11, lineHeight: 16 }}>{displayDate}</Text>}</View>
  </Pressable>;
}
export function PostBody({ post, preview = false, collapse = true, mediaActive = true, onReaction, onChooseReaction, onComments, onMenu, reactionLabel = "Thích", reactionSymbol, reactionPicker, onDismissReactions, reactionPending = false }: {
  post: Post; preview?: boolean; collapse?: boolean; mediaActive?: boolean; onReaction?: () => void; onChooseReaction?: () => void; onComments?: () => void; onMenu?: () => void; reactionLabel?: string; reactionPending?: boolean;
  reactionSymbol?: string; reactionPicker?: ReactNode; onDismissReactions?: () => void;
}) {
  const { colors: c } = useAppTheme();
  return <AppCard style={{ padding: 16, paddingBottom: 8, gap: 12, borderRadius: 14 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><AuthorLine author={post.author} date={post.created_at} interactive={!preview} /></View>{!preview && onMenu && <AppButton compact iconOnly icon="more" title="Tùy chọn bài viết" variant="ghost" onPress={onMenu} />}</View>
    {post.content != null && <SocialPostText key={`${post.post_id}:${post.content}`} content={post.content} collapse={collapse} />}
    <PostMedia media={post.media_urls} active={!preview && mediaActive} />
    {post.visibility != null && <View accessible accessibilityLabel={({ PUBLIC: "Công khai", ONLY_ME: "Chỉ mình tôi", FRIENDS: "Bạn bè" })[post.visibility]}><Icon name={post.visibility === "FRIENDS" ? "people" : post.visibility === "ONLY_ME" ? "lock" : "globe"} color={c.textMuted} size={14} /></View>}
    {(post.react_count != null || post.comment_count != null) && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
      {post.react_count != null && <View accessible accessibilityLabel={`${post.react_count} cảm xúc`} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><Icon name="like" color={c.primaryDark} size={14} /><Text style={{ color: c.textMuted, fontSize: 12 }}>{post.react_count}</Text></View>}
      {post.comment_count != null && <Pressable accessibilityRole="button" accessibilityLabel={`${post.comment_count} bình luận. Mở bình luận`} disabled={preview || !onComments} onPress={onComments} style={{ minHeight: 32, flexDirection: "row", gap: 6, alignItems: "center" }}><Icon name="comment" color={c.textMuted} size={14} /><Text style={{ color: c.textMuted, fontSize: 12 }}>{post.comment_count}</Text></Pressable>}
    </View>}
    {post.lecturer_note != null && <View style={{ gap: 4, borderLeftWidth: 2, borderLeftColor: c.primary, paddingLeft: 10 }}><Text style={{ color: c.textPrimary, lineHeight: 24 }}>Ghi chú giảng viên: {post.lecturer_note}</Text>
      {(post.noted_lecturer?.full_name || formatDateTime(post.lecturer_note_added_at)) && <Text style={{ color: c.textMuted, fontSize: 12 }}>{[post.noted_lecturer?.full_name, formatDateTime(post.lecturer_note_added_at)].filter(Boolean).join(" · ")}</Text>}
    </View>}
    {reactionPicker && <Pressable accessibilityRole="button" accessibilityLabel="Đóng thanh cảm xúc" onPress={onDismissReactions} style={{ position: "absolute", top: 0, right: 0, bottom: 60, left: 0, zIndex: 1 }} />}
    {(preview || onReaction || onComments) && <View style={{ paddingTop: 4, borderTopWidth: 0.5, borderTopColor: c.divider, flexDirection: "row", alignItems: "center", gap: 4, zIndex: reactionPicker ? 2 : 0 }}>
      <AppButton compact iconOnly icon="like" symbol={reactionSymbol} title={reactionLabel} accessibilityLabel={`Cảm xúc: ${reactionLabel}. Chạm để thả hoặc gỡ; giữ để chọn loại`} selected={!!post.my_reaction} variant={post.my_reaction ? "primary" : "ghost"} style={{ flex: 1 }} loading={reactionPending} disabled={preview || !onReaction || reactionPending} onPress={() => { if (!preview) onReaction?.(); }} onLongPress={() => { if (!preview) onChooseReaction?.(); }} />
      <AppButton compact iconOnly icon="comment" title="Bình luận" variant="ghost" style={{ flex: 1 }} disabled={preview || !onComments} onPress={() => { if (!preview) onComments?.(); }} />
    </View>}
    {reactionPicker && <AnimatedPopover style={{ position: "absolute", left: 18, bottom: 76, zIndex: 3 }}>{reactionPicker}</AnimatedPopover>}
  </AppCard>;
}

export function SocialPostText({ content, collapse }: { content: string; collapse: boolean }) {
  const { colors: c } = useAppTheme(); const [expanded, setExpanded] = useState(false);
  const long = content.length > 300 || content.split("\n").length > 5;
  return <View style={{ gap: 5 }}><Text selectable numberOfLines={collapse && long && !expanded ? 5 : undefined} style={{ color: c.textPrimary, lineHeight: 24, fontSize: 15 }}>{content}</Text>
    {collapse && long && <Pressable accessibilityRole="button" accessibilityLabel={expanded ? "Thu gọn bài viết" : "Xem thêm bài viết"} accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}><Text style={{ color: c.primaryDark, fontWeight: "600" }}>{expanded ? "Thu gọn" : "Xem thêm"}</Text></Pressable>}
  </View>;
}
