import { create } from "zustand";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "./selection.store";
import { newQuestion, type Proposal } from "./proposal.model";

interface DraftState {
  owner: string | null; draft: Proposal | null; revision: number;
  start: (owner: string, classId: number) => void;
  update: (owner: string, edit: (draft: Proposal) => Proposal) => void;
  clear: () => void;
  /** Put back a draft removed a moment ago (undo). Ignored once the account has changed. */
  restore: (owner: string, draft: Proposal) => void;
}
export const useProposalDraft = create<DraftState>((set, get) => ({
  owner: null, draft: null, revision: 0,
  start: (owner, classId) => {
    if (owner !== questionBankScope()) throw new Error("Đề xuất đã thay đổi");
    if (get().draft && get().owner === owner) return;
    set(s => ({ owner, draft: { title: "", content: "", source_url: "", course_class_id: classId, questions: [newQuestion()] }, revision: s.revision + 1 }));
  },
  update: (owner, edit) => {
    if (owner !== questionBankScope() || get().owner !== owner || !get().draft) return;
    set(s => ({ draft: edit(s.draft!), revision: s.revision + 1 }));
  },
  clear: () => set(s => ({ owner: null, draft: null, revision: s.revision + 1 })),
  restore: (owner, draft) => {
    if (owner !== questionBankScope()) return;
    set(s => ({ owner, draft, revision: s.revision + 1 }));
  },
}));
useAuthStore.subscribe(() => {
  const s = useProposalDraft.getState();
  if (s.owner && s.owner !== questionBankScope()) s.clear();
});
