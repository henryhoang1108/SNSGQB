import { canDisplayCachedRead } from "@/api/cache-access";
import type { ConversationPages } from "./message-cache";
import type { Conversation, GroupCandidate } from "./model";

export function visibleInbox(data: Pick<ConversationPages, "pages"> | undefined, error: unknown, knownHidden?: Readonly<Record<number, true>>) {
  if (!canDisplayCachedRead(error)) return [];
  const seen = new Set<number>();
  const rows = data?.pages.flatMap(page => page.items ?? []) ?? [];
  return rows.filter(row => {
    if (row.hidden_at != null) return false;
    const id = row.conversation_id;
    if (id == null) return true;
    if (knownHidden?.[id] || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function unreadLabel(count: number) {
  return count > 99 ? "99+" : String(count);
}

export function countUnreadMessages(rows: Conversation[]) {
  return rows.reduce((sum, row) => sum + (row.conversation_id != null ? Math.max(0, row.unread_count ?? 0) : 0), 0);
}

export function conversationTime(row: Conversation) {
  return row.last_message?.created_at || row.updated_at;
}

export function latestFirst(a: Conversation, b: Conversation) {
  const time = (row: Conversation) => Date.parse(conversationTime(row) ?? "") || 0;
  return time(b) - time(a);
}

export function conversationPreview(message: Conversation["last_message"]) {
  if (message?.revoked) return "Tin nhắn đã được thu hồi";
  if (message?.content?.trim()) return message.content;
  switch (message?.message_type) {
    case "IMAGE": return "Ảnh";
    case "VIDEO": return "Video";
    case "GIF": return "GIF";
    case "FILE": return "Tệp đính kèm";
    default: return null;
  }
}

export function rankGroupCandidates(
  candidates: GroupCandidate[],
  rows: Conversation[],
  knownPeer: (conversationId: number) => number | undefined,
) {
  const order = new Map<number, number>();
  const candidatesByProfile = new Map<string, number | null>();
  for (const candidate of candidates) {
    if (!candidate.full_name || !candidate.avatar_url) continue;
    const profile = JSON.stringify([candidate.full_name, candidate.avatar_url]);
    candidatesByProfile.set(profile, candidatesByProfile.has(profile) ? null : candidate.user_id);
  }
  for (const row of [...rows].sort(latestFirst)) {
    if (row.type !== "DIRECT" || row.conversation_id == null || !row.last_message) continue;
    // The inbox DTO has no peer ID. Reuse a verified ID or an unambiguous name and avatar match.
    const peer = knownPeer(row.conversation_id)
      ?? candidatesByProfile.get(JSON.stringify([row.display_name, row.display_avatar_url]));
    if (peer != null && !order.has(peer)) order.set(peer, order.size);
  }
  return [...candidates].sort((a, b) => (order.get(a.user_id) ?? order.size) - (order.get(b.user_id) ?? order.size));
}
