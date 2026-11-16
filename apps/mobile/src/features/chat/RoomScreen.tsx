import { useEffect, useRef, useState } from "react";
import { Alert, AppState, FlatList, KeyboardAvoidingView, Platform, ScrollView, Text, View, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { SocialSheet } from "@/features/social/SocialSheet";
import { useChatMutation, useChatOwner, useMessages } from "./queries";
import { mergeMessages, type Message } from "./model";
import { ConnectionStatus, MessageBubble } from "./components";
import { MessageMenu, messageActions, type MessageAction } from "./MessageMenu";
import { ComposerBar } from "./ComposerBar";
import { chatError } from "./service";
import { useNetworkStore } from "@/store/network.store";
import { useRoomComposer } from "./useRoomComposer";
import { useRoomActivity } from "./useRoomActivity";
import { useChatConnection } from "./connection.store";
import { chatRealtimeAdapter } from "./realtime.adapter";

export default function RoomScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner ? <Room key={`${owner}:${id}`} owner={owner} id={id} /> : <LoadingState />;
}
function Room({ owner, id }: { owner: string; id: number | null }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused(); const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [menuId, setMenuId] = useState<number | null>(null); const [textId, setTextId] = useState<number | null>(null);
  useEffect(() => { const subscription = AppState.addEventListener("change", value => setForeground(value === "active")); return () => subscription.remove(); }, []);
  const query = useMessages(id, focused && foreground); const viewerId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation();
  const denied = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0) || ["BLOCKED", "BLOCK_UNKNOWN"].includes((query.error as { code?: string } | null)?.code ?? "");
  const rows = denied ? [] : mergeMessages(query.data?.pages ?? []);
  const online = useNetworkStore(s => s.online);
  const active = focused && foreground && online !== false && !DEMO_MODE && !denied && id != null;
  const connected = useChatConnection(state => state.owner === owner && state.state === "connected");
  const composer = useRoomComposer(owner, id, active);
  const activity = useRoomActivity(owner, id, active, viewerId);
  const reply = rows.find(message => message.message_id === composer.replyId);
  const replyUnavailable = composer.replyId != null && (!reply || !!reply.revoked);
  const list = useRef<FlatList<Message>>(null); const input = useRef<TextInputInstance>(null);
  const nearBottom = useRef(true); const latest = useRef<number | null>(null); const deleting = useRef(false);
  const state = useRef({ active, rows, viewerId, busy: mutation.isPending, composer }); state.current = { active, rows, viewerId, busy: mutation.isPending, composer };
  useEffect(() => {
    if (!active) { setMenuId(null); setTextId(null); }
  }, [active]);
  useEffect(() => {
    const first = rows[0]?.message_id ?? null;
    if (first != null && first !== latest.current && nearBottom.current) list.current?.scrollToOffset({ offset: 0, animated: latest.current != null });
    latest.current = first;
  }, [rows[0]?.message_id]);
  const currentMessage = (messageId: number) => state.current.active && owner === questionBankScope() && !state.current.busy && !deleting.current
    ? state.current.rows.find(message => message.message_id === messageId) : undefined;
  const chooseAction = (messageId: number, action: MessageAction) => {
    const target = currentMessage(messageId);
    if (!target || !messageActions(target, state.current.viewerId).includes(action)) return;
    if (action === "select-text") { setTextId(messageId); return; }
    if (action === "reply") {
      if (state.current.composer.busy || state.current.composer.uncertain) return;
      state.current.composer.reply(messageId); input.current?.focus(); return;
    }
    const scope = action === "recall" ? "EVERYONE" : "ME";
    Alert.alert(scope === "EVERYONE" ? "Thu hồi tin nhắn?" : "Ẩn tin nhắn?",
      scope === "EVERYONE" ? "Tin nhắn sẽ được thu hồi với mọi người." : "Tin nhắn chỉ được ẩn ở phía bạn.", [
        { text: "Hủy", style: "cancel" }, { text: scope === "EVERYONE" ? "Thu hồi" : "Ẩn", style: "destructive", onPress: () => {
          const current = currentMessage(messageId);
          if (!current || id == null || !messageActions(current, state.current.viewerId).includes(action)) return;
          deleting.current = true;
          mutation.mutate({ owner, action: { kind: "deleteMessage", conversationId: id, messageId, scope } }, { onSettled: () => { deleting.current = false; } });
        } },
      ]);
  };
  const selected = active ? rows.find(message => message.message_id === menuId) : undefined;
  const selectedText = active ? rows.find(message => message.message_id === textId && !message.revoked) : undefined;
  const type = query.data?.pages[0]?.conversation_type;
  const canSend = active && connected && !query.isPending;
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <Stack.Screen options={{ headerLeft: () => <AppButton compact iconOnly icon="back" title="Quay lại" variant="ghost" onPress={() => { if (router.canGoBack()) router.back(); else router.replace("/chat"); }} /> }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={88}>
      <View style={{ paddingHorizontal: 14, paddingBottom: 8, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={{ flex: 1, color: c.textPrimary, fontWeight: "600", fontSize: 14 }}>{type === "GROUP" ? "Nhóm trò chuyện" : type === "DIRECT" ? "Trò chuyện riêng" : "Tin nhắn"}</Text>
          {type === "GROUP" && <AppButton compact iconOnly icon="people" title="Thành viên / Quản lý nhóm" variant="ghost" onPress={() => router.push({ pathname: "/chat/group", params: { conversationId: String(id) } })} />}
          <AppButton compact iconOnly icon="refresh" title="Đồng bộ lịch sử" variant="ghost" disabled={!focused || !foreground || id == null || query.isFetching || DEMO_MODE} onPress={() => void query.refetch()} />
          <AppButton compact iconOnly icon="lock" title="Ẩn hội thoại" variant="ghost" disabled={id == null || mutation.isPending || DEMO_MODE} onPress={() => Alert.alert("Ẩn hội thoại?", "Hội thoại sẽ được chuyển vào kho ẩn. Cần PIN để mở lại.", [{ text: "Hủy", style: "cancel" }, { text: "Ẩn", onPress: () => mutation.mutate({ owner, action: { kind: "hide", conversationId: id! } }, { onSuccess: () => router.replace("/chat") }) }])} />
        </View>
        <ConnectionStatus owner={owner} disabled={!active} onReconnect={() => { if (active) chatRealtimeAdapter.reconnect(); }} />
        {query.error && <ErrorState message={chatError(query.error)} onRetry={() => { if (focused && foreground) void query.refetch(); }} />}
        {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
      </View>
      {DEMO_MODE ? <Feedback tone="info" message="Chat cần Live Mode; không có tin nhắn mẫu." /> : id == null ? <EmptyState title="ID hội thoại không hợp lệ" /> : <FlatList ref={list} data={rows} inverted={rows.length > 0} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, flexGrow: 1, ...(rows.length ? {} : { justifyContent: "center" }) }}
        keyExtractor={item => String(item.message_id)} renderItem={({ item }) => <MessageBubble message={item} viewerId={viewerId} showSender={type === "GROUP"}
          onMenu={active && !mutation.isPending ? () => { if (item.message_id != null && currentMessage(item.message_id)) setMenuId(item.message_id); } : undefined} />}
        onScroll={event => { nearBottom.current = event.nativeEvent.contentOffset.y < 80; }} scrollEventThrottle={100}
        onViewableItemsChanged={activity.onViewableItemsChanged} viewabilityConfig={activity.viewabilityConfig}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có tin nhắn" illustration={<Icon name="chat" size={44} color={c.primary} />} />}
        ListFooterComponent={query.hasNextPage ? <AppButton title="Tải tin cũ hơn" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage || !focused || !foreground} onPress={() => void query.fetchNextPage()} /> : undefined} />}
      <ComposerBar composer={composer} active={active} canSend={canSend} inputRef={input} reply={reply} replyUnavailable={replyUnavailable}
        onChange={value => { composer.change(value); activity.typing(!!value.trim()); }} onBlur={activity.stop} onSend={() => { if (!canSend) return; activity.stop(); void composer.send(); }} />
    </KeyboardAvoidingView>
    {selected && <MessageMenu key={selected.message_id} message={selected} viewerId={viewerId} replyDisabled={composer.busy || composer.uncertain} busy={mutation.isPending}
      onClose={() => setMenuId(null)} onAction={action => chooseAction(selected.message_id!, action)} />}
    {selectedText?.content && <SocialSheet title="Nội dung tin nhắn" compact onClose={() => setTextId(null)}>
      <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ padding: 10 }}><Text selectable style={{ color: c.textPrimary, fontSize: 15, lineHeight: 23 }}>{selectedText.content}</Text></ScrollView>
    </SocialSheet>}
  </SafeAreaView>;
}
