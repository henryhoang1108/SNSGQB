import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useIsFocused } from "expo-router";
import { chatPollInterval, useChatConnection, useChatForeground } from "./connection.store";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextCursor } from "@/features/social/model";
import { getConversations, getHiddenConversations, getMembers, getMessages, writeChat, type ExtendedChatAction } from "./service";
import { applyConversationDeletion, applyMessageDeletion, type ConversationPages, type MessagePages } from "./message-cache";
export const chatKeys = { root: (owner: string | null) => ["chat", owner] as const,
  hidden: (owner: string | null) => ["chat", owner, "hidden"] as const,
  conversations: (owner: string | null) => ["chat", owner, "conversations"] as const,
  messages: (owner: string | null, id: number | null) => ["chat", owner, "messages", id] as const,
  members: (owner: string | null, id: number | null) => ["chat", owner, "members", id] as const };
export function useChatOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useConversations() {
  const owner = useChatOwner(); const active = useIsFocused(); const foreground = useChatForeground(); const online = useNetworkStore(s => s.online);
  const connected = useChatConnection(s => s.owner === owner && s.state === "connected");
  return useInfiniteQuery({ queryKey: chatKeys.conversations(owner), enabled: !!owner && active && foreground && online !== false && !DEMO_MODE, initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => getConversations(owner!, pageParam, signal), getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    staleTime: 10_000, retry: retryCatalog, networkMode: "always", refetchInterval: chatPollInterval(active, foreground, online, connected) });
}
export function useMessages(id: number | null, active = true) {
  const owner = useChatOwner(); const foreground = useChatForeground(); const online = useNetworkStore(s => s.online);
  const connected = useChatConnection(s => s.owner === owner && s.state === "connected");
  return useInfiniteQuery({ queryKey: chatKeys.messages(owner, id), enabled: !!owner && id != null && active && foreground && online !== false && !DEMO_MODE, initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam, signal }) => {
      const data = await getMessages(owner!, id!, pageParam, signal);
      // REST history auto-marks read on the backend. Re-read unread_count instead of subtracting locally.
      if (owner === questionBankScope()) void queryClient.invalidateQueries({ queryKey: chatKeys.conversations(owner) });
      return data;
    }, getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    staleTime: 0, retry: retryCatalog, networkMode: "always", refetchInterval: chatPollInterval(active, foreground, online, connected) });
}
export function useHiddenConversations(unlocked: boolean) {
  const owner = useChatOwner(); const foreground = useChatForeground();
  return useInfiniteQuery({ queryKey: chatKeys.hidden(owner), enabled: !!owner && unlocked && foreground && !DEMO_MODE, initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => getHiddenConversations(owner!, pageParam, signal), getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    staleTime: 0, gcTime: 0, retry: false, networkMode: "always" });
}
export function useMembers(id: number | null) {
  const owner = useChatOwner();
  return useQuery({ queryKey: chatKeys.members(owner, id), enabled: !!owner && id != null && !DEMO_MODE,
    queryFn: ({ signal }) => getMembers(owner!, id!, signal), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export async function invalidateChat(owner: string, id?: number, left = false) {
  if (owner !== questionBankScope()) return;
  if (left && id != null) { queryClient.removeQueries({ queryKey: chatKeys.messages(owner, id), exact: true }); queryClient.removeQueries({ queryKey: chatKeys.members(owner, id), exact: true }); }
  await Promise.all([queryClient.invalidateQueries({ queryKey: chatKeys.conversations(owner) }),
    queryClient.invalidateQueries({ queryKey: chatKeys.hidden(owner) }),
    ...(!left && id != null ? [queryClient.invalidateQueries({ queryKey: chatKeys.messages(owner, id), exact: true }), queryClient.invalidateQueries({ queryKey: chatKeys.members(owner, id), exact: true })] : [])]);
}
export function useChatMutation() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; action: ExtendedChatAction }) => writeChat(v.owner, v.action),
    onSuccess: (result, v) => {
      if (v.owner === questionBankScope() && v.action.kind === "deleteMessage" && result.kind === "deleteMessage") {
        const action = v.action;
        if (result.data?.message_id === action.messageId && result.data.scope === action.scope) {
          queryClient.setQueryData<MessagePages>(chatKeys.messages(v.owner, action.conversationId), data => applyMessageDeletion(data, action.messageId, action.scope));
          for (const queryKey of [chatKeys.conversations(v.owner), chatKeys.hidden(v.owner)]) queryClient.setQueryData<ConversationPages>(queryKey,
            data => applyConversationDeletion(data, action.conversationId, action.messageId, action.scope));
        }
      }
      return invalidateChat(v.owner, "conversationId" in v.action ? v.action.conversationId : undefined, v.action.kind === "leave");
    },
    onError: (_error, v) => invalidateChat(v.owner, "conversationId" in v.action ? v.action.conversationId : undefined) });
}
