import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { components } from "@sqb/api-types";
import { api } from "@/api/client";
import { colors } from "@/theme/colors";
import { feedAction, feedText } from "@/features/feed/presentation";
import { useAuthStore } from "@/store/auth.store";
import { DEMO_MODE, getDemoFeed } from "@/demo";
import type { FeedPage } from "@/features/feed/presentation";

export default function FeedScreen() {
  const userId = useAuthStore(s => s.user?.userId);
  const [refreshing, setRefreshing] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ["activity-feeds", DEMO_MODE ? "demo" : "live", userId], enabled: !!userId,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }): Promise<FeedPage> => DEMO_MODE ? Promise.resolve(getDemoFeed()) : api.get<components["schemas"]["CursorResponseActivityFeedItemDto"]>("/activity-feeds", { after: pageParam, limit: 20 }, { signal }),
    getNextPageParam: (last, _pages, cursor) => last.pagination?.has_next && last.pagination.after !== cursor
      ? last.pagination.after ?? undefined : undefined,
  });
  const items = [...new Map((query.data?.pages.flatMap(p => p.items ?? []) ?? [])
    .filter(item => item.feed_id != null).map(item => [item.feed_id, item])).values()];
  async function onRefresh() {
    setRefreshing(true);
    try { await query.refetch(); } finally { setRefreshing(false); }
  }
  return <View style={styles.list}>
    {DEMO_MODE && <Text style={styles.demo}>Chế độ demo · Dữ liệu mẫu</Text>}
    <FlashList
    data={items} keyExtractor={item => String(item.feed_id)}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
    onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }}
    onEndReachedThreshold={0.4}
    ListHeaderComponent={query.isError ? <Pressable style={styles.center} onPress={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}>
      <Text accessibilityRole="alert" style={styles.error}>{query.error.message}</Text><Text style={styles.author}>Thử lại</Text>
    </Pressable> : null}
    ListEmptyComponent={<View style={styles.center}>{query.isLoading ? <ActivityIndicator /> : <Text style={styles.muted}>Chưa có hoạt động nào.</Text>}</View>}
    ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator style={styles.center} /> : null}
    renderItem={({ item }) => <View style={styles.card}>
      <Text style={styles.author}>{item.actor?.full_name ?? "Người dùng"}</Text>
      <Text style={styles.muted}>{feedAction(item)}</Text>
      <Text style={styles.content} numberOfLines={6}>{feedText(item.content)}</Text>
      {item.created_at && <Text style={styles.muted}>{new Date(item.created_at).toLocaleString("vi-VN")}</Text>}
    </View>} /></View>;
}
const styles = StyleSheet.create({
  demo: { padding: 12, color: colors.primary, backgroundColor: colors.surface, textAlign: "center" },
  list: { flex: 1, backgroundColor: colors.background },
  card: { backgroundColor: colors.surface, marginHorizontal: 12, marginTop: 12, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  author: { fontWeight: "600", color: colors.textPrimary, marginBottom: 6 },
  content: { color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.textSecondary, fontSize: 13, marginVertical: 6 },
  error: { color: colors.danger }, center: { padding: 32, alignItems: "center" },
});
