import { canDisplayCachedRead } from "@/api/cache-access";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Image, PanResponder, Pressable, Text, View, type TextInputInstance } from "react-native";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import Reanimated, { useAnimatedKeyboard, useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { haptics } from "@/utils/haptics";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useChatMutation, useChatOwner, useChatPresence, useConversations, useMembers, useMessages, useVisibleConversation } from "./queries";
import { queryClient } from "@/api/query-client";
import { directPeerKey } from "./message-cache";
import { queueMessage, removeQueued, retryQueued, useQueuedMessages, type QueuedMessage } from "./outbox";
import { mergeMessages, messagesStackTogether, type Message } from "./model";
import { scheduleUndoable, useUndoStore } from "@/store/undo.store";
import { showToast } from "@/components/Toast";

/** Messages waiting out the undo window: hidden ones disappear, recalled ones already read "đã thu hồi". */
export function withPendingRemovals(rows: Message[], hidden: Record<string, true>): Message[] {
  if (!Object.keys(hidden).length) return rows;
  return rows.flatMap(m => hidden[`message:${m.message_id}:ME`] ? [] : hidden[`message:${m.message_id}:EVERYONE`] ? [{ ...m, revoked: true }] : [m]);
}
export type PendingBubbleItem = QueuedMessage & { messageType?: "TEXT" | "IMAGE" | "VIDEO" | "GIF"; mediaUrls?: string[] };
/** Drops queued bubbles that already appeared in the synced server list (1-to-1) so offline/optimistic sync never renders duplicates. */
export function pendingQueuedMessages(queued: PendingBubbleItem[], rows: Message[], viewerId?: number): PendingBubbleItem[] {
  if (!queued.length || !rows.length || viewerId == null) return queued;
  const used = new Set<number>();
  return queued.filter(item => {
    if (item.error) return true;
    const queuedAt = Date.parse(item.createdAt);
    const kind = item.messageType ?? "TEXT";
    const urls = item.mediaUrls ?? [];
    const match = rows.find(m =>
      m.message_id != null && !used.has(m.message_id) && m.sender_id === viewerId
      && !m.revoked && (m.message_type ?? "TEXT") === kind
      && (kind === "TEXT"
        ? (m.content ?? "").trim() === item.content.trim()
        : (m.media_urls ?? []).length === urls.length && urls.every((u, i) => (m.media_urls ?? [])[i] === u))
      && (m.reply_to_message?.message_id ?? undefined) === item.replyId
      && (!Number.isFinite(queuedAt) || !m.created_at || Date.parse(m.created_at) >= queuedAt - 60_000)
    );
    if (match?.message_id != null) { used.add(match.message_id); return false; }
    return true;
  });
}
/** Hide a conversation with a few seconds to undo; the request goes out when the time is up. */
export function scheduleHideConversation(id: number, hide: () => Promise<unknown>) {
  scheduleUndoable({ key: `conversation:${id}`, label: "Đã ẩn hội thoại",
    commit: () => hide().then(() => true, () => false),
    onFail: () => showToast("Chưa ẩn được hội thoại. Vui lòng thử lại.", "error") });
}
import { ConnectionDot, ConnectionStatus, MessageBubble, type MenuAnchor } from "./components";
import { MessageMenu, messageActions, type MessageAction } from "./MessageMenu";
import { ComposerBar } from "./ComposerBar";
import { chatError } from "./service";
import { isOfflineError } from "@/utils/errors";
import { useNetworkStore } from "@/store/network.store";
import { useRoomComposer } from "./useRoomComposer";
import { useRoomActivity } from "./useRoomActivity";
import { useChatConnection } from "./connection.store";
import { chatRealtimeAdapter } from "./realtime.adapter";
import { formatDate, formatDateTime, chatDayLabel } from "@/utils/date-time";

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
  if (!vault && !known && (online === false || isOfflineError(access.error)) && cached) return <Room owner={owner} id={id} />;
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
  const [menuId, setMenuId] = useState<number | null>(null); const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | undefined>();
  useEffect(() => { const subscription = AppState.addEventListener("change", value => setForeground(value === "active")); return () => subscription.remove(); }, []);
  const query = useMessages(id, focused && foreground, vaultEpoch); const viewerId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation();
  const denied = !canDisplayCachedRead(query.error);
  const history = denied ? undefined : query.data?.pages[0];
  const undoHidden = useUndoStore(s => s.hidden);
  // `serverRows` is the history as the server has it; `rows` also shows removals still waiting out the undo window.
  const serverRows = denied ? [] : mergeMessages(query.data?.pages ?? []);
  const rows = withPendingRemovals(serverRows, undoHidden);
  const online = useNetworkStore(s => s.online);
  const active = focused && foreground && online !== false && !query.error && id != null;
  const connected = useChatConnection(state => state.owner === owner && state.state === "connected");
  const privateAccess = vaultEpoch === undefined || id == null ? undefined : () => canUseHiddenRoom(owner, id, vaultEpoch);
  const composer = useRoomComposer(owner, id, active, privateAccess);
  const [jumpId, setJumpId] = useState<number | null>(null); const [flashId, setFlashId] = useState<number | null>(null);
  const jumpPages = useRef(0); const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  useEffect(() => {
    if (jumpId == null) return;
    const index = rows.findIndex(message => message.message_id === jumpId);
    if (index >= 0) {
      setJumpId(null); list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      setFlashId(jumpId); clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlashId(null), 1600);
      return;
    }
    if (query.isFetchingNextPage) return;
    // The original may be on an older page: load a few more, then stop rather than pulling the whole history.
    if (query.hasNextPage && !query.isFetchNextPageError && jumpPages.current < 10 && focused && foreground) { jumpPages.current++; void query.fetchNextPage(); return; }
    setJumpId(null); showToast("Không tìm thấy tin nhắn gốc trong lịch sử đã tải.", "error");
  }, [jumpId, rows, query.isFetchingNextPage, query.hasNextPage]);
  const openOriginal = (messageId: number) => { jumpPages.current = 0; setJumpId(messageId); };
  const activity = useRoomActivity(owner, id, active, viewerId, () => !query.error && (!privateAccess || privateAccess()));
  const reply = rows.find(message => message.message_id === composer.replyId);
  const replyUnavailable = composer.replyId != null && (!reply || !!reply.revoked);
  const list = useRef<FlashListRef<Message>>(null); const input = useRef<TextInputInstance>(null);
  const nearBottom = useRef(true); const [showScrollBottom, setShowScrollBottom] = useState(false); const latest = useRef<number | null>(null); const deleting = useRef(false);
  const state = useRef({ active, rows, serverRows, viewerId, busy: mutation.isPending, composer }); state.current = { active, rows, serverRows, viewerId, busy: mutation.isPending, composer };
  useEffect(() => {
    if (!active) setMenuId(null);
  }, [active]);
  useEffect(() => {
    const first = rows[0]?.message_id ?? null;
    if (first != null && first !== latest.current) {
      if (latest.current != null && first > latest.current && rows[0]?.sender_id != null && rows[0].sender_id !== viewerId) {
        haptics.pop();
      }
      if (nearBottom.current) list.current?.scrollToOffset({ offset: 0, animated: latest.current != null });
    }
    latest.current = first;
  }, [rows[0]?.message_id]);
  const currentMessage = (messageId: number) => state.current.active && owner === questionBankScope() && !state.current.busy && !deleting.current
    ? state.current.rows.find(message => message.message_id === messageId) : undefined;
  const chooseAction = (messageId: number, action: MessageAction) => {
    const target = currentMessage(messageId);
    if (!target || !messageActions(target, state.current.viewerId).includes(action)) return;
    if (action === "copy") return; // copied inside the menu
    if (action === "reply") {
      if (state.current.composer.busy || state.current.composer.uncertain) return;
      state.current.composer.reply(messageId); input.current?.focus(); return;
    }
    // The menu already asked "gỡ ở phía ai?"; the undo bar covers a wrong tap.
    const scope = action === "recall" ? "EVERYONE" : "ME";
    if (id == null) return;
    const conversationId = id;
    scheduleUndoable({ key: `message:${messageId}:${scope}`, label: scope === "EVERYONE" ? "Đã thu hồi tin nhắn" : "Đã gỡ tin nhắn ở phía bạn",
      commit: () => {
        // Check against the server's copy: on screen the message already looks recalled or removed while undo is possible.
        const current = state.current.serverRows.find(message => message.message_id === messageId);
        if (!current || owner !== questionBankScope() || !messageActions(current, state.current.viewerId).includes(action)) return Promise.resolve(false);
        return mutation.mutateAsync({ owner, action: { kind: "deleteMessage", conversationId, messageId, scope } }).then(() => true, () => false);
      },
      onFail: () => showToast(scope === "EVERYONE" ? "Chưa thu hồi được tin nhắn. Vui lòng thử lại." : "Chưa gỡ được tin nhắn. Vui lòng thử lại.", "error") });
  };
  const replyTo = (messageId: number) => { if (currentMessage(messageId)) chooseAction(messageId, "reply"); };
  const selected = active ? rows.find(message => message.message_id === menuId) : undefined;
  const summary = useRoomSummary(vaultEpoch === undefined ? id : null);
  const type = history?.conversation_type ?? summary?.type ?? undefined;
  const presence = useChatPresence(type === "DIRECT" && vaultEpoch === undefined && id != null ? [id] : []);
  const peerActive = !!presence?.some(row => row.conversation_id === id && row.active);
  const outboxQueued = useQueuedMessages(vaultEpoch === undefined ? id : null);
  const optimistic: PendingBubbleItem[] = composer.pendingOutgoing && viewerId != null && id != null
    ? [{ localId: composer.pendingOutgoing.localId, userId: viewerId, conversationId: id, content: composer.pendingOutgoing.content,
      messageType: composer.pendingOutgoing.messageType, mediaUrls: composer.pendingOutgoing.mediaUrls,
      ...(composer.pendingOutgoing.replyId == null ? {} : { replyId: composer.pendingOutgoing.replyId }), createdAt: composer.pendingOutgoing.createdAt }]
    : [];
  const queued = pendingQueuedMessages([...outboxQueued, ...optimistic], rows, viewerId);
  const queueOffline = online === false && focused && foreground && id != null && vaultEpoch === undefined && !composer.uncertain && !composer.busy;
  const canSend = active && connected && !query.isPending;
  const quickText = vaultEpoch === undefined && !composer.busy && !composer.uncertain;
  if (vaultEpoch !== undefined && !foreground) return <ScreenContainer>{null}</ScreenContainer>;
  // One header for the whole room: who you are talking to, plus the room actions.
  const peer = type === "DIRECT" ? rows.find(m => m.sender_id != null && m.sender_id !== viewerId && m.message_type !== "SYSTEM") : undefined;
  const needDirectPeer = type === "DIRECT" && vaultEpoch === undefined && id != null && (!peer?.sender_name || !peer?.avatar_url) && (!summary?.display_name || !summary?.display_avatar_url);
  const directMembers = useMembers(needDirectPeer && active ? id : null);
  const memberPeer = directMembers?.data?.find(m => m.user_id != null && m.user_id !== viewerId);
  const directPeerId = type === "DIRECT" && id != null ? queryClient.getQueryData<number>(directPeerKey(owner, id)) : undefined;
  const cachedPeerProfile = directPeerId != null ? queryClient.getQueryData<{ full_name?: string | null; avatar_url?: string | null }>(["relationships", owner, "profile", directPeerId]) : undefined;
  // The inbox row already knows who this conversation is with, even before they have written anything.
  const roomName = type === "GROUP" ? history?.group_name || summary?.display_name || "Nhóm trò chuyện"
    : peer?.sender_name || summary?.display_name || memberPeer?.full_name || cachedPeerProfile?.full_name || (type === "DIRECT" ? "Trò chuyện riêng" : "Tin nhắn");
  const roomAvatar = type === "GROUP" ? history?.group_avatar_url ?? summary?.display_avatar_url
    : peer?.avatar_url ?? summary?.display_avatar_url ?? memberPeer?.avatar_url ?? cachedPeerProfile?.avatar_url;
  // Like Messenger, tapping the name opens the conversation's info page (profile, members, media, privacy).
  const openPeer = vaultEpoch !== undefined || id == null ? undefined : () => router.push({ pathname: "/chat/options", params: { conversationId: String(id) } });
  const goBack = () => { if (vaultEpoch !== undefined && id != null) returnToHiddenList(owner, id); if (router.canGoBack()) router.back(); else router.replace(vaultEpoch === undefined ? "/chat" : "/chat/hidden"); };
  const goBackRef = useRef(goBack); goBackRef.current = goBack;
  const edgeBack = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (evt, g) => {
      const startX = evt.nativeEvent.pageX - g.dx;
      return startX <= 32 && g.dx > 18 && Math.abs(g.dy) < 24 && g.dx > Math.abs(g.dy) * 1.4;
    },
    onPanResponderRelease: (_, g) => { if (g.dx > 60 && Math.abs(g.dy) < 60) goBackRef.current(); },
  })).current;
  const backButton = <AppButton compact iconOnly icon="back" title="Quay lại" variant="ghost" onPress={goBack} />;
  const insets = useSafeAreaInsets();
  const keyboard = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const keyboardStyle = useAnimatedStyle(() => ({
    paddingBottom: Math.max(insets.bottom, keyboard.height.value),
  }), [insets.bottom]);
  return <SafeAreaView edges={online === false ? [] : ["top"]} style={{ flex: 1, backgroundColor: c.surface }} {...edgeBack.panHandlers}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: false, title: roomName, headerLeft: () => backButton }} />
    <Reanimated.View style={[{ flex: 1 }, keyboardStyle]}>
      <View style={{ paddingHorizontal: 4, paddingBottom: 6, gap: 6, backgroundColor: c.surface, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {backButton}
          <Pressable accessibilityRole={openPeer ? "button" : undefined} accessibilityLabel={openPeer ? `Thông tin về đoạn chat với ${roomName}` : undefined}
            disabled={!openPeer} onPress={openPeer} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4, paddingRight: 6, borderRadius: 14, opacity: pressed ? 0.7 : 1 })}>
            <View>
              <Avatar uri={roomAvatar} name={roomName} size={38} />
              {peerActive && <View accessible={false} style={{ position: "absolute", right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, backgroundColor: c.success, borderWidth: 2, borderColor: c.surface }} />}
              {vaultEpoch !== undefined && <View style={{ position: "absolute", right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: c.textPrimary, borderWidth: 2, borderColor: c.surface, alignItems: "center", justifyContent: "center" }}><Icon name="lock" size={9} color={c.surface} /></View>}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text numberOfLines={1} accessibilityRole="header" style={{ color: c.textPrimary, fontWeight: "700", fontSize: 16 }}>{roomName}</Text>
              {(() => {
                const line = vaultEpoch !== undefined ? "Hội thoại ẩn" : peerActive ? "Đang hoạt động" : type === "GROUP" ? "Nhóm" : null;
                return line ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  {!peerActive && !connected && <ConnectionDot owner={owner} />}
                  <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12 }}>{line}</Text>
                </View> : null;
              })()}
            </View>
          </Pressable>
          <AppButton compact iconOnly icon="info" title="Tùy chọn hội thoại" variant="ghost" disabled={id == null} onPress={() => {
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
        {online !== false && <ConnectionStatus owner={owner} disabled={!active} onReconnect={() => { if (active) chatRealtimeAdapter.reconnect(); }} />}
        {query.error && online !== false && !isOfflineError(query.error) && <ErrorState message={chatError(query.error)} onRetry={() => {
          if (focused && foreground) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch());
        }} />}
        {(mutation.error || hideError) && online !== false && !isOfflineError(mutation.error ?? hideError) && <Feedback tone="error" message={chatError(mutation.error ?? hideError)} />}
      </View>
      {id == null ? <EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /> : <View style={{ flex: 1 }}>
        <FlashList ref={list} data={rows} inverted={rows.length > 0} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10 }}
        keyExtractor={item => String(item.message_id)} renderItem={({ item, index }) => {
          const day = formatDate(item.created_at);
          // Inverted history is newest first. Put the divider above the oldest loaded message of each day.
          let olderDay: string | null = null; let older: Message | undefined;
          for (let i = index + 1; day && !olderDay && i < rows.length; i++) { olderDay = formatDate(rows[i]?.created_at); older = rows[i]; }
          const newer = rows[index - 1];
          const time = formatDateTime(item.created_at)?.split(" · ")[1];
          // Messenger-style time breaks: the day (with time) when the day changes, the time alone after a 30-minute pause.
          const gap = day === olderDay && older?.created_at && item.created_at ? Date.parse(item.created_at) - Date.parse(older.created_at) : 0;
          const label = day !== olderDay ? [chatDayLabel(item.created_at), time].filter(Boolean).join(" lúc ") || undefined : gap >= 30 * 60_000 ? time : undefined;
          const lastOwn = item.sender_id === viewerId && rows.findIndex(m => m.sender_id === viewerId && m.message_type !== "SYSTEM") === index;
          return <MessageBubble message={item} viewerId={viewerId} showSender={type === "GROUP"} privateAccess={privateAccess} mediaActive={active}
            dayLabel={label} status={lastOwn && !item.revoked ? "Đã gửi" : undefined} highlighted={menuId === item.message_id} flash={flashId === item.message_id}
            onOpenReply={item.reply_to_message?.message_id != null ? () => openOriginal(item.reply_to_message!.message_id!) : undefined}
            onReply={active && !item.revoked && item.message_id != null && item.message_type !== "SYSTEM" ? () => replyTo(item.message_id!) : undefined}
            joinedAbove={day === olderDay && !label && messagesStackTogether(item, rows[index + 1])}
            joinedBelow={messagesStackTogether(newer, item) && day === formatDate(newer?.created_at) && !(newer?.created_at && item.created_at && Date.parse(newer.created_at) - Date.parse(item.created_at) >= 30 * 60_000)}
            onMenu={active && !mutation.isPending ? anchor => { if (item.message_id != null && currentMessage(item.message_id)) { setMenuAnchor(anchor); setMenuId(item.message_id); } } : undefined} />;
        }}
        onScroll={event => {
          const offset = event.nativeEvent.contentOffset.y;
          nearBottom.current = offset < 80;
          setShowScrollBottom(prev => (offset > 240) !== prev ? offset > 240 : prev);
        }} scrollEventThrottle={100}
        onViewableItemsChanged={activity.onViewableItemsChanged} viewabilityConfig={activity.viewabilityConfig}
        maintainVisibleContentPosition={{ autoscrollToTopThreshold: 80 }}
        ListEmptyComponent={(online === false || isOfflineError(query.error)) && !query.data ? undefined : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={roomName} illustration={<Avatar uri={roomAvatar} name={roomName} size={84} />}
          description={type === "GROUP" ? "Nhóm chưa có tin nhắn nào. Hãy mở đầu cuộc trò chuyện!" : "Hai bạn chưa nhắn tin với nhau. Gửi lời chào để bắt đầu nhé."} />}
        onEndReachedThreshold={0.3} onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError && focused && foreground) void query.fetchNextPage(); }}
        ListHeaderComponent={queued.length ? <View style={{ paddingTop: 2 }}>
          {queued.map((item, index) => <QueuedBubble key={item.localId} item={item} joinedAbove={index > 0 && !queued[index - 1]?.error && !item.error} joinedBelow={index < queued.length - 1 && !queued[index + 1]?.error && !item.error} />)}
          {queued.some(item => !item.error) && <Text style={{ color: c.textMuted, fontSize: 11, marginTop: 3, marginHorizontal: 4, textAlign: "right" }}>Đang gửi</Text>}
        </View> : undefined}
        ListFooterComponent={query.hasNextPage ? <View style={{ paddingVertical: 10, alignItems: "center" }}>{query.isFetchingNextPage ? <ActivityIndicator color={c.primaryDark} />
          : <AppButton compact title="Tải tin cũ hơn" variant="ghost" disabled={!focused || !foreground} onPress={() => void query.fetchNextPage()} />}</View> : undefined} />
        {showScrollBottom && rows.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Xuống tin nhắn mới nhất" onPress={() => { haptics.tap(); list.current?.scrollToOffset({ offset: 0, animated: true }); setShowScrollBottom(false); }}
          style={({ pressed }) => ({ position: "absolute", right: 14, bottom: 12, width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center",
            backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5, opacity: pressed ? 0.75 : 1 })}>
          <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={18} color={c.textPrimary} /></View>
        </Pressable>}
      </View>}
      {rows.length === 0 && !query.isPending && canSend && !composer.draft && <View style={{ alignItems: "center", paddingBottom: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Gửi lời chào" onPress={() => { composer.change("Xin chào! 👋"); input.current?.focus(); }} style={({ pressed }) => ({ alignItems: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ fontSize: 44 }}>👋</Text><Text style={{ color: c.textMuted, fontSize: 13 }}>Chạm để vẫy tay chào</Text>
        </Pressable>
      </View>}
      <ComposerBar composer={composer} active={active} canSend={canSend} queueOffline={queueOffline} inputRef={input} reply={reply} replyUnavailable={replyUnavailable}
        onChange={value => { composer.change(value); activity.typing(!!value.trim()); }} onBlur={activity.stop}
        onLike={() => {
          if ((canSend || queueOffline) && quickText && id != null && !replyUnavailable) { activity.stop(); queueMessage(id, "👍", composer.replyId ?? undefined); composer.reply(null); return; }
          if (canSend) { activity.stop(); void composer.send("👍"); }
        }} onSend={() => {
          // Text shows at once like Messenger and is confirmed in the background; files still go through the composer.
          if ((canSend || queueOffline) && quickText && id != null && composer.draft.trim() && !composer.attachments.length && !replyUnavailable) {
            activity.stop(); queueMessage(id, composer.draft, composer.replyId ?? undefined); composer.change(""); composer.reply(null); return;
          }
          if (canSend) { activity.stop(); void composer.send(); }
        }} />
    </Reanimated.View>
    {selected && <MessageMenu key={selected.message_id} message={selected} viewerId={viewerId} replyDisabled={composer.busy || composer.uncertain} busy={mutation.isPending} anchor={menuAnchor}
      onClose={() => setMenuId(null)} onAction={action => chooseAction(selected.message_id!, action)} />}
  </SafeAreaView>;
}

function useRoomSummary(id: number | null) {
  const list = useConversations(false);
  return id == null ? undefined : list?.data?.pages?.flatMap(page => page.items ?? []).find(item => item.conversation_id === id);
}
function QueuedBubble({ item, joinedAbove = false, joinedBelow = false }: { item: PendingBubbleItem; joinedAbove?: boolean; joinedBelow?: boolean }) {
  const { colors: c } = useAppTheme(); const ownText = c.onPrimaryDark;
  const radius = 18, tight = 4;
  const media = item.mediaUrls ?? [];
  const isVideo = item.messageType === "VIDEO";
  const isGif = item.messageType === "GIF";
  return <View style={{ alignItems: "flex-end", paddingTop: joinedAbove ? 1 : 4, paddingBottom: joinedBelow ? 1 : 2, gap: 4 }}>
    {!!item.content.trim() && <View style={{ maxWidth: "80%", paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius,
      borderTopRightRadius: joinedAbove ? tight : radius, borderBottomRightRadius: joinedBelow ? tight : radius,
      backgroundColor: c.primaryDark, opacity: item.error ? 1 : 0.68 }}>
      <Text style={{ color: ownText, fontSize: 15.5, lineHeight: 21 }}>{item.content}</Text>
    </View>}
    {media.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 3, maxWidth: 244, opacity: 0.78 }}>
      {media.map((uri, i) => {
        const size = media.length === 1 ? 200 : media.length === 2 || media.length === 4 ? 118 : 78;
        return <View key={`${uri}-${i}`} style={{ width: size, height: media.length === 1 ? 180 : size, borderRadius: 16, overflow: "hidden", backgroundColor: isVideo ? "#16201C" : c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
          {!isVideo && <Image source={{ uri }} resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} />}
          {isVideo && <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}><Icon name="play" size={18} color="#FFFFFF" /></View>}
          {isGif && <Text style={{ position: "absolute", left: 8, bottom: 6, color: "#FFFFFF", fontSize: 11, fontWeight: "800" }}>GIF</Text>}
        </View>;
      })}
    </View>}
    {item.error && <View style={{ alignItems: "flex-end", marginTop: 3, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginHorizontal: 4 }}>
        <Icon name="warning" size={11} color={c.danger} />
        <Text style={{ color: c.danger, fontSize: 11 }}>Chưa gửi được</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        <AppButton compact title="Thử lại" variant="ghost" onPress={() => retryQueued(item.localId)} />
        <AppButton compact title="Xóa" variant="ghost" onPress={() => Alert.alert("Xóa tin chưa gửi?", "Tin này sẽ không được gửi nữa.", [
          { text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => removeQueued(item.localId) }])} />
      </View>
    </View>}
  </View>;
}
