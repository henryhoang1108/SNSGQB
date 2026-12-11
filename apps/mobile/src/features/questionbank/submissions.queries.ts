import { showToast } from "@/components/Toast";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "./selection.store";
import { getMySubmission, getMySubmissions, mutateSubmission } from "./submissions.service";
import { nextSubmissionCursor, type EditProposal, type SubmissionFilters } from "./submissions.model";
import { retryCatalog } from "./queries";
import { invalidateSubmissions, submissionKeys } from "./submissions.cache";
export { invalidateSubmissions, submissionKeys } from "./submissions.cache";

function useOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useMySubmissions(filters: SubmissionFilters = {}) {
  const owner = useOwner();
  return useInfiniteQuery({ queryKey: submissionKeys.filtered(owner, filters), enabled: !!owner, initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => getMySubmissions(owner!, pageParam, signal, filters),
    getNextPageParam: (last, _pages, lastParam, params) => {
      const next = nextSubmissionCursor(last, lastParam); return next != null && !params.includes(next) ? next : undefined;
    }, staleTime: 30_000, retry: retryCatalog, networkMode: "always" });
}
export function useMySubmission(id: number | null) {
  const owner = useOwner();
  return useQuery({ queryKey: submissionKeys.detail(owner, id), enabled: !!owner && id != null,
    queryFn: ({ signal }) => getMySubmission(owner!, id!, signal), staleTime: 0, retry: retryCatalog, networkMode: "always" });
}
export function useManageSubmission() {
  return useMutation({ retry: false, networkMode: "always",
    mutationFn: (v: { owner: string; id: number; draft?: EditProposal }) => mutateSubmission(v.owner, v.id, v.draft),
    onSuccess: (_data, v) => { showToast(v.draft ? "Đã lưu thay đổi" : "Đã xóa phiên đề xuất"); void invalidateSubmissions(v.owner, v.id, !v.draft); },
    onError: (error, v) => {
      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) void invalidateSubmissions(v.owner, v.id);
    },
  });
}
