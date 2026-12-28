import { useEffect, useRef } from "react";
import { haptics } from "@/utils/haptics";
export { scheduleSearch, useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useForeground } from "@/hooks/useForeground";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextCursor } from "@/features/social/model";
import { deleteSavedSearch, getNotifications, getSavedSearches, markNotifications, recordSearch, searchSystem } from "./service";
import { useQuery } from "@tanstack/react-query";
import type { SearchType } from "./model";
export const discoveryKeys = {
  search: (owner: string | null, type: SearchType, term: string) => ["search", owner, type, term.trim()] as const,
  notifications: (owner: string | null) => ["notifications", owner] as const,
  saved: (owner: string | null) => ["search-saved", owner] as const,
};
export function useSavedSearches() {
  const owner = useDiscoveryOwner(); const online = useNetworkStore(s => s.online);
  return useQuery({ queryKey: discoveryKeys.saved(owner), enabled: !!owner && online !== false, staleTime: 60_000, retry: retryCatalog,
    queryFn: ({ signal }) => getSavedSearches(owner!, signal) });
}
export function useRecordSearch() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; term: string }) => recordSearch(v.owner, v.term),
    onSettled: (_d, _e, v) => queryClient.invalidateQueries({ queryKey: discoveryKeys.saved(v.owner) }) });
}
export function useDeleteSavedSearch() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; id: number }) => deleteSavedSearch(v.owner, v.id),
    onMutate: v => queryClient.setQueryData(discoveryKeys.saved(v.owner), (old: { saved_searches?: { saved_search_id: number }[] | null } | undefined) =>
      old ? { ...old, saved_searches: old.saved_searches?.filter(item => item.saved_search_id !== v.id) } : old),
    onSettled: (_d, _e, v) => queryClient.invalidateQueries({ queryKey: discoveryKeys.saved(v.owner) }) });
}
export function useDiscoveryOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useSystemSearch(term: string, type: SearchType) {
  const owner = useDiscoveryOwner(); const online = useNetworkStore(s => s.online); const query = term.trim();
  return useInfiniteQuery({ queryKey: discoveryKeys.search(owner, type, query), enabled: !!owner && !!query && online !== false,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => searchSystem(owner!, query, type, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), staleTime: 30_000, retry: retryCatalog });
}
export function notificationPolling(owner: string | null, foreground: boolean, online: boolean | null) {
  return !!owner && foreground && online === true ? 30_000 : false;
}
export function useNotifications(poll = false) {
  const owner = useDiscoveryOwner(); const foreground = useForeground(); const online = useNetworkStore(s => s.online);
  const interval = notificationPolling(owner, foreground, online);
  const query = useInfiniteQuery({ queryKey: discoveryKeys.notifications(owner), enabled: interval !== false,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => getNotifications(owner!, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), staleTime: 0, retry: retryCatalog,
    refetchInterval: poll ? interval : false, refetchIntervalInBackground: false });
  useEffect(() => {
    if (!poll || !owner || interval !== false) return;
    void queryClient.cancelQueries({ queryKey: discoveryKeys.notifications(owner), exact: true });
  }, [poll, owner, interval]);
  return query;
}
export function NotificationObserver() {
  const owner = useDiscoveryOwner();
  const query = useNotifications(true);
  const seen = useRef<{ owner: string | null; latestId: number | null }>({ owner: null, latestId: null });
  const first = query.data?.pages[0]?.items?.[0];
  const latestId = first?.notification_id ?? null;
  const unread = !first?.read_at;
  useEffect(() => {
    if (!owner) { seen.current = { owner: null, latestId: null }; return; }
    if (seen.current.owner !== owner) {
      if (latestId != null || query.isSuccess) seen.current = { owner, latestId };
      return;
    }
    if (latestId != null && (seen.current.latestId == null || latestId > seen.current.latestId)) {
      seen.current.latestId = latestId;
      if (unread) haptics.pop();
    }
  }, [owner, latestId, unread, query.isSuccess]);
  return null;
}
export async function invalidateNotifications(owner: string) {
  if (owner !== questionBankScope()) return;
  await queryClient.cancelQueries({ queryKey: discoveryKeys.notifications(owner), exact: true });
  if (owner !== questionBankScope()) return;
  await queryClient.invalidateQueries({ queryKey: discoveryKeys.notifications(owner), exact: true }, { cancelRefetch: false });
}
export function useReadNotifications(owner: string) {
  return useMutation({
    scope: { id: `notification-read:${owner}` },
    networkMode: "online",
    retry: false,
    mutationFn: ({ notificationId }: { notificationId?: number }) => markNotifications(owner, notificationId),
    onSettled: () => invalidateNotifications(owner),
  });
}
