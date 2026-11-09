import { queryClient } from "@/api/query-client";
import { questionBankScope } from "./selection.store";

export const submissionKeys = {
  all: (owner: string | null) => ["my-submissions", owner] as const,
  list: (owner: string | null) => ["my-submissions", owner, "list"] as const,
  detail: (owner: string | null, id: number | null) => ["my-submissions", owner, "detail", id] as const,
};
export async function invalidateSubmissions(owner: string, id?: number, deleted = false) {
  if (owner !== questionBankScope()) return;
  if (id != null && deleted) queryClient.removeQueries({ queryKey: submissionKeys.detail(owner, id), exact: true });
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: submissionKeys.list(owner) }),
    ...(id != null && !deleted ? [queryClient.invalidateQueries({ queryKey: submissionKeys.detail(owner, id), exact: true })] : []),
  ]);
}
