import { z } from "zod";
import type { ReviewQuestion } from "./model";

export const refineId = z.number().int().positive().safe();
export const refinePromptLimit = 1000;
export const refineRequest = z.object({
  prompt: z.string().max(refinePromptLimit),
  chat_session_id: z.string().optional(),
  previous_edit_log_id: refineId.optional(),
}).strict();

const text = z.string().nullish();
const count = z.number().int().nonnegative().safe().nullish();
const option = z.object({ key: text, text, is_correct: z.boolean().nullish(), media_url: text, media_id: refineId.nullish() });
const suggestion = z.object({ content: text, options: z.array(option).nullish(), explanation: text, refusal_reason: text });
const violation = z.object({ type: text, detail: text, severity: text, node_statement: text });
const audit = z.object({
  is_hallucinated: z.boolean().nullish(),
  confidence_score: z.number().finite().min(0).max(1).nullish(),
  belief_tree_depth: count,
  violations: z.array(violation).nullish(),
});
const metadata = z.object({ model: text, tokens_used: count, processing_time_ms: count });
export const refineResponse = z.object({
  edit_log_id: refineId.nullish(), suggested_question: suggestion.nullish(),
  hallucination_audit: audit.nullish(), ai_metadata: metadata.nullish(),
});

export type RefineRequest = z.infer<typeof refineRequest>;
export type RefineResponse = z.infer<typeof refineResponse>;
export type RefineOption = z.infer<typeof option>;
export type RefineSuggestion = z.infer<typeof suggestion>;

export function originalOptions(question: ReviewQuestion): RefineOption[] {
  const answer = question.correct_answer?.split(",").map(value => value.trim()).filter(Boolean);
  return (question.options ?? []).map(option => ({
    ...option,
    is_correct: option.is_correct ?? (answer?.length && option.key ? answer.includes(option.key) : option.is_correct),
  }));
}

export function compareOptions(original: RefineOption[], proposed: RefineOption[]) {
  const used = new Set<number>();
  // Reserve explicit keys before matching keyless options by position.
  const keyedMatches = proposed.map(after => {
    if (!after.key) return -1;
    const match = original.findIndex((before, index) => !used.has(index) && after.key === before.key);
    if (match >= 0) used.add(match);
    return match;
  });
  const matches = proposed.map((after, index) => {
    const match = !after.key && !used.has(index) && original[index] ? index : keyedMatches[index]!;
    if (match >= 0) used.add(match);
    const before = original[match];
    const text = after.text !== undefined && (after.text ?? null) !== (before?.text ?? null);
    const answer = after.is_correct !== undefined && (after.is_correct ?? null) !== (before?.is_correct ?? null);
    const image = (after.media_url !== undefined && (after.media_url ?? null) !== (before?.media_url ?? null)) ||
      (after.media_id !== undefined && (after.media_id ?? null) !== (before?.media_id ?? null));
    return { key: after.key ?? before?.key ?? String(index + 1), before, after, text, answer, image };
  });
  const removed = original.flatMap((before, index) =>
    used.has(index) ? [] : [{ key: before.key ?? String(index + 1), before, after: undefined, text: true, answer: true, image: true }]);
  return [...matches.filter(row => !row.before || row.text || row.answer || row.image), ...removed];
}
