import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { DEMO_MODE } from "@/demo";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextSubmissionCursor } from "@/features/questionbank/submissions.model";
import { generateExam, loadExam, loadExamClasses, loadMyExams } from "./service";
import type { GenerateExam } from "./model";
export const examKeys = { list: (owner: string | null) => ["exams", owner, "list"] as const,
  detail: (owner: string | null, id: number | null) => ["exams", owner, "detail", id] as const,
  classes: (owner: string | null) => ["exams", owner, "classes"] as const };
export function useExamOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useMyExams() {
  const owner = useExamOwner(); const role = useAuthStore(s => s.user?.role);
  return useInfiniteQuery({ queryKey: examKeys.list(owner), enabled: !!owner && (DEMO_MODE || role === "LECTURER"),
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => loadMyExams(owner!, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => { const next = nextSubmissionCursor(last, previous); return next != null && !cursors.includes(next) ? next : undefined; },
    retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
export function useExamClasses() {
  const owner = useExamOwner(); const role = useAuthStore(s => s.user?.role);
  return useQuery({ queryKey: examKeys.classes(owner), enabled: !!owner && (DEMO_MODE || role === "LECTURER"),
    queryFn: ({ signal }) => loadExamClasses(owner!, signal), retry: retryCatalog, staleTime: 60_000, networkMode: "always" });
}
export function useExam(id: number | null) {
  const owner = useExamOwner();
  const role = useAuthStore(s => s.user?.role);
  return useQuery({ queryKey: examKeys.detail(owner, id), enabled: !!owner && id != null && (DEMO_MODE || role === "LECTURER"), queryFn: ({ signal }) => loadExam(owner!, id!, signal),
    retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
export function recordGeneratedExam(owner: string, data: Awaited<ReturnType<typeof generateExam>>) {
  if (owner !== questionBankScope()) return;
  if (data.exam_id != null) queryClient.setQueryData(examKeys.detail(owner, data.exam_id), data);
  void queryClient.invalidateQueries({ queryKey: examKeys.list(owner) });
}
export function useGenerateExam() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; body: GenerateExam }) => generateExam(v.owner, v.body),
    onSuccess: (data, v) => recordGeneratedExam(v.owner, data) });
}
