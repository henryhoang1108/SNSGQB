import { Text, View } from "react-native";
import { AppCard, Avatar, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialImage } from "@/features/social/components";
import { useChatConnection } from "./connection.store";
import type { Message } from "./model";
export function ConnectionStatus({ owner }: { owner: string | null }) {
  const connection = useChatConnection();
  const state = connection.owner === owner ? connection.state : "disconnected";
  return <Feedback tone="info" message={state === "connected" ? "Đã kết nối realtime" : state === "connecting" ? "Đang kết nối realtime…" : "Realtime chưa kết nối. Có thể tải lại dữ liệu từ server."} />;
}
export function MessageBubble({ message, viewerId }: { message: Message; viewerId?: number }) {
  const { colors: c } = useAppTheme(); const own = viewerId != null && message.sender_id === viewerId;
  return <View style={{ alignItems: own ? "flex-end" : "flex-start", paddingVertical: 6 }}><AppCard style={{ maxWidth: "88%", padding: 15, gap: 10, borderRadius: 24, borderBottomRightRadius: own ? 6 : 24, borderBottomLeftRadius: own ? 24 : 6, backgroundColor: own ? c.primarySoft : c.surface }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Avatar name={message.sender_name} uri={message.avatar_url} size={26} />
      <Text style={{ color: c.textMuted, flex: 1 }}>{own ? "Bạn" : message.sender_name ?? "Chưa có tên người gửi"}</Text></View>
    {message.revoked ? <Text style={{ color: c.textMuted }}>Tin nhắn đã được thu hồi</Text> : <>
      {message.reply_to_message && <Text style={{ color: c.textMuted, fontSize: 12 }}>Trả lời {message.reply_to_message.sender_name ?? ""}: {message.reply_to_message.content_preview ?? ""}</Text>}
      {message.content != null && <Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>{message.content}</Text>}
      {message.media_urls?.map((uri, i) => message.message_type === "IMAGE" || message.message_type === "GIF" ? <SocialImage key={i} uri={uri} /> : <Text key={i} style={{ color: c.textMuted }}>Tệp đa phương tiện ({message.message_type ?? "chưa rõ loại"})</Text>)}
    </>}
    {message.created_at != null && <Text style={{ color: c.textMuted, fontSize: 10 }}>{message.created_at}{message.edited ? " · Đã chỉnh sửa" : ""}</Text>}
  </AppCard></View>;
}
