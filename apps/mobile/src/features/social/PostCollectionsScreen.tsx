import { useTabBarInset } from "@/components/TabBarInset";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useNetworkStore } from "@/store/network.store";
import { useRef, useState, type ReactNode } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { AnimatedPopover } from "@/components/AnimatedPopover";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { filterSubjects, routeId } from "@/features/questionbank/model";
import { useSubjects } from "@/features/questionbank/queries";
import { mergePostPages, type Post } from "./model";
import { usePost, usePostCollection, useSocialOwner } from "./queries";
import { socialError, type PostCollection } from "./service";
import { PostCard } from "./PostCard";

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
  const subjects = useSubjects(); const { colors: c } = useAppTheme();
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  const selected = subjects.data?.find(item => item.subject_id === subjectId);
  const header = <View style={{ gap: 8 }}><AppButton icon="filter" title={subjectId == null ? "Tất cả môn học" : selected?.name ?? "Môn học"} variant="secondary" selected={subjectId != null} onPress={() => setOpen(value => !value)} />
    {lecturer && <AppButton icon="plus" title={subjectId == null ? "Chọn môn để đăng video" : "Đăng video bài giảng"} variant="secondary"
      onPress={() => subjectId == null ? setOpen(true) : router.push({ pathname: "/social/compose", params: { subjectId: String(subjectId) } })} />}
    {open && <AnimatedPopover><View style={{ gap: 8, padding: 12, backgroundColor: c.surface, borderRadius: 12 }}>
      <AppTextInput label="Tìm môn học" value={term} onChangeText={setTerm} />
      <AppButton title="Tất cả môn học" variant="ghost" onPress={() => { setSubjectId(null); setOpen(false); }} />
      {subjects.isPending && <LoadingState />}
      {subjects.error && <ErrorState message="Không tải được danh mục môn học." onRetry={() => void subjects.refetch()} />}
      <FlatList style={{ maxHeight: 240 }} keyboardShouldPersistTaps="handled" data={filterSubjects(subjects.data ?? [], term).filter(item => item.subject_id != null)} keyExtractor={item => String(item.subject_id)}
        renderItem={({ item }) => <AppButton title={[item.code, item.name].filter(Boolean).join(" · ") || "Môn học"} variant="ghost" selected={item.subject_id === subjectId} onPress={() => { setSubjectId(item.subject_id!); setOpen(false); }} />}
        ListEmptyComponent={!subjects.isPending && !subjects.error ? <EmptyState title="Không tìm thấy môn học" /> : undefined} />
    </View></AnimatedPopover>}
  </View>;
  return <PostList collection={{ kind: "videos", ...(subjectId == null ? {} : { subjectId }) }} title="Video bài giảng" header={header} valid={valid} />;
}
export function PostList({ collection, title, header, valid = true, enabled = true, profileHeader, onRefresh, refreshing = false, fullSafeArea = false, children }: {
  collection: PostCollection; title: string; header?: ReactNode; valid?: boolean; enabled?: boolean; profileHeader?: ReactNode;
  onRefresh?: () => void; refreshing?: boolean; fullSafeArea?: boolean; children?: ReactNode;
}) {
  const owner = useSocialOwner(); const query = usePostCollection(collection, valid && enabled); const online = useNetworkStore(state => state.online); const { colors: c } = useAppTheme(); const tab = useTabBarInset();
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: Post; isViewable: boolean }[] }) => {
    setVisible(new Set(viewableItems.filter(token => token.isViewable && token.item.post_id != null).map(token => token.item.post_id!)));
  }).current;
  const denied = !canDisplayCachedRead(query.error);
  if (!valid) return <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
  const refresh = () => { onRefresh?.(); if (enabled) void query.refetch(); };
  return <SafeAreaView edges={tab.edges(fullSafeArea)} style={{ flex: 1, backgroundColor: c.background }}><FlatList key={`${owner}:${JSON.stringify(collection)}`} data={!enabled || denied ? [] : mergePostPages(query.data?.pages ?? [])}
    contentContainerStyle={{ padding: 18, paddingBottom: 18 + tab.space, gap: 16, flexGrow: 1 }} keyExtractor={post => String(post.post_id)}
    refreshControl={<RefreshControl refreshing={refreshing || (enabled && query.isRefetching && !query.isFetchingNextPage)} onRefresh={refresh} tintColor={c.primaryDark} />}
    onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
    onEndReachedThreshold={0.4} onEndReached={() => { if (enabled && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError && !denied) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 16 }}>{profileHeader}{enabled && <View style={{ gap: 12 }}><Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: profileHeader ? 18 : 23, fontWeight: "700" }}>{title}</Text>{header}
      {collection.kind === "mine" && <AppButton icon="edit" title="Viết bài mới" variant="secondary" onPress={() => router.push("/social/compose")} />}
      {query.error && <ErrorState message={socialError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    </View>}</View>}
    ListEmptyComponent={!enabled ? undefined : online === false && !query.data ? <EmptyState title="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." /> : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={collection.kind === "videos" ? "Chưa có video bài giảng" : "Chưa có bài viết"} />}
    ListFooterComponent={enabled && query.hasNextPage && !denied ? <AppButton icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined}
    renderItem={({ item }) => collection.kind === "videos" ? <VideoPostRow post={item} active={visible.has(item.post_id!)} />
      : <PostCard key={`${owner}:${item.post_id}`} post={item} postId={item.post_id!} mediaActive={visible.has(item.post_id!)} />} />
    {children}
  </SafeAreaView>;
}
function VideoPostRow({ post, active }: { post: Post; active: boolean }) {
  const hasReaction = post.my_reaction !== undefined || post.reacted_by_me === false;
  const query = usePost(post.post_id!, !hasReaction); const { colors: c } = useAppTheme();
  if ((query.error as { status?: number } | null)?.status === 404) return null;
  if (!canDisplayCachedRead(query.error)) return <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} />;
  const data = hasReaction ? post : query.data;
  return <View style={{ gap: 8 }}>
    {(post.subject_name || post.subject_code) && <Text style={{ color: c.textMuted, fontSize: 12 }}>{[post.subject_code, post.subject_name].filter(Boolean).join(" · ")}</Text>}
    {!hasReaction && query.error && <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} />}
    {data ? <PostCard post={data} postId={post.post_id!} mediaActive={active} /> : query.isPending ? <LoadingState /> : null}
  </View>;
}
