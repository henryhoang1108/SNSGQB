import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, AppCard, Avatar } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import type { Media, Post } from "./model";
export function SocialImage({ uri, ratio }: { uri?: string | null; ratio?: number }) {
  const { colors: c } = useAppTheme(); const [aspect, setAspect] = useState(ratio && ratio > 0 ? ratio : 1); const [failed, setFailed] = useState(false);
  if (!uri || !/^https:\/\//i.test(uri)) return null;
  return failed ? <Text style={{ color: c.textMuted }}>Không tải được ảnh</Text> : <Image accessibilityLabel="Ảnh đính kèm" source={{ uri }} resizeMode="contain"
    onLoad={event => { const { width, height } = event.nativeEvent.source; if (width > 0 && height > 0) setAspect(width / height); }} onError={() => setFailed(true)} style={{ width: "100%", aspectRatio: aspect, backgroundColor: c.surfaceMuted, borderRadius: 12 }} />;
}
export function PostMedia({ media }: { media?: Media[] | null }) {
  const { colors: c } = useAppTheme();
  return <>{media?.map((m, i) => m.type === "IMAGE" ? <SocialImage key={`${m.url}:${i}`} uri={m.url} ratio={m.width && m.height ? m.width / m.height : undefined} /> : <View key={i} style={{ gap: 6 }}>
    <SocialImage uri={m.thumbnail_url} /><Text style={{ color: c.textMuted }}>{m.type === "VIDEO" ? "Video" : m.type === "DOCUMENT" ? "Tài liệu" : "Tệp đính kèm"}{m.name ? ` · ${m.name}` : ""}</Text>
  </View>)}</>;
}
export function AuthorLine({ author, date }: { author: Post["author"]; date?: string | null }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`Xem hồ sơ ${author?.full_name ?? "tác giả"}`} disabled={author?.user_id == null || author.user_id <= 0}
    onPress={() => { if (author?.user_id != null && author.user_id > 0) router.push({ pathname: "/social/user", params: { userId: String(author.user_id) } }); }}
    style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><Avatar uri={author?.avatar_url} name={author?.full_name} size={40} />
    <View style={{ flex: 1, gap: 4 }}><Text style={{ color: c.textPrimary, fontWeight: "600" }}>{author?.full_name ?? "Chưa có thông tin tác giả"}</Text>{date != null && <Text style={{ color: c.textMuted, fontSize: 11 }}>{date}</Text>}</View>
  </Pressable>;
}
export function PostBody({ post, preview = false, onOpen, onComments }: { post: Post; preview?: boolean; onOpen?: () => void; onComments?: () => void }) {
  const { colors: c } = useAppTheme();
  return <AppCard style={{ padding: 18, gap: 14, borderRadius: 28 }}><AuthorLine author={post.author} date={post.created_at} />
    {post.content != null && <SocialPostText key={`${post.post_id}:${post.content}`} content={post.content} collapse={preview || !!onOpen} />}
    <PostMedia media={post.media_urls} />
    {post.visibility != null && <Text style={{ color: c.textMuted, fontSize: 12 }}>{({ PUBLIC: "Công khai", ONLY_ME: "Chỉ mình tôi", FRIENDS: "Bạn bè" })[post.visibility]}</Text>}
    {(post.react_count != null || post.comment_count != null) && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
      {post.react_count != null && <Text style={{ color: c.textMuted, fontSize: 12 }}>{post.react_count} cảm xúc</Text>}
      {post.comment_count != null && <Text style={{ color: c.textMuted, fontSize: 12 }}>{post.comment_count} bình luận</Text>}
    </View>}
    {post.lecturer_note != null && <Text style={{ color: c.textPrimary, lineHeight: 24 }}>Ghi chú giảng viên: {post.lecturer_note}</Text>}
    {(preview || onOpen || onComments) && <View style={{ paddingTop: 4, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <AppButton compact iconOnly icon="heart" title="Cảm xúc" variant="ghost" style={{ minWidth: 56 }} disabled={preview || !onOpen} onPress={() => { if (!preview) onOpen?.(); }} />
      <AppButton compact iconOnly icon="comment" title="Bình luận" variant="ghost" style={{ minWidth: 56 }} disabled={preview || !onComments} onPress={() => { if (!preview) onComments?.(); }} />
    </View>}
  </AppCard>;
}

export function SocialPostText({ content, collapse }: { content: string; collapse: boolean }) {
  const { colors: c } = useAppTheme(); const [expanded, setExpanded] = useState(false);
  const long = content.length > 300 || content.split("\n").length > 5;
  return <View style={{ gap: 5 }}><Text selectable numberOfLines={collapse && long && !expanded ? 5 : undefined} style={{ color: c.textPrimary, lineHeight: 25, fontSize: 15 }}>{content}</Text>
    {collapse && long && <Pressable accessibilityRole="button" accessibilityLabel={expanded ? "Thu gọn bài viết" : "Xem thêm bài viết"} accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}><Text style={{ color: c.primaryDark, fontWeight: "600" }}>{expanded ? "Thu gọn" : "Xem thêm"}</Text></Pressable>}
  </View>;
}
