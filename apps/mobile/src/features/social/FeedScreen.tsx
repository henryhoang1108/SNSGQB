import { canDisplayCachedRead } from "@/api/cache-access";
import { useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, MotionView } from "@/components/design";
import { FeedHeader, type FeedFilter } from "./FeedHeader";
import { softSurface } from "@/theme/surfaces";
import { useAppTheme } from "@/theme/useAppTheme";
import { useNewFeedCount, usePost, useSocialFeed } from "./queries";
import { socialError } from "./service";
import { AuthorLine } from "./components";
import { PostCard } from "./PostCard";
import type { FeedItem } from "./model";
const actionLabels = new Map([
  ["CREATED_POST", "Đã đăng bài viết"],
  ["PUBLISHED_LECTURE_VIDEO", "Đã đăng video bài giảng"],
  ["SESSION_RESOLVED_APPROVED", "Phiên câu hỏi đã được duyệt"],
  ["EARNED_BADGE", "Đã nhận huy hiệu"],
  ["REACHED_MILESTONE", "Đã đạt cột mốc"],
]);
function NewActivityButton({ since, busy, refresh }: { since: number; busy: boolean; refresh: () => void }) {
  const query = useNewFeedCount(since);
  const count = query.data?.new_count;
  return !query.error && count != null && count > 0
    ? <AppButton title={`Xem ${count} hoạt động mới`} variant="secondary" disabled={busy} onPress={refresh} />
    : null;
}
function FeedPost({ id, active }: { id: number; active: boolean }) {
  const query = usePost(id);
  if ((query.error as { status?: number } | null)?.status === 404) return null;
  return <View style={{ gap: 10 }}>
    {query.error && <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} />}
    {query.isPending ? <LoadingState /> : query.data && canDisplayCachedRead(query.error) ? <PostCard post={query.data} postId={id} mediaActive={active} /> : null}
  </View>;
}
function Activity({ item, active }: { item: FeedItem; active: boolean }) {
  const { colors: c } = useAppTheme();
  if (item.target_type === "POST" && item.target_id != null && item.target_id > 0) return <FeedPost id={item.target_id} active={active} />;
  return <AppCard><AuthorLine author={item.actor} date={item.created_at} /><Text style={{ color: c.textMuted }}>{actionLabels.get(item.action_type ?? "") ?? "Hoạt động mới"}</Text>
    {item.target_type === "SESSION" && item.target_id != null && <AppButton title="Mở câu hỏi của phiên" variant="secondary" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(item.target_id) } })} />}
  </AppCard>;
}
export default function FeedScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { colors: c, isDark } = useAppTheme(); const query = useSocialFeed();
  const [filter, setFilter] = useState<FeedFilter>("ALL");
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: FeedItem; isViewable: boolean }[] }) => {
    setVisible(new Set(viewableItems.filter(token => token.isViewable && token.item.feed_id != null).map(token => token.item.feed_id!)));
  }).current;
  const seen = new Set<number>();
  const rows = canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(p => p.items ?? []) ?? [] : [];
  const items = rows.filter(item => item.feed_id == null || (!seen.has(item.feed_id) && !!seen.add(item.feed_id)))
    .filter(item => filter === "ALL" || (filter === "POST" ? item.target_type === "POST" : item.target_type === "QUESTION" || item.target_type === "SESSION"));
  return <SafeAreaView edges={embedded ? ["bottom"] : ["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={items}
    onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
    keyExtractor={(item, i) => `${item.feed_id ?? "missing"}:${i}`} contentContainerStyle={{ padding: 20, paddingBottom: 84, gap: 16, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={0.4}
    ListHeaderComponent={<View style={{ gap: 16 }}><FeedHeader filter={filter} onFilter={setFilter} />
      {!query.error && query.data?.pages[0]?.checkedAt != null && <NewActivityButton since={query.data.pages[0].checkedAt}
        busy={query.isFetching} refresh={() => void query.refetch()} />}
      {query.error && <ErrorState message={socialError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState
      title={filter === "ALL" ? "Chưa có hoạt động" : "Chưa thấy kết quả phù hợp"}
      description={filter !== "ALL" && query.hasNextPage ? "Bộ lọc áp dụng cho các mục đã tải. Tải thêm để xem các mục cũ hơn." : undefined} />}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined}
    renderItem={({ item }) => <MotionView trigger={filter}><Activity item={item} active={item.feed_id != null && visible.has(item.feed_id)} /></MotionView>} />
    <Pressable accessibilityRole="button" accessibilityLabel="Tạo bài viết" onPress={() => router.push("/social/compose")} style={({ pressed }) => ({ ...softSurface(c, isDark), position: "absolute", right: 20, bottom: 18, width: 52, height: 52, borderRadius: 18, backgroundColor: c.hero, alignItems: "center", justifyContent: "center", shadowOpacity: 0.16, elevation: 5, opacity: pressed ? 0.8 : 1 })}><Icon name="plus" color={c.onHero} size={26} /></Pressable>
  </SafeAreaView>;
}
