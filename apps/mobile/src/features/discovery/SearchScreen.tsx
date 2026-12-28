import { useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, Text, View } from "react-native";
import { formatRelativeTime } from "@/utils/date-time";
import { Icon, type IconName } from "@/components/design";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProtectedLayout } from "@/components/Access";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useNetworkStore } from "@/store/network.store";
import { useDebouncedSearch, useDeleteSavedSearch, useDiscoveryOwner, useRecordSearch, useSavedSearches, useSystemSearch } from "./queries";
import { searchLabels, searchSummary, searchDestination, type SearchType, type SearchResult } from "./model";
import { discoveryError } from "./service";
import { SearchFilter, filterIcons } from "./SearchFilter";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
import { plainWording } from "@/utils/wording";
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
const sessionStatus = { PENDING: "Chờ duyệt", REVIEWING: "Đang duyệt", RESOLVED: "Đã duyệt" } as const;
const difficulty = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó", UNCLASSIFIED: null } as const;
const isImage = (url?: string | null) => !!url && /^https:\/\//.test(url) && !/\.(mp4|mov|m4v|webm|m3u8)(\?|$)/i.test(url);
const dot = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/** One result row, laid out like a social-network search result: picture, bold name, one or two grey lines. */
export function SearchResultCard({ item, term, onOpen }: { item: SearchResult; term?: string; onOpen?: () => void }) {
  const { colors: c } = useAppTheme(); const summary = searchSummary(item); const destination = searchDestination(item);
  const label = item.type ? searchLabels[item.type] : "Kết quả";
  const open = () => { if (destination) { onOpen?.(); router.push(destination); } };
  const press = ({ pressed }: { pressed: boolean }) => ({ flexDirection: "row" as const, gap: 12, alignItems: "center" as const, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.surfaceMuted : "transparent" });
  const a11y = { accessibilityRole: destination ? "button" as const : undefined, accessibilityLabel: `${label}: ${summary.title}${destination ? "" : ". Chưa mở được mục này"}`, disabled: !destination, onPress: open };
  const title = (text: string, lines = 1) => <Highlight text={text} term={term} numberOfLines={lines} style={{ color: c.textPrimary, fontSize: 16, lineHeight: 21, fontWeight: "700" }} />;
  const sub = (text: string, lines = 1) => <Highlight text={text} term={term} numberOfLines={lines} style={{ color: c.textMuted, fontSize: 13, lineHeight: 18 }} />;
  const tile = (icon: IconName) => <View style={{ width: 52, height: 52, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={icon} size={22} color={c.primaryDark} /></View>;
  const missing = !destination && <Text style={{ color: c.textMuted, fontSize: 12, fontStyle: "italic" }}>Chưa mở được mục này</Text>;
  if (item.type === "POST") {
    const post = item.post; const thumb = post?.media_urls?.find(isImage);
    return <Pressable {...a11y} style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 12, gap: 8, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={post?.author_name ?? undefined} uri={post?.author_avatar_url} size={40} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>{post?.author_name ?? "Thành viên"}</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{dot(formatRelativeTime(post?.created_at), post?.post_type === "LEARNING_VIDEO" && "Video bài giảng")}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {!!post?.content && <View style={{ flex: 1 }}><Highlight text={post.post_type === "QUESTION_APPROVED_NOTIFICATION" || post.post_type === "LEADERBOARD_HONOR" ? plainWording(post.content) : post.content} term={term} numberOfLines={3} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21 }} /></View>}
        {thumb && <Image accessibilityLabel="Ảnh trong bài viết" source={{ uri: thumb }} style={{ width: 72, height: 72, borderRadius: 8, backgroundColor: c.surfaceMuted, marginLeft: post?.content ? 0 : undefined }} />}
      </View>
      {((post?.react_count ?? 0) > 0 || (post?.comment_count ?? 0) > 0) && <Text style={{ color: c.textMuted, fontSize: 12 }}>{dot((post?.react_count ?? 0) > 0 && `${post!.react_count} lượt thích`, (post?.comment_count ?? 0) > 0 && `${post!.comment_count} bình luận`)}</Text>}
      {missing}
    </Pressable>;
  }
  if (item.type === "USER") {
    const user = item.user;
    const role = user?.role === "LECTURER" ? "Giảng viên" : user?.role === "STUDENT" ? "Sinh viên" : null;
    return <Pressable {...a11y} style={press}>
      <Avatar name={summary.title} uri={summary.avatar} frameUri={summary.frame} size={52} />
      <View style={{ flex: 1, gap: 2 }}>
        {title(summary.title)}
        {!!dot(role, user?.school_faculty ?? user?.major) && sub(dot(role, user?.school_faculty ?? user?.major))}
        {(user?.followers_count ?? 0) > 0 && <Text style={{ color: c.textMuted, fontSize: 12 }}>{user!.followers_count} người theo dõi</Text>}
        {missing}
      </View>
    </Pressable>;
  }
  const body = item.type === "SUBJECT" ? item.subject?.subject_code
    : item.type === "QUESTION" ? dot(item.question?.subject_name, item.question?.topic_name, item.question?.difficulty ? difficulty[item.question.difficulty] : null)
    : item.type === "SESSION" ? dot(item.session?.subject_name, (item.session?.question_count ?? 0) > 0 && `${item.session!.question_count} câu`, item.session?.status ? sessionStatus[item.session.status] : null)
    : summary.body;
  const head = item.type === "QUESTION" ? item.question?.content ?? summary.title : summary.title;
  return <Pressable {...a11y} style={press}>
    {tile(item.type ? filterIcons[item.type] : "grid")}
    <View style={{ flex: 1, gap: 2 }}>
      {title(head, 2)}
      {!!body && sub(body)}
      {missing}
    </View>
  </Pressable>;
}

const SECTION_ORDER: SearchType[] = ["USER", "POST", "SUBJECT", "QUESTION", "SESSION"];
const SECTION_SIZE: Partial<Record<SearchType, number>> = { USER: 5, POST: 3 };
type Entry = { key: string; kind: "item"; item: SearchResult } | { key: string; kind: "header"; type: SearchType; first: boolean } | { key: string; kind: "more"; type: SearchType };
/** "Tất cả" groups results by kind (people first, then posts…) with a short preview and "Xem tất cả" per group. */
export function groupResults(rows: SearchResult[]): Entry[] {
  const out: Entry[] = [];
  for (const type of SECTION_ORDER) {
    const items = rows.filter(row => row.type === type); if (!items.length) continue;
    out.push({ key: `h:${type}`, kind: "header", type, first: !out.length });
    items.slice(0, SECTION_SIZE[type] ?? 3).forEach((item, i) => out.push({ key: `${type}:${i}`, kind: "item", item }));
    out.push({ key: `m:${type}`, kind: "more", type });
  }
  return out;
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
  const grouped = type === "ALL";
  const entries: Entry[] = grouped ? groupResults(rows) : rows.map((item, i) => ({ key: `${item.type}:${i}`, kind: "item", item }));
  const owner = useDiscoveryOwner();
  const saved = useSavedSearches(); const record = useRecordSearch(); const remove = useDeleteSavedSearch();
  const confirm = (value = input) => { if (owner && value.trim().length >= 2) record.mutate({ owner, term: value }); };
  const pick = (value: string) => { setInput(value); confirm(value); };
  const top = useBackToTop();
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={waiting ? [] : entries} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    keyExtractor={entry => entry.key} contentContainerStyle={{ paddingTop: 12, paddingBottom: 32, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => { if (term && !query.isFetching) void query.refetch(); }} tintColor={c.primaryDark} />}
    onEndReached={() => { if (!waiting && !grouped && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 4 }}><SearchFilter input={input} onInputChange={setInput} value={type} onChange={setType} onSubmit={() => confirm()} />
      {online === false && <Feedback tone="info" message="Không có kết nối mạng. Kết quả đã tải có thể đã cũ; tìm kiếm sẽ tiếp tục khi có kết nối mạng." />}
      {!grouped && !!input.trim() && !waiting && query.data?.pages[0]?.total_hits != null && <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted, fontSize: 13 }}>Khoảng {query.data.pages[0].total_hits} kết quả</Text>}
      {!waiting && query.error && <ErrorState message={discoveryError(query.error)} onRetry={() => { if (!query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={!input.trim() ? <View style={{ gap: 8, paddingHorizontal: 16 }}>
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
    renderItem={({ item: entry }) => entry.kind === "item" ? <SearchResultCard item={entry.item} term={term} onOpen={() => confirm(term)} />
      : entry.kind === "header" ? <View style={{ paddingHorizontal: 16, paddingTop: entry.first ? 4 : 14, paddingBottom: 4, ...(entry.first ? {} : { borderTopWidth: 8, borderTopColor: c.surfaceMuted, marginTop: 6 }) }}>
        <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 18, fontWeight: "800" }}>{searchLabels[entry.type]}</Text>
      </View>
      : <Pressable accessibilityRole="button" accessibilityLabel={`Xem tất cả kết quả ${searchLabels[entry.type]}`} onPress={() => setType(entry.type)}
        style={({ pressed }) => ({ marginHorizontal: 16, marginTop: 6, marginBottom: 4, height: 38, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.divider : c.surfaceMuted })}>
        <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: "600" }}>Xem tất cả</Text>
      </Pressable>}
    ListFooterComponent={!waiting && !grouped && query.hasNextPage ? <View style={{ paddingHorizontal: 16, paddingTop: 8 }}><AppButton icon="plus" title="Tải thêm kết quả" loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => void query.fetchNextPage()} /></View> : undefined} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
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
