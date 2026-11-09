import { FlatList, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Brand } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { usePost, useSocialFeed } from "./queries";
import { socialError } from "./service";
import { PostBody, AuthorLine } from "./components";
import type { FeedItem } from "./model";
function FeedPost({ id }: { id: number }) {
  const query = usePost(id);
  return <View style={{ gap: 10 }}>{query.isPending ? <LoadingState /> : query.error ? <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /> : query.data ? <><PostBody post={query.data} /><AppButton title="Xem bài viết và bình luận" variant="secondary" onPress={() => router.push({ pathname: "/social/post", params: { postId: String(id) } })} /></> : null}</View>;
}
function Activity({ item }: { item: FeedItem }) {
  const { colors: c } = useAppTheme();
  if (item.target_type === "POST" && item.target_id != null && item.target_id > 0) return <FeedPost id={item.target_id} />;
  return <AppCard><AuthorLine author={item.actor} date={item.created_at} /><Text style={{ color: c.textMuted }}>Hoạt động: {item.action_type ?? "Chưa xác định"}</Text>
    {item.target_type === "SESSION" && item.target_id != null && <AppButton title="Mở câu hỏi của phiên (server kiểm tra quyền)" variant="secondary" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(item.target_id) } })} />}
  </AppCard>;
}
export default function FeedScreen() {
  const { colors: c, typography } = useAppTheme(); const query = useSocialFeed();
  if (DEMO_MODE) return <ScreenContainer fullSafeArea><Feedback tone="info" message="Social Feed không có dữ liệu demo. Đặt EXPO_PUBLIC_DEMO_MODE=false, khởi động lại Metro và đăng nhập để dùng API thật." /></ScreenContainer>;
  const seen = new Set<number>();
  const items = (query.data?.pages.flatMap(p => p.items ?? []) ?? []).filter(item => item.feed_id == null || (!seen.has(item.feed_id) && !!seen.add(item.feed_id)));
  return <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}><FlatList data={items}
    keyExtractor={(item, i) => `${item.feed_id ?? "missing"}:${i}`} contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={0.4}
    ListHeaderComponent={<View style={{ gap: 18 }}><Brand small /><Text style={{ ...typography.title, color: c.textPrimary }}>Trong cộng đồng</Text>
      <AppButton title="Chia sẻ bài viết" onPress={() => router.push("/social/compose")} />
      {query.error && <ErrorState message={socialError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có hoạt động" description="Hoạt động được backend cá nhân hóa theo mạng lưới theo dõi của bạn." />}
    ListFooterComponent={query.hasNextPage ? <AppButton title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined}
    renderItem={({ item }) => <Activity item={item} />} />
  </SafeAreaView>;
}
