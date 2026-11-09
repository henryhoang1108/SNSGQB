import { create } from "zustand";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { toggleAnswer, type AnswerResult } from "./model";
export interface AnswerState { selected: string[]; result?: AnswerResult; blocked?: "answered" | "uncertain" | "stale"; version?: string | null }
interface PracticeState {
  owner: string | null; answers: Record<string, AnswerState>;
  change: (owner: string, key: string, option: string, version?: string | null) => void;
  set: (owner: string, key: string, patch: Partial<AnswerState>) => void;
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
  clear: () => set({ owner: null, answers: {} }),
}));
useAuthStore.subscribe(() => {
  const s = usePracticeState.getState(); if (s.owner && s.owner !== questionBankScope()) s.clear();
});
