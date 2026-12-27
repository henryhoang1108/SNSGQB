import { create } from "zustand";
import { useAuthStore } from "@/store/auth.store";
import type { Proposal } from "./proposal.model";
import { questionBankScope } from "./selection.store";
import { prefillSubmission, type EditProposal, type SubmissionDetail } from "./submissions.model";

interface EditState {
  owner: string | null; id: number | null; draft: EditProposal | null; dirty: boolean; revision: number;
  start: (owner: string, id: number, detail: SubmissionDetail) => void;
  edit: (owner: string, id: number, fn: (value: Proposal) => Proposal) => void;
  clear: () => void;
}
export const useSubmissionEdit = create<EditState>((set, get) => ({
  owner: null, id: null, draft: null, dirty: false, revision: 0,
  start: (owner, id, detail) => {
    if (owner !== questionBankScope()) throw new Error("Đề xuất đã thay đổi.");
    const s = get();
    if (s.owner === owner && s.id === id && s.draft) return;
    if (s.dirty) throw new Error("Còn bản chỉnh sửa chưa lưu của đề xuất khác. Hãy hoàn tất hoặc bỏ bản sửa trước.");
    if (detail.session_id != null && detail.session_id !== id) throw new Error("Chi tiết không khớp mã đề xuất.");
    const draft = prefillSubmission(detail);
    set(s => ({ owner, id, draft, dirty: false, revision: s.revision + 1 }));
  },
  edit: (owner, id, fn) => {
    const s = get();
    if (!s.draft || s.owner !== owner || s.id !== id || owner !== questionBankScope()) return;
    // Shared form uses immutable spreads, preserving question_id and media on unchanged items.
    set({ draft: fn(s.draft) as EditProposal, dirty: true, revision: s.revision + 1 });
  },
  clear: () => set(s => ({ owner: null, id: null, draft: null, dirty: false, revision: s.revision + 1 })),
}));
useAuthStore.subscribe(() => {
  const s = useSubmissionEdit.getState(); if (s.owner && s.owner !== questionBankScope()) s.clear();
});
