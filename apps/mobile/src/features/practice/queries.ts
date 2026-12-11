import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextSubmissionCursor } from "@/features/questionbank/submissions.model";
import { submissionKeys } from "@/features/questionbank/submissions.cache";
import { answerFailureBlock, loadPracticeCatalog, loadPracticeSession, loadQuestionRatings, loadQuestionStatistics, reviewQuestionError, sendPracticeAction, type ErrorReviewDecision, type PracticeAction } from "./service";
import type { PracticeCatalogFilters, PracticeQuestion } from "./model";
import { usePracticeState } from "./practice.store";

export const practiceKeys = {
  catalog: (owner: string | null, filters: PracticeCatalogFilters) => ["practice", owner, "catalog", filters] as const,
  session: (owner: string | null, id: number | null) => ["practice", owner, "session", id] as const,
  statistics: (owner: string | null, id: number | null) => ["practice", owner, "statistics", id] as const,
  ratings: (owner: string | null, id: number | null) => ["practice", owner, "ratings", id] as const,
};
export function usePracticeOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function usePracticeCatalog(filters: PracticeCatalogFilters) {
  const owner = usePracticeOwner();
  return useInfiniteQuery({ queryKey: practiceKeys.catalog(owner, filters), enabled: !!owner, initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => loadPracticeCatalog(owner!, filters, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => {
      const next = nextSubmissionCursor(last, previous);
      return next != null && !cursors.includes(next) ? next : undefined;
    }, staleTime: 30_000, retry: retryCatalog, networkMode: "always" });
}
export function usePracticeSession(id: number | null) {
  const owner = usePracticeOwner();
  return useQuery({ queryKey: practiceKeys.session(owner, id), enabled: !!owner && id != null,
    queryFn: ({ signal }) => loadPracticeSession(owner!, id!, signal), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export function useQuestionStatistics(id: number | null) {
  const owner = usePracticeOwner();
  return useQuery({ queryKey: practiceKeys.statistics(owner, id), enabled: !!owner && id != null,
    queryFn: ({ signal }) => loadQuestionStatistics(owner!, id!, signal), staleTime: 30_000, retry: retryCatalog, networkMode: "always" });
}
export function useQuestionRatings(id: number | null) {
  const owner = usePracticeOwner();
  return useInfiniteQuery({ queryKey: practiceKeys.ratings(owner, id), enabled: !!owner && id != null,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => loadQuestionRatings(owner!, id!, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => {
      const next = nextSubmissionCursor(last, previous); return next != null && !cursors.includes(next) ? next : undefined;
    }, staleTime: 30_000, retry: retryCatalog, networkMode: "always" });
}
export async function invalidatePractice(owner: string, sessionId: number, questionId: number) {
  if (owner !== questionBankScope()) return;
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: practiceKeys.session(owner, sessionId), exact: true }),
    queryClient.invalidateQueries({ queryKey: practiceKeys.statistics(owner, questionId), exact: true }),
    queryClient.invalidateQueries({ queryKey: practiceKeys.ratings(owner, questionId), exact: true }),
  ]);
}

export async function submitQuestionErrorReview(input: {
  owner: string; sessionId: number; questionId: number; ratingUserId: number; decision: ErrorReviewDecision;
}) {
  const { owner, sessionId, questionId, ratingUserId, decision } = input;
  const result = await reviewQuestionError(owner, questionId, ratingUserId, decision);
  await invalidatePractice(owner, sessionId, questionId);
  return result;
}

export interface PracticeMutationInput { owner: string; sessionId: number; questionId: number; action: PracticeAction }
export function recordPracticeSuccess(result: Awaited<ReturnType<typeof sendPracticeAction>>, v: PracticeMutationInput) {
  if (v.owner !== questionBankScope()) return;
  if (result.kind === "answer" && v.action.kind === "answer") usePracticeState.getState().set(v.owner, `${v.sessionId}:${v.questionId}`,
    { result: result.data, blocked: "answered", version: v.action.question.updated_at });
  if (result.kind === "rate") void queryClient.invalidateQueries({ queryKey: submissionKeys.detail(v.owner, v.sessionId), exact: true });
  void invalidatePractice(v.owner, v.sessionId, v.questionId);
}
export function recordPracticeError(error: Error, v: PracticeMutationInput) {
  if (v.owner !== questionBankScope() || !(error instanceof ApiError)) return;
  if (v.action.kind === "answer") {
    const state = usePracticeState.getState(); const key = `${v.sessionId}:${v.questionId}`;
    const blocked = answerFailureBlock(error);
    if (blocked) state.set(v.owner, key, { blocked, version: v.action.question.updated_at,
      ...(blocked === "stale" ? { selected: [] } : {}) });
  }
  if ([403, 404, 409, 412].includes(error.status)) void invalidatePractice(v.owner, v.sessionId, v.questionId);
}
export function usePracticeAction() {
  return useMutation({ retry: false, networkMode: "always",
    mutationFn: (v: PracticeMutationInput) => sendPracticeAction(v.owner, v.questionId, v.action),
    onSuccess: recordPracticeSuccess, onError: recordPracticeError,
  });
}

export interface SetSubmission { question: PracticeQuestion; selected: string[] }
/**
 * Swagger has no bulk-submit endpoint, so "Nộp bài" sends every chosen answer in turn through the
 * existing per-question `POST /questions/{id}/answer`, recording each result like a single submit.
 */
export async function submitPracticeSet(owner: string, sessionId: number, items: SetSubmission[], onProgress?: (done: number) => void) {
  let sent = 0, failed = 0, correct = 0;
  for (const [i, item] of items.entries()) {
    if (owner !== questionBankScope()) break;
    const questionId = item.question.question_id;
    if (questionId == null) { failed++; continue; }
    const input: PracticeMutationInput = { owner, sessionId, questionId, action: { kind: "answer", question: item.question, selected: item.selected } };
    try {
      const result = await sendPracticeAction(owner, questionId, input.action);
      recordPracticeSuccess(result, input); sent++;
      if ((result.data as { is_correct?: boolean | null })?.is_correct === true) correct++;
    } catch (error) { failed++; if (error instanceof Error) recordPracticeError(error, input); }
    onProgress?.(i + 1);
  }
  return { sent, failed, correct };
}
