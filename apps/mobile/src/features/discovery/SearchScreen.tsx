import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/design";
import { softSurface } from "@/theme/surfaces";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProtectedLayout } from "@/components/Access";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useNetworkStore } from "@/store/network.store";
import { useDebouncedSearch, useDeleteSavedSearch, useDiscoveryOwner, useRecordSearch, useSavedSearches, useSystemSearch } from "./queries";
import { searchLabels, searchSummary, searchDestination, type SearchType, type SearchResult } from "./model";
import { discoveryError } from "./service";
import { SearchFilter, filterIcons } from "./SearchFilter";
export default function SearchScreen({ initialType = "ALL" }: { initialType?: SearchType }) {
  const owner = useDiscoveryOwner();
  return <ProtectedLayout>{owner ? <SearchBody key={`${owner}:${initialType}`} initialType={initialType} /> : <LoadingState />}</ProtectedLayout>;
}
/** Bold every case-insensitive occurrence of the search term, so users see why a result matched. */
export function Highlight({ text, term, style, numberOfLines }: { text: string; term?: string; style: object; numberOfLines?: number }) {
  const { colors: c } = useAppTheme();
  const needle = term?.trim();
  if (!needle) return <Text numberOfLines={numberOfLines} style={style}>{text}</Text>;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "ig"));
  return <Text numberOfLines={numberOfLines} style={style}>{parts.map((part, i) => part.toLowerCase() === needle.toLowerCase()
    ? <Text key={i} style={{ fontWeight: "800", color: c.primaryDark }}>{part}</Text> : part)}</Text>;
}
export function SearchResultCard({ item, term, onOpen }: { item: SearchResult; term?: string; onOpen?: () => void }) {
  const { colors: c, isDark } = useAppTheme(); const summary = searchSummary(item); const destination = searchDestination(item);
  const label = item.type ? searchLabels[item.type] : "Kết quả";
  const icon = item.type ? filterIcons[item.type] : "grid";
  return <Pressable accessibilityRole={destination ? "button" : undefined} accessibilityLabel={`${label}: ${summary.title}${destination ? "" : ". Chưa mở được mục này"}`}
    disabled={!destination} onPress={() => { if (destination) { onOpen?.(); router.push(destination); } }}
    style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderRadius: 18, padding: 14, flexDirection: "row", gap: 12, alignItems: "center", opacity: pressed ? 0.85 : 1 })}>
    {item.type === "USER" || summary.avatar ? <Avatar name={summary.title} uri={summary.avatar} frameUri={summary.frame} size={46} />
      : <View style={{ width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name={icon} size={20} color={c.primaryDark} /></View>}
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: c.primaryDark, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 }}>{label.toUpperCase()}</Text>
      <Highlight text={summary.title} term={term} numberOfLines={2} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: "700" }} />
      {!!summary.body && <Highlight text={summary.body} term={term} numberOfLines={2} style={{ color: c.textMuted, fontSize: 13, lineHeight: 19 }} />}
      {!destination && <Text style={{ color: c.textMuted, fontSize: 11, fontStyle: "italic" }}>Chưa mở được mục này</Text>}
    </View>
    {destination && <Icon name="chevron" size={15} color={c.textMuted} />}
  </Pressable>;
}
const suggestions: { title: string; hint: string; icon: IconName; type?: SearchType; route?: "/social/relationships" }[] = [
  { title: "Bạn bè và các mối quan hệ", hint: "Lời mời, người theo dõi, danh sách chặn", icon: "people", route: "/social/relationships" },
  { title: "Tìm người dùng", hint: "Sinh viên, giảng viên theo tên", icon: "person", type: "USER" },
  { title: "Tìm môn học", hint: "Theo tên hoặc mã môn", icon: "book", type: "SUBJECT" },
  { title: "Tìm câu hỏi", hint: "Theo nội dung câu hỏi đã duyệt", icon: "sparkle", type: "QUESTION" },
];
function SearchBody({ initialType }: { initialType: SearchType }) {
  const [input, setInput] = useState(""); const [type, setType] = useState(initialType);
  const term = useDebouncedSearch(input); const query = useSystemSearch(term, type); const { colors: c } = useAppTheme();
  const online = useNetworkStore(s => s.online);
  const rows = query.data?.pages.flatMap(p => p.items ?? []) ?? [];
  const waiting = input.trim() !== term;
  const owner = useDiscoveryOwner();
  const saved = useSavedSearches(); const record = useRecordSearch(); const remove = useDeleteSavedSearch();
  const confirm = (value = input) => { if (owner && value.trim().length >= 2) record.mutate({ owner, term: value }); };
  const pick = (value: string) => { setInput(value); confirm(value); };
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList data={waiting ? [] : rows} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    keyExtractor={(item, i) => `${item.type}:${i}`} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, gap: 10, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => { if (term && !query.isFetching) void query.refetch(); }} tintColor={c.primaryDark} />}
    onEndReached={() => { if (!waiting && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 12 }}><SearchFilter input={input} onInputChange={setInput} value={type} onChange={setType} onSubmit={() => confirm()} />
      {online === false && <Feedback tone="info" message="Không có mạng. Kết quả đã tải có thể đã cũ; tìm kiếm sẽ tiếp tục khi có mạng." />}
      {!!input.trim() && !waiting && query.data?.pages[0]?.total_hits != null && <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>{query.data.pages[0].total_hits} KẾT QUẢ CHO “{term}”</Text>}
      {!waiting && query.error && <ErrorState message={discoveryError(query.error)} onRetry={() => { if (!query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={!input.trim() ? <View style={{ gap: 8 }}>
      <RecentSearches items={saved.data?.saved_searches ?? []} onPick={pick} onDelete={savedId => { if (owner) remove.mutate({ owner, id: savedId }); }} />
      <TrendingSearches items={saved.data?.trending_searches ?? []} onPick={pick} />
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3, paddingTop: 4 }}>GỢI Ý</Text>
      {suggestions.map(item => <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} accessibilityHint={item.hint}
        onPress={() => { if (item.route) router.push(item.route); else if (item.type) setType(item.type); }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={item.icon} size={18} color={c.primaryDark} /></View>
        <View style={{ flex: 1, gap: 1 }}><Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{item.title}</Text><Text style={{ color: c.textMuted, fontSize: 12 }}>{item.hint}</Text></View>
        <Icon name="chevron" size={14} color={c.textMuted} />
      </Pressable>)}
    </View> : online === false ? <EmptyState title="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." /> : waiting || query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Không có kết quả phù hợp" description={type === "ALL" ? "Thử từ khóa ngắn hơn hoặc viết không dấu." : `Không thấy trong mục ${searchLabels[type]}. Thử tìm trong Tất cả.`} />}
    renderItem={({ item }) => <SearchResultCard item={item} term={term} onOpen={() => confirm(term)} />}
    ListFooterComponent={!waiting && query.hasNextPage ? <AppButton icon="plus" title="Tải thêm kết quả" loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}

function RecentSearches({ items, onPick, onDelete }: { items: { saved_search_id: number; query_text: string }[]; onPick: (value: string) => void; onDelete: (id: number) => void }) {
  const { colors: c } = useAppTheme();
  if (!items.length) return null;
  return <View style={{ gap: 2, paddingBottom: 8 }}>
    <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3, paddingTop: 4, paddingBottom: 4 }}>TÌM KIẾM GẦN ĐÂY</Text>
    {items.slice(0, 8).map(item => <View key={item.saved_search_id} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Tìm lại ${item.query_text}`} onPress={() => onPick(item.query_text)}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
        <Icon name="clock" size={16} color={c.textMuted} />
        <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary, fontSize: 15 }}>{item.query_text}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xóa ${item.query_text} khỏi lịch sử`} hitSlop={8} onPress={() => onDelete(item.saved_search_id)}
        style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={14} color={c.textMuted} /></Pressable>
    </View>)}
  </View>;
}
function TrendingSearches({ items, onPick }: { items: string[]; onPick: (value: string) => void }) {
  const { colors: c } = useAppTheme();
  const list = items.filter(item => item.trim()).slice(0, 10);
  if (!list.length) return null;
  return <View style={{ gap: 10, paddingBottom: 12 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="flame" size={14} color={c.accent} /><Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>ĐANG THỊNH HÀNH</Text></View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {list.map((item, index) => <Pressable key={`${item}:${index}`} accessibilityRole="button" accessibilityLabel={`Tìm ${item}`} onPress={() => onPick(item)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: pressed ? c.primarySoft : c.surface, borderWidth: 1, borderColor: c.divider })}>
        <Text style={{ color: index < 3 ? c.accent : c.textMuted, fontSize: 12, fontWeight: "800" }}>{index + 1}</Text>
        <Text style={{ color: c.textPrimary, fontSize: 13, fontWeight: "500" }}>{item}</Text>
      </Pressable>)}
    </View>
  </View>;
}
