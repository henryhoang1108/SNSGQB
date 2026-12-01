import { useNetworkStore } from "@/store/network.store";
import { useRef, useState } from "react";
import { canDisplayCachedRead } from "@/api/cache-access";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useHiddenVault } from "./hidden-vault";
import { useChatOwner, useChatPresence, useConversations } from "./queries";
import { chatError } from "./service";
import { ConnectionStatus } from "./components";
import { Brand } from "@/components/design";
import { ChatArtwork } from "@/components/ReferenceArtwork";
import { formatDateTime } from "@/utils/date-time";
export default function ConversationsScreen() {
  const { colors: c } = useAppTheme(); const owner = useChatOwner(); const query = useConversations(); const vault = useHiddenVault(); const online = useNetworkStore(state => state.online);
  const seen = new Set<number>();
  const rows = (canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(page => page.items ?? []) ?? [] : []).filter(item => item.hidden_at == null && (vault.owner !== owner || item.conversation_id == null || !vault.knownHidden[item.conversation_id])).filter(row => row.conversation_id == null || (!seen.has(row.conversation_id) && !!seen.add(row.conversation_id)));
  const [visible, setVisible] = useState<number[]>([]);
  const onVisible = useRef(({ viewableItems }: { viewableItems: { item: { conversation_id?: number | null }; isViewable: boolean }[] }) => {
    setVisible(viewableItems.flatMap(({ item, isViewable }) => isViewable && item.conversation_id != null ? [item.conversation_id] : []));
  }).current;
  const directIds = rows.flatMap(row => row.type === "DIRECT" && row.conversation_id != null && visible.includes(row.conversation_id) ? [row.conversation_id] : []).sort((a, b) => a - b).slice(0, 100);
  const presence = useChatPresence(directIds);
  const activePeers = new Set(presence?.filter(row => row.active).map(row => row.conversation_id));
  return <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={rows} onViewableItemsChanged={onVisible} keyExtractor={(item, i) => String(item.conversation_id ?? `missing:${i}`)}
    contentContainerStyle={{ padding: 20, gap: 10, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 20 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand small /><AppButton compact iconOnly icon="settings" title="Cài đặt giao diện" variant="ghost" onPress={() => router.push("/settings")} /></View>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8, rowGap: 8, paddingBottom: 12, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
        <View style={{ flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 6 }}><Text accessibilityRole="header" style={{ fontSize: 24, letterSpacing: -0.5, fontWeight: "700", color: c.textPrimary }}>Tin nhắn</Text><ConnectionStatus owner={owner} compact /></View>
        <View style={{ flexDirection: "row", gap: 2 }}><AppButton compact iconOnly icon="search" title="Tìm người để nhắn tin" variant="ghost" onPress={() => router.push("/social/people")} /><AppButton compact iconOnly icon="lock" title="Kho trò chuyện ẩn / PIN" variant="ghost" onPress={() => router.push("/chat/hidden")} /><AppButton compact iconOnly icon="bell" title="Lời mời nhóm" variant="ghost" onPress={() => router.push("/chat/invitations")} /><AppButton compact iconOnly icon="groupAdd" title="Tạo nhóm chat" onPress={() => router.push("/chat/create-group")} /></View>
      </View>
      {query.error && <ErrorState message={chatError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={online === false && !query.data ? <EmptyState title="Cần kết nối mạng để tải hội thoại" /> : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có hội thoại" illustration={<ChatArtwork />} />}
    renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`Mở hội thoại ${item.display_name ?? "chưa có tên"}${item.unread_count ? `, ${item.unread_count} tin chưa đọc` : ""}`} accessibilityState={{ disabled: item.conversation_id == null }} disabled={item.conversation_id == null} onPress={() => { if (item.conversation_id != null) router.push({ pathname: "/chat/room", params: { conversationId: String(item.conversation_id) } }); }} style={({ pressed }) => ({ backgroundColor: pressed ? c.surfaceMuted : c.surface, borderRadius: 10, padding: 14, flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 0.5, borderColor: c.divider })}>
      <Avatar uri={item.display_avatar_url} name={item.display_name} size={46} />
      <View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ color: c.textPrimary, fontWeight: "600", fontSize: 15, lineHeight: 22 }}>{item.display_name ?? "Chưa có tên hội thoại"}</Text>
        {item.type === "DIRECT" && item.conversation_id != null && activePeers.has(item.conversation_id) && <Text style={{ color: c.success, fontSize: 12 }}>Đang hoạt động</Text>}
        {(item.last_message?.revoked || item.last_message?.content != null) && <Text numberOfLines={2} style={{ color: c.textMuted, lineHeight: 20 }}>{item.last_message.revoked ? "Tin nhắn đã được thu hồi" : item.last_message.content}</Text>}
        {formatDateTime(item.updated_at) && <Text style={{ color: c.textMuted, fontSize: 11 }}>{formatDateTime(item.updated_at)}</Text>}
      </View>
      {(item.unread_count ?? 0) > 0 && <View style={{ backgroundColor: c.primarySoft, minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" }}><Text style={{ color: c.primaryDark, fontWeight: "700", fontSize: 12 }}>{item.unread_count}</Text></View>}
    </Pressable>}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
