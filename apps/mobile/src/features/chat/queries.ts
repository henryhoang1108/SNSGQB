import { showToast } from "@/components/Toast";
import { useEffect, useMemo, useRef } from "react";
import { haptics } from "@/utils/haptics";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { nextPageCursor, type PageCursor } from "@/api/pagination";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useIsFocused } from "expo-router";
import { chatPollInterval, useChatConnection, useChatForeground } from "./connection.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextCursor } from "@/features/social/model";
import { getConversations, getVaultConversations, verifyVisibleConversation, getChatPresence, getGroupCandidates, getGroupInvitations, getMembers, getMessages, writeChat, type ExtendedChatAction } from "./service";
import { assertHiddenVaultGrant, useHiddenVault } from "./hidden-vault";
import { applyConversationDeletion, applyMessageDeletion, keepMessageRevocations, type ConversationPages, type MessagePages } from "./message-cache";
import { countUnreadMessages, unreadLabel, visibleInbox } from "./inbox";
export const chatKeys = { root: (owner: string | null) => ["chat", owner] as const,
  hidden: (owner: string | null) => ["chat", owner, "hidden"] as const,
  conversations: (owner: string | null) => ["chat", owner, "conversations"] as const,
  roomAccess: (owner: string | null, id: number | null) => ["chat", owner, "room-access", id] as const,
  vaultRoom: (owner: string | null, id: number | null, epoch: number) => ["chat", owner, "vault-room", id, epoch] as const,
  messages: (owner: string | null, id: number | null) => ["chat", owner, "messages", id] as const,
  candidates: (owner: string | null, id?: number, search?: string) => ["chat", owner, "group-candidates", id ?? null, search ?? ""] as const,
  invitations: (owner: string | null) => ["chat", owner, "group-invitations"] as const,
  members: (owner: string | null, id: number | null) => ["chat", owner, "members", id] as const };
function isConversationDenied(error: unknown): error is ApiError {
  return error instanceof ApiError && (error.status === 403 || error.status === 404) && error.code !== "HIDDEN_CHAT_LOCKED";
}

const roomQueries = ["messages", "vault-room", "members", "room-access", "group-candidates"];

function removeConversationPreviews(owner: string, id: number) {
  for (const prefix of [chatKeys.conversations(owner), chatKeys.hidden(owner)]) {
    queryClient.setQueriesData<ConversationPages>({ queryKey: prefix }, current => current && ({
      ...current, pages: current.pages.map(page => ({
        ...page, items: page.items?.filter(item => item.conversation_id !== id),
      })),
    }));
  }
}

export function scrubDeniedConversation(owner: string, id: number, failedKey: readonly unknown[], error: unknown, signal: AbortSignal) {
  if (signal.aborted || owner !== questionBankScope() || !isConversationDenied(error)) return;

  const cache = queryClient.getQueryCache();
  for (const name of roomQueries) {
    for (const query of cache.findAll({ queryKey: ["chat", owner, name, id] })) {
      if (query.queryKey !== failedKey) void query.cancel({ silent: true, revert: false });
      query.setState({ data: undefined, dataUpdatedAt: 0, error, status: "error", ...(query.queryKey === failedKey ? {} : { fetchStatus: "idle" }) });
    }
  }
  queryClient.removeQueries({ queryKey: ["chat-pending-message", owner, id], exact: true });
  removeConversationPreviews(owner, id);
}

function protectConversationPreviews(owner: string | null, previous: unknown, data: ConversationPages) {
  const revokedPreviews = new Map<number, number>();
  for (const page of (previous as ConversationPages | undefined)?.pages ?? []) {
    for (const item of page.items ?? []) {
      if (item.conversation_id != null && item.last_message?.revoked && item.last_message.message_id != null) {
        revokedPreviews.set(item.conversation_id, item.last_message.message_id);
      }
    }
  }
  return { ...data, pages: data.pages.map(page => ({ ...page, items: page.items?.flatMap(item => {
    if (item.conversation_id == null) return [item];
    const id = item.conversation_id;
    const cache = queryClient.getQueryCache();
    const history = [chatKeys.messages(owner, id), ["chat", owner, "vault-room", id]].flatMap(queryKey => cache.findAll({ queryKey }));
    if ([...history, ...cache.findAll({ queryKey: chatKeys.members(owner, id) })].some(query => isConversationDenied(query.state.error))) return [];
    const last = item.last_message;
    if (last?.message_id != null && (last.revoked || revokedPreviews.get(id) === last.message_id || history.some(query =>
      (query.state.data as MessagePages | undefined)?.pages.some(page =>
        page.messages?.some(message => message.message_id === last.message_id && message.revoked))))) {
      return [{ ...item, last_message: { ...last, content: null, revoked: true } }];
    }
    return [item];
  }) })) };
}

export function useChatOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useConversations(enabled = true) {
  const owner = useChatOwner(); const active = useIsFocused(); const foreground = useChatForeground(); const online = useNetworkStore(s => s.online);
  const connected = useChatConnection(s => s.owner === owner && s.state === "connected");
  return useInfiniteQuery({ queryKey: chatKeys.conversations(owner), enabled: enabled && !!owner && active && foreground && online !== false, initialPageParam: undefined as PageCursor | undefined,
    structuralSharing: (old, next) => protectConversationPreviews(owner, old, next as ConversationPages),
    queryFn: ({ pageParam, signal }) => getConversations(owner!, pageParam, signal, 50), getNextPageParam: (last, _pages, previous, cursors) => nextPageCursor(last, previous, cursors),
    staleTime: 10_000, retry: retryCatalog, networkMode: "always", refetchInterval: chatPollInterval(enabled && active, foreground, online, connected) });
}

export function useUnreadTabBadge(enabled: boolean) {
  const owner = useChatOwner();
  const focused = useIsFocused();
  const foreground = useChatForeground();
  const online = useNetworkStore(s => s.online);
  const knownHidden = useHiddenVault(s => s.owner === owner ? s.knownHidden : undefined);
  const { data, error, hasNextPage, isFetching, fetchNextPage } = useConversations(enabled);
  const count = useMemo(() => countUnreadMessages(visibleInbox(data, error, knownHidden)), [data, error, knownHidden]);
  const prevUnread = useRef<{ owner: string | null; count: number | null }>({ owner: null, count: null });
  useEffect(() => {
    if (!enabled || !owner) { prevUnread.current = { owner: null, count: null }; return; }
    if (prevUnread.current.owner !== owner) {
      if (data) prevUnread.current = { owner, count };
      return;
    }
    if (prevUnread.current.count != null && count > prevUnread.current.count && foreground) haptics.pop();
    if (data) prevUnread.current.count = count;
  }, [enabled, owner, count, data, foreground]);
  const loadMore = enabled && !!owner && focused && foreground && online !== false
    && !error && hasNextPage && !isFetching && count <= 99;
  useEffect(() => {
    // The backend returns unread counts per conversation. Pages share the inbox cache.
    if (loadMore) void fetchNextPage({ cancelRefetch: false });
  }, [loadMore, data?.pages.length, fetchNextPage]);
  return enabled && count > 0 && (!hasNextPage || count > 99) ? unreadLabel(count) : undefined;
}
export function useChatPresence(ids: number[]) {
  const owner = useChatOwner(); const focused = useIsFocused(); const foreground = useChatForeground();
  const online = useNetworkStore(s => s.online);
  const enabled = !!owner && focused && foreground && online !== false && ids.length > 0;
  const query = useQuery({
    queryKey: ["chat", owner, "presence", ids], enabled,
    queryFn: ({ signal }) => getChatPresence(owner!, ids, signal),
    refetchInterval: enabled ? 30_000 : false, gcTime: 0, retry: retryCatalog,
  });
  return enabled && !query.error ? query.data : undefined;
}
export function useVisibleConversation(id: number | null, active: boolean) {
  const owner = useChatOwner();
  return useQuery({
    queryKey: chatKeys.roomAccess(owner, id), enabled: !!owner && id != null && active,
    queryFn: ({ signal, queryKey }) => verifyVisibleConversation(owner!, id!, signal).catch(error => {
      scrubDeniedConversation(owner!, id!, queryKey, error, signal);
      throw error;
    }),
    retry: retryCatalog, staleTime: 0, gcTime: 0, networkMode: "always",
  });
}
export function useMessages(id: number | null, active = true, vaultEpoch?: number) {
  const owner = useChatOwner(); const foreground = useChatForeground(); const online = useNetworkStore(s => s.online);
  const connected = useChatConnection(s => s.owner === owner && s.state === "connected");
  return useInfiniteQuery({ queryKey: vaultEpoch === undefined ? chatKeys.messages(owner, id) : chatKeys.vaultRoom(owner, id, vaultEpoch), enabled: !!owner && id != null && active && foreground && online !== false, initialPageParam: undefined as number | undefined,
    structuralSharing: (old, next) => keepMessageRevocations(old, next as MessagePages),
    queryFn: async ({ pageParam, signal, queryKey }) => {
      if (vaultEpoch !== undefined) assertHiddenVaultGrant(owner!, vaultEpoch, id!);
      const data = await getMessages(owner!, id!, pageParam, signal).catch(error => {
        scrubDeniedConversation(owner!, id!, queryKey, error, signal);
        throw error;
      });
      if (vaultEpoch !== undefined) assertHiddenVaultGrant(owner!, vaultEpoch, id!);
      // REST history auto-marks read on the backend. Re-read unread_count instead of subtracting locally.
      if (pageParam === undefined && owner === questionBankScope()) {
        void queryClient.invalidateQueries({ queryKey: vaultEpoch === undefined ? chatKeys.conversations(owner) : chatKeys.hidden(owner) });
      }
      return data;
    }, getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    staleTime: 0, retry: retryCatalog, networkMode: "always", refetchInterval: chatPollInterval(active, foreground, online, connected) });
}
export function useHiddenConversations(unlocked: boolean) {
  const owner = useChatOwner(); const foreground = useChatForeground();
  const epoch = useHiddenVault(state => state.epoch);
  return useInfiniteQuery({ queryKey: [...chatKeys.hidden(owner), epoch], enabled: !!owner && unlocked && foreground, initialPageParam: undefined as PageCursor | undefined,
    structuralSharing: (old, next) => protectConversationPreviews(owner, old, next as ConversationPages),
    queryFn: ({ pageParam, signal }) => getVaultConversations(owner!, epoch, pageParam, signal), getNextPageParam: (last, _pages, previous, cursors) => nextPageCursor(last, previous, cursors),
    staleTime: 0, gcTime: 0, retry: false, networkMode: "always" });
}
export function useGroupCandidates(search: string, conversationId?: number) {
  const owner = useChatOwner();
  return useInfiniteQuery({
    queryKey: chatKeys.candidates(owner, conversationId, search), enabled: !!owner,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => getGroupCandidates(owner!, search, conversationId, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    retry: retryCatalog, networkMode: "always",
  });
}
export function useGroupInvitations() {
  const owner = useChatOwner();
  const focused = useIsFocused();
  return useInfiniteQuery({
    queryKey: chatKeys.invitations(owner), enabled: !!owner && focused, initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => getGroupInvitations(owner!, pageParam, signal),
    getNextPageParam: (last, _pages, previous, used) => nextCursor(last, previous, used),
    staleTime: 0, retry: retryCatalog, networkMode: "always",
  });
}
export function useMembers(id: number | null) {
  const owner = useChatOwner();
  return useQuery({ queryKey: chatKeys.members(owner, id), enabled: !!owner && id != null,
    queryFn: ({ signal, queryKey }) => getMembers(owner!, id!, signal).catch(error => {
      scrubDeniedConversation(owner!, id!, queryKey, error, signal);
      throw error;
    }), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export async function invalidateChat(owner: string, id?: number, membership?: "left" | "joined") {
  if (owner !== questionBankScope()) return;
  const left = membership === "left";
  if (left && id != null) {
    await Promise.all([chatKeys.conversations(owner), chatKeys.hidden(owner)].map(queryKey => queryClient.cancelQueries({ queryKey })));
    if (owner !== questionBankScope()) return;
    for (const kind of [...roomQueries, "direct-peer"]) {
      queryClient.removeQueries({ queryKey: ["chat", owner, kind, id] });
    }
    queryClient.removeQueries({ queryKey: ["chat-pending-message", owner, id], exact: true });
    removeConversationPreviews(owner, id);
  }
  if (membership === "joined" && id != null) {
    // A previous membership denial suppresses the room's inbox preview until the denied state is cleared.
    for (const kind of roomQueries) {
      for (const query of queryClient.getQueryCache().findAll({ queryKey: ["chat", owner, kind, id] })) {
        if (isConversationDenied(query.state.error)) query.reset();
      }
    }
  }
  await Promise.all([queryClient.invalidateQueries({ queryKey: chatKeys.conversations(owner) }),
    queryClient.invalidateQueries({ queryKey: chatKeys.hidden(owner) }),
    ...(membership === "joined" && id != null ? [queryClient.invalidateQueries({ queryKey: chatKeys.roomAccess(owner, id) })] : []),
    ...(id == null || left ? [] : [queryClient.invalidateQueries({ queryKey: ["chat", owner, "vault-room", id] })]),
    queryClient.invalidateQueries({ queryKey: chatKeys.invitations(owner) }),
    queryClient.invalidateQueries({ queryKey: ["chat", owner, "group-candidates"] }),
    ...(!left && id != null ? [queryClient.invalidateQueries({ queryKey: chatKeys.messages(owner, id), exact: true }), queryClient.invalidateQueries({ queryKey: chatKeys.members(owner, id), exact: true })] : [])]);
}
export function useChatMutation() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; action: ExtendedChatAction }) => writeChat(v.owner, v.action),
    onSuccess: async (result, v) => {
      const chatText: Partial<Record<ExtendedChatAction["kind"], string>> = { group: "Đã tạo nhóm", rename: "Đã lưu thông tin nhóm", add: "Đã thêm thành viên", remove: "Đã xóa khỏi nhóm",
        leave: "Đã rời nhóm", acceptInvitation: "Đã tham gia nhóm", declineInvitation: "Đã từ chối lời mời", role: "Đã đổi vai trò", hide: "Đã chuyển vào kho ẩn", unhide: "Đã bỏ ẩn hội thoại" };
      const t = v.owner === questionBankScope() ? v.action.kind === "deleteMessage" ? (v.action.scope === "EVERYONE" ? "Đã thu hồi tin nhắn" : "Đã ẩn tin nhắn") : chatText[v.action.kind] : undefined;
      if (t) showToast(t);
      if (v.owner === questionBankScope() && v.action.kind === "deleteMessage" && result.kind === "deleteMessage") {
        const action = v.action;
        if (result.data?.message_id === action.messageId && result.data.scope === action.scope) {
          const histories = [chatKeys.messages(v.owner, action.conversationId), ["chat", v.owner, "vault-room", action.conversationId]];
          const lists = [chatKeys.conversations(v.owner), chatKeys.hidden(v.owner)];
          await Promise.all([...histories, ...lists].map(queryKey => queryClient.cancelQueries({ queryKey })));
          if (v.owner !== questionBankScope()) return;
          for (const queryKey of histories) {
            queryClient.setQueriesData<MessagePages>({ queryKey }, data => applyMessageDeletion(data, action.messageId, action.scope));
          }
          for (const queryKey of lists) {
            queryClient.setQueriesData<ConversationPages>({ queryKey }, data => applyConversationDeletion(data, action.conversationId, action.messageId, action.scope));
          }
        }
      }
      if (result.kind === "acceptInvitation") return invalidateChat(v.owner, result.data.conversation_id, "joined");
      return invalidateChat(v.owner, "conversationId" in v.action ? v.action.conversationId : undefined, v.action.kind === "leave" ? "left" : undefined);
    },
    onError: (_error, v) => invalidateChat(v.owner, "conversationId" in v.action ? v.action.conversationId : undefined) });
}
