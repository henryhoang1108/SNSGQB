import type { InfiniteData } from "@tanstack/react-query";
import type { PageCursor } from "@/api/pagination";
import type { z } from "zod";
import { conversationsSchema, messagesSchema } from "./model";

export type MessagePages = InfiniteData<z.infer<typeof messagesSchema>, number | undefined>;
export type ConversationPages = InfiniteData<z.infer<typeof conversationsSchema>, PageCursor | undefined>;
export const directPeerKey = (owner: string, id: number) => ["chat", owner, "direct-peer", id] as const;
export function applyConversationDeletion(data: ConversationPages | undefined, conversationId: number, messageId: number, scope: "ME" | "EVERYONE") {
  if (!data) return data;
  return { ...data, pages: data.pages.map(page => ({ ...page, items: page.items?.map(item => item.conversation_id === conversationId && item.last_message?.message_id === messageId
    ? { ...item, last_message: scope === "ME" ? null : { ...item.last_message, content: null, revoked: true } } : item) })) };
}
export function applyMessageDeletion(data: MessagePages | undefined, messageId: number, scope: "ME" | "EVERYONE") {
  if (!data) return data;
  return { ...data, pages: data.pages.map(page => ({ ...page, messages: page.messages?.filter(message => scope !== "ME" || message.message_id !== messageId).map(message => {
    if (message.message_id === messageId) return { ...message, revoked: true, content: null, media_urls: [], reply_to_message: null };
    if (message.reply_to_message?.message_id === messageId) return { ...message, reply_to_message: { ...message.reply_to_message, unavailable: true, content_preview: null } };
    return message;
  }) })) };
}

export function keepMessageRevocations(previous: unknown, incoming: MessagePages): MessagePages {
  const old = previous as MessagePages | undefined;
  const revoked = new Set<number>();
  for (const page of [...(old?.pages ?? []), ...incoming.pages]) {
    for (const message of page.messages ?? []) {
      if (message.revoked && message.message_id != null) revoked.add(message.message_id);
    }
  }
  if (!revoked.size) return incoming;
  return { ...incoming, pages: incoming.pages.map(page => ({
    ...page,
    messages: page.messages?.map(message => {
      if (message.message_id != null && revoked.has(message.message_id)) {
        return { ...message, revoked: true, content: null, media_urls: [], reply_to_message: null };
      }
      const quote = message.reply_to_message;
      if (quote?.message_id != null && revoked.has(quote.message_id)) {
        return { ...message, reply_to_message: { ...quote, unavailable: true, content_preview: null } };
      }
      return message;
    }),
  })) };
}
