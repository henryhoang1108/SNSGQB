import type { DraftQuestion, Proposal } from "../proposal.model";

/** A question the user never touched (the editor starts every draft with one). */
export function isBlankQuestion(q: DraftQuestion) {
  return !q.content.trim() && !q.explanation?.trim() && !q.media_urls?.length && q.options.every(o => !o.text.trim() && !o.media_url);
}

/** Append imported questions, dropping untouched blank cards and filling an empty title. */
export function mergeImported(draft: Proposal, imported: DraftQuestion[], title?: string): Proposal {
  const existing = draft.questions.filter(q => !isBlankQuestion(q));
  return { ...draft, title: draft.title.trim() ? draft.title : (title?.slice(0, 200) ?? draft.title), questions: [...existing, ...imported] };
}
