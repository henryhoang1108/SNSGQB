import { create } from "zustand";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { toggleAnswer, type AnswerResult } from "./model";
export interface AnswerState { selected: string[]; result?: AnswerResult; blocked?: "answered" | "uncertain" | "stale"; version?: string | null }
interface PracticeState {
  owner: string | null; answers: Record<string, AnswerState>;
  change: (owner: string, key: string, option: string, version?: string | null) => void;
  set: (owner: string, key: string, patch: Partial<AnswerState>) => void;
  /** Marks every question the server reports as answered in one update, so a long set does not re-render once per question. */
  markAnswered: (owner: string, keys: string[]) => void;
  clear: () => void;
}
export const usePracticeState = create<PracticeState>((set, get) => ({
  owner: null, answers: {},
  change: (owner, key, option, version) => {
    if (owner !== questionBankScope()) return;
    const previous = get().owner === owner ? get().answers[key] : undefined;
    if (previous?.blocked) return;
    const selected = previous && previous.version === version ? previous.selected : [];
    set(s => ({ owner, answers: { ...(s.owner === owner ? s.answers : {}), [key]: { ...previous, version, selected: toggleAnswer(selected, option) } } }));
  },
  set: (owner, key, patch) => {
    if (owner !== questionBankScope()) return;
    set(s => ({ owner, answers: { ...(s.owner === owner ? s.answers : {}), [key]: { selected: [], ...(s.owner === owner ? s.answers[key] : {}), ...patch } } }));
  },
  markAnswered: (owner, keys) => {
    if (owner !== questionBankScope()) return;
    const s = get(); const answers = s.owner === owner ? s.answers : {};
    const missing = keys.filter(key => answers[key]?.blocked !== "answered");
    if (!missing.length && s.owner === owner) return;
    const next = { ...answers };
    for (const key of missing) next[key] = { selected: [], ...answers[key], blocked: "answered" };
    set({ owner, answers: next });
  },
  clear: () => set({ owner: null, answers: {} }),
}));
useAuthStore.subscribe(() => {
  const s = usePracticeState.getState(); if (s.owner && s.owner !== questionBankScope()) s.clear();
});
