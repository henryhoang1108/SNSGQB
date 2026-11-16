import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { nextCursor } from "@/features/social/model";
import { DEMO_MODE } from "@/demo";
import { getReview, getReviewable, writeReview } from "./service";
import type { ReviewAction } from "./model";
export function useReviewer() { useAuthStore(s => s.user); const owner = questionBankScope(); const role = useAuthStore(s => s.user?.role); return { owner, allowed: !!owner && role === "LECTURER" && !DEMO_MODE }; }
export function useReviewable() {
  const { owner, allowed } = useReviewer();
  return useInfiniteQuery({ queryKey: ["review", owner, "list"], enabled: allowed, initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => getReviewable(owner!, pageParam, signal), getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), retry: false, staleTime: 0 });
}
export function useReview(id: number | null) {
  const { owner, allowed } = useReviewer();
  // Opening a pending session changes it to REVIEWING: no background polling/replay.
  return useQuery({ queryKey: ["review", owner, "detail", id], enabled: allowed && id != null, queryFn: ({ signal }) => getReview(owner!, id!, signal), retry: false, staleTime: 0, refetchOnWindowFocus: false });
}
export async function invalidateReview(owner: string) {
  if (owner !== questionBankScope()) return;
  await Promise.all([queryClient.invalidateQueries({ queryKey: ["review", owner] }), queryClient.invalidateQueries({ queryKey: ["exams", owner] })]);
}
export function useReviewWrite() { return useMutation({ retry: false, mutationFn: (v: { owner: string; sessionId: number; action: ReviewAction }) => writeReview(v.owner, v.sessionId, v.action), onSuccess: (_data, v) => invalidateReview(v.owner), onError: (_e, v) => invalidateReview(v.owner) }); }
