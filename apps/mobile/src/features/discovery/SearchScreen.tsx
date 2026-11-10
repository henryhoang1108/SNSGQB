import { useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProtectedLayout, SessionRequired } from "@/components/Access";
import { AppButton, AppCard, AppTextInput, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { useNetworkStore } from "@/store/network.store";
import { useDebouncedSearch, useDiscoveryOwner, useSystemSearch } from "./queries";
import { searchType, searchLabels, searchSummary, searchDestination, type SearchType, type SearchResult } from "./model";
import { discoveryError } from "./service";
import type { IconName } from "@/components/design";
const filterIcons: Record<SearchType, IconName> = { ALL: "grid", USER: "person", POST: "comment", SUBJECT: "book", QUESTION: "sparkle", SESSION: "exam" };
export default function SearchScreen({ initialType = "ALL" }: { initialType?: SearchType }) {
  const owner = useDiscoveryOwner();
  return <ProtectedLayout fallback={<SessionRequired fullSafeArea={false} feature="Tìm kiếm" />}>{owner ? <SearchBody key={`${owner}:${initialType}`} initialType={initialType} /> : <LoadingState />}</ProtectedLayout>;
}
export function SearchResultCard({ item }: { item: SearchResult }) {
  const { colors: c, typography } = useAppTheme(); const summary = searchSummary(item); const destination = searchDestination(item);
  return <AppCard><Text style={{ color: c.textMuted }}>{item.type ? searchLabels[item.type] : "Chưa xác định"}</Text>
    {summary.avatar && <Avatar name={summary.title} uri={summary.avatar} size={40} />}
    <Text style={{ ...typography.heading, color: c.textPrimary }}>{summary.title}</Text>
    {!!summary.body && <Text numberOfLines={6} style={{ color: c.textPrimary, lineHeight: 23 }}>{summary.body}</Text>}
    {destination ? <AppButton title={item.type === "QUESTION" || item.type === "SESSION" ? "Mở câu hỏi của phiên" : "Xem chi tiết"} variant="secondary" onPress={() => router.push(destination)} /> : <Text style={{ color: c.textMuted }}>Chưa có đủ thông tin hoặc màn hình phù hợp để mở chi tiết.</Text>}
  </AppCard>;
}
function SearchBody({ initialType }: { initialType: SearchType }) {
  const [input, setInput] = useState(""); const [type, setType] = useState(initialType);
  const term = useDebouncedSearch(input); const query = useSystemSearch(term, type); const { colors: c } = useAppTheme();
  const online = useNetworkStore(s => s.online);
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Tìm kiếm cần Live Mode. Không có dữ liệu mẫu." /></ScreenContainer>;
  const rows = query.data?.pages.flatMap(p => p.items ?? []) ?? [];
  const waiting = input.trim() !== term;
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={waiting ? [] : rows} keyboardShouldPersistTaps="handled"
    keyExtractor={(item, i) => `${item.type}:${i}`} contentContainerStyle={{ padding: 20, gap: 14, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => { if (term && !query.isFetching) void query.refetch(); }} tintColor={c.primaryDark} />}
    onEndReached={() => { if (!waiting && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 12 }}><AppTextInput label="Tìm kiếm toàn hệ thống" placeholder="Nhập từ khóa…" value={input} onChangeText={setInput} autoCorrect={false} returnKeyType="search" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{searchType.options.map(value => <AppButton compact selected={value === type} key={value} icon={value === type ? "check" : filterIcons[value]} title={searchLabels[value]} accessibilityLabel={`${searchLabels[value]}${value === type ? ", đang chọn" : ""}`} variant={value === type ? "primary" : "secondary"} onPress={() => setType(value)} />)}</View>
      <AppButton icon="people" title="Bạn bè và các mối quan hệ" variant="ghost" onPress={() => router.push("/social/relationships")} />
      {online === false && <Feedback tone="info" message="Không có mạng. Kết quả đã tải có thể đã cũ; tìm kiếm sẽ tiếp tục khi có mạng." />}
      {!waiting && query.data?.pages[0]?.total_hits != null && <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>{query.data.pages[0].total_hits} kết quả theo backend</Text>}
      {!waiting && query.error && <ErrorState message={discoveryError(query.error)} onRetry={() => { if (!query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={!input.trim() ? <EmptyState title="Bạn muốn tìm gì hôm nay?" description="Tìm người dùng, bài viết, môn học, câu hỏi và phiên câu hỏi." /> : online === false ? <EmptyState title="Cần kết nối mạng để tìm kiếm" /> : waiting || query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Không có kết quả phù hợp" />}
    renderItem={({ item }) => <SearchResultCard item={item} />}
    ListFooterComponent={!waiting && query.hasNextPage ? <AppButton icon="plus" title="Tải thêm kết quả" loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
