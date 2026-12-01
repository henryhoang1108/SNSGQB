import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/design";
import { SocialSheet } from "@/features/social/SocialSheet";
import { useAppTheme } from "@/theme/useAppTheme";
import type { Message } from "./model";

export type MessageAction = "reply" | "select-text" | "hide" | "recall";
export function messageActions(message: Message, viewerId?: number): MessageAction[] {
  if (message.message_type === "SYSTEM") return [];
  const actions: MessageAction[] = [];
  if (!message.revoked) { actions.push("reply"); if (message.content?.trim()) actions.push("select-text"); }
  actions.push("hide");
  if (!message.revoked && viewerId != null && message.sender_id === viewerId) actions.push("recall");
  return actions;
}
const labels: Record<MessageAction, string> = { reply: "Trả lời", "select-text": "Chọn văn bản", hide: "Ẩn tin nhắn", recall: "Thu hồi tin nhắn" };
const icons: Record<MessageAction, IconName> = { reply: "reply", "select-text": "exam", hide: "eye", recall: "trash" };

export function MessageMenu({ message, viewerId, replyDisabled, busy = false, onAction, onClose }: {
  message: Message; viewerId?: number; replyDisabled: boolean; busy?: boolean; onAction: (action: MessageAction) => void; onClose: () => void;
}) {
  const { colors: c } = useAppTheme(); const pending = useRef<MessageAction | null>(null); const [closing, setClosing] = useState(false);
  return <SocialSheet title="Tin nhắn" compact busy={busy} closeRequested={closing} onClose={() => {
    const action = pending.current; pending.current = null; onClose(); if (action) onAction(action);
  }}>
    {messageActions(message, viewerId).map(action => {
      const disabled = busy || closing || (action === "reply" && replyDisabled);
      return <Pressable key={action} accessibilityRole="button" accessibilityLabel={labels[action]} accessibilityState={{ disabled }} disabled={disabled}
        onPress={() => { if (disabled || pending.current) return; pending.current = action; setClosing(true); }}
        style={({ pressed }) => ({ minHeight: 52, padding: 12, borderRadius: 10, flexDirection: "row", alignItems: "center", gap: 12, opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
        <Icon name={icons[action]} size={20} color={action === "recall" ? c.danger : c.textMuted} />
        <Text style={{ color: action === "recall" ? c.danger : c.textPrimary, fontSize: 15 }}>{labels[action]}</Text>
      </Pressable>;
    })}
    <View style={{ height: 4 }} />
  </SocialSheet>;
}
