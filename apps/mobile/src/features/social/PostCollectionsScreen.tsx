import { useTabBarInset } from "@/components/TabBarInset";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useNetworkStore } from "@/store/network.store";
import { useRef, useState, type ReactNode } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Icon } from "@/components/design";
import { Chip, SearchField } from "@/components/Chip";
import { formatRelativeTime } from "@/utils/date-time";
import { PostVideo } from "./PostVideo";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { AnimatedPopover } from "@/components/AnimatedPopover";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { filterSubjects, routeId } from "@/features/questionbank/model";
import { useSubjects } from "@/features/questionbank/queries";
import { mergePostPages, type Media, type Post } from "./model";
import { usePost, usePostCollection, useSocialOwner } from "./queries";
import { socialError, type PostCollection } from "./service";
import { isOfflineError } from "@/utils/errors";
import { PostCard } from "./PostCard";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";

export function MyPostsScreen() { return <PostList collection={{ kind: "mine" }} title="Bài viết của tôi" />; }
export function UserPostsScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string | string[] }>(); const id = routeId(userId);
  const viewer = useAuthStore(state => state.user?.userId);
  return <PostList collection={id === viewer ? { kind: "mine" } : { kind: "user", userId: id ?? 0 }} title={id === viewer ? "Bài viết của tôi" : "Bài viết của người dùng"} valid={id != null} />;
}
export function VideoPostsScreen() {
  const owner = useSocialOwner(); const params = useLocalSearchParams<{ subjectId?: string | string[] }>();
  const parsed = routeId(params.subjectId);
  return <VideoLibrary key={`${owner}:${params.subjectId ?? "all"}`} initialId={parsed} valid={params.subjectId == null || parsed != null} />;
}
function VideoLibrary({ initialId, valid }: { initialId: number | null; valid: boolean }) {
  const [subjectId, setSubjectId] = useState(initialId); const [open, setOpen] = useState(false); const [term, setTerm] = useState("");
  const [needSubject, setNeedSubject] = useState(false);
  const subjects = useSubjects(); const { colors: c } = useAppTheme();
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  const list = (subjects.data ?? []).filter(item => item.subject_id != null);
  const selected = list.find(item => item.subject_id === subjectId);
  const choose = (id: number | null) => { setSubjectId(id); setOpen(false); setNeedSubject(false); setTerm(""); };
  const showResults = open || !!term.trim();
  const upload = () => {
    if (subjectId == null) { setNeedSubject(true); setOpen(true); return; }
    router.push({ pathname: "/social/compose", params: { subjectId: String(subjectId) } });
  };
  // Pinned subject first so the active chip is always visible without scrolling.
  const chips = selected ? [selected, ...list.filter(item => item.subject_id !== subjectId)] : list;
  const header = <View style={{ gap: 10 }}>
    {lecturer && <Stack.Screen options={{ headerRight: () => <AppButton compact iconOnly icon="plus" title="Đăng video bài giảng" variant="ghost" onPress={upload} /> }} />}
    <View style={{ paddingHorizontal: 16 }}><SearchField label="Tìm môn học" placeholder="Tìm môn học theo mã hoặc tên" value={term} onChangeText={setTerm} /></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      <Chip title="Tất cả" selected={subjectId == null} onPress={() => choose(null)} />
      {chips.map(item => <Chip key={item.subject_id} title={[item.code, item.name].filter(Boolean).join(" · ") || "Môn học"} label={item.code || item.name || "Môn học"}
        selected={item.subject_id === subjectId} onPress={() => choose(item.subject_id!)} />)}
    </ScrollView>
    {selected && <Text style={{ color: c.textSecondary, fontSize: 13, paddingHorizontal: 16 }}>{[selected.code, selected.name].filter(Boolean).join(" · ")}</Text>}
    {showResults && <AnimatedPopover><View style={{ gap: 8, marginHorizontal: 16, paddingVertical: 8, paddingHorizontal: 4, backgroundColor: c.surface, borderRadius: 14 }}>
      {needSubject && <Feedback tone="info" message="Chọn môn học cho video bạn sắp đăng." />}
      {subjects.isPending && <LoadingState />}
      {subjects.error && <ErrorState message="Không tải được danh mục môn học." onRetry={() => void subjects.refetch()} />}
      <FlatList style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled" data={filterSubjects(list, term)} keyExtractor={item => String(item.subject_id)}
        ItemSeparatorComponent={() => <View style={{ height: 1, marginLeft: 66, backgroundColor: c.divider }} />}
        renderItem={({ item }) => <SubjectRow code={item.code} name={item.name} selected={item.subject_id === subjectId}
          onPress={() => { choose(item.subject_id!); if (needSubject) router.push({ pathname: "/social/compose", params: { subjectId: String(item.subject_id) } }); }} />}
        ListEmptyComponent={!subjects.isPending && !subjects.error ? <EmptyState title="Không tìm thấy môn học" /> : undefined} />
    </View></AnimatedPopover>}
  </View>;
  return <PostList collection={{ kind: "videos", ...(subjectId == null ? {} : { subjectId }) }} title="Video bài giảng" header={header} valid={valid} hideTitle flush />;
}
export function PostList({ collection, title, header, valid = true, enabled = true, profileHeader, onRefresh, refreshing = false, fullSafeArea = false, children, hideTitle = false, flush = false, showBackToTop = true }: {
  collection: PostCollection; title: string; header?: ReactNode; valid?: boolean; enabled?: boolean; profileHeader?: ReactNode; hideTitle?: boolean; flush?: boolean;
  onRefresh?: () => void; refreshing?: boolean; fullSafeArea?: boolean; children?: ReactNode; showBackToTop?: boolean;
}) {
  const owner = useSocialOwner(); const query = usePostCollection(collection, valid && enabled); const online = useNetworkStore(state => state.online); const { colors: c } = useAppTheme(); const tab = useTabBarInset();
  const top = useBackToTop();
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: Post; isViewable: boolean }[] }) => {
    setVisible(new Set(viewableItems.filter(token => token.isViewable && token.item.post_id != null).map(token => token.item.post_id!)));
  }).current;
  const denied = !canDisplayCachedRead(query.error);
  if (!valid) return <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
  const refresh = () => { onRefresh?.(); if (enabled) void query.refetch(); };
  return <SafeAreaView edges={tab.edges(fullSafeArea)} style={{ flex: 1, backgroundColor: c.background }}><FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} key={`${owner}:${JSON.stringify(collection)}`} data={!enabled || denied ? [] : mergePostPages(query.data?.pages ?? [])}
    contentContainerStyle={flush ? { paddingTop: 12, paddingBottom: 18 + tab.space, gap: 22, flexGrow: 1 } : { padding: 18, paddingBottom: 18 + tab.space, gap: 16, flexGrow: 1 }} keyExtractor={post => String(post.post_id)}
    refreshControl={<RefreshControl refreshing={refreshing || (enabled && query.isRefetching && !query.isFetchingNextPage)} onRefresh={refresh} tintColor={c.primaryDark} />}
    onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
    onEndReachedThreshold={0.4} onEndReached={() => { if (enabled && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError && !denied) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 16 }}>{profileHeader}{enabled && <View style={{ gap: 12 }}>{!hideTitle && <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: profileHeader ? 18 : 23, fontWeight: "700" }}>{title}</Text>}{header}
      {collection.kind === "mine" && <AppButton icon="edit" title="Viết bài mới" variant="secondary" onPress={() => router.push("/social/compose")} />}
      {query.error && online !== false && !isOfflineError(query.error) && <ErrorState message={socialError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    </View>}</View>}
    ListEmptyComponent={!enabled ? undefined : (online === false || isOfflineError(query.error)) && !query.data ? undefined : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={collection.kind === "videos" ? "Chưa có video bài giảng" : "Chưa có bài viết"} />}
    ListFooterComponent={enabled && query.hasNextPage && !denied ? <AppButton icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined}
    renderItem={({ item }) => collection.kind === "videos" ? <VideoPostRow post={item} active={visible.has(item.post_id!)} />
      : <PostCard key={`${owner}:${item.post_id}`} post={item} postId={item.post_id!} mediaActive={visible.has(item.post_id!)} />} />
    {children}
    {showBackToTop && <BackToTopButton visible={top.show} onPress={top.scrollTop} bottom={18 + tab.space} />}
  </SafeAreaView>;
}
function VideoPostRow({ post, active }: { post: Post; active: boolean }) {
  const hasReaction = post.my_reaction !== undefined || post.reacted_by_me === false;
  const query = usePost(post.post_id!, !hasReaction);
  if ((query.error as { status?: number } | null)?.status === 404) return null;
  if (!canDisplayCachedRead(query.error)) return <View style={{ paddingHorizontal: 16 }}><ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /></View>;
  const data = hasReaction ? post : query.data ?? post;
  const video = data.media_urls?.find(media => media.type === "VIDEO") ?? data.media_urls?.[0];
  if (!video) {
    // Without a video the full post card is shown, and its reactions need the details first.
    if (!hasReaction && !query.data) return query.isPending ? <LoadingState /> : null;
    return <View style={{ paddingHorizontal: 16 }}><PostCard post={data} postId={post.post_id!} mediaActive={active} /></View>;
  }
  return <VideoCard post={data} video={video} active={active} />;
}

/** Left-aligned subject choice: code in a small badge, full name beside it, a check on the chosen one. */
function SubjectRow({ code, name, selected, onPress }: { code?: string | null; name?: string | null; selected: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={[code, name].filter(Boolean).join(" · ") || "Môn học"} accessibilityState={{ checked: selected }} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <View style={{ width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: selected ? c.primaryDark : c.primarySoft }}>
      <Icon name="book" size={18} color={selected ? c.onPrimaryDark : c.primaryDark} />
    </View>
    <View style={{ flex: 1, gap: 1 }}>
      {!!code && <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.4 }}>{code}</Text>}
      <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 15, fontWeight: selected ? "700" : "500" }}>{name || code || "Môn học"}</Text>
    </View>
    {selected && <Icon name="check" size={18} color={c.primaryDark} />}
  </Pressable>;
}

/** One lecture in a video-site layout: big 16:9 thumbnail, then the lecturer's avatar, the title and a single line of details. */
export function videoTitle(post: Post, video?: Media) {
  const text = post.content?.trim().split(/\n+/)[0]?.trim();
  if (text) return text;
  const name = video?.name?.replace(/\.[a-z0-9]{2,4}$/i, "").trim();
  return name && !/^[a-z0-9_-]{16,}$/i.test(name) ? name : "Video bài giảng";
}
function VideoCard({ post, video, active }: { post: Post; video: Media; active: boolean }) {
  const { colors: c } = useAppTheme();
  const title = videoTitle(post, video);
  const meta = [post.author?.full_name, post.subject_code || post.subject_name, formatRelativeTime(post.created_at),
    post.react_count ? `${post.react_count} lượt thích` : null, post.comment_count ? `${post.comment_count} bình luận` : null].filter(Boolean).join(" · ");
  const open = () => router.push({ pathname: "/social/post", params: { postId: String(post.post_id) } });
  return <View style={{ gap: 10 }}>
    <PostVideo media={video} active={active} label={title} cover />
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${meta}. Mở để thích và bình luận`} onPress={open}
      style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
      <Avatar uri={post.author?.avatar_url} name={post.author?.full_name} size={36} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 15.5, lineHeight: 21, fontWeight: "600" }}>{title}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {post.visibility && post.visibility !== "PUBLIC" && <Icon name="lock" size={11} color={c.textMuted} />}
          <Text numberOfLines={2} style={{ flexShrink: 1, color: c.textMuted, fontSize: 12.5, lineHeight: 17 }}>{meta}</Text>
        </View>
      </View>
    </Pressable>
  </View>;
}
