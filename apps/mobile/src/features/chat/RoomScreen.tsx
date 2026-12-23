import { canDisplayCachedRead } from "@/api/cache-access";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { SocialSheet } from "@/features/social/SocialSheet";
import { useChatMutation, useChatOwner, useChatPresence, useConversations, useMessages, useVisibleConversation } from "./queries";
import { queueMessage, removeQueued, retryQueued, useQueuedMessages, type QueuedMessage } from "./outbox";
import { mergeMessages, messagesStackTogether, type Message } from "./model";
import { scheduleUndoable, useUndoStore } from "@/store/undo.store";
import { showToast } from "@/components/Toast";

/** Messages waiting out the undo window: hidden ones disappear, recalled ones already read "đã thu hồi". */
export function withPendingRemovals(rows: Message[], hidden: Record<string, true>): Message[] {
  if (!Object.keys(hidden).length) return rows;
  return rows.flatMap(m => hidden[`message:${m.message_id}:ME`] ? [] : hidden[`message:${m.message_id}:EVERYONE`] ? [{ ...m, revoked: true }] : [m]);
}
/** Hide a conversation with a few seconds to undo; the request goes out when the time is up. */
export function scheduleHideConversation(id: number, hide: () => Promise<unknown>) {
  scheduleUndoable({ key: `conversation:${id}`, label: "Đã ẩn hội thoại",
    commit: () => hide().then(() => true, () => false),
    onFail: () => showToast("Chưa ẩn được hội thoại. Vui lòng thử lại.", "error") });
}
import { ConnectionDot, ConnectionStatus, MessageBubble } from "./components";
import { MessageMenu, messageActions, type MessageAction } from "./MessageMenu";
import { ComposerBar } from "./ComposerBar";
import { chatError } from "./service";
import { useNetworkStore } from "@/store/network.store";
import { useRoomComposer } from "./useRoomComposer";
import { useRoomActivity } from "./useRoomActivity";
import { useChatConnection } from "./connection.store";
import { chatRealtimeAdapter } from "./realtime.adapter";
import { formatDate, chatDayLabel } from "@/utils/date-time";

import { canUseHiddenRoom, isHiddenVaultOpen, leaveHiddenRoom, returnToHiddenList, useHiddenVault } from "./hidden-vault";

export default function RoomScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[]; vault?: string }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner ? <RoomAccess key={`${owner}:${id}:${params.vault ?? "normal"}`} owner={owner} id={id} vault={params.vault === "1"} /> : <LoadingState />;
}
function RoomAccess({ owner, id, vault }: { owner: string; id: number | null; vault: boolean }) {
  const focused = useIsFocused();
  const state = useHiddenVault();
  const known = id != null && state.owner === owner && !!state.knownHidden[id];
  const access = useVisibleConversation(id, focused && !vault && !known);
  const visibilityMutation = useChatMutation();
  const online = useNetworkStore(s => s.online);
  const cached = useRoomSummary(id);
  useEffect(() => {
    if (!vault || !focused || id == null) return;
    return () => { leaveHiddenRoom(owner, id); };
  }, [vault, focused, owner, id]);

  if (id == null) return <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
  if (vault && focused && isHiddenVaultOpen(owner, state) && state.roomId === id && state.visibleHidden[id]) {
    return <Room key={state.epoch} owner={owner} id={id} vaultEpoch={state.epoch} />;
  }
  // Offline: a conversation already in the saved inbox opens from saved history; new messages wait in the outbox.
  if (!vault && !known && online === false && cached) return <Room owner={owner} id={id} />;
  if (!vault && !known && !access.error && access.data === true && access.isFetchedAfterMount) return <Room owner={owner} id={id}
    hidePending={visibilityMutation.isPending} hideError={visibilityMutation.error} onHide={() => {
      if (owner !== questionBankScope()) return;
      scheduleHideConversation(id, () => visibilityMutation.mutateAsync({ owner, action: { kind: "hide", conversationId: id } }));
      router.replace("/chat");
    }} />;
  if (!vault && !known && !access.error) return <LoadingState message="Đang xác minh quyền mở hội thoại…" />;
  return <ScreenContainer>
    <ErrorState message={vault || known ? "Kho hội thoại ẩn đã khóa hoặc chưa xác minh quyền mở hội thoại." : chatError(access.error)}
      onRetry={!vault && !known ? () => { void access.refetch(); } : undefined} />
    <AppButton title="Mở kho hội thoại ẩn" onPress={() => router.replace("/chat/hidden")} />
  </ScreenContainer>;
}
function Room({ owner, id, vaultEpoch, hidePending, hideError, onHide }: { owner: string; id: number | null; vaultEpoch?: number; hidePending?: boolean; hideError?: Error | null; onHide?: () => void }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused(); const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [menuId, setMenuId] = useState<number | null>(null); const [textId, setTextId] = useState<number | null>(null);
  useEffect(() => { const subscription = AppState.addEventListener("change", value => setForeground(value === "active")); return () => subscription.remove(); }, []);
  const query = useMessages(id, focused && foreground, vaultEpoch); const viewerId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation();
  const denied = !canDisplayCachedRead(query.error);
  const history = denied ? undefined : query.data?.pages[0];
  const undoHidden = useUndoStore(s => s.hidden);
  const rows = denied ? [] : withPendingRemovals(mergeMessages(query.data?.pages ?? []), undoHidden);
  const online = useNetworkStore(s => s.online);
  const active = focused && foreground && online !== false && !query.error && id != null;
  const connected = useChatConnection(state => state.owner === owner && state.state === "connected");
  const privateAccess = vaultEpoch === undefined || id == null ? undefined : () => canUseHiddenRoom(owner, id, vaultEpoch);
  const composer = useRoomComposer(owner, id, active, privateAccess);
  const activity = useRoomActivity(owner, id, active, viewerId, () => !query.error && (!privateAccess || privateAccess()));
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
          const conversationId = id;
          scheduleUndoable({ key: `message:${messageId}:${scope}`, label: scope === "EVERYONE" ? "Đã thu hồi tin nhắn" : "Đã ẩn tin nhắn",
            commit: () => mutation.mutateAsync({ owner, action: { kind: "deleteMessage", conversationId, messageId, scope } }).then(() => true, () => false),
            onFail: () => showToast(scope === "EVERYONE" ? "Chưa thu hồi được tin nhắn. Vui lòng thử lại." : "Chưa ẩn được tin nhắn. Vui lòng thử lại.", "error") });
        } },
      ]);
  };
  const selected = active ? rows.find(message => message.message_id === menuId) : undefined;
  const selectedText = active ? rows.find(message => message.message_id === textId && !message.revoked) : undefined;
  const summary = useRoomSummary(vaultEpoch === undefined ? id : null);
  const type = history?.conversation_type ?? summary?.type ?? undefined;
  const presence = useChatPresence(type === "DIRECT" && vaultEpoch === undefined && id != null ? [id] : []);
  const peerActive = !!presence?.some(row => row.conversation_id === id && row.active);
  const queued = useQueuedMessages(vaultEpoch === undefined ? id : null);
  const queueOffline = online === false && focused && foreground && id != null && vaultEpoch === undefined && !composer.uncertain && !composer.busy;
  const canSend = active && connected && !query.isPending;
  if (vaultEpoch !== undefined && !foreground) return <ScreenContainer>{null}</ScreenContainer>;
  // One header for the whole room: who you are talking to, plus the room actions.
  const peer = type === "DIRECT" ? rows.find(m => m.sender_id != null && m.sender_id !== viewerId && m.message_type !== "SYSTEM") : undefined;
  // The inbox row already knows who this conversation is with, even before they have written anything.
  const roomName = type === "GROUP" ? history?.group_name || summary?.display_name || "Nhóm trò chuyện"
    : peer?.sender_name || summary?.display_name || (type === "DIRECT" ? "Trò chuyện riêng" : "Tin nhắn");
  const roomAvatar = type === "GROUP" ? history?.group_avatar_url ?? summary?.display_avatar_url : peer?.avatar_url ?? summary?.display_avatar_url;
  const openPeer = vaultEpoch !== undefined || id == null ? undefined
    : type === "GROUP" ? () => router.push({ pathname: "/chat/group", params: { conversationId: String(id) } })
    : peer?.sender_id != null ? () => router.push({ pathname: "/social/user", params: { userId: String(peer.sender_id) } }) : undefined;
  const goBack = () => { if (vaultEpoch !== undefined && id != null) returnToHiddenList(owner, id); if (router.canGoBack()) router.back(); else router.replace(vaultEpoch === undefined ? "/chat" : "/chat/hidden"); };
  const backButton = <AppButton compact iconOnly icon="back" title="Quay lại" variant="ghost" onPress={goBack} />;
  return <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <Stack.Screen options={{ headerShown: false, title: roomName, headerLeft: () => backButton }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
      <View style={{ paddingHorizontal: 4, paddingBottom: 6, gap: 6, backgroundColor: c.surface, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {backButton}
          <Pressable accessibilityRole={openPeer ? "button" : undefined} accessibilityLabel={openPeer ? (type === "GROUP" ? `Thông tin nhóm ${roomName}` : `Trang cá nhân của ${roomName}`) : undefined}
            disabled={!openPeer} onPress={openPeer} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4, paddingRight: 6, borderRadius: 14, opacity: pressed ? 0.7 : 1 })}>
            <View>
              <Avatar uri={roomAvatar} name={roomName} size={40} />
              {vaultEpoch !== undefined && <View style={{ position: "absolute", right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: c.textPrimary, borderWidth: 2, borderColor: c.surface, alignItems: "center", justifyContent: "center" }}><Icon name="lock" size={9} color={c.surface} /></View>}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text numberOfLines={1} accessibilityRole="header" style={{ color: c.textPrimary, fontWeight: "700", fontSize: 16 }}>{roomName}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                {peerActive ? <View accessible={false} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.success }} /> : <ConnectionDot owner={owner} />}
                <Text numberOfLines={1} style={{ color: peerActive ? c.success : c.textMuted, fontSize: 12, fontWeight: peerActive ? "600" : "400" }}>{vaultEpoch !== undefined ? "Hội thoại ẩn" : online === false ? "Mất mạng · đang xem tin đã lưu"
                  : type === "GROUP" ? "Nhóm · chạm để xem thành viên" : type === "DIRECT" ? (peerActive ? "Đang hoạt động" : peer ? "Chạm để xem trang cá nhân" : "Trò chuyện riêng") : "Đang tải…"}</Text>
              </View>
            </View>
          </Pressable>
          {type === "GROUP" && vaultEpoch === undefined && <AppButton compact iconOnly icon="people" title="Thành viên / Quản lý nhóm" variant="ghost" onPress={() => router.push({ pathname: "/chat/group", params: { conversationId: String(id) } })} />}
          <AppButton compact iconOnly icon="more" title="Tùy chọn hội thoại" variant="ghost" disabled={id == null} onPress={() => {
            // Normal rooms open their own page (shared media, privacy, block, hide); a hidden room only offers syncing.
            if (vaultEpoch === undefined && id != null) { router.push({ pathname: "/chat/options", params: { conversationId: String(id) } }); return; }
            Alert.alert(roomName || "Hội thoại", undefined, [
            { text: "Đồng bộ lịch sử", onPress: () => { if (focused && foreground && !query.isFetching) void query.refetch(); } },
            ...(openPeer ? [{ text: type === "GROUP" ? "Thông tin nhóm" : "Xem trang cá nhân", onPress: openPeer }] : []),
            ...(onHide && !mutation.isPending && !hidePending ? [{ text: "Ẩn hội thoại", style: "destructive" as const, onPress: () => Alert.alert("Ẩn hội thoại?", "Hội thoại sẽ được chuyển vào kho ẩn. Cần PIN để mở lại.", [{ text: "Hủy", style: "cancel" }, { text: "Ẩn", onPress: onHide }]) }] : []),
            { text: "Đóng", style: "cancel" as const },
            ]);
          }} />
        </View>
        <View style={{ paddingHorizontal: 6 }}><ConnectionStatus owner={owner} disabled={!active} onReconnect={() => { if (active) chatRealtimeAdapter.reconnect(); }} /></View>
        {query.error && <ErrorState message={chatError(query.error)} onRetry={() => {
          if (focused && foreground) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch());
        }} />}
        {(mutation.error || hideError) && <Feedback tone="error" message={chatError(mutation.error ?? hideError)} />}
      </View>
      {id == null ? <EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /> : <FlatList ref={list} data={rows} inverted={rows.length > 0} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, flexGrow: 1, ...(rows.length ? {} : { justifyContent: "center" }) }}
        keyExtractor={item => String(item.message_id)} renderItem={({ item, index }) => {
          const day = formatDate(item.created_at);
          // Inverted history is newest first. Put the divider above the oldest loaded message of each day.
          let olderDay: string | null = null;
          for (let i = index + 1; day && !olderDay && i < rows.length; i++) olderDay = formatDate(rows[i]?.created_at);
          const newer = rows[index - 1];
          return <MessageBubble message={item} viewerId={viewerId} showSender={type === "GROUP"} privateAccess={privateAccess} mediaActive={active}
            dayLabel={day !== olderDay ? chatDayLabel(item.created_at) ?? undefined : undefined}
            joinedAbove={day === olderDay && messagesStackTogether(item, rows[index + 1])}
            joinedBelow={messagesStackTogether(newer, item) && day === formatDate(newer?.created_at)}
            onMenu={active && !mutation.isPending ? () => { if (item.message_id != null && currentMessage(item.message_id)) setMenuId(item.message_id); } : undefined} />;
        }}
        onScroll={event => { nearBottom.current = event.nativeEvent.contentOffset.y < 80; }} scrollEventThrottle={100}
        onViewableItemsChanged={activity.onViewableItemsChanged} viewabilityConfig={activity.viewabilityConfig}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        ListEmptyComponent={online === false && !query.data ? <EmptyState title="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." /> : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={roomName} illustration={<Avatar uri={roomAvatar} name={roomName} size={84} />}
          description={type === "GROUP" ? "Nhóm chưa có tin nhắn nào. Hãy mở đầu cuộc trò chuyện!" : "Hai bạn chưa nhắn tin với nhau. Gửi lời chào để bắt đầu nhé."} />}
        onEndReachedThreshold={0.3} onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError && focused && foreground) void query.fetchNextPage(); }}
        ListHeaderComponent={queued.length ? <View style={{ gap: 2, paddingTop: 4 }}>{queued.map(item => <QueuedBubble key={item.localId} item={item} />)}</View> : undefined}
        ListFooterComponent={query.hasNextPage ? <View style={{ paddingVertical: 10, alignItems: "center" }}>{query.isFetchingNextPage ? <ActivityIndicator color={c.primaryDark} />
          : <AppButton compact title="Tải tin cũ hơn" variant="ghost" disabled={!focused || !foreground} onPress={() => void query.fetchNextPage()} />}</View> : undefined} />}
      {rows.length === 0 && !query.isPending && canSend && !composer.draft && <View style={{ alignItems: "center", paddingBottom: 8 }}>
        <AppButton compact title="👋  Gửi lời chào" variant="secondary" onPress={() => { composer.change("Xin chào! 👋"); input.current?.focus(); }} />
      </View>}
      <ComposerBar composer={composer} active={active} canSend={canSend} queueOffline={queueOffline} inputRef={input} reply={reply} replyUnavailable={replyUnavailable}
        onChange={value => { composer.change(value); activity.typing(!!value.trim()); }} onBlur={activity.stop} onSend={() => {
          if (canSend) { activity.stop(); void composer.send(); return; }
          if (queueOffline && id != null && composer.draft.trim() && !composer.attachments.length && !replyUnavailable) {
            queueMessage(id, composer.draft, composer.replyId ?? undefined); composer.change(""); composer.reply(null);
          }
        }} />
    </KeyboardAvoidingView>
    {selected && <MessageMenu key={selected.message_id} message={selected} viewerId={viewerId} replyDisabled={composer.busy || composer.uncertain} busy={mutation.isPending}
      onClose={() => setMenuId(null)} onAction={action => chooseAction(selected.message_id!, action)} />}
    {selectedText?.content && <SocialSheet title="Nội dung tin nhắn" compact onClose={() => setTextId(null)}>
      <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ padding: 10 }}><Text selectable style={{ color: c.textPrimary, fontSize: 15, lineHeight: 23 }}>{selectedText.content}</Text></ScrollView>
    </SocialSheet>}
  </SafeAreaView>;
}

function useRoomSummary(id: number | null) {
  const list = useConversations(false);
  return id == null ? undefined : list?.data?.pages?.flatMap(page => page.items ?? []).find(item => item.conversation_id === id);
}
function QueuedBubble({ item }: { item: QueuedMessage }) {
  const { colors: c } = useAppTheme();
  return <View style={{ alignItems: "flex-end", paddingVertical: 3 }}>
    <View style={{ maxWidth: "80%", paddingVertical: 8, paddingHorizontal: 13, gap: 4, borderRadius: 20, borderBottomRightRadius: 6, backgroundColor: c.primaryDark, opacity: item.error ? 1 : 0.6 }}>
      <Text style={{ color: c.onHero, fontSize: 15, lineHeight: 21 }}>{item.content}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
        <Icon name={item.error ? "warning" : "clock"} size={11} color={c.onHero} />
        <Text style={{ color: c.onHero, fontSize: 10, opacity: 0.85 }}>{item.error ? "Chưa gửi được" : "Đang chờ mạng · sẽ tự gửi"}</Text>
      </View>
    </View>
    {item.error && <View style={{ flexDirection: "row", gap: 4, marginTop: 2 }}>
      <AppButton compact title="Thử lại" variant="ghost" onPress={() => retryQueued(item.localId)} />
      <AppButton compact title="Xóa" variant="ghost" onPress={() => Alert.alert("Xóa tin chưa gửi?", "Tin này sẽ không được gửi nữa.", [
        { text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => removeQueued(item.localId) }])} />
    </View>}
  </View>;
}
