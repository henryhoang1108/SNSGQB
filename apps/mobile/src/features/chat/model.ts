import { z } from "zod";
const str = z.string().nullish(); const num = z.number().int().safe().nullish(); const id = z.number().int().positive().safe();
export const conversationType = z.enum(["DIRECT", "GROUP"]);
export const memberRole = z.enum(["CHIEF", "VILLAGE_ELDER", "VILLAGER"]);
export const memberRoleLabels: Record<z.infer<typeof memberRole>, string> = {
  CHIEF: "Tù trưởng", VILLAGE_ELDER: "Già làng", VILLAGER: "Dân làng",
};
export const memberSchema = z.object({ user_id: num, full_name: str, avatar_url: str, frame_url: str, role: memberRole.nullish(), created_at: str });
// Keep legacy FILE in history, but use the current enum for outbound STOMP.
export const sendMessageType = z.enum(["TEXT", "IMAGE", "VIDEO", "GIF"]);
export type SendMessageType = z.infer<typeof sendMessageType>;
const messageType = z.enum(["TEXT", "IMAGE", "FILE", "VIDEO", "GIF", "SYSTEM"]);
const lastMessage = z.object({ message_id: num, content: str, message_type: messageType.nullish(), created_at: str });
export const conversationSchema = z.object({ conversation_id: num, type: conversationType.nullish(), display_name: str, display_avatar_url: str, member_count: num,
  last_message: lastMessage.extend({ revoked: z.boolean().nullish() }).nullish(), unread_count: num, hidden_at: str, updated_at: str, muted: z.boolean().nullish() });
export type Conversation = z.infer<typeof conversationSchema>;
const pagination = z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish();
export const groupCandidateSchema = z.object({
  user_id: id, full_name: str, avatar_url: str, friend: z.boolean().nullish(), following: z.boolean().nullish(), follower: z.boolean().nullish(),
});
export const groupCandidatesSchema = z.union([
  z.object({ items: z.array(groupCandidateSchema), pagination }),
  z.array(groupCandidateSchema).transform(items => ({ items, pagination: undefined })),
]);
export const groupInvitationSchema = z.object({
  invitation_id: id, group_name: str, group_avatar_url: str, inviter_name: str, expires_at: z.string(),
});
export const groupInvitationsSchema = z.union([
  z.object({ items: z.array(groupInvitationSchema), pagination }),
  z.array(groupInvitationSchema).transform(items => ({ items, pagination: undefined })),
]);
export const acceptedGroupInvitationSchema = z.union([id.transform(conversation_id => ({ conversation_id })), z.object({ conversation_id: id })]);
export const chatPresenceSchema = z.array(z.object({ conversation_id: id, active: z.boolean(), observed_at: num }));
export type GroupCandidate = z.infer<typeof groupCandidateSchema>;
export const conversationsSchema = z.object({ items: z.array(conversationSchema).nullish(), pagination, next_cursor: z.string().min(1).nullish(), total_conversations: num });
export const conversationDetailSchema = z.object({ conversation_id: num, type: conversationType.nullish(), name: str, avatar_url: str, members: z.array(memberSchema).nullish(), created_at: str, invited_member_count: num });
export const messageSchema = z.object({ message_id: num, sender_id: num, sender_name: str, avatar_url: str, frame_url: str, content: str,
  message_type: messageType.nullish(), media_urls: z.array(z.string()).nullish(), created_at: str, edited: z.boolean().nullish(), revoked: z.boolean().nullish(),
  reply_to_message: z.object({ message_id: num, sender_id: num, sender_name: str, content_preview: str, unavailable: z.boolean().nullish() }).nullish() });
export const messagesSchema = z.object({ conversation_id: num, conversation_type: conversationType.nullish(), group_name: str, group_avatar_url: str,
  hidden_at: str, last_read_message_id: num, messages: z.array(messageSchema).nullish(), pagination });
export const directSchema = z.object({ target_user_id: id });
export const groupSchema = z.object({ name: z.string().max(100), member_ids: z.array(id).min(2).max(99), avatar_url: z.string().url().startsWith("https://").optional() })
  .refine(value => new Set(value.member_ids).size === value.member_ids.length, "Không chọn thành viên trùng");
export const addMembersSchema = z.object({ user_ids: z.array(id).min(1).max(200) });
export const groupUpdateSchema = z.object({ name: z.string().max(100).optional(), avatar_url: z.string().url().startsWith("https://").optional() });
export const leaveGroupSchema = z.object({ new_chief_id: id.optional() });
export const addMembersResponse = z.object({ invited_member_count: z.number().int().nonnegative().nullish(), added_members: z.array(memberSchema).nullish(), failed_members: z.array(z.object({ user_id: num, full_name: str, avatar_url: str, frame_url: str, reason: str })).nullish() });
export const leaveResponse = z.object({ conversation_id: num, new_chief: memberSchema.nullish() });
export const deleteMessageSchema = z.object({ scope: z.enum(["ME", "EVERYONE"]) });
export const deleteMessageResponse = z.object({ message_id: num, scope: z.enum(["ME", "EVERYONE"]).nullish(), note: str });
const pin = z.string().regex(/^\d{6}$/, "PIN gồm đúng 6 chữ số");
export const pinSchema = z.object({ pin, old_pin: pin.optional() });
export type Message = z.infer<typeof messageSchema>;
export type Member = z.infer<typeof memberSchema>;
export function messagesStackTogether(newer?: Message, older?: Message) {
  if (newer?.sender_id == null || newer.sender_id !== older?.sender_id
    || newer.message_type === "SYSTEM" || older.message_type === "SYSTEM"
    || newer.revoked || older.revoked) return false;
  const elapsed = Date.parse(newer.created_at ?? "") - Date.parse(older.created_at ?? "");
  return elapsed >= 0 && elapsed <= 5 * 60_000;
}

export function mergeMessages(pages: z.infer<typeof messagesSchema>[]) {
  const map = new Map<number, Message>();
  for (const page of pages) for (const message of page.messages ?? []) if (message.message_id != null && message.message_id > 0) {
    const previous = map.get(message.message_id);
    if (!previous || message.revoked && !previous.revoked) map.set(message.message_id, message);
  }
  const revoked = new Set([...map.values()].filter(message => message.revoked).map(message => message.message_id));
  return [...map.values()].map(message => message.revoked ? { ...message, content: null, media_urls: [], reply_to_message: null }
    : message.reply_to_message?.unavailable || revoked.has(message.reply_to_message?.message_id)
      ? { ...message, reply_to_message: { ...message.reply_to_message, unavailable: true, content_preview: null } } : message)
    .sort((a, b) => b.message_id! - a.message_id!);
}
export function canManageGroup(role?: Member["role"]) { return role === "CHIEF" || role === "VILLAGE_ELDER"; }
export function canRemoveMember(actor: Member, target: Member) {
  if (actor.user_id == null || target.user_id == null || actor.user_id === target.user_id) return false;
  return actor.role === "CHIEF" && (target.role === "VILLAGE_ELDER" || target.role === "VILLAGER") || actor.role === "VILLAGE_ELDER" && target.role === "VILLAGER";
}

const MEDIA_TYPES = new Set(["IMAGE", "VIDEO", "GIF"]);
const PLACEHOLDER = /^\[?\s*(ảnh|hình ảnh|hình|image|photo|video|gif|tệp đính kèm|đã gửi (một|1) (ảnh|video|gif))\s*\]?$/iu;
/** Photo, video and GIF messages may come back with a stand-in caption such as "Ảnh"; it is not text the sender typed. */
export function messageCaption(message: { content?: string | null; message_type?: string | null }) {
  const text = message.content?.trim();
  if (!text) return null;
  return message.message_type && MEDIA_TYPES.has(message.message_type) && PLACEHOLDER.test(text) ? null : message.content!;
}
export const isMediaMessage = (message: { message_type?: string | null }) => !!message.message_type && MEDIA_TYPES.has(message.message_type);
/** Same file even if the server hands back a re-signed link: compare origin and path, not the query string. */
export function sameMediaUrl(a: string, b: string) {
  try { const x = new URL(a), y = new URL(b); return x.origin === y.origin && x.pathname === y.pathname; } catch { return a === b; }
}
/** One wording for every recalled message, whether it held text, a photo, a video or a GIF. */
export const recalledText = (message: { sender_name?: string | null }, own: boolean) => own ? "Bạn đã thu hồi một tin nhắn" : `${message.sender_name ?? "Thành viên"} đã thu hồi một tin nhắn`;
