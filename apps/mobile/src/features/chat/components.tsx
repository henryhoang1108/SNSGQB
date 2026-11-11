import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { AppButton, AppCard, Avatar, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialImage } from "@/features/social/components";
import { useChatConnection } from "./connection.store";
import type { Message } from "./model";
import { formatDateTime } from "@/utils/date-time";
export function ConnectionStatus({ owner, compact = false }: { owner: string | null; compact?: boolean }) {
  const connection = useChatConnection();
  const { colors: c } = useAppTheme();
  const state = connection.owner === owner ? connection.state : "disconnected";
  if (compact) return <View accessible accessibilityLabel={state === "connected" ? "Realtime đã kết nối" : state === "connecting" ? "Realtime đang kết nối" : "Realtime chưa kết nối"} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: state === "connected" ? c.success : c.warning }} />;
  return <Feedback tone="info" message={state === "connected" ? "Đã kết nối realtime" : state === "connecting" ? "Đang kết nối realtime…" : "Realtime chưa kết nối. Có thể tải lại dữ liệu từ server."} />;
}
export function MessageBubble({ message, viewerId }: { message: Message; viewerId?: number }) {
  const { colors: c } = useAppTheme(); const own = viewerId != null && message.sender_id === viewerId;
  return <View style={{ alignItems: own ? "flex-end" : "flex-start", paddingVertical: 4 }}><AppCard style={{ maxWidth: "88%", padding: 13, gap: 8, borderRadius: 18, borderBottomRightRadius: own ? 4 : 18, borderBottomLeftRadius: own ? 18 : 4, shadowOpacity: 0, elevation: 0, backgroundColor: own ? c.primarySoft : c.surface }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Avatar name={message.sender_name} uri={message.avatar_url} size={26} />
      <Text style={{ color: c.textMuted, fontSize: 12, flex: 1 }}>{own ? "Bạn" : message.sender_name ?? "Chưa có tên người gửi"}</Text></View>
    {message.revoked ? <Text style={{ color: c.textMuted }}>Tin nhắn đã được thu hồi</Text> : <>
      {message.reply_to_message && <View style={{ borderLeftWidth: 2, borderLeftColor: c.primary, paddingLeft: 9 }}>
        <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 12 }}>{message.reply_to_message.unavailable ? "Tin gốc không còn khả dụng" : `Trả lời ${message.reply_to_message.sender_name ?? ""}: ${message.reply_to_message.content_preview || "Tệp đính kèm"}`}</Text>
      </View>}
      {message.content != null && <Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>{message.content}</Text>}
      {message.media_urls?.map((uri, i) => message.message_type === "IMAGE" || message.message_type === "GIF" ? <SocialImage key={i} uri={uri} /> : <MessageFile key={i} uri={uri} />)}
    </>}
    {formatDateTime(message.created_at) && <Text style={{ color: c.textMuted, fontSize: 10 }}>{formatDateTime(message.created_at)}{message.edited ? " · Đã chỉnh sửa" : ""}</Text>}
  </AppCard></View>;
}
function MessageFile({ uri }: { uri: string }) {
  const [error, setError] = useState<string | null>(null);
  let name = "Tệp đính kèm"; let valid = false;
  try { const url = new URL(uri); valid = url.protocol === "https:" && !url.username && !url.password; name = decodeURIComponent(url.pathname.split("/").pop() || name); } catch { /* invalid media is never opened */ }
  return <View><AppButton icon="download" title={name} variant="secondary" disabled={!valid} onPress={() => {
    setError(null); void Linking.openURL(uri).catch(() => setError("Không mở được tệp. Vui lòng thử lại."));
  }} /><Feedback tone="error" message={error} /></View>;
}
