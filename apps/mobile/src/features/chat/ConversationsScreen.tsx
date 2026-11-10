import { FlatList, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { useChatOwner, useConversations } from "./queries";
import { chatError } from "./service";
import { ConnectionStatus } from "./components";
import { Brand } from "@/components/design";
import { ChatArtwork } from "@/components/ReferenceArtwork";
export default function ConversationsScreen() {
  const { colors: c } = useAppTheme(); const owner = useChatOwner(); const query = useConversations();
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Tin nhắn cần Live Mode. Không có hội thoại/tin nhắn mẫu." /></ScreenContainer>;
  const seen = new Set<number>();
  const rows = (query.data?.pages.flatMap(page => page.items ?? []) ?? []).filter(row => row.conversation_id == null || (!seen.has(row.conversation_id) && !!seen.add(row.conversation_id)));
  return <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={rows} keyExtractor={(item, i) => `${item.conversation_id ?? "missing"}:${i}`}
    contentContainerStyle={{ padding: 20, gap: 14, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 20 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand small /><AppButton compact iconOnly icon="settings" title="Cài đặt giao diện" variant="secondary" onPress={() => router.push("/settings")} /></View>
      <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: "700", color: c.textPrimary }}>Tin nhắn</Text>
      <View style={{ flexDirection: "row", gap: 12 }}><AppButton compact icon="people" style={{ flex: 1 }} title="Tạo nhóm chat" onPress={() => router.push("/chat/create-group")} /><AppButton compact icon="search" style={{ flex: 1 }} title="Tìm người để nhắn tin" variant="secondary" onPress={() => router.push("/social/people")} /></View>
      <AppButton compact icon="lock" title="Kho trò chuyện ẩn / PIN" variant="secondary" onPress={() => router.push("/chat/hidden")} />
      <ConnectionStatus owner={owner} />
      {query.error && <ErrorState message={chatError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có hội thoại" illustration={<ChatArtwork />} />}
    renderItem={({ item }) => <AppCard><View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Avatar uri={item.display_avatar_url} name={item.display_name} size={44} />
      <View style={{ flex: 1, gap: 5 }}><Text style={{ color: c.textPrimary, fontWeight: "600", fontSize: 16 }}>{item.display_name ?? "Chưa có tên hội thoại"}</Text>
        {item.type != null && <Text style={{ color: c.textMuted }}>{item.type === "GROUP" ? "Nhóm" : "Cá nhân"}{item.member_count != null ? ` · ${item.member_count} thành viên` : ""}</Text>}
        {item.last_message?.content != null && <Text numberOfLines={2} style={{ color: c.textPrimary }}>{item.last_message.content}</Text>}
        {item.updated_at != null && <Text style={{ color: c.textMuted, fontSize: 11 }}>{item.updated_at}</Text>}
        {item.unread_count != null && <Text style={{ color: c.primaryDark }}>{item.unread_count} chưa đọc</Text>}
      </View></View><AppButton icon="chat" title="Mở hội thoại" variant="secondary" disabled={item.conversation_id == null} onPress={() => router.push({ pathname: "/chat/room", params: { conversationId: String(item.conversation_id) } })} />
    </AppCard>}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
