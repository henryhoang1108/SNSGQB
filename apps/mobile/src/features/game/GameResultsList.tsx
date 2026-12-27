import type { ReactElement } from "react";
import { FlatList, RefreshControl, View, type ListRenderItem } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { gameResultsError } from "./results";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";

type ListQuery = {
  error: Error | null; isPending: boolean; isFetching: boolean; isRefetching: boolean;
  hasPreviousPage: boolean; hasNextPage: boolean; isFetchingPreviousPage: boolean; isFetchingNextPage: boolean;
  isFetchPreviousPageError: boolean; isFetchNextPageError: boolean;
  refetch: () => Promise<unknown>;
  fetchPreviousPage: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
  fetchNextPage: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
};

export function GameResultsList<T>({ items, query, enabled = true, header, emptyTitle, keyExtractor, renderItem }: {
  items: T[]; query: ListQuery; enabled?: boolean; header?: ReactElement; emptyTitle: string;
  keyExtractor: (item: T, index: number) => string; renderItem: ListRenderItem<T>;
}) {
  const offline = useNetworkStore(state => state.online) === false;
  const { colors } = useAppTheme();
  const blocked = !enabled || offline || query.isFetching;
  const pagesAvailable = enabled && canDisplayCachedRead(query.error);
  function refresh() { if (!blocked) void query.refetch(); }
  function previous() { if (!blocked && query.hasPreviousPage) void query.fetchPreviousPage({ cancelRefetch: false }); }
  function next() { if (!blocked && query.hasNextPage) void query.fetchNextPage({ cancelRefetch: false }); }
  const retry = pagesAvailable && query.isFetchPreviousPageError ? previous : pagesAvailable && query.isFetchNextPageError ? next : refresh;

  const top = useBackToTop();
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={items} keyExtractor={keyExtractor} renderItem={renderItem}
      contentContainerStyle={{ padding: 20, gap: 14, flexGrow: 1 }}
      refreshControl={<RefreshControl enabled={enabled && !offline} refreshing={query.isRefetching} onRefresh={refresh} />}
      ListHeaderComponent={<View style={{ gap: 14 }}>
        {header}
        {enabled && offline && <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />}
        {enabled && query.error && <ErrorState message={gameResultsError(query.error)} onRetry={blocked ? undefined : retry} />}
        {pagesAvailable && query.hasPreviousPage && <AppButton title="Tải trang trước" variant="secondary"
          loading={query.isFetchingPreviousPage} disabled={blocked} onPress={previous} />}
      </View>}
      ListEmptyComponent={!enabled || query.error ? undefined : query.isPending
        ? offline ? undefined : <LoadingState />
        : <EmptyState title={emptyTitle} />}
      ListFooterComponent={pagesAvailable && query.hasNextPage
        ? <AppButton title="Tải thêm" variant="secondary" loading={query.isFetchingNextPage} disabled={blocked} onPress={next} />
        : undefined}
    />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
  </SafeAreaView>;
}
