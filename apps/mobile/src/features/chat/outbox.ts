import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { draftKey } from "@/offline/storage";
import { useChatConnection } from "./connection.store";
import { announceUnconfirmed, confirmMessageAttempt, sendChatMessage, storedMessageAttempt, UnconfirmedMessageError } from "./send";
import { chatError } from "./service";
import { invalidateChat } from "./queries";
import { queryClient } from "@/api/query-client";
import { prependSentMessage, type MessagePages } from "./message-cache";

/**
 * Text messages wait here and show in the room at once ("Đang gửi…", or "Đang chờ mạng" offline),
 * then go out one by one through the normal send path (realtime + history check) while the chat is connected.
 * Saved per account so they survive the app being closed; removed on logout with other drafts.
 */
export type QueuedMessage = { localId: string; userId: number; conversationId: number; content: string; replyId?: number; createdAt: string; error?: string };
export const useOutbox = create<{ items: QueuedMessage[] }>(() => ({ items: [] }));

const userId = () => useAuthStore.getState().user?.userId ?? null;
const save = (id: number) => {
  const items = useOutbox.getState().items.filter(item => item.userId === id);
  const key = draftKey("chat-outbox", id);
  void (items.length ? AsyncStorage.setItem(key, JSON.stringify(items)) : AsyncStorage.removeItem(key)).catch(() => {});
};
const update = (change: (items: QueuedMessage[]) => QueuedMessage[]) => {
  useOutbox.setState(state => ({ items: change(state.items) }));
  const id = userId(); if (id != null) save(id);
};

export function queueMessage(conversationId: number, content: string, replyId?: number) {
  const id = userId(); const text = content.trim(); if (id == null || !text) return;
  update(items => [...items, { localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, userId: id, conversationId, content: text,
    ...(replyId == null ? {} : { replyId }), createdAt: new Date().toISOString() }]);
}
export function removeQueued(localId: string) { update(items => items.filter(item => item.localId !== localId)); }
export function retryQueued(localId: string) { update(items => items.map(item => item.localId === localId ? { ...item, error: undefined } : item)); }

export async function restoreOutbox(id: number) {
  try {
    const raw = await AsyncStorage.getItem(draftKey("chat-outbox", id));
    const saved = raw ? (JSON.parse(raw) as QueuedMessage[]).filter(item => item?.userId === id && typeof item.content === "string") : [];
    if (userId() !== id) return;
    useOutbox.setState(state => ({ items: [...state.items.filter(item => item.userId === id), ...saved.filter(item => !state.items.some(i => i.localId === item.localId))] }));
  } catch { /* a broken entry only loses the queue, never blocks the app */ }
}

/** Messages of the signed-in account for one room, oldest first. */
export function useQueuedMessages(conversationId: number | null) {
  const id = useAuthStore(s => s.user?.userId);
  return useOutbox(s => s.items).filter(item => item.userId === id && item.conversationId === conversationId);
}

let sending = false;
export async function flushOutbox(owner: string) {
  if (sending) return; sending = true;
  try {
    for (;;) {
      const id = userId();
      const next = useOutbox.getState().items.find(item => item.userId === id && !item.error);
      if (!next || owner !== questionBankScope() || useNetworkStore.getState().online === false) return;
      const earlier = storedMessageAttempt(owner, next.conversationId);
      if (earlier && !(await confirmMessageAttempt(earlier).catch(() => null))) {
        // An earlier message is not confirmed yet: keep this one instead of losing it, and let the user decide.
        update(items => items.map(item => item.localId === next.localId ? { ...item, error: "Tin trước chưa xác nhận được. Hãy kiểm tra tin trước rồi thử lại." } : item));
        continue;
      }
      try {
        const confirmed = await sendChatMessage(owner, next.conversationId, { content: next.content, message_type: "TEXT", ...(next.replyId == null ? {} : { reply_to_message_id: next.replyId }) });
        queryClient.setQueryData<MessagePages>(["chat", owner, "messages", next.conversationId], data => prependSentMessage(data, confirmed));
        removeQueued(next.localId); void invalidateChat(owner, next.conversationId);
      } catch (error) {
        if (owner !== questionBankScope()) return;
        // Already handed to the server: the room shows "Kiểm tra lại" instead of sending twice.
        if (error instanceof UnconfirmedMessageError) { removeQueued(next.localId); announceUnconfirmed(error.attempt); void invalidateChat(owner, next.conversationId); continue; }
        update(items => items.map(item => item.localId === next.localId ? { ...item, error: chatError(error) } : item));
      }
    }
  } finally { sending = false; }
}

/** Mounted once at the app root: sends queued messages whenever the chat connection comes back. */
export function useOutboxSender() {
  const owner = useChatConnection(s => s.state === "connected" ? s.owner : null);
  const id = useAuthStore(s => s.user?.userId);
  const waiting = useOutbox(s => s.items.some(item => item.userId === id && !item.error));
  useEffect(() => { if (id != null) void restoreOutbox(id); }, [id]);
  useEffect(() => { if (owner && waiting && owner === questionBankScope()) void flushOutbox(owner); }, [owner, waiting]);
}
