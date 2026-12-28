import { isVideoUrl, PostVideo } from "@/features/social/PostVideo";
import { Image as PrivateImage } from "expo-image";
import { useRef, useState, type ComponentRef } from "react";
import { Animated, Linking, PanResponder, Pressable, Text, View } from "react-native";
import { haptics } from "@/utils/haptics";
import { AppButton, Avatar, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialImage } from "@/features/social/components";
import { useChatConnection } from "./connection.store";
import { isMediaMessage, messageCaption, recalledText, type Message } from "./model";
import { formatDateTime } from "@/utils/date-time";
import { useNetworkStore } from "@/store/network.store";
import { useDataSaver } from "@/store/data-saver.store";
import { useVideoThumbnail } from "@/features/social/video-thumbnail";
import { PhotoViewer, VideoViewer } from "./MediaViewer";
import { Icon } from "@/components/design";
export function ConnectionStatus({ owner, compact = false, onReconnect, disabled = false }: { owner: string | null; compact?: boolean; onReconnect?: () => void; disabled?: boolean }) {
  const connection = useChatConnection();
  const { colors: c } = useAppTheme();
  const state = connection.owner === owner ? connection.state : "disconnected";
  const offline = useNetworkStore(s => s.online === false);
  if (compact) return <View accessible accessibilityLabel={state === "connected" ? "Trò chuyện đã kết nối" : state === "connecting" ? "Trò chuyện đang kết nối" : offline ? "Trò chuyện mất kết nối" : "Trò chuyện chưa kết nối"} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: state === "connected" ? c.success : c.warning }} />;
  if (state === "connected" || offline) return null;
  return <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 6, paddingLeft: 12, paddingRight: 4, minHeight: 36, borderRadius: 12, backgroundColor: state === "connecting" ? c.surfaceMuted : c.accentSoft }}>
    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: state === "connecting" ? c.warning : c.accent }} />
    <Text style={{ flex: 1, color: c.textSecondary, fontSize: 12.5 }}>{state === "connecting" ? "Đang kết nối…" : "Chưa kết nối trò chuyện. Thử kết nối lại."}</Text>
    {onReconnect && <AppButton compact iconOnly icon="refresh" title="Kết nối lại tin nhắn" variant="ghost" disabled={disabled || state === "connecting"} onPress={onReconnect} />}
  </View>;
}
/** Small status dot for headers; separate from the banner so the banner stays the one reconnect control. */
export function ConnectionDot({ owner }: { owner: string | null }) { return <ConnectionStatus owner={owner} compact />; }
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s){1,12}$/u;
/** A short message made only of emoji is shown large and without a bubble, as on Messenger. */
export function isEmojiOnly(text?: string | null) { const t = text?.trim(); return !!t && EMOJI_ONLY.test(t) && !/^[\d#*\s]+$/.test(t); }

export function MessageBubble({ message, viewerId, showSender = false, onMenu, onReply, onOpenReply, privateAccess, mediaActive = true, joinedAbove = false, joinedBelow = false, dayLabel, status, highlighted = false, flash = false }: {
  message: Message; viewerId?: number; showSender?: boolean; onMenu?: (anchor?: MenuAnchor) => void; onReply?: () => void; privateAccess?: () => boolean; mediaActive?: boolean;
  /** Tapping the quoted message scrolls back to the original, like Messenger. */
  onOpenReply?: () => void; flash?: boolean;
  joinedAbove?: boolean; joinedBelow?: boolean; dayLabel?: string; status?: string; highlighted?: boolean;
}) {
  const { colors: c, isDark } = useAppTheme(); const own = viewerId != null && message.sender_id === viewerId;
  const ownText = c.onPrimaryDark; // readable on the brand bubble in both themes
  const [showTime, setShowTime] = useState(false); const bubbleRef = useRef<ComponentRef<typeof View>>(null);
  const swipe = useSwipeToReply(onReply, own);
  const date = formatDateTime(message.created_at);
  const time = date?.split(" · ")[1];
  const divider = dayLabel && <View style={{ alignItems: "center", paddingTop: 14, paddingBottom: 6 }}>
    <Text accessibilityRole="header" style={{ color: c.textMuted, fontSize: 12, fontWeight: "600" }}>{dayLabel}</Text>
  </View>;
  // Divider and bubble must be one view: in the inverted list the cell's children are laid out in reverse,
  // so two siblings would put the date under the first message of that day.
  if (message.message_type === "SYSTEM") return <View>
    {divider}
    <View style={{ alignItems: "center", paddingVertical: 6, paddingHorizontal: 24 }}>
      <Text selectable accessibilityLabel={date ? `${message.content ?? ""}, ${date}` : undefined} style={{ color: c.textMuted, fontSize: 12.5, textAlign: "center" }}>{message.revoked ? "Tin nhắn đã được thu hồi" : message.content}</Text>
    </View>
  </View>;
  const radius = 18, tight = 4;
  const corners = own
    ? { borderTopRightRadius: joinedAbove ? tight : radius, borderBottomRightRadius: joinedBelow ? tight : radius }
    : { borderTopLeftRadius: joinedAbove ? tight : radius, borderBottomLeftRadius: joinedBelow ? tight : radius };
  const media = (message.media_urls ?? []).filter(isVideoUrl);
  const caption = messageCaption(message);
  const missingMedia = !message.revoked && isMediaMessage(message) && media.length === 0;
  const fileOnly = message.message_type === "FILE" || (message.message_type !== "IMAGE" && message.message_type !== "VIDEO" && message.message_type !== "GIF" && media.length > 0);
  const bare = !message.revoked && !caption && (media.length > 0 || missingMedia) && !fileOnly; // photos, videos and GIFs stand on their own
  const bigEmoji = !message.revoked && !media.length && !missingMedia && isEmojiOnly(caption);
  const reply = message.reply_to_message;
  const replyLabel = reply && (own ? `Bạn đã trả lời ${reply.sender_id === viewerId ? "chính mình" : reply.sender_name ?? "tin nhắn"}` : `${message.sender_name ?? "Thành viên"} đã trả lời ${reply.sender_id === viewerId ? "bạn" : reply.sender_name ?? "tin nhắn"}`);
  const menuHint = onMenu ? (own ? "Giữ để trả lời, sao chép hoặc gỡ. Vuốt sang trái để trả lời." : "Giữ để trả lời, sao chép hoặc gỡ. Vuốt sang phải để trả lời.") : undefined;
  const openMenu = onMenu ? () => {
    haptics.pop();
    // Lift the real bubble where it sits: measure it so the menu can draw its copy at the same spot.
    const view = bubbleRef.current;
    if (view?.measureInWindow) view.measureInWindow((x, y, width, height) => onMenu(width > 0 ? { x, y, width, height } : undefined)); else onMenu();
  } : undefined;
  return <View>{divider}<View {...swipe.handlers} style={{ alignItems: own ? "flex-end" : "flex-start", paddingTop: joinedAbove ? 1 : 6, paddingBottom: joinedBelow ? 1 : 2,
    ...(flash ? { backgroundColor: c.primarySoft, borderRadius: 14, marginHorizontal: -6, paddingHorizontal: 6 } : {}) }}>
    {showSender && !own && !joinedAbove && !reply && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12, marginLeft: 48, marginBottom: 2 }}>{message.sender_name ?? "Thành viên"}</Text>}
    {reply && <View style={{ alignItems: own ? "flex-end" : "flex-start", marginLeft: own ? 0 : 36, maxWidth: "75%" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 3, paddingHorizontal: 4 }}>
        <Icon name="reply" size={11} color={c.textMuted} /><Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 11.5 }}>{replyLabel}</Text>
      </View>
      <Pressable disabled={!onOpenReply || !!reply.unavailable} onPress={onOpenReply} accessibilityRole={onOpenReply && !reply.unavailable ? "button" : undefined}
        accessibilityLabel={onOpenReply && !reply.unavailable ? "Xem tin nhắn gốc" : undefined}
        style={({ pressed }) => ({ paddingHorizontal: 12, paddingTop: 7, paddingBottom: 15, marginBottom: -10, borderRadius: radius, backgroundColor: c.surfaceMuted, opacity: pressed ? 0.5 : 0.75 })}>
        <Text numberOfLines={2} style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 18 }}>{reply.unavailable ? "Tin gốc không còn khả dụng" : reply.content_preview || "Tệp đính kèm"}</Text>
      </Pressable>
    </View>}
    <Animated.View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, maxWidth: "80%", transform: [{ translateX: swipe.offset }] }}>
    {!own && <View style={{ width: 28 }}>{!joinedBelow && <Avatar name={message.sender_name} uri={message.avatar_url} frameUri={message.frame_url} size={28} />}</View>}
    <Pressable disabled={!onMenu && !time} onPress={() => setShowTime(value => !value)} onLongPress={openMenu} delayLongPress={300} accessibilityRole={onMenu ? "button" : undefined}
    accessibilityLabel={onMenu ? `Tùy chọn tin nhắn${own ? " của bạn" : ""}` : undefined} accessibilityHint={menuHint}
    accessibilityActions={onMenu ? [{ name: "longpress", label: "Mở tùy chọn tin nhắn" }, ...(onReply ? [{ name: "reply", label: "Trả lời" }] : [])] : undefined}
    onAccessibilityAction={event => { if (event.nativeEvent.actionName === "reply") onReply?.(); else onMenu?.(); }} style={{ flexShrink: 1 }}>
    <View ref={bubbleRef} collapsable={false} style={bigEmoji || bare ? { gap: 4, opacity: highlighted ? 0 : 1 } : { paddingVertical: 8, paddingHorizontal: 12, gap: 4, borderRadius: radius, ...corners,
      backgroundColor: message.revoked ? "transparent" : own ? c.primaryDark : c.surfaceMuted, opacity: highlighted ? 0 : 1,
      borderWidth: message.revoked ? 1 : 0, borderColor: c.border }}>
    {message.revoked ? <Text style={{ color: c.textMuted, fontStyle: "italic", fontSize: 14 }}>{recalledText(message, own)}</Text> : <>
      {bigEmoji ? <Text style={{ fontSize: 40, lineHeight: 48 }}>{caption}</Text>
        : caption != null && <Text selectable={!onMenu} style={{ color: own ? ownText : c.textPrimary, fontSize: 15.5, lineHeight: 21 }}>{caption}</Text>}
      {missingMedia && <MissingMedia type={message.message_type} />}
      {media.length > 1 && isMediaMessage(message) ? (!privateAccess || privateAccess()) && <MediaBatch uris={media} type={message.message_type} privateChat={!!privateAccess} onLongPress={openMenu} />
        : media.map((uri, i) => {
        if (privateAccess && !privateAccess()) return null;
        if (message.message_type === "VIDEO") return isVideoUrl(uri) ? <View key={i} style={{ alignSelf: own ? "flex-end" : "flex-start", borderRadius: 16, overflow: "hidden" }}>
          <PostVideo media={{ url: uri }} active={mediaActive} canAccess={privateAccess} label="Video đính kèm" frame={{ width: 240, maxHeight: 320 }} onLongPress={openMenu} />
        </View> : null;
        if (message.message_type === "GIF" || (message.message_type === "IMAGE" && privateAccess)) {
          return isVideoUrl(uri) ? <PrivateImage key={i} source={{ uri }} cachePolicy={privateAccess ? "none" : "memory"}
            autoplay={message.message_type === "GIF" && mediaActive} contentFit="cover"
            style={{ height: 180, width: 200, borderRadius: 16 }} accessibilityLabel={message.message_type === "GIF" ? "GIF đính kèm" : "Ảnh đính kèm"} /> : null;
        }
        return message.message_type === "IMAGE" ? <SinglePhoto key={i} uri={uri} onLongPress={openMenu} />
          : <MessageFile key={i} uri={uri} own={own} ownText={ownText} canOpen={privateAccess} onLongPress={openMenu} />;
      })}
    </>}
  </View></Pressable></Animated.View>
    {(showTime || status) && <Text accessibilityLabel={showTime && date ? date : undefined} style={{ color: c.textMuted, fontSize: 11, marginTop: 3, marginHorizontal: own ? 4 : 40 }}>
      {[showTime ? time : null, showTime && message.edited ? "Đã chỉnh sửa" : null, status].filter(Boolean).join(" · ")}
    </Text>}
    {!showTime && !status && message.edited && !message.revoked && <Text style={{ color: c.textMuted, fontSize: 11, marginTop: 2, marginHorizontal: own ? 4 : 40 }}>Đã chỉnh sửa</Text>}
  </View></View>;
}

/**
 * Messenger-style swipe to reply:
 * - Other people's messages swipe right (`dx > 0`); your own messages swipe left (`dx < 0`).
 * - Captures horizontal drags on the bubble before child Pressables/lists so it never conflicts with edge-back.
 */
function useSwipeToReply(onReply?: () => void, own = false) {
  const offset = useRef(new Animated.Value(0)).current; const fired = useRef(false); const callback = useRef(onReply); callback.current = onReply;
  const dir = useRef(own ? -1 : 1); dir.current = own ? -1 : 1;
  const shouldClaim = (evt: { nativeEvent: { pageX: number } }, g: { dx: number; dy: number }) => {
    if (!callback.current) return false;
    const startX = evt.nativeEvent.pageX - g.dx;
    if (dir.current === 1 && startX <= 24) return false;
    const along = g.dx * dir.current;
    return along > 8 && Math.abs(g.dy) < 16 && along > Math.abs(g.dy) * 1.2;
  };
  const responder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (evt, g) => shouldClaim(evt, g),
    onMoveShouldSetPanResponder: (evt, g) => shouldClaim(evt, g),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => {
      const along = Math.max(0, Math.min(80, g.dx * dir.current));
      offset.setValue(along * dir.current);
      if (along > 52 && !fired.current) { fired.current = true; haptics.select(); }
    },
    onPanResponderRelease: () => { if (fired.current) callback.current?.(); fired.current = false; Animated.spring(offset, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start(); },
    onPanResponderTerminate: () => { fired.current = false; Animated.spring(offset, { toValue: 0, useNativeDriver: true }).start(); },
  })).current;
  return { offset, handlers: onReply ? responder.panHandlers : {} };
}
/** One photo: its own shape in a rounded frame; a tap opens it full screen. */
function SinglePhoto({ uri, onLongPress }: { uri: string; onLongPress?: () => void }) {
  const [open, setOpen] = useState(false);
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel="Ảnh đính kèm. Chạm để xem" onPress={() => setOpen(true)} onLongPress={onLongPress} delayLongPress={300} style={{ width: 220, maxWidth: "100%", borderRadius: 16, overflow: "hidden" }}>
    <SocialImage uri={uri} />
    {open && <PhotoViewer uris={[uri]} start={0} onClose={() => setOpen(false)} />}
  </Pressable>;
}
/** Several photos or videos sent together stay in one block, as Messenger groups them: 2 or 4 in two columns, otherwise three. */
function MediaBatch({ uris, type, privateChat, onLongPress }: { uris: string[]; type?: string | null; privateChat: boolean; onLongPress?: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const cols = uris.length === 2 || uris.length === 4 ? 2 : 3, width = 240, gap = 2, size = Math.floor((width - gap * (cols - 1)) / cols);
  const video = type === "VIDEO";
  return <View accessibilityLabel={`${uris.length} ${video ? "video" : "ảnh"} gửi cùng lúc`} style={{ width: size * cols + gap * (cols - 1), flexDirection: "row", flexWrap: "wrap", gap, borderRadius: 16, overflow: "hidden" }}>
    {uris.map((uri, i) => <BatchTile key={`${uri}:${i}`} uri={uri} video={video} gif={type === "GIF"} size={size} privateChat={privateChat} index={i} total={uris.length} onPress={() => setOpen(i)} onLongPress={onLongPress} />)}
    {open != null && (video ? <VideoViewer uri={uris[open]!} onClose={() => setOpen(null)} />
      : <PhotoViewer uris={uris} start={open} keep={!privateChat} onClose={() => setOpen(null)} />)}
  </View>;
}
function BatchTile({ uri, video, gif, size, privateChat, index, total, onPress, onLongPress }: { uri: string; video: boolean; gif: boolean; size: number; privateChat: boolean; index: number; total: number; onPress: () => void; onLongPress?: () => void }) {
  const { colors: c } = useAppTheme(); const online = useNetworkStore(s => s.online !== false); const saver = useDataSaver();
  const thumb = useVideoThumbnail(video ? uri : null, video && !privateChat && online && !saver);
  const source = video ? thumb : uri;
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${video ? "Video" : gif ? "GIF" : "Ảnh"} ${index + 1} trên ${total}. Chạm để ${video ? "phát" : "xem"}`} onPress={onPress} onLongPress={onLongPress} delayLongPress={300}
    style={({ pressed }) => ({ width: size, height: size, backgroundColor: video ? "#16201C" : c.surfaceMuted, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
    {source && <PrivateImage source={{ uri: source }} contentFit="cover" autoplay={false} cachePolicy={privateChat ? "none" : "memory-disk"} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />}
    {video && <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)" }}><Icon name="play" size={14} color="#fff" /></View>}
  </Pressable>;
}
/** A photo, video or GIF whose file link did not come back: say so instead of printing a stand-in word. */
function MissingMedia({ type }: { type?: string | null }) {
  const { colors: c } = useAppTheme();
  const label = type === "VIDEO" ? "Video" : type === "GIF" ? "GIF" : "Ảnh";
  return <View accessible accessibilityLabel={`${label} không hiển thị được`} style={{ width: 200, height: 140, borderRadius: 16, backgroundColor: c.surfaceMuted, alignItems: "center", justifyContent: "center", gap: 6 }}>
    <Icon name={type === "VIDEO" ? "play" : "image"} size={24} color={c.textMuted} />
    <Text style={{ color: c.textMuted, fontSize: 12.5, fontWeight: "600" }}>{label} không hiển thị được</Text>
  </View>;
}
export type MenuAnchor = { x: number; y: number; width: number; height: number };
function MessageFile({ uri, canOpen, own = false, ownText, onLongPress }: { uri: string; canOpen?: () => boolean; own?: boolean; ownText?: string; onLongPress?: () => void }) {
  const { colors: c } = useAppTheme();
  const [error, setError] = useState<string | null>(null);
  let name = "Tệp đính kèm"; let valid = false;
  try { const url = new URL(uri); valid = url.protocol === "https:" && !url.username && !url.password; name = decodeURIComponent(url.pathname.split("/").pop() || name); } catch { /* invalid media is never opened */ }
  return <View style={{ gap: 4 }}><Pressable accessibilityRole="button" accessibilityLabel={`Mở tệp ${name}`} disabled={!valid} onLongPress={onLongPress} delayLongPress={300} onPress={() => {
    if (!valid || (canOpen && !canOpen())) return;
    setError(null); void Linking.openURL(uri).catch(() => setError("Không mở được tệp. Vui lòng thử lại."));
  }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.7 : valid ? 1 : 0.5 })}>
    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: own ? "rgba(255,255,255,0.18)" : c.surface }}><Icon name="download" size={17} color={own ? ownText : c.primaryDark} /></View>
    <Text numberOfLines={2} style={{ flexShrink: 1, color: own ? ownText : c.textPrimary, fontSize: 14, fontWeight: "600" }}>{name}</Text>
  </Pressable><Feedback tone="error" message={error} /></View>;
}
