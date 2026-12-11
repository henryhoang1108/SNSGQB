import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useProposalDraft } from "@/features/questionbank/proposal.store";
import { usePracticeState, type AnswerState } from "@/features/practice/practice.store";
import { draftKey } from "./storage";

/**
 * Unsent work survives the app being closed: the question proposal being written, answers picked
 * in practice before "Nộp bài", and a new post. Saved per account, removed on logout with the rest.
 */
const write = (key: string, value: unknown) => { void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {}); };
const drop = (key: string) => { void AsyncStorage.removeItem(key).catch(() => {}); };
async function read<T>(key: string): Promise<T | null> {
  try { const raw = await AsyncStorage.getItem(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}
const currentUser = () => { const id = useAuthStore.getState().user?.userId; const scope = questionBankScope(); return id != null && scope ? { id, scope } : null; };

/** Only answers still waiting for "Nộp bài" are worth keeping; submitted ones come back from the server. */
export function pendingAnswers(answers: Record<string, AnswerState>) {
  return Object.fromEntries(Object.entries(answers).filter(([, a]) => !a.blocked && !a.result && a.selected.length > 0));
}

let started = false;
function startSaving() {
  if (started) return; started = true;
  let proposalTimer: ReturnType<typeof setTimeout> | null = null;
  useProposalDraft.subscribe(state => {
    if (proposalTimer) clearTimeout(proposalTimer);
    proposalTimer = setTimeout(() => {
      const user = currentUser(); if (!user) return;
      if (state.owner === user.scope && state.draft) write(draftKey("proposal", user.id), state.draft);
      else if (!state.draft) drop(draftKey("proposal", user.id));
    }, 800);
  });
  let practiceTimer: ReturnType<typeof setTimeout> | null = null;
  usePracticeState.subscribe(state => {
    if (practiceTimer) clearTimeout(practiceTimer);
    practiceTimer = setTimeout(() => {
      const user = currentUser(); if (!user || state.owner !== user.scope) return;
      write(draftKey("practice", user.id), pendingAnswers(state.answers));
    }, 800);
  });
}

export async function restoreDrafts(userId: number, scope: string) {
  startSaving();
  const [proposal, practice] = await Promise.all([
    read<NonNullable<ReturnType<typeof useProposalDraft.getState>["draft"]>>(draftKey("proposal", userId)),
    read<Record<string, AnswerState>>(draftKey("practice", userId)),
  ]);
  if (questionBankScope() !== scope) return;
  if (proposal && !useProposalDraft.getState().draft) useProposalDraft.setState(s => ({ owner: scope, draft: proposal, revision: s.revision + 1 }));
  if (practice && Object.keys(practice).length) {
    const s = usePracticeState.getState();
    const mine = s.owner === scope ? s.answers : {};
    usePracticeState.setState({ owner: scope, answers: { ...practice, ...mine } });
  }
}

export interface PostDraft { content: string; visibility: string; media: unknown[] }
export async function loadPostDraft(): Promise<PostDraft | null> {
  const user = currentUser(); return user ? read<PostDraft>(draftKey("post", user.id)) : null;
}
export function savePostDraft(draft: PostDraft) {
  const user = currentUser(); if (!user) return;
  if (!draft.content.trim() && !draft.media.length) drop(draftKey("post", user.id));
  else write(draftKey("post", user.id), draft);
}
export function clearPostDraft() { const user = currentUser(); if (user) drop(draftKey("post", user.id)); }
