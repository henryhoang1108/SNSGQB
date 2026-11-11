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
import { useNetworkStore } from "@/store/network.store";
import { useRoomComposer } from "./useRoomComposer";
import { useRoomActivity } from "./useRoomActivity";
export default function RoomScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner ? <Room key={`${owner}:${id}`} owner={owner} id={id} /> : <LoadingState />;
}
function Room({ owner, id }: { owner: string; id: number | null }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused(); const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => { const subscription = AppState.addEventListener("change", value => setForeground(value === "active")); return () => subscription.remove(); }, []);
  const query = useMessages(id, focused && foreground); const viewerId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation();
  const denied = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0) || ["BLOCKED", "BLOCK_UNKNOWN"].includes((query.error as { code?: string } | null)?.code ?? "");
  const rows = denied ? [] : mergeMessages(query.data?.pages ?? []);
  const online = useNetworkStore(s => s.online);
  const active = focused && foreground && online !== false && !DEMO_MODE && !denied && id != null;
  const composer = useRoomComposer(owner, id, active);
  const activity = useRoomActivity(owner, id, active, viewerId);
  const reply = rows.find(message => message.message_id === composer.replyId);
  const replyUnavailable = composer.replyId != null && (!reply || reply.revoked);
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
        {!item.revoked && <AppButton icon="reply" title="Trả lời" variant="ghost" disabled={!active || composer.busy || composer.uncertain} onPress={() => composer.reply(item.message_id!)} />}
        <AppButton title="Ẩn tin phía tôi" variant="ghost" disabled={mutation.isPending} onPress={() => Alert.alert("Ẩn tin nhắn phía tôi?", "Không xóa tin ở người khác.", [{ text: "Hủy", style: "cancel" }, { text: "Ẩn", onPress: () => mutation.mutate({ owner, action: { kind: "deleteMessage", conversationId: id!, messageId: item.message_id!, scope: "ME" } }) }])} />
        {item.sender_id === viewerId && !item.revoked && <AppButton title="Thu hồi tin của tôi" variant="danger" disabled={mutation.isPending} onPress={() => Alert.alert("Thu hồi với mọi người?", "Chỉ backend xác nhận mới cập nhật tin.", [{ text: "Hủy", style: "cancel" }, { text: "Thu hồi", style: "destructive", onPress: () => mutation.mutate({ owner, action: { kind: "deleteMessage", conversationId: id!, messageId: item.message_id!, scope: "EVERYONE" } }) }])} />}
      </View>}
      onScroll={event => { nearBottom.current = event.nativeEvent.contentOffset.y < 80; }} scrollEventThrottle={100}
      onViewableItemsChanged={activity.onViewableItemsChanged} viewabilityConfig={activity.viewabilityConfig}
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có tin nhắn" />}
      ListFooterComponent={query.hasNextPage ? <AppButton title="Tải tin cũ hơn" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage || !focused || !foreground} onPress={() => void query.fetchNextPage()} /> : undefined} />}
    <View style={{ padding: 14, gap: 8, borderTopWidth: 1, borderTopColor: c.divider }}>
      {composer.replyId != null && <View style={{ borderLeftWidth: 3, borderLeftColor: c.primary, paddingLeft: 10 }}>
        <Text numberOfLines={2} style={{ color: c.textMuted }}>{replyUnavailable ? "Tin gốc không còn khả dụng. Hãy bỏ trả lời hoặc tải lại lịch sử." : `Trả lời ${reply?.sender_name ?? ""}: ${reply?.content || "Tệp đính kèm"}`}</Text>
        <AppButton icon="close" title="Bỏ trả lời" variant="ghost" disabled={composer.busy || composer.uncertain} onPress={() => composer.reply(null)} />
      </View>}
      {composer.attachments.map((file, index) => <View key={`${file.url}:${index}`} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary }}>{file.name}</Text>
        <AppButton icon="close" iconOnly title={`Bỏ tệp ${index + 1}`} variant="ghost" disabled={composer.busy || composer.uncertain} onPress={() => composer.remove(index)} />
      </View>)}
      <AppTextInput label="Soạn tin nhắn" multiline scrollEnabled style={{ maxHeight: 120 }} value={composer.draft} editable={active && !composer.busy && !composer.uncertain}
        onChangeText={value => { composer.change(value); activity.typing(!!value.trim()); }} onBlur={activity.stop} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <AppButton icon="image" title="Ảnh" variant="secondary" loading={composer.uploading} disabled={!active || composer.busy || composer.uncertain || composer.attachments.length >= 10 || composer.attachments[0]?.kind === "FILE"} onPress={() => void composer.attach("IMAGE")} />
        <AppButton icon="download" title="Tệp" variant="secondary" disabled={!active || composer.busy || composer.uncertain || composer.attachments.length >= 10 || composer.attachments[0]?.kind === "IMAGE"} onPress={() => void composer.attach("FILE")} />
        <AppButton icon="send" title="Gửi tin nhắn" loading={composer.busy && !composer.uploading} disabled={!active || composer.busy || composer.uncertain || replyUnavailable || (!composer.draft.trim() && !composer.attachments.length)} onPress={() => { activity.stop(); void composer.send(); }} />
      </View>
      {composer.uncertain && <AppButton icon="refresh" title="Kiểm tra lại tin đã gửi" variant="secondary" loading={composer.busy} disabled={!active || composer.busy} onPress={() => void composer.check()} />}
      <Feedback tone="error" message={composer.error} />
      {composer.confirmed && <Feedback tone="success" message="Đã xác nhận tin nhắn trong lịch sử backend." />}
    </View>
  </KeyboardAvoidingView></SafeAreaView>;
}
