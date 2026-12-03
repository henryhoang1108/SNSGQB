import { useNetworkStore } from "@/store/network.store";
import { useMemo, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, Avatar, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useHiddenVault } from "./hidden-vault";
import { useChatOwner, useChatPresence, useConversations } from "./queries";
import { chatError } from "./service";
import { ConnectionStatus } from "./components";
import { Brand } from "@/components/design";
import { ChatArtwork } from "@/components/ReferenceArtwork";
import { formatTime } from "@/utils/date-time";
import { conversationPreview, conversationTime, latestFirst, unreadLabel, visibleInbox } from "./inbox";
export default function ConversationsScreen() {
  const { colors: c } = useAppTheme(); const owner = useChatOwner(); const query = useConversations(); const vault = useHiddenVault(); const online = useNetworkStore(state => state.online);
  const knownHidden = vault.owner === owner ? vault.knownHidden : undefined;
  const rows = useMemo(() => visibleInbox(query.data, query.error, knownHidden).sort(latestFirst), [query.data, query.error, knownHidden]);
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
    contentContainerStyle={{ padding: 20, gap: 5, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 16, paddingBottom: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand small /><AppButton compact iconOnly icon="settings" title="Cài đặt giao diện" variant="ghost" onPress={() => router.push("/settings")} /></View>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8, rowGap: 8, paddingBottom: 12, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
        <View style={{ flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 6 }}><Text accessibilityRole="header" style={{ fontSize: 24, letterSpacing: -0.5, fontWeight: "700", color: c.textPrimary }}>Tin nhắn</Text><ConnectionStatus owner={owner} compact /></View>
        <View style={{ flexDirection: "row", gap: 2 }}><AppButton compact iconOnly icon="search" title="Tìm người để nhắn tin" variant="ghost" onPress={() => router.push("/social/people")} /><AppButton compact iconOnly icon="lock" title="Kho trò chuyện ẩn / PIN" variant="ghost" onPress={() => router.push("/chat/hidden")} /><AppButton compact iconOnly icon="bell" title="Lời mời nhóm" variant="ghost" onPress={() => router.push("/chat/invitations")} /><AppButton compact iconOnly icon="groupAdd" title="Tạo nhóm chat" onPress={() => router.push("/chat/create-group")} /></View>
      </View>
      {query.error && <ErrorState message={chatError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={online === false && !query.data ? <EmptyState title="Cần kết nối mạng để tải hội thoại" /> : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có hội thoại" illustration={<ChatArtwork />} />}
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
          style={({ pressed }) => ({ backgroundColor: pressed ? c.surfaceMuted : unread ? c.primarySoft : c.surface, borderRadius: 14,
            paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", gap: 10, alignItems: "center", borderWidth: 0.5, borderColor: c.divider })}>
          <View>
            <Avatar uri={item.display_avatar_url} name={name} size={44} />
            {peerActive && <View style={{ position: "absolute", right: 0, bottom: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: c.surface, backgroundColor: c.success }} />}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary, fontWeight: unread ? "700" : "600", fontSize: 15 }}>{name}</Text>
              {time && <Text style={{ color: unread ? c.primaryDark : c.textMuted, fontSize: 12, fontVariant: ["tabular-nums"] }}>{time}</Text>}
            </View>
            {(preview || unread > 0) && <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: unread ? c.textPrimary : c.textMuted, fontWeight: unread ? "600" : "400", fontSize: 13 }}>{preview}</Text>
              {unread > 0 && <Text style={{ backgroundColor: c.hero, color: c.onHero, fontWeight: "700", fontSize: 11, overflow: "hidden",
                minWidth: 19, borderRadius: 11, textAlign: "center", paddingHorizontal: 5, paddingVertical: 2 }}>{unreadLabel(unread)}</Text>}
            </View>}
          </View>
        </Pressable>
      );
    }}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
