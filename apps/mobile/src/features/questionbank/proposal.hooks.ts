import { showToast } from "@/components/Toast";
import { useMutation } from "@tanstack/react-query";
import { submitProposal } from "./proposal.service";
import type { Proposal } from "./proposal.model";

export function useSubmitProposal() {
  return useMutation({ retry: false, networkMode: "always",
    mutationFn: (v: { owner: string; draft: Proposal; revision: number }) => submitProposal(v.owner, v.draft, v.revision),
    onSuccess: (_d, v) => showToast(`Đã gửi ${v.draft.questions.length} câu hỏi`, "success", "send"),
  });
}
