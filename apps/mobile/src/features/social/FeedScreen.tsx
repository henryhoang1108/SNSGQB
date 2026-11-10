import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { FeedHeader, type FeedFilter } from "./FeedHeader";
import { softSurface } from "@/theme/surfaces";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { usePost, useSocialFeed } from "./queries";
import { socialError } from "./service";
import { PostBody, AuthorLine } from "./components";
import type { FeedItem } from "./model";
function FeedPost({ id }: { id: number }) {
  const query = usePost(id);
  return <View style={{ gap: 10 }}>{query.isPending ? <LoadingState /> : query.error ? <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /> : query.data ? <PostBody post={query.data} onOpen={() => router.push({ pathname: "/social/post", params: { postId: String(id) } })} onComments={() => router.push({ pathname: "/social/comments", params: { postId: String(id) } })} /> : null}</View>;
}
function Activity({ item }: { item: FeedItem }) {
  const { colors: c } = useAppTheme();
  if (item.target_type === "POST" && item.target_id != null && item.target_id > 0) return <FeedPost id={item.target_id} />;
  return <AppCard><AuthorLine author={item.actor} date={item.created_at} /><Text style={{ color: c.textMuted }}>Hoạt động: {item.action_type ?? "Chưa xác định"}</Text>
    {item.target_type === "SESSION" && item.target_id != null && <AppButton title="Mở câu hỏi của phiên (server kiểm tra quyền)" variant="secondary" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(item.target_id) } })} />}
  </AppCard>;
}
export default function FeedScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { colors: c, isDark } = useAppTheme(); const query = useSocialFeed();
  const [filter, setFilter] = useState<FeedFilter>("ALL");
  if (DEMO_MODE) return <ScreenContainer fullSafeArea><Feedback tone="info" message="Social Feed không có dữ liệu demo. Đặt EXPO_PUBLIC_DEMO_MODE=false, khởi động lại Metro và sử dụng phiên backend được cấp để dùng API thật." /></ScreenContainer>;
  const seen = new Set<number>();
  const items = (query.data?.pages.flatMap(p => p.items ?? []) ?? []).filter(item => item.feed_id == null || (!seen.has(item.feed_id) && !!seen.add(item.feed_id)))
    .filter(item => filter === "ALL" || (filter === "POST" ? item.target_type === "POST" : item.target_type === "QUESTION" || item.target_type === "SESSION"));
  return <SafeAreaView edges={embedded ? ["bottom"] : ["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={items}
    keyExtractor={(item, i) => `${item.feed_id ?? "missing"}:${i}`} contentContainerStyle={{ padding: 18, paddingBottom: 88, gap: 18, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={0.4}
    ListHeaderComponent={<View style={{ gap: 16 }}><FeedHeader filter={filter} onFilter={setFilter} />
      {query.error && <ErrorState message={socialError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={filter === "ALL" ? "Chưa có hoạt động" : "Chưa có kết quả trong các bài đã tải"} description={filter === "ALL" ? "Hoạt động được backend cá nhân hóa theo mạng lưới theo dõi của bạn." : "Thử tải thêm hoặc chuyển về Tất cả. Bộ lọc chỉ áp dụng trên các trang đã tải."} />}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined}
    renderItem={({ item }) => <Activity item={item} />} />
    <Pressable accessibilityRole="button" accessibilityLabel="Tạo bài viết" onPress={() => router.push("/social/compose")} style={{ ...softSurface(c, isDark), position: "absolute", right: 20, bottom: 18, width: 56, height: 56, borderRadius: 28, backgroundColor: c.hero, alignItems: "center", justifyContent: "center" }}><Icon name="plus" color={c.onHero} size={30} /></Pressable>
  </SafeAreaView>;
}
