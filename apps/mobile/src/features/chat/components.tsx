import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { AppButton, AppCard, Avatar, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialImage } from "@/features/social/components";
import { useChatConnection } from "./connection.store";
import type { Message } from "./model";
import { formatDateTime } from "@/utils/date-time";
import { Icon } from "@/components/design";
export function ConnectionStatus({ owner, compact = false, onReconnect, disabled = false }: { owner: string | null; compact?: boolean; onReconnect?: () => void; disabled?: boolean }) {
  const connection = useChatConnection();
  const { colors: c } = useAppTheme();
  const state = connection.owner === owner ? connection.state : "disconnected";
  if (compact) return <View accessible accessibilityLabel={state === "connected" ? "Realtime đã kết nối" : state === "connecting" ? "Realtime đang kết nối" : "Realtime chưa kết nối"} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: state === "connected" ? c.success : c.warning }} />;
  if (state === "connected") return null;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><Feedback tone="info" message={state === "connecting" ? "Đang kết nối tin nhắn…" : "Chưa kết nối máy chủ chat. Nội dung đang soạn được giữ lại."} /></View>
    {onReconnect && <AppButton compact iconOnly icon="refresh" title="Kết nối lại tin nhắn" variant="ghost" disabled={disabled || state === "connecting"} onPress={onReconnect} />}
  </View>;
}
export function MessageBubble({ message, viewerId, showSender = false, onMenu }: { message: Message; viewerId?: number; showSender?: boolean; onMenu?: () => void }) {
  const { colors: c } = useAppTheme(); const own = viewerId != null && message.sender_id === viewerId;
  const date = formatDateTime(message.created_at);
  return <View style={{ alignItems: own ? "flex-end" : "flex-start", paddingVertical: 3 }}><Pressable disabled={!onMenu} onLongPress={onMenu} delayLongPress={350} accessibilityRole={onMenu ? "button" : undefined}
    accessibilityLabel={onMenu ? `Tùy chọn tin nhắn${own ? " của bạn" : ""}` : undefined} style={{ maxWidth: "86%" }}>
    <AppCard style={{ paddingVertical: 9, paddingHorizontal: 12, gap: 5, borderRadius: 16, borderBottomRightRadius: own ? 4 : 16, borderBottomLeftRadius: own ? 16 : 4, borderWidth: own ? 0 : 0.5, borderColor: c.divider, shadowOpacity: 0, elevation: 0, backgroundColor: own ? c.primarySoft : c.surface }}>
    {showSender && !own && <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Avatar name={message.sender_name} uri={message.avatar_url} size={24} />
      <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12, flexShrink: 1 }}>{message.sender_name ?? "Thành viên"}</Text></View>}
    {message.revoked ? <Text style={{ color: c.textMuted }}>Tin nhắn đã được thu hồi</Text> : <>
      {message.reply_to_message && <View style={{ borderLeftWidth: 2, borderLeftColor: c.primary, paddingLeft: 9 }}>
        <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 12 }}>{message.reply_to_message.unavailable ? "Tin gốc không còn khả dụng" : `Trả lời ${message.reply_to_message.sender_name ?? ""}: ${message.reply_to_message.content_preview || "Tệp đính kèm"}`}</Text>
      </View>}
      {message.content != null && <Text selectable={!onMenu} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 22 }}>{message.content}</Text>}
      {message.media_urls?.map((uri, i) => message.message_type === "IMAGE" || message.message_type === "GIF" ? <SocialImage key={i} uri={uri} /> : <MessageFile key={i} uri={uri} />)}
    </>}
    <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 6 }}>
      {date && <Text accessibilityLabel={date} style={{ color: c.textMuted, fontSize: 10 }}>{date.split(" · ").at(-1)}{message.edited ? " · Đã sửa" : ""}</Text>}
      {own && !message.revoked && <View accessible accessibilityLabel="Tin nhắn đã gửi"><Icon name="check" size={12} color={c.primaryDark} /></View>}
      {onMenu && <Pressable accessibilityRole="button" accessibilityLabel="Tùy chọn tin nhắn" hitSlop={8} onPress={onMenu} style={({ pressed }) => ({ padding: 4, borderRadius: 6, opacity: pressed ? 0.5 : 0.8 })}><Icon name="more" size={17} color={c.textMuted} /></Pressable>}
    </View>
  </AppCard></Pressable></View>;
}
function MessageFile({ uri }: { uri: string }) {
  const [error, setError] = useState<string | null>(null);
  let name = "Tệp đính kèm"; let valid = false;
  try { const url = new URL(uri); valid = url.protocol === "https:" && !url.username && !url.password; name = decodeURIComponent(url.pathname.split("/").pop() || name); } catch { /* invalid media is never opened */ }
  return <View><AppButton icon="download" title={name} variant="secondary" disabled={!valid} onPress={() => {
    setError(null); void Linking.openURL(uri).catch(() => setError("Không mở được tệp. Vui lòng thử lại."));
  }} /><Feedback tone="error" message={error} /></View>;
}
