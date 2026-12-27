import { canDisplayCachedRead } from "@/api/cache-access";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, MotionView } from "@/components/design";
import { FeedHeader, FeedTopBar, type FeedFilter } from "./FeedHeader";
import { CollapsingHeader, CollapsingList, FollowHeader, useCollapsingHeader } from "@/components/CollapsingHeader";
import { useTabBarInset } from "@/components/TabBarInset";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
import type { IconName } from "@/components/design";
import { formatRelativeTime } from "@/utils/date-time";
import { softSurface } from "@/theme/surfaces";
import { useAppTheme } from "@/theme/useAppTheme";
import { prefetchPosts, useNewFeedCount, usePost, useSocialFeed } from "./queries";
import { socialError } from "./service";
import { PostCard } from "./PostCard";
import { PostSkeleton } from "./PostSkeleton";
import type { FeedItem } from "./model";
import { useDataSaver } from "@/store/data-saver.store";
import { useAuthStore } from "@/store/auth.store";
type Tone = "primary" | "accent" | "warning" | "info";
/** How each non-post activity reads in the feed: a sentence after the actor's name, plus an icon. */
export const activityStyles = new Map<string, { text: string; icon: IconName; tone: Tone }>([
  ["CREATED_POST", { text: "đã đăng một bài viết", icon: "edit", tone: "primary" }],
  ["PUBLISHED_LECTURE_VIDEO", { text: "đã đăng video bài giảng", icon: "play", tone: "info" }],
  ["SESSION_RESOLVED_APPROVED", { text: "có bộ câu hỏi vừa được duyệt", icon: "check", tone: "primary" }],
  ["LEADERBOARD_HONOR_PUBLISHED", { text: "được vinh danh trên bảng xếp hạng", icon: "trophy", tone: "warning" }],
  ["EARNED_BADGE", { text: "vừa nhận một huy hiệu mới", icon: "medal", tone: "warning" }],
  ["REACHED_MILESTONE", { text: "vừa đạt một cột mốc mới", icon: "flame", tone: "accent" }],
]);
/** Floating pill like "New posts" on social apps: visible wherever the user is in the feed. */
function NewActivityButton({ since, busy, refresh }: { since: number; busy: boolean; refresh: () => void }) {
  const { colors: c } = useAppTheme();
  const query = useNewFeedCount(since);
  const count = query.data?.new_count;
  return !query.error && count != null && count > 0
    ? <Pressable accessibilityRole="button" accessibilityLabel={`Xem ${count} hoạt động mới`} accessibilityState={{ disabled: busy }} disabled={busy} onPress={refresh} hitSlop={8}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: c.primaryDark,
        shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6, opacity: pressed || busy ? 0.85 : 1 })}>
      <Icon name="arrowUp" size={14} color={c.onHero} />
      <Text style={{ color: c.onHero, fontSize: 13, fontWeight: "700" }}>{count > 99 ? "99+" : count} hoạt động mới</Text>
    </Pressable>
    : null;
}
function FeedPost({ id, active }: { id: number; active: boolean }) {
  const query = usePost(id);
  if ((query.error as { status?: number } | null)?.status === 404) return null;
  return <View style={{ gap: 10 }}>
    {query.error && <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} />}
    {query.isPending ? <PostSkeleton count={1} /> : query.data && canDisplayCachedRead(query.error) ? <PostCard post={query.data} postId={id} mediaActive={active} /> : null}
  </View>;
}
const Activity = memo(function Activity({ item, active, lecturer }: { item: FeedItem; active: boolean; lecturer: boolean }) {
  const { colors: c } = useAppTheme();
  if (item.target_type === "POST" && item.target_id != null && item.target_id > 0) return <FeedPost id={item.target_id} active={active} />;
  const style = activityStyles.get(item.action_type ?? "") ?? { text: "có hoạt động mới", icon: "sparkle" as IconName, tone: "primary" as Tone };
  const tones = { primary: [c.primarySoft, c.primaryDark], accent: [c.accentSoft, c.accent], warning: [c.accentSoft, c.warning], info: [c.surfaceMuted, c.info] } as const;
  const [bg, fg] = tones[style.tone];
  const name = item.actor?.full_name ?? "Một thành viên";
  const time = formatRelativeTime(item.created_at);
  const session = item.target_type === "SESSION" && item.target_id != null;
  const openActor = item.actor?.user_id != null && item.actor.user_id > 0 ? () => router.push({ pathname: "/social/user", params: { userId: String(item.actor!.user_id) } }) : undefined;
  return <AppCard style={{ padding: 14, gap: 12, borderRadius: 20 }}>
    <Pressable accessibilityRole={openActor ? "button" : undefined} accessibilityLabel={`${name} ${style.text}${time ? `, ${time}` : ""}`} disabled={!openActor} onPress={openActor}
      style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View>
        <Avatar uri={item.actor?.avatar_url} frameUri={item.actor?.frame_url} name={item.actor?.full_name} size={44} />
        <View style={{ position: "absolute", right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: 2, borderColor: c.surface }}>
          <Icon name={style.icon} size={11} color={fg} />
        </View>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}><Text style={{ fontWeight: "700" }}>{name}</Text> {style.text}</Text>
        {time && <Text style={{ color: c.textMuted, fontSize: 12 }}>{time}</Text>}
      </View>
    </Pressable>
    {session && !lecturer && <AppButton compact icon="target" title="Luyện bộ câu hỏi này" variant="secondary" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(item.target_id) } })} />}
  </AppCard>;
});
export default function FeedScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  const saver = useDataSaver();
  const { colors: c, isDark } = useAppTheme(); const query = useSocialFeed();
  const top = useBackToTop(); const tab = useTabBarInset();
  const header = useCollapsingHeader(top.onScroll);
  const [filter, setFilter] = useState<FeedFilter>("ALL");
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: FeedItem; isViewable: boolean }[] }) => {
    setVisible(new Set(viewableItems.filter(token => token.isViewable && token.item.feed_id != null).map(token => token.item.feed_id!)));
  }).current;
  const cached = canDisplayCachedRead(query.error);
  const items = useMemo(() => {
    const seen = new Set<number>();
    const rows = cached ? query.data?.pages.flatMap(p => p.items ?? []) ?? [] : [];
    return rows.filter(item => item.feed_id == null || (!seen.has(item.feed_id) && !!seen.add(item.feed_id)))
      .filter(item => filter === "ALL" || (filter === "POST" ? item.target_type === "POST" : item.target_type === "QUESTION" || item.target_type === "SESSION"));
  }, [cached, query.data, filter]);
  // The feed only lists ids, so every post of a newly loaded page is requested together instead of one by one as it scrolls in.
  useEffect(() => {
    const ids = (query.data?.pages ?? []).flatMap(p => p.items ?? []).flatMap(item => item.target_type === "POST" && item.target_id != null && item.target_id > 0 ? [item.target_id] : []);
    prefetchPosts(ids);
  }, [query.data]);
  const renderItem = useCallback(({ item, index }: { item: FeedItem; index: number }) => <MotionView trigger={filter} animate={index < 5} delay={index * 50}>
    <Activity item={item} lecturer={lecturer} active={item.feed_id != null && visible.has(item.feed_id)} /></MotionView>, [filter, lecturer, visible]);
  return <SafeAreaView edges={tab.edges(!embedded)} style={{ flex: 1, backgroundColor: c.background }}>
    <View style={{ flex: 1, overflow: "hidden" }}>
    <CollapsingList ref={top.ref as never} data={items} onScroll={header.onScroll} scrollEventThrottle={16}
    onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
    keyExtractor={(item, i) => `${item.feed_id ?? "missing"}:${i}`} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: (header.height || 96) + 10, paddingBottom: 28 + tab.space, gap: 14, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} progressViewOffset={header.height} />}
    onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={saver ? 0.15 : 0.4}
    ListHeaderComponent={<View style={{ gap: 14 }}><FeedHeader />
      {query.error && <ErrorState message={socialError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={query.isPending ? <PostSkeleton /> : query.error ? undefined : <EmptyState
      title={filter === "ALL" ? "Chưa có hoạt động" : "Chưa thấy kết quả phù hợp"}
      description={filter !== "ALL" && query.hasNextPage ? "Bộ lọc áp dụng cho các mục đã tải. Tải thêm để xem các mục cũ hơn." : undefined} />}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
      : items.length > 3 && !query.error ? <View style={{ alignItems: "center", gap: 6, paddingVertical: 18 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name="check" size={18} color={c.primaryDark} /></View>
        <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: "600" }}>Bạn đã xem hết bảng tin</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>Kéo xuống ở đầu trang để làm mới</Text>
      </View> : undefined}
    initialNumToRender={4} maxToRenderPerBatch={4} windowSize={9} renderItem={renderItem} />
    <CollapsingHeader translateY={header.translateY} onLayout={header.onHeaderLayout}><FeedTopBar filter={filter} onFilter={setFilter} /></CollapsingHeader>
    {!query.error && query.data?.pages[0]?.checkedAt != null && <FollowHeader translateY={header.translateY} height={header.height}>
      <NewActivityButton since={query.data.pages[0].checkedAt} busy={query.isFetching} refresh={() => { top.scrollTop(); void query.refetch(); }} />
    </FollowHeader>}
    <BackToTopButton visible={top.show} onPress={top.scrollTop} bottom={18 + tab.space} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Tạo bài viết" onPress={() => router.push("/social/compose")} style={({ pressed }) => ({ ...softSurface(c, isDark), position: "absolute", right: 20, bottom: 18 + tab.space, width: 52, height: 52, borderRadius: 18, backgroundColor: c.hero, alignItems: "center", justifyContent: "center", shadowOpacity: 0.16, elevation: 5, opacity: pressed ? 0.8 : 1 })}><Icon name="plus" color={c.onHero} size={26} /></Pressable>
  </SafeAreaView>;
}
