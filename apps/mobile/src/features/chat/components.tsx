import { isVideoUrl, PostVideo } from "@/features/social/PostVideo";
import { Image as PrivateImage } from "expo-image";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { AppButton, Avatar, Feedback } from "@/components/ui";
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
  if (compact) return <View accessible accessibilityLabel={state === "connected" ? "Trò chuyện đã kết nối" : state === "connecting" ? "Trò chuyện đang kết nối" : "Trò chuyện chưa kết nối"} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: state === "connected" ? c.success : c.warning }} />;
  if (state === "connected") return null;
  return <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 12, paddingRight: 4, minHeight: 36, borderRadius: 12, backgroundColor: state === "connecting" ? c.surfaceMuted : c.accentSoft }}>
    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: state === "connecting" ? c.warning : c.accent }} />
    <Text style={{ flex: 1, color: c.textSecondary, fontSize: 12.5 }}>{state === "connecting" ? "Đang kết nối…" : "Mất kết nối. Tin bạn gửi lúc này sẽ tự gửi khi có mạng."}</Text>
    {onReconnect && <AppButton compact iconOnly icon="refresh" title="Kết nối lại tin nhắn" variant="ghost" disabled={disabled || state === "connecting"} onPress={onReconnect} />}
  </View>;
}
/** Small status dot for headers; separate from the banner so the banner stays the one reconnect control. */
export function ConnectionDot({ owner }: { owner: string | null }) { return <ConnectionStatus owner={owner} compact />; }
export function MessageBubble({ message, viewerId, showSender = false, onMenu, privateAccess, mediaActive = true, joinedAbove = false, joinedBelow = false, dayLabel }: {
  message: Message; viewerId?: number; showSender?: boolean; onMenu?: () => void; privateAccess?: () => boolean; mediaActive?: boolean;
  joinedAbove?: boolean; joinedBelow?: boolean; dayLabel?: string;
}) {
  const { colors: c } = useAppTheme(); const own = viewerId != null && message.sender_id === viewerId;
  const date = formatDateTime(message.created_at);
  const time = date?.split(" · ")[1];
  const divider = dayLabel && <View style={{ alignItems: "center", paddingTop: 12, paddingBottom: 5 }}>
    <Text accessibilityRole="header" style={{ color: c.textMuted, backgroundColor: c.surfaceMuted, borderRadius: 12, overflow: "hidden", paddingHorizontal: 12, paddingVertical: 4, fontSize: 12, fontWeight: "600" }}>{dayLabel}</Text>
  </View>;
  // Divider and bubble must be one view: in the inverted list the cell's children are laid out in reverse,
  // so two siblings would put the date under the first message of that day.
  if (message.message_type === "SYSTEM") return <View>
    {divider}
    <View style={{ alignItems: "center", paddingVertical: 6, gap: 2 }}>
      <Text selectable style={{ color: c.textMuted, fontSize: 13, textAlign: "center" }}>{message.revoked ? "Tin nhắn đã được thu hồi" : message.content}</Text>
      {time && <Text accessibilityLabel={date ?? undefined} style={{ color: c.textMuted, fontSize: 11 }}>{time}</Text>}
    </View>
  </View>;
  return <View>{divider}<View style={{ alignItems: own ? "flex-end" : "flex-start", paddingTop: joinedAbove ? 1 : 5, paddingBottom: joinedBelow ? 1 : 5 }}>
    {showSender && !own && !joinedAbove && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12, marginLeft: 48, marginBottom: 3, fontWeight: "600" }}>{message.sender_name ?? "Thành viên"}</Text>}
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, maxWidth: "80%" }}>
    {!own && <View style={{ width: 28 }}>{!joinedBelow && <Avatar name={message.sender_name} uri={message.avatar_url} frameUri={message.frame_url} size={28} />}</View>}
    <Pressable disabled={!onMenu} onLongPress={onMenu} delayLongPress={300} accessibilityRole={onMenu ? "button" : undefined}
    accessibilityLabel={onMenu ? `Tùy chọn tin nhắn${own ? " của bạn" : ""}` : undefined} accessibilityHint={onMenu ? "Giữ để trả lời, sao chép hoặc thu hồi" : undefined}
    accessibilityActions={onMenu ? [{ name: "longpress", label: "Mở tùy chọn tin nhắn" }] : undefined} onAccessibilityAction={() => onMenu?.()} style={{ flexShrink: 1 }}>
    <View style={{ paddingVertical: 8, paddingHorizontal: 13, gap: 4, borderRadius: 20,
      borderTopLeftRadius: !own && joinedAbove ? 6 : 20, borderTopRightRadius: own && joinedAbove ? 6 : 20,
      borderBottomLeftRadius: own ? 20 : joinedBelow ? 6 : 20, borderBottomRightRadius: own ? joinedBelow ? 6 : 20 : 20,
      backgroundColor: message.revoked ? "transparent" : own ? c.primaryDark : c.surface,
      borderWidth: message.revoked || !own ? 1 : 0, borderColor: c.divider }}>
    {message.revoked ? <Text style={{ color: c.textMuted, fontStyle: "italic" }}>Tin nhắn đã được thu hồi</Text> : <>
      {message.reply_to_message && <View style={{ borderLeftWidth: 2, borderLeftColor: own ? c.onHero : c.primary, paddingLeft: 9, opacity: 0.85 }}>
        <Text numberOfLines={2} style={{ color: own ? c.onHero : c.textMuted, fontSize: 12 }}>{message.reply_to_message.unavailable ? "Tin gốc không còn khả dụng" : `Trả lời ${message.reply_to_message.sender_name ?? ""}: ${message.reply_to_message.content_preview || "Tệp đính kèm"}`}</Text>
      </View>}
      {message.content != null && <Text selectable={!onMenu} style={{ color: own ? c.onHero : c.textPrimary, fontSize: 15, lineHeight: 21 }}>{message.content}</Text>}
      {message.media_urls?.map((uri, i) => {
        if (privateAccess && !privateAccess()) return null;
        if (message.message_type === "VIDEO") return isVideoUrl(uri) ? <View key={i} style={{ width: 220, maxWidth: "100%" }}>
          <PostVideo media={{ url: uri }} active={mediaActive} canAccess={privateAccess} label="Video đính kèm" />
        </View> : null;
        if (message.message_type === "GIF" || (message.message_type === "IMAGE" && privateAccess)) {
          return isVideoUrl(uri) ? <PrivateImage key={i} source={{ uri }} cachePolicy={privateAccess ? "none" : "memory"}
            autoplay={message.message_type === "GIF" && mediaActive} contentFit="contain"
            style={{ minHeight: 140, width: 180, borderRadius: 12 }} accessibilityLabel={message.message_type === "GIF" ? "GIF đính kèm" : "Ảnh đính kèm"} /> : null;
        }
        return message.message_type === "IMAGE" ? <SocialImage key={i} uri={uri} /> : <MessageFile key={i} uri={uri} canOpen={privateAccess} />;
      })}
    </>}
    {(!joinedBelow || message.edited) && <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4 }}>
      {time && <Text accessibilityLabel={date ?? undefined} style={{ color: own && !message.revoked ? c.onHero : c.textMuted, opacity: own ? 0.75 : 1, fontSize: 10 }}>{time}{message.edited ? " · Đã sửa" : ""}</Text>}
      {own && !message.revoked && <View accessible accessibilityLabel="Tin nhắn đã gửi" style={{ opacity: 0.75 }}><Icon name="check" size={11} color={c.onHero} /></View>}
    </View>}
  </View></Pressable></View></View></View>;
}
function MessageFile({ uri, canOpen }: { uri: string; canOpen?: () => boolean }) {
  const [error, setError] = useState<string | null>(null);
  let name = "Tệp đính kèm"; let valid = false;
  try { const url = new URL(uri); valid = url.protocol === "https:" && !url.username && !url.password; name = decodeURIComponent(url.pathname.split("/").pop() || name); } catch { /* invalid media is never opened */ }
  return <View><AppButton icon="download" title={name} variant="secondary" disabled={!valid} onPress={() => {
    if (!valid || (canOpen && !canOpen())) return;
    setError(null); void Linking.openURL(uri).catch(() => setError("Không mở được tệp. Vui lòng thử lại."));
  }} /><Feedback tone="error" message={error} /></View>;
}
