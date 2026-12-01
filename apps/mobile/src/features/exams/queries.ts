import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { teachingKeys, useTeachingClasses } from "@/features/questionbank/teaching-classes.queries";
import { generateExam, isMissingExam, loadExam, loadExamBank, loadMyExams } from "./service";
import type { ExamFilters, GenerateExam } from "./model";
export const examKeys = { list: (owner: string | null) => ["exams", owner, "list"] as const,
  detail: (owner: string | null, id: number | null) => ["exams", owner, "detail", id] as const,
  bank: (owner: string | null, id: number | null) => ["exams", owner, "bank", id] as const,
  classes: (owner: string | null) => teachingKeys.list(owner, { kind: "mine" }) };
export function useExamOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useMyExams(filters: ExamFilters = {}) {
  const owner = useExamOwner(); const role = useAuthStore(s => s.user?.role);
  return useQuery({ queryKey: [...examKeys.list(owner), filters], enabled: !!owner && role === "LECTURER",
    queryFn: ({ signal }) => loadMyExams(owner!, filters, signal),
    retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
export function useExamBank(subject: number | null) {
  const owner = useExamOwner(); const role = useAuthStore(s => s.user?.role);
  return useQuery({ queryKey: examKeys.bank(owner, subject), enabled: !!owner && role === "LECTURER" && subject != null,
    queryFn: ({ signal }) => loadExamBank(owner!, subject!, signal), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export function useExamClasses(enabled = true) {
  return useTeachingClasses({ kind: "mine" }, enabled);
}
export function useExam(id: number | null) {
  const owner = useExamOwner();
  const role = useAuthStore(s => s.user?.role);
  return useQuery({ queryKey: examKeys.detail(owner, id), enabled: !!owner && id != null && (role === "LECTURER"), queryFn: ({ signal }) => loadExam(owner!, id!, signal),
    retry: (count, error) => !isMissingExam(error) && retryCatalog(count, error), staleTime: 30_000, networkMode: "always" });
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
