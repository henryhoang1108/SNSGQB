import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Modal, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import type { MenuAnchor } from "./components";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { isVideoUrl } from "@/features/social/PostVideo";
import { useVideoThumbnail } from "@/features/social/video-thumbnail";
import { Icon, type IconName } from "@/components/design";
import { showToast } from "@/components/Toast";
import { useAppTheme } from "@/theme/useAppTheme";
import { isMediaMessage, messageCaption, recalledText, type Message } from "./model";

export type MessageAction = "reply" | "copy" | "hide" | "recall";
export function messageActions(message: Message, viewerId?: number): MessageAction[] {
  if (message.message_type === "SYSTEM") return [];
  const actions: MessageAction[] = [];
  if (!message.revoked) { actions.push("reply"); if (messageCaption(message)?.trim()) actions.push("copy"); }
  actions.push("hide");
  if (!message.revoked && viewerId != null && message.sender_id === viewerId) actions.push("recall");
  return actions;
}
const preview = (m: Message) => messageCaption(m)?.trim() || (m.message_type === "IMAGE" ? "Ảnh" : m.message_type === "VIDEO" ? "Video" : m.message_type === "GIF" ? "GIF" : "Tệp đính kèm");

/**
 * Messenger-style long press: the screen dims, the pressed message is lifted above it, and a row of actions sits at the bottom.
 * "Gỡ" asks who to remove it for (everyone, or only you) — that choice is the confirmation; the room still offers undo.
 */
export function MessageMenu({ message, viewerId, replyDisabled, busy = false, anchor, onAction, onClose }: {
  message: Message; viewerId?: number; replyDisabled: boolean; busy?: boolean; anchor?: MenuAnchor; onAction: (action: MessageAction) => void; onClose: () => void;
}) {
  const pending = useRef<MessageAction | null>(null); const [closing, setClosing] = useState(false); const [removing, setRemoving] = useState(false);
  const actions = messageActions(message, viewerId);
  const pick = (action: MessageAction) => { if (busy || closing || pending.current || (action === "reply" && replyDisabled)) return; pending.current = action; setClosing(true); };
  return <PressOverlay closing={closing} busy={busy} onClose={() => {
    const action = pending.current; pending.current = null; onClose(); if (action) onAction(action);
  }} message={message} anchor={anchor} own={viewerId != null && message.sender_id === viewerId}>
    {removing ? <RemoveChoices canRecall={actions.includes("recall")} onPick={pick} />
      : <ActionRow>
        {actions.includes("reply") && <ActionButton icon="reply" label="Trả lời" disabled={busy || replyDisabled} onPress={() => pick("reply")} />}
        {actions.includes("copy") && <ActionButton icon="exam" label="Sao chép" disabled={busy} onPress={() => {
          void Clipboard.setStringAsync(message.content ?? "").then(() => showToast("Đã sao chép tin nhắn.", "success"), () => showToast("Chưa sao chép được. Vui lòng thử lại.", "error"));
          pick("copy");
        }} />}
        {actions.includes("hide") && <ActionButton icon="trash" label="Gỡ" disabled={busy} onPress={() => setRemoving(true)} />}
      </ActionRow>}
  </PressOverlay>;
}

function PressOverlay({ message, own, anchor, closing, busy, onClose, children }: { message: Message; own: boolean; anchor?: MenuAnchor; closing: boolean; busy: boolean; onClose: () => void; children: React.ReactNode }) {
  const { colors: c, isDark } = useAppTheme(); const progress = useRef(new Animated.Value(0)).current; const done = useRef(false);
  const { height: screen, width } = useWindowDimensions();
  const [dismiss, setDismiss] = useState(false); const [panel, setPanel] = useState(96); const [copy, setCopy] = useState(anchor ? Math.min(anchor.height, 280) : 44);
  const finish = () => { if (done.current) return; done.current = true; onClose(); };
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => { if (reduced) progress.setValue(1); else Animated.spring(progress, { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 6 }).start(); }).catch(() => progress.setValue(1));
  }, [progress]);
  useEffect(() => { if (closing || dismiss) Animated.timing(progress, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => finish()); }, [closing, dismiss]);
  const close = () => { if (!busy && !closing) setDismiss(true); };
  const ownText = c.onPrimaryDark;
  // Messenger keeps the actions right next to the pressed message: the copy stays where the message was and the
  // panel sits just under it — or just above it when the message is near the bottom of the screen.
  const top = 56, bottom = screen - 32, gap = 8;
  let bubbleTop = Math.max(top, Math.min(anchor?.y ?? screen / 2 - copy / 2, bottom - copy));
  let panelTop = bubbleTop + copy + gap;
  if (panelTop + panel > bottom) {
    panelTop = bubbleTop - gap - panel;
    if (panelTop < top) { panelTop = top; bubbleTop = top + panel + gap; }
  }
  const side = own ? { right: 12 } : { left: Math.max(12, anchor?.x ?? 48) };
  const media = !message.revoked && isMediaMessage(message) ? (message.media_urls ?? []).find(isVideoUrl) : undefined;
  const caption = messageCaption(message);
  const bubble = media ? <View onLayout={event => setCopy(event.nativeEvent.layout.height)} style={{ maxWidth: width * 0.78, gap: 4, alignItems: own ? "flex-end" : "flex-start" }}>
    {caption && <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: own ? c.primaryDark : c.surfaceMuted }}>
      <Text numberOfLines={6} style={{ color: own ? ownText : c.textPrimary, fontSize: 15.5, lineHeight: 21 }}>{caption}</Text>
    </View>}
    <LiftedMedia uri={media} type={message.message_type} width={Math.min(anchor?.width ?? 220, width * 0.78)} height={caption ? undefined : anchor?.height} />
  </View> : message.revoked ? <View onLayout={event => setCopy(event.nativeEvent.layout.height)} style={{ maxWidth: width * 0.78, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
    <Text style={{ color: c.textMuted, fontStyle: "italic", fontSize: 14 }}>{recalledText(message, own)}</Text>
  </View> : <View onLayout={event => setCopy(event.nativeEvent.layout.height)} style={{ maxWidth: width * 0.78, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: own ? c.primaryDark : c.surfaceMuted }}>
    <Text numberOfLines={10} style={{ color: own ? ownText : c.textPrimary, fontSize: 15.5, lineHeight: 21 }}>{preview(message)}</Text>
  </View>;
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  return <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={close}>
    <Animated.View style={{ flex: 1, opacity: progress }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng tùy chọn tin nhắn" onPress={close} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: isDark ? "rgba(0,0,0,0.7)" : "rgba(0,0,0,0.4)" }} />
      <View pointerEvents="none" style={{ position: "absolute", top: bubbleTop, ...side }}>{bubble}</View>
      <Animated.View accessibilityViewIsModal onLayout={event => setPanel(event.nativeEvent.layout.height)}
        style={{ position: "absolute", top: panelTop, ...side, maxWidth: width - 24, borderRadius: 20,
          shadowColor: "#000", shadowOpacity: isDark ? 0.42 : 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10, transform: [{ scale }] }}>
        <GlassPanel>{children}</GlassPanel>
      </Animated.View>
    </Animated.View>
  </Modal>;
}

function liquidGlassAvailable() {
  if (Platform.OS !== "ios") return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/** Native iOS Liquid Glass when available; a softly translucent layered glass frame elsewhere. */
function GlassPanel({ children }: { children: ReactNode }) {
  const { isDark } = useAppTheme();
  const [nativeGlass] = useState(() => liquidGlassAvailable());
  const radius = 20;
  if (nativeGlass) {
    return <GlassView glassEffectStyle="regular" colorScheme={isDark ? "dark" : "light"} isInteractive
      style={{ borderRadius: radius, overflow: "hidden", borderWidth: 1, borderColor: isDark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.72)" }}>
      {children}
    </GlassView>;
  }
  return <View style={{
    borderRadius: radius, overflow: "hidden", borderWidth: 1,
    backgroundColor: isDark ? "rgba(32,38,44,0.84)" : "rgba(255,255,255,0.84)",
    borderColor: isDark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.9)",
    boxShadow: isDark
      ? "0 12px 30px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.16)"
      : "0 12px 30px rgba(23,57,44,0.18), inset 0 1px 0 rgba(255,255,255,0.82)",
    ...(!isDark ? { backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.5), rgba(255,255,255,0.1))" } : {}),
  }}>{children}</View>;
}
/** The lifted copy shows the photo itself, as Messenger does, never a word standing in for it. */
function LiftedMedia({ uri, type, width, height }: { uri: string; type?: string | null; width: number; height?: number }) {
  const { colors: c } = useAppTheme();
  const video = type === "VIDEO"; const thumb = useVideoThumbnail(video ? uri : null, video);
  const source = video ? thumb : uri; const size = { width, height: Math.min(height && height > 40 ? height : width, 320) };
  return <View style={{ ...size, borderRadius: 16, overflow: "hidden", backgroundColor: video ? "#000" : c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
    {source ? <Image source={{ uri: source }} cachePolicy="memory" autoplay={false} contentFit="cover" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
      : <Icon name={video ? "play" : "image"} size={26} color={video ? "#fff" : c.textMuted} />}
    {video && source && <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}><Icon name="play" size={20} color="#fff" /></View>}
  </View>;
}
function ActionRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", padding: 4 }}>{children}</View>;
}
function ActionButton({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled?: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ alignItems: "center", gap: 4, minWidth: 68, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 10, opacity: disabled ? 0.4 : 1, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name={icon} size={20} color={c.textPrimary} />
    <Text style={{ color: c.textPrimary, fontSize: 12 }}>{label}</Text>
  </Pressable>;
}
function RemoveChoices({ canRecall, onPick }: { canRecall: boolean; onPick: (action: MessageAction) => void }) {
  const { colors: c, isDark } = useAppTheme();
  const cardBorder = isDark ? "rgba(255,255,255,0.14)" : "rgba(23,57,44,0.1)";
  const cardBg = isDark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.62)";
  const cardPressed = isDark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.92)";
  const row = (action: MessageAction, title: string, body: string) => <Pressable key={action} accessibilityRole="button" accessibilityLabel={title} onPress={() => onPick(action)}
    style={({ pressed }) => ({
      paddingHorizontal: 14, paddingVertical: 11, gap: 3, borderRadius: 14, borderWidth: 1,
      borderColor: cardBorder, backgroundColor: pressed ? cardPressed : cardBg,
    })}>
    <Text style={{ color: action === "recall" ? c.danger : c.textPrimary, fontSize: 15.5, fontWeight: "600" }}>{title}</Text>
    <Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 18 }}>{body}</Text>
  </Pressable>;
  return <View style={{ width: 300, maxWidth: "100%", padding: 8, gap: 8 }}>
    {canRecall && row("recall", "Thu hồi tin nhắn", "Tin nhắn sẽ bị thu hồi với mọi người trong đoạn chat. Mọi người sẽ thấy là bạn đã thu hồi.")}
    {row("hide", "Gỡ ở phía bạn", "Tin nhắn chỉ bị gỡ khỏi phía bạn, những người khác vẫn thấy.")}
  </View>;
}
