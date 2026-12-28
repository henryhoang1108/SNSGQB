import { showToast } from "@/components/Toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { getDuplicateMatches, getReview, getReviewable, resolveBankConflict, writeReview, type BankConflictInput } from "./service";
import type { ReviewAction, ReviewFilters } from "./model";

export function useReviewer() {
  const user = useAuthStore(s => s.user);
  const owner = questionBankScope();
  return { owner, allowed: !!owner && user?.role === "LECTURER" };
}

export function useReviewable(filters: ReviewFilters = {}) {
  const { owner, allowed } = useReviewer();
  return useQuery({ queryKey: ["review", owner, "list", filters], enabled: allowed, retry: false, staleTime: 0,
    queryFn: ({ signal }) => getReviewable(owner!, filters, signal) });
}

export function useReview(id: number | null) {
  const { owner, allowed } = useReviewer();
  // Opening a pending session starts the review. Refresh only on entry, explicit requests or writes.
  return useQuery({ queryKey: ["review", owner, "detail", id], enabled: allowed && id != null,
    retry: false, staleTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const result = await getReview(owner!, id!, signal);
      void queryClient.invalidateQueries({ queryKey: ["review", owner, "list"] }, { cancelRefetch: false });
      void queryClient.invalidateQueries({ queryKey: ["review", owner, "matches", id] }, { cancelRefetch: false });
      return result;
    } });
}

export function useDuplicateMatches(sessionId: number, questionId: number | null) {
  const { owner, allowed } = useReviewer();
  return useQuery({ queryKey: ["review", owner, "matches", sessionId, questionId], enabled: allowed && questionId != null,
    retry: false, staleTime: 0, queryFn: ({ signal }) => getDuplicateMatches(owner!, sessionId, questionId!, signal) });
}

export async function invalidateReview(owner: string) {
  if (owner !== questionBankScope()) return;
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["review", owner] }),
    queryClient.invalidateQueries({ queryKey: ["exams", owner] }),
    queryClient.invalidateQueries({ queryKey: ["practice", owner, "catalog"] }),
  ]);
}

export function useResolveBankConflict() {
  return useMutation({
    retry: false,
    mutationFn: (v: { owner: string; sessionId: number; questionId: number; matchId: number; input: BankConflictInput }) =>
      resolveBankConflict(v.owner, v.sessionId, v.questionId, v.matchId, v.input),
    onSettled: (_data, _error, v) => invalidateReview(v.owner),
    onSuccess: (_data, v) => {
      showToast(v.input.action === "WITHDRAW" ? "Đã thu hồi câu ngân hàng" : "Đã gửi đề nghị xem xét câu ngân hàng", "success");
    },
  });
}

export function useReviewWrite() {
  return useMutation({ retry: false, mutationFn: (v: { owner: string; sessionId: number; action: ReviewAction }) =>
    writeReview(v.owner, v.sessionId, v.action), onSettled: (_data, _error, v) => invalidateReview(v.owner),
    onSuccess: (_data, v) => {
      const a = v.action;
      const n = a.kind === "approve" ? a.questionIds.length : a.kind === "reject" ? a.body.question_ids.length : 0;
      const text = a.kind === "approve" ? (n > 1 ? `Đã duyệt ${n} câu` : "Đã duyệt câu hỏi") : a.kind === "reject" ? (n > 1 ? `Đã từ chối ${n} câu` : "Đã từ chối câu hỏi")
        : a.kind === "edit" ? "Đã lưu chỉnh sửa" : a.kind === "complete" ? "Đã chốt kết quả xét duyệt" : a.kind === "retry" ? "Đã yêu cầu dò trùng lại" : null;
      if (text) showToast(text, a.kind === "reject" ? "info" : "success");
    } });
}
