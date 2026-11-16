import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextCursor } from "@/features/social/model";
import { DEMO_MODE } from "@/demo";
import { getNotifications, markNotifications, searchSystem } from "./service";
import type { SearchType } from "./model";
export const discoveryKeys = {
  search: (owner: string | null, type: SearchType, term: string) => ["search", owner, type, term.trim()] as const,
  notifications: (owner: string | null) => ["notifications", owner] as const,
};
export function useDiscoveryOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useSystemSearch(term: string, type: SearchType) {
  const owner = useDiscoveryOwner(); const online = useNetworkStore(s => s.online); const query = term.trim();
  return useInfiniteQuery({ queryKey: discoveryKeys.search(owner, type, query), enabled: !!owner && !DEMO_MODE && !!query && online !== false,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => searchSystem(owner!, query, type, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), staleTime: 30_000, retry: retryCatalog });
}
export function scheduleSearch(value: string, apply: (value: string) => void, delay = 350) {
  const timer = setTimeout(() => apply(value.trim()), delay); return () => clearTimeout(timer);
}
export function useDebouncedSearch(value: string) {
  const [term, setTerm] = useState(value.trim());
  useEffect(() => scheduleSearch(value, setTerm), [value]); return term;
}
export function notificationPolling(owner: string | null, foreground: boolean, online: boolean | null, demo: boolean) {
  return !!owner && foreground && online === true && !demo ? 30_000 : false;
}
function useForeground() {
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => { const listener = AppState.addEventListener("change", s => setForeground(s === "active")); return () => listener.remove(); }, []);
  return foreground;
}
export function useNotifications(poll = false) {
  const owner = useDiscoveryOwner(); const foreground = useForeground(); const online = useNetworkStore(s => s.online);
  const interval = notificationPolling(owner, foreground, online, DEMO_MODE);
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
export function NotificationObserver() { useNotifications(true); return null; }
export async function invalidateNotifications(owner: string) {
  if (owner !== questionBankScope()) return;
  await queryClient.cancelQueries({ queryKey: discoveryKeys.notifications(owner), exact: true });
  if (owner !== questionBankScope()) return;
  await queryClient.invalidateQueries({ queryKey: discoveryKeys.notifications(owner), exact: true }, { cancelRefetch: false });
}
export function useReadNotifications() {
  return useMutation({ retry: false, mutationFn: (v: { owner: string; notificationId?: number }) => markNotifications(v.owner, v.notificationId),
    onSuccess: (_data, v) => invalidateNotifications(v.owner), onError: (_error, v) => invalidateNotifications(v.owner) });
}
