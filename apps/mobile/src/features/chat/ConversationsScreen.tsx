import { useTabBarInset } from "@/components/TabBarInset";
import { useUndoStore } from "@/store/undo.store";
import { useNetworkStore } from "@/store/network.store";
import { useDataSaver } from "@/store/data-saver.store";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { Chip, SearchField } from "@/components/Chip";
import { searchText } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, Avatar, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { queryClient } from "@/api/query-client";
import { useHiddenVault } from "./hidden-vault";
import { useChatOwner, useChatPresence, useConversations } from "./queries";
import { chatError, getMessages } from "./service";
import { isOfflineError } from "@/utils/errors";
import { ConnectionStatus } from "./components";
import { Icon } from "@/components/design";
import { ChatArtwork } from "@/components/ReferenceArtwork";
import { formatTime } from "@/utils/date-time";
import { conversationPreview, conversationTime, latestFirst, unreadLabel, visibleInbox } from "./inbox";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
export default function ConversationsScreen() {
  const tab = useTabBarInset();
  const top = useBackToTop();
  const { colors: c } = useAppTheme(); const owner = useChatOwner(); const query = useConversations(); const vault = useHiddenVault(); const online = useNetworkStore(state => state.online); const saver = useDataSaver();
  const knownHidden = vault.owner === owner ? vault.knownHidden : undefined;
  const undoHidden = useUndoStore(st => st.hidden);
  const all = useMemo(() => visibleInbox(query.data, query.error, knownHidden).filter(row => !undoHidden[`conversation:${row.conversation_id}`]).sort(latestFirst), [query.data, query.error, knownHidden, undoHidden]);
  // Pre-cache the latest page of recent already-read chats while online so opening them offline shows history.
  // Never prefetch unread conversations because GET /messages marks them as read on the backend.
  const prefetchIds = useMemo(() => all
    .filter(row => row.conversation_id != null && !row.hidden_at && (row.unread_count ?? 0) === 0)
    .slice(0, 6)
    .map(row => row.conversation_id!)
    .join(","), [all]);
  useEffect(() => {
    if (!owner || online !== true || saver || !prefetchIds || typeof queryClient.prefetchInfiniteQuery !== "function") return;
    const ids = prefetchIds.split(",").map(Number).filter(n => Number.isSafeInteger(n) && n > 0);
    let cancelled = false;
    void (async () => {
      for (const id of ids) {
        if (cancelled || owner !== questionBankScope() || useNetworkStore.getState().online === false) return;
        const key = ["chat", owner, "messages", id] as const;
        if (queryClient.getQueryData(key)) continue;
        await queryClient.prefetchInfiniteQuery({
          queryKey: key,
          initialPageParam: undefined as number | undefined,
          queryFn: ({ pageParam, signal }) => getMessages(owner, id, pageParam, signal),
          staleTime: 60_000,
        }).catch(() => {});
      }
    })();
    return () => { cancelled = true; };
  }, [owner, online, saver, prefetchIds]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "unread" | "group">("all");
  const unreadTotal = all.filter(row => (row.unread_count ?? 0) > 0).length;
  const rows = all.filter(row => (filter === "all" || (filter === "unread" ? (row.unread_count ?? 0) > 0 : row.type === "GROUP"))
    && (!search.trim() || searchText(row.display_name ?? "").includes(searchText(search))));
  const [visible, setVisible] = useState<number[]>([]);
  const onVisible = useRef(({ viewableItems }: { viewableItems: { item: { conversation_id?: number | null }; isViewable: boolean }[] }) => {
    setVisible(viewableItems.flatMap(({ item, isViewable }) => isViewable && item.conversation_id != null ? [item.conversation_id] : []));
  }).current;
  const directIds = rows.flatMap(row => row.type === "DIRECT" && row.conversation_id != null && visible.includes(row.conversation_id) ? [row.conversation_id] : []).sort((a, b) => a - b).slice(0, 100);
  const presence = useChatPresence(directIds);
  const activePeers = new Set(presence?.filter(row => row.active).map(row => row.conversation_id));
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    if (online === false || refreshing) return;
    setRefreshing(true);
    void Promise.resolve(query.refetch()).finally(() => setRefreshing(false));
  };
  return <SafeAreaView edges={tab.edges(true)} style={{ flex: 1, backgroundColor: c.background }}>
    <FlashList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={rows} onViewableItemsChanged={onVisible} keyExtractor={(item, i) => String(item.conversation_id ?? `missing:${i}`)}
    keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24 + tab.space }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 12, paddingHorizontal: 4, paddingBottom: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}><Text accessibilityRole="header" style={{ fontSize: 26, letterSpacing: -0.6, fontWeight: "800", color: c.textPrimary }}>Tin nhắn</Text><ConnectionStatus owner={owner} compact /></View>
        <View style={{ flexDirection: "row", gap: 2 }}><AppButton compact iconOnly icon="search" title="Tìm người để nhắn tin" variant="ghost" onPress={() => router.push("/social/people")} /><AppButton compact iconOnly icon="lock" title="Kho trò chuyện ẩn / PIN" variant="ghost" onPress={() => router.push("/chat/hidden")} /><AppButton compact iconOnly icon="bell" title="Lời mời nhóm" variant="ghost" onPress={() => router.push("/chat/invitations")} /><AppButton compact iconOnly icon="groupAdd" title="Tạo nhóm chat" onPress={() => router.push("/chat/create-group")} /></View>
      </View>
      <SearchField label="Tìm hội thoại" placeholder="Tìm theo tên hội thoại…" value={search} onChangeText={setSearch} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip title="Tất cả" selected={filter === "all"} onPress={() => setFilter("all")} />
        <Chip title="Chưa đọc" selected={filter === "unread"} count={unreadTotal || undefined} onPress={() => setFilter("unread")} />
        <Chip title="Nhóm" icon="people" selected={filter === "group"} onPress={() => setFilter("group")} />
      </ScrollView>
      {query.error && online !== false && !isOfflineError(query.error) && <ErrorState message={chatError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={(online === false || isOfflineError(query.error)) && !query.data ? undefined : query.isPending ? <LoadingState rows={6} message="Đang tải hội thoại…" /> : query.error ? undefined : all.length > 0 ? <EmptyState title={search.trim() ? "Không tìm thấy hội thoại" : filter === "unread" ? "Bạn đã đọc hết tin nhắn" : "Chưa có nhóm nào"} description={search.trim() ? "Thử tên khác." : undefined} />
      : <EmptyState title="Chưa có hội thoại" description="Tìm bạn bè để bắt đầu trò chuyện hoặc tạo nhóm học tập." illustration={<ChatArtwork />} />}
    renderItem={({ item }) => {
      const id = item.conversation_id;
      const name = item.display_name ?? "Chưa có tên hội thoại";
      const time = formatTime(conversationTime(item));
      const preview = conversationPreview(item.last_message);
      const unread = Math.max(0, item.unread_count ?? 0);
      const peerActive = item.type === "DIRECT" && id != null && activePeers.has(id);
      const label = [`Mở hội thoại ${name}`, peerActive && "Đang hoạt động", preview, time, unread > 0 && `${unread} tin chưa đọc`].filter(Boolean).join(", ");
      return (
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: id == null }} disabled={id == null}
          onPress={() => { if (id != null) router.push({ pathname: "/chat/room", params: { conversationId: String(id) } }); }}
          style={({ pressed }) => ({ backgroundColor: pressed ? c.surfaceMuted : "transparent", borderRadius: 16,
            paddingHorizontal: 8, paddingVertical: 9, flexDirection: "row", gap: 12, alignItems: "center" })}>
          <View>
            <Avatar uri={item.display_avatar_url} name={name} size={54} />
            {peerActive && <View style={{ position: "absolute", right: 1, bottom: 1, width: 15, height: 15, borderRadius: 8, borderWidth: 2.5, borderColor: c.background, backgroundColor: c.success }} />}
            {item.type === "GROUP" && <View style={{ position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.background, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name="people" size={10} color={c.primaryDark} /></View>}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary, fontWeight: unread ? "800" : "600", fontSize: 16 }}>{name}</Text>
              {time && <Text style={{ color: unread ? c.primaryDark : c.textMuted, fontSize: 12, fontVariant: ["tabular-nums"] }}>{time}</Text>}
            </View>
            {(preview || unread > 0) && <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: unread ? c.textPrimary : c.textMuted, fontWeight: unread ? "700" : "400", fontSize: 14 }}>{preview}</Text>
              {unread > 0 && <Text style={{ backgroundColor: c.primaryDark, color: c.onHero, fontWeight: "800", fontSize: 11, overflow: "hidden",
                minWidth: 22, borderRadius: 11, textAlign: "center", paddingHorizontal: 6, paddingVertical: 3 }}>{unreadLabel(unread)}</Text>}
            </View>}
          </View>
        </Pressable>
      );
    }}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} bottom={18 + tab.space} />
  </SafeAreaView>;
}
