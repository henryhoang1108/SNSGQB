import { create } from "zustand";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../selection.store";
import type { DraftQuestion } from "../proposal.model";
import type { PickedImport } from "./picker";

export type ImportDecision = "pending" | "kept" | "skipped";
export type ImportItem = { question: DraftQuestion; decision: ImportDecision };

interface ImportState {
  owner: string | null; fileName: string; kind: "pdf" | "docx" | null; title?: string; items: ImportItem[];
  load: (owner: string, picked: PickedImport) => void;
  edit: (index: number, fn: (q: DraftQuestion) => DraftQuestion) => void;
  decide: (index: number, decision: ImportDecision) => void;
  clear: () => void;
}
export const useQuestionImport = create<ImportState>((set) => ({
  owner: null, fileName: "", kind: null, items: [],
  load: (owner, picked) => set({ owner, fileName: picked.fileName, kind: picked.kind, title: picked.title,
    items: picked.questions.map(q => ({ question: q.question, decision: "pending" })) }),
  edit: (index, fn) => set(s => ({ items: s.items.map((item, i) => i === index ? { ...item, question: fn(item.question) } : item) })),
  decide: (index, decision) => set(s => ({ items: s.items.map((item, i) => i === index ? { ...item, decision } : item) })),
  clear: () => set({ owner: null, fileName: "", kind: null, title: undefined, items: [] }),
}));
useAuthStore.subscribe(() => {
  const s = useQuestionImport.getState();
  if (s.owner && s.owner !== questionBankScope()) s.clear();
});
