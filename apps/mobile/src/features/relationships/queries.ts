import { useSystemSearch } from "@/features/discovery/queries";
import { useEffect } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextCursor } from "@/features/social/model";
import { getPublicUser, getRelationList, mutateRelationship } from "./service";
import type { RelationAction, RelationList } from "./model";
import { reconcileBlockList, useBlockState } from "./block-state";
export const relationKeys = {
  root: (owner: string | null) => ["relationships", owner] as const,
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
  return useQuery({ queryKey: relationKeys.profile(owner, id), enabled: !!owner && id != null && id !== viewerId && !blocked && !DEMO_MODE,
    queryFn: ({ signal }) => getPublicUser(owner!, id!, signal), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export function useRelationList(kind: RelationList, enabled = true) {
  const owner = useRelationOwner();
  const query = useInfiniteQuery({ queryKey: relationKeys.list(owner, kind), enabled: enabled && !!owner && !DEMO_MODE,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => getRelationList(owner!, kind, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last.data, previous, cursors), staleTime: kind === "blocked" ? 0 : 20_000, retry: retryCatalog, networkMode: "always" });
  useEffect(() => {
    if (kind !== "blocked" || !owner || query.isFetching || query.error || query.hasNextPage || !query.data?.pages.length) return;
    const pages = query.data.pages;
    const revision = useBlockState.getState().revision;
    if (!pages.every(page => page.kind === "blocked" && page.blockRevision === revision && Array.isArray(page.data.items))) return;
    reconcileBlockList(owner, pages.flatMap(page => page.kind === "blocked" ? page.data.items?.flatMap(item => item.user_id != null ? [item.user_id] : []) ?? [] : []), revision);
  }, [owner, kind, query.data, query.hasNextPage, query.isFetching, query.error]);
  return query;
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
    onSuccess: (_result, v) => invalidateRelationships(v.owner),
    onError: (error, v) => { if (error instanceof ApiError && [403, 404, 409].includes(error.status)) return invalidateRelationships(v.owner); },
  });
}
