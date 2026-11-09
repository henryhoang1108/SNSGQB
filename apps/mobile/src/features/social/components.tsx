import { useState } from "react";
import { Image, Text, View } from "react-native";
import { AppCard, Avatar } from "@/components/ui";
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
  return <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><Avatar uri={author?.avatar_url} name={author?.full_name} size={40} />
    <View style={{ flex: 1, gap: 4 }}><Text style={{ color: c.textPrimary, fontWeight: "600" }}>{author?.full_name ?? "Chưa có thông tin tác giả"}</Text>{date != null && <Text style={{ color: c.textMuted, fontSize: 11 }}>{date}</Text>}</View>
  </View>;
}
export function PostBody({ post }: { post: Post }) {
  const { colors: c } = useAppTheme();
  return <AppCard><AuthorLine author={post.author} date={post.created_at} />
    {post.content != null && <Text selectable style={{ color: c.textPrimary, lineHeight: 25, fontSize: 15 }}>{post.content}</Text>}
    <PostMedia media={post.media_urls} />
    {post.visibility != null && <Text style={{ color: c.textMuted }}>{post.visibility}</Text>}
    {post.react_count != null && <Text style={{ color: c.textMuted }}>{post.react_count} cảm xúc</Text>}
    {post.comment_count != null && <Text style={{ color: c.textMuted }}>{post.comment_count} bình luận</Text>}
    {post.lecturer_note != null && <Text style={{ color: c.textPrimary, lineHeight: 24 }}>Ghi chú giảng viên: {post.lecturer_note}</Text>}
  </AppCard>;
}
