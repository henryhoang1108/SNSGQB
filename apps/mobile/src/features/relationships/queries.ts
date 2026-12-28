import { showToast } from "@/components/Toast";
import { useSystemSearch } from "@/features/discovery/queries";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { blockPageProgress, nextRelationCursor, type RelationPageParam } from "./pagination";
import { getPublicUser, getRelationList, getRelationshipStats, mutateRelationship } from "./service";
import type { RelationAction, RelationList } from "./model";
import { reconcileBlockList, useBlockState } from "./block-state";
export const relationKeys = {
  root: (owner: string | null) => ["relationships", owner] as const,
  myStats: (owner: string | null, id: number | null) => ["relationships", owner, "my-stats", id] as const,
  stats: (owner: string | null, id: number | null) => ["relationships", owner, "stats", id] as const,
  profile: (owner: string | null, id: number | null) => ["relationships", owner, "profile", id] as const,
  list: (owner: string | null, kind: RelationList) => ["relationships", owner, "list", kind] as const,
  search: (owner: string | null, term: string) => ["relationships", owner, "search", term] as const,
};
export function useRelationOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useUserSearch(term: string) {
  return useSystemSearch(term, "USER");
}
export function usePublicUser(id: number | null) {
  const owner = useRelationOwner(); const viewerId = useAuthStore(s => s.user?.userId);
  const blocked = useBlockState(state => state.owner === owner && id != null && !!state.blocked[id]);
  return useQuery({ queryKey: relationKeys.profile(owner, id), enabled: !!owner && id != null && id !== viewerId && !blocked,
    queryFn: ({ signal }) => getPublicUser(owner!, id!, signal), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export function useRelationshipStats(id: number | null, enabled = true) {
  const owner = useRelationOwner(); const viewerId = useAuthStore(s => s.user?.userId);
  const blocked = useBlockState(state => state.owner === owner && id != null && id !== viewerId && !!state.blocked[id]);
  return useQuery({
    queryKey: relationKeys.stats(owner, id),
    enabled: enabled && !!owner && id != null && !blocked,
    queryFn: ({ signal }) => getRelationshipStats(owner!, id!, signal),
    retry: retryCatalog, networkMode: "always",
  });
}
export function useMyRelationshipStats(enabled = true) {
  const owner = useRelationOwner();
  const id = useAuthStore(s => s.user?.userId) ?? null;
  return useQuery({
    queryKey: relationKeys.myStats(owner, id), enabled: enabled && !!owner && id != null,
    queryFn: ({ signal }) => getRelationshipStats(owner!, id!, signal),
    retry: retryCatalog, networkMode: "always",
  });
}
export function nextRelationPage(last: Awaited<ReturnType<typeof getRelationList>>, previous?: RelationPageParam, used: (RelationPageParam | undefined)[] = []) {
  return nextRelationCursor(last.data, previous, used);
}
export function useRelationList(kind: RelationList, enabled = true, options?: { refetchInterval?: number | false }) {
  const owner = useRelationOwner();
  const query = useInfiniteQuery({ queryKey: relationKeys.list(owner, kind), enabled: enabled && !!owner,
    initialPageParam: undefined as RelationPageParam | undefined, queryFn: ({ pageParam, signal }) => getRelationList(owner!, kind, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextRelationPage(last, previous, cursors),
    staleTime: kind === "blocked" ? 0 : options?.refetchInterval ? 0 : 20_000,
    refetchInterval: options?.refetchInterval ?? false, refetchIntervalInBackground: false,
    retry: retryCatalog, networkMode: "always" });
  const last = query.data?.pages.at(-1);
  const pageParams = query.data?.pageParams;
  const blockProgress = last?.kind === "blocked" ? blockPageProgress(last.data, pageParams?.at(-1), pageParams) : undefined;
  const completeBlockList = blockProgress?.state === "complete";
  const blockListIncomplete = blockProgress?.state === "incomplete";
  useEffect(() => {
    if (!completeBlockList || !owner || query.isFetching || query.error || !query.data) return;
    const pages = query.data.pages;
    const revision = useBlockState.getState().revision;
    if (!pages.every(page => page.kind === "blocked" && page.blockRevision === revision && Array.isArray(page.data.items))) return;
    reconcileBlockList(owner, pages.flatMap(page => page.kind === "blocked" ? page.data.items?.flatMap(item => item.user_id != null ? [item.user_id] : []) ?? [] : []), revision);
  }, [owner, completeBlockList, query.data, query.isFetching, query.error]);
  return { ...query, blockListIncomplete };
}
export function countPendingRequests(pages?: Awaited<ReturnType<typeof getRelationList>>[]) {
  if (!pages?.length) return 0;
  for (const page of pages) {
    if (page.kind === "received" && page.data.total_pending != null) {
      return Math.max(0, page.data.total_pending);
    }
  }
  const seen = new Set<number>();
  let count = 0;
  for (const page of pages) {
    if (page.kind !== "received") continue;
    for (const item of page.data.items ?? []) {
      const id = item.requester?.user_id;
      if ((item.status == null || item.status === "PENDING") && (id == null || (!seen.has(id) && !!seen.add(id)))) count += 1;
    }
  }
  return count;
}

export function useFriendRequestTabBadge(enabled: boolean) {
  const online = useNetworkStore(s => s.online);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => setForeground(state === "active"));
    return () => sub.remove();
  }, []);
  const poll = enabled && foreground && online !== false;
  const { data, error } = useRelationList("received", enabled, { refetchInterval: poll ? 15_000 : false });
  if (!enabled || error) return undefined;
  const count = countPendingRequests(data?.pages);
  if (count <= 0) return undefined;
  return count > 99 ? "99+" : String(count);
}

export async function invalidateRelationships(owner: string) {
  if (owner !== questionBankScope()) return;
  await Promise.all([queryClient.cancelQueries({ queryKey: ["chat", owner] }), queryClient.cancelQueries({ queryKey: relationKeys.root(owner) })]);
  await queryClient.resetQueries({ queryKey: ["chat", owner] });
  queryClient.removeQueries({ queryKey: ["relationships", owner, "profile"] });
  // Backend owns friendship/follow side effects. Purge old cached content and refetch the graph.
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: relationKeys.root(owner) }),
    queryClient.invalidateQueries({ queryKey: ["search", owner] }),
    queryClient.resetQueries({ queryKey: ["social", owner] }),
    queryClient.invalidateQueries({ queryKey: ["profile", getAuthSessionVersion(), useAuthStore.getState().user?.userId], exact: true }),
  ]);
}
export function useRelationMutation() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; userId: number; action: RelationAction }) => mutateRelationship(v.owner, v.userId, v.action),
    onSuccess: (_result, v) => {
      const text = ({ request: "Đã gửi lời mời kết bạn", accept: "Hai bạn đã là bạn bè", decline: "Đã từ chối lời mời", cancel: "Đã rút lời mời",
        unfriend: "Đã hủy kết bạn", follow: "Đã theo dõi", unfollow: "Đã bỏ theo dõi", block: "Đã chặn tài khoản", unblock: "Đã bỏ chặn" } as const)[v.action];
      showToast(text, v.action === "block" || v.action === "unfriend" ? "info" : "success");
      return invalidateRelationships(v.owner);
    },
    onError: (error, v) => { if (error instanceof ApiError && [403, 404, 409].includes(error.status)) return invalidateRelationships(v.owner); },
  });
}
