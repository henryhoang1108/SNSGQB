import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { router } from "expo-router";
import { AppButton, AppCard, Avatar } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon, type IconName } from "@/components/design";
import { useDataSaver } from "@/store/data-saver.store";
import { AnimatedPopover } from "@/components/AnimatedPopover";
import { PostImageGallery } from "./PostImageGallery";
import { ReactionTotals } from "./ReactionPicker";
import { PostVideo } from "./PostVideo";
import { formatDateTime, formatRelativeTime } from "@/utils/date-time";
import type { ReactNode } from "react";
import type { Media, Post } from "./model";
import { plainWording } from "@/utils/wording";
export function SocialImage({ uri, ratio }: { uri?: string | null; ratio?: number }) {
  const { colors: c } = useAppTheme(); const [aspect, setAspect] = useState(ratio && ratio > 0 ? ratio : 1); const [failed, setFailed] = useState(false);
  const saver = useDataSaver(); const [revealed, setRevealed] = useState<string | null>(null);
  if (!uri || !/^https:\/\//i.test(uri)) return null;
  if (saver && revealed !== uri) return <Pressable accessibilityRole="button" accessibilityLabel="Tải ảnh" onPress={() => setRevealed(uri)}
    style={({ pressed }) => ({ width: "100%", aspectRatio: aspect, minHeight: 90, borderRadius: 12, backgroundColor: c.surfaceMuted, alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.8 : 1 })}>
    <Icon name="image" size={22} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "600" }}>Chạm để tải ảnh</Text>
  </Pressable>;
  return failed ? <Text style={{ color: c.textMuted }}>Không tải được ảnh</Text> : <ExpoImage accessibilityLabel="Ảnh đính kèm" source={{ uri }} cachePolicy="memory-disk" contentFit="contain" transition={150}
    onLoad={event => { const { width, height } = event.source; if (width > 0 && height > 0) setAspect(width / height); }} onError={() => setFailed(true)} style={{ width: "100%", aspectRatio: aspect, backgroundColor: c.surfaceMuted, borderRadius: 12 }} />;
}
export function PostMedia({ media, active = true, lecture = false }: { media?: Media[] | null; active?: boolean; lecture?: boolean }) {
  const { colors: c } = useAppTheme();
  const images = media?.filter(item => item.type === "IMAGE") ?? [];
  return <>{images.length > 0 && <PostImageGallery images={images} />}{media?.map((m, i) => m.type === "IMAGE" ? null : m.type === "VIDEO" ? <PostVideo key={`${m.url}:${i}`} media={m} active={active} cover={lecture} rounded={lecture} /> : <View key={`${m.url}:${i}`} style={{ gap: 6 }}>
    <SocialImage uri={m.thumbnail_url} /><Text style={{ color: c.textMuted }}>{m.type === "DOCUMENT" ? "Tài liệu" : "Tệp đính kèm"}{m.name ? ` · ${m.name}` : ""}</Text>
  </View>)}</>;
}
const visibilityInfo = { PUBLIC: { label: "Công khai", icon: "globe" }, FRIENDS: { label: "Bạn bè", icon: "people" }, ONLY_ME: { label: "Chỉ mình tôi", icon: "lock" } } as const satisfies Record<string, { label: string; icon: IconName }>;
export function AuthorLine({ author, date, interactive = true, visibility }: { author: Post["author"]; date?: string | null; interactive?: boolean; visibility?: Post["visibility"] }) {
  const { colors: c } = useAppTheme();
  const displayDate = formatRelativeTime(date);
  const fullDate = formatDateTime(date);
  const lecturer = author?.role === "LECTURER";
  const shown = visibility ? visibilityInfo[visibility] : undefined;
  return <Pressable accessibilityRole={interactive ? "button" : undefined} accessibilityLabel={(interactive ? `Xem hồ sơ ${author?.full_name ?? "tác giả"}` : author?.full_name ?? "Tác giả") + (lecturer ? ", giảng viên" : "") + (fullDate ? `, ${fullDate}` : "") + (shown ? `, ${shown.label}` : "")} disabled={!interactive || author?.user_id == null || author.user_id <= 0}
    onPress={() => { if (interactive && author?.user_id != null && author.user_id > 0) router.push({ pathname: "/social/user", params: { userId: String(author.user_id) } }); }}
    style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><Avatar uri={author?.avatar_url} frameUri={author?.frame_url} name={author?.full_name} size={40} />
    <View style={{ flex: 1, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, color: c.textPrimary, fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{author?.full_name ?? "Chưa có thông tin tác giả"}</Text>
        {lecturer && <View style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, height: 18, borderRadius: 9, backgroundColor: c.primarySoft }}>
          <Icon name="school" size={11} color={c.primaryDark} /><Text style={{ color: c.primaryDark, fontSize: 10, fontWeight: "700" }}>Giảng viên</Text>
        </View>}
      </View>
      {(displayDate || shown) && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        {displayDate && <Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 16 }}>{displayDate}</Text>}
        {displayDate && shown && <Text style={{ color: c.textMuted, fontSize: 12 }}>·</Text>}
        {shown && <Icon name={shown.icon} color={c.textMuted} size={12} />}
      </View>}
    </View>
  </Pressable>;
}
export function PostBody({ post, preview = false, collapse = true, mediaActive = true, onReaction, onChooseReaction, onComments, onMenu, reactionLabel = "Thích", reactionIcon = "like", reactionTint, reactionPicker, onDismissReactions, reactionPending = false }: {
  post: Post; preview?: boolean; collapse?: boolean; mediaActive?: boolean; onReaction?: () => void; onChooseReaction?: () => void; onComments?: () => void; onMenu?: () => void; reactionLabel?: string; reactionPending?: boolean;
  reactionIcon?: IconName; reactionTint?: string; reactionPicker?: ReactNode; onDismissReactions?: () => void;
}) {
  const { colors: c } = useAppTheme();
  return <AppCard style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, gap: 12, borderRadius: 20 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><AuthorLine author={post.author} date={post.created_at} interactive={!preview} visibility={post.visibility} /></View>{!preview && onMenu && <AppButton compact iconOnly icon="more" title="Tùy chọn bài viết" variant="ghost" onPress={onMenu} />}</View>
    {(post.subject_code || post.subject_name) && <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: c.surfaceMuted, maxWidth: "100%" }}>
      <Icon name="book" size={13} color={c.primaryDark} />
      <Text numberOfLines={1} style={{ flexShrink: 1, color: c.textPrimary, fontSize: 12, fontWeight: "600" }}>{[post.subject_code, post.subject_name].filter(Boolean).join(" · ")}</Text>
    </View>}
    {post.content != null && <SocialPostText key={`${post.post_id}:${post.content}`} content={post.post_type === "QUESTION_APPROVED_NOTIFICATION" || post.post_type === "LEADERBOARD_HONOR" ? plainWording(post.content) : post.content} collapse={collapse} />}
    <PostMedia media={post.media_urls} active={!preview && mediaActive} lecture={post.post_type === "LEARNING_VIDEO"} />
    {post.lecturer_note != null && <View style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: c.primarySoft }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="school" size={15} color={c.primaryDark} />
        <Text style={{ flex: 1, color: c.primaryDark, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>GHI CHÚ GIẢNG VIÊN</Text>
      </View>
      <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 21 }}>{post.lecturer_note}</Text>
      {(post.noted_lecturer?.full_name || formatRelativeTime(post.lecturer_note_added_at)) && <Text style={{ color: c.textMuted, fontSize: 12 }}>{[post.noted_lecturer?.full_name, formatRelativeTime(post.lecturer_note_added_at)].filter(Boolean).join(" · ")}</Text>}
    </View>}
    {((post.react_count ?? 0) > 0 || (post.comment_count ?? 0) > 0) && <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <ReactionTotals total={post.react_count} counts={post.reaction_counts} />
      {post.comment_count != null && post.comment_count > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`${post.comment_count} bình luận. Mở bình luận`} disabled={preview || !onComments} onPress={onComments} style={{ minHeight: 32, marginLeft: "auto", justifyContent: "center" }}><Text style={{ color: c.textMuted, fontSize: 13 }}>{post.comment_count} bình luận</Text></Pressable>}
    </View>}
    {reactionPicker && <Pressable accessibilityRole="button" accessibilityLabel="Đóng thanh cảm xúc" onPress={onDismissReactions} style={{ position: "absolute", top: 0, right: 0, bottom: 60, left: 0, zIndex: 1 }} />}
    {(preview || onReaction || onComments) && <View style={{ paddingTop: 4, borderTopWidth: 0.5, borderTopColor: c.divider, flexDirection: "row", alignItems: "center", gap: 4, zIndex: reactionPicker ? 2 : 0 }}>
      <AppButton compact icon={reactionIcon} tint={post.my_reaction ? reactionTint : undefined} title={reactionLabel} accessibilityLabel={`Cảm xúc: ${reactionLabel}. Chạm để thả hoặc gỡ; giữ để chọn loại`} selected={!!post.my_reaction} variant="ghost" style={{ flex: 1 }} loading={reactionPending} disabled={preview || !onReaction || reactionPending} onPress={() => { if (!preview) onReaction?.(); }} onLongPress={() => { if (!preview) onChooseReaction?.(); }} />
      <AppButton compact icon="comment" title="Bình luận" variant="ghost" style={{ flex: 1 }} disabled={preview || !onComments} onPress={() => { if (!preview) onComments?.(); }} />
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
