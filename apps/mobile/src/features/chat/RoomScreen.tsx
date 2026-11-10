import { useEffect, useRef, useState } from "react";
import { Alert, AppState, FlatList, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { routeId } from "@/features/questionbank/model";
import { useChatMutation, useChatOwner, useMessages } from "./queries";
import { mergeMessages, type Message } from "./model";
import { ConnectionStatus, MessageBubble } from "./components";
import { chatError } from "./service";
import { confirmTextAttempt, sendText, UnconfirmedMessageError, type MessageAttempt } from "./send";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { invalidateChat } from "./queries";
export default function RoomScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner ? <Room key={`${owner}:${id}`} owner={owner} id={id} /> : <LoadingState />;
}
function Room({ owner, id }: { owner: string; id: number | null }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused(); const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => { const subscription = AppState.addEventListener("change", value => setForeground(value === "active")); return () => subscription.remove(); }, []);
  const query = useMessages(id, focused && foreground); const viewerId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation();
  const [draft, setDraft] = useState("");
  const denied = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0) || ["BLOCKED", "BLOCK_UNKNOWN"].includes((query.error as { code?: string } | null)?.code ?? "");
  const rows = denied ? [] : mergeMessages(query.data?.pages ?? []);
  const [sending, setSending] = useState(false); const [sendError, setSendError] = useState<string | null>(null); const [confirmed, setConfirmed] = useState(false);
  const [uncertain, setUncertain] = useState(false); const attempt = useRef<MessageAttempt | null>(null); const sendLock = useRef(false); const sendAbort = useRef<AbortController | null>(null);
  useEffect(() => { if (!focused || !foreground) sendAbort.current?.abort(); return () => sendAbort.current?.abort(); }, [focused, foreground]);
  useEffect(() => useAuthStore.subscribe(() => { if (owner !== questionBankScope()) sendAbort.current?.abort(); }), [owner]);
  const list = useRef<FlatList<Message>>(null); const nearBottom = useRef(true); const latest = useRef<number | null>(null);
  useEffect(() => {
    const first = rows[0]?.message_id ?? null;
    if (first != null && first !== latest.current && nearBottom.current) list.current?.scrollToOffset({ offset: 0, animated: latest.current != null });
    latest.current = first;
  }, [rows[0]?.message_id]);
  const type = query.data?.pages[0]?.conversation_type;
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={88}>
    <View style={{ padding: 14, gap: 8 }}><ConnectionStatus owner={owner} />
      <Text style={{ color: c.textPrimary }}>Hội thoại #{id ?? "không hợp lệ"}{type ? ` · ${type}` : ""}</Text>
      {type === "GROUP" && <AppButton title="Thành viên / Quản lý nhóm" variant="secondary" onPress={() => router.push({ pathname: "/chat/group", params: { conversationId: String(id) } })} />}
      <AppButton title="Đồng bộ lịch sử" variant="ghost" disabled={!focused || !foreground || id == null || query.isFetching || DEMO_MODE} onPress={() => void query.refetch()} />
      <AppButton title="Ẩn hội thoại" variant="ghost" disabled={id == null || mutation.isPending || DEMO_MODE} onPress={() => Alert.alert("Ẩn hội thoại?", "Backend sẽ chuyển hội thoại vào kho ẩn và mute theo đặc tả. Cần PIN để mở danh sách ẩn.", [{ text: "Hủy", style: "cancel" }, { text: "Ẩn", onPress: () => mutation.mutate({ owner, action: { kind: "hide", conversationId: id! } }, { onSuccess: () => router.replace("/chat") }) }])} />
      {query.error && <ErrorState message={chatError(query.error)} onRetry={() => { if (focused && foreground) void query.refetch(); }} />}
      {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
    </View>
    {DEMO_MODE ? <Feedback tone="info" message="Chat cần Live Mode; không có tin nhắn mẫu." /> : id == null ? <EmptyState title="ID hội thoại không hợp lệ" /> : <FlatList ref={list} data={rows} inverted keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, flexGrow: 1 }}
      keyExtractor={item => String(item.message_id)} renderItem={({ item }) => <View><MessageBubble message={item} viewerId={viewerId} />
        <AppButton title="Ẩn tin phía tôi" variant="ghost" disabled={mutation.isPending} onPress={() => Alert.alert("Ẩn tin nhắn phía tôi?", "Không xóa tin ở người khác.", [{ text: "Hủy", style: "cancel" }, { text: "Ẩn", onPress: () => mutation.mutate({ owner, action: { kind: "deleteMessage", conversationId: id!, messageId: item.message_id!, scope: "ME" } }) }])} />
        {item.sender_id === viewerId && !item.revoked && <AppButton title="Thu hồi tin của tôi" variant="danger" disabled={mutation.isPending} onPress={() => Alert.alert("Thu hồi với mọi người?", "Chỉ backend xác nhận mới cập nhật tin.", [{ text: "Hủy", style: "cancel" }, { text: "Thu hồi", style: "destructive", onPress: () => mutation.mutate({ owner, action: { kind: "deleteMessage", conversationId: id!, messageId: item.message_id!, scope: "EVERYONE" } }) }])} />}
      </View>}
      onScroll={event => { nearBottom.current = event.nativeEvent.contentOffset.y < 80; }} scrollEventThrottle={100}
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có tin nhắn" />}
      ListFooterComponent={query.hasNextPage ? <AppButton title="Tải tin cũ hơn" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage || !focused || !foreground} onPress={() => void query.fetchNextPage()} /> : undefined} />}
    <View style={{ padding: 14, gap: 8, borderTopWidth: 1, borderTopColor: c.divider }}>
      <AppTextInput label="Soạn tin nhắn" multiline scrollEnabled style={{ maxHeight: 120 }} value={draft} editable={!DEMO_MODE && id != null && !sending && !uncertain && !denied} onChangeText={value => { setDraft(value); setSendError(null); setConfirmed(false); }} />
      <AppButton icon="send" title="Gửi tin nhắn" loading={sending} disabled={DEMO_MODE || id == null || !draft.trim() || sending || uncertain || denied || !focused || !foreground} onPress={() => {
        if (sendLock.current || attempt.current || uncertain || !draft.trim() || !id || DEMO_MODE || denied || owner !== questionBankScope() || !focused || !foreground) return;
        sendLock.current = true; setSending(true); setSendError(null); setConfirmed(false); const abort = new AbortController(); sendAbort.current = abort;
        void sendText(owner, id, draft, abort.signal).then(() => { if (owner === questionBankScope()) { setDraft(""); setConfirmed(true); void invalidateChat(owner, id); } }).catch(e => {
          if (owner !== questionBankScope()) return;
          if (e instanceof UnconfirmedMessageError) { attempt.current = e.attempt; setUncertain(true); }
          setSendError(chatError(e));
        }).finally(() => { sendLock.current = false; setSending(false); });
      }} />
      {uncertain && <AppButton icon="refresh" title="Kiểm tra lại tin đã gửi" variant="secondary" loading={sending} disabled={sending || !focused || !foreground} onPress={() => {
        if (!attempt.current || sendLock.current || owner !== questionBankScope() || !focused || !foreground) return;
        sendLock.current = true; setSending(true); const abort = new AbortController(); sendAbort.current = abort;
        void confirmTextAttempt(attempt.current, abort.signal).then(result => { if (owner !== questionBankScope()) return; if (result) { attempt.current = null; setUncertain(false); setDraft(""); setConfirmed(true); setSendError(null); void invalidateChat(owner, id!); } else setSendError("Chưa tìm được bản ghi khớp duy nhất. Không tự gửi lại; kiểm tra lịch sử hoặc liên hệ quản lý."); }).catch(e => { if (owner === questionBankScope()) setSendError(chatError(e)); }).finally(() => { sendLock.current = false; setSending(false); });
      }} />}
      <Feedback tone="error" message={sendError} />
      {confirmed && <Feedback tone="success" message="Đã xác nhận tin nhắn trong lịch sử backend." />}
      <Text style={{ color: c.textMuted, fontSize: 11 }}>Tin được xác nhận qua lịch sử backend; chưa có contract ACK, typing nhận hoặc trạng thái người nhận đã đọc.</Text>
    </View>
  </KeyboardAvoidingView></SafeAreaView>;
}
