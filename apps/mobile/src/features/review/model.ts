import { z } from "zod";
import { reactionFields } from "@/features/social/model";
import { proposalQuestionSchema } from "@/features/questionbank/proposal.model";
import { submissionQuestion, submissionStatus } from "@/features/questionbank/submissions.model";

const id = z.number().int().positive().safe();
const num = z.number().int().safe().nullish();
const str = z.string().nullish();
export const reviewFilters = z.object({
  course_class_id: id.optional(), q: z.string().trim().optional(),
  sort_by: z.enum(["created_at", "title", "id"]).optional(), limit: z.number().int().min(1).max(50).default(10),
  after: id.optional(), before: id.optional(),
}).refine(v => v.after == null || v.before == null, "Chỉ dùng một chiều phân trang.");
export type ReviewFilters = z.input<typeof reviewFilters>;

const summary = z.object({
  session_id: num, topic: str, subject_id: num, subject_code: str, course_class_id: num, class_code: str,
  semester_id: num, semester_name: str, title: str, content: str, created_at: str,
  author: z.object({ full_name: str }).nullish(), status: submissionStatus.nullish(),
});
export const reviewPage = z.object({
  items: z.array(summary).nullish(),
  pagination: z.object({ before: num, after: num, has_next: z.boolean().nullish(), has_prev: z.boolean().nullish() }).nullish(),
});

export const duplicateMatch = submissionQuestion.pick({ question_id: true, content: true, image_urls: true, options: true, explanation: true });
const editSnapshot = submissionQuestion.pick({
  content: true, options: true, explanation: true, topic_id: true, difficulty: true, status: true,
  rejection_code: true, rejection_reason: true,
});
// Audit snapshots are free-form objects in OpenAPI, including edits made by older systems.
const logSnapshot = z.record(z.unknown()).transform(raw => {
  const fields: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(editSnapshot.shape)) {
    const value = schema.safeParse(raw[key]);
    if (value.success && value.data !== undefined) fields[key] = value.data;
  }
  return fields as z.infer<typeof editSnapshot>;
});
const editLog = z.object({
  edit_log_id: num, actor_type: str, actor_name: str, status: str, created_at: str,
  before_state: logSnapshot.nullish(), after_state: logSnapshot.nullish(), hallucination_audit: z.record(z.unknown()).nullish(),
});
export const reviewQuestion = duplicateMatch.extend({
  ...editSnapshot.shape, ...reactionFields, topic_name: str, correct_answer: str, quality_warning: str,
  duplicate_check_status: z.enum(["PENDING", "RETRY", "COMPLETE", "NEEDS_REVIEW"]).nullish(),
  can_retry_duplicate_check: z.boolean().nullish(), edit_log: editLog.nullish(),
});
const warning = z.object({
  question_id: num, question_index: num, similar_question_id: num,
  scope: z.enum(["SAME_SESSION", "QUESTION_BANK"]).nullish(), kind: z.enum(["EXACT", "ANSWER_CONFLICT", "SIMILAR"]).nullish(),
  similarity_score: z.number().nullish(), hamming_distance: num,
  tier: z.enum(["RULE_BASED", "TRIGRAM", "P_HASH", "TEXT_EMBEDDING", "IMAGE_EMBEDDING"]).nullish(), matched_snippet: str, media_url: str,
});
export const reviewDetail = z.object({
  ...reactionFields, subject_id: num, quality_warning: str, session_status: submissionStatus,
  items: z.array(reviewQuestion), duplicate_warnings: z.array(warning).nullish(),
});
export type ReviewDetail = z.infer<typeof reviewDetail>;
export type ReviewQuestion = z.infer<typeof reviewQuestion>;
export type DuplicateWarning = z.infer<typeof warning>;

export function questionWarnings(warnings: ReviewDetail["duplicate_warnings"], question: ReviewQuestion, index: number) {
  return warnings?.filter(w => w.question_id != null ? w.question_id === question.question_id : w.question_index === index) ?? [];
}
export function canRetryCheck(q: ReviewQuestion) {
  return q.status === "PENDING" && q.can_retry_duplicate_check === true;
}
export const editSchema = proposalQuestionSchema.pick({ topic_id: true, difficulty: true, content: true, explanation: true, options: true })
  .partial().extend({ clear_topic: z.boolean().optional(), auto_approve: z.boolean().optional() }).strict();
export type ReviewEdit = z.infer<typeof editSchema>;
export const editedQuestion = z.object({ question_id: id, status: submissionQuestion.shape.status, reviewed_by: num, reviewed_at: str });

export function editableOptions(q: ReviewQuestion): ReviewEdit["options"] {
  if (!q.options) return undefined;
  const keys = q.correct_answer?.split(",").map(key => key.trim()).filter(Boolean) ?? [];
  const options: NonNullable<ReviewEdit["options"]> = [];
  for (const o of q.options) {
    if (!o.key || (o.is_correct == null && !keys.length)) return undefined;
    options.push({ key: o.key, text: o.text ?? "", is_correct: o.is_correct ?? keys.includes(o.key),
      media_url: o.media_url ?? undefined, media_id: o.media_id ?? undefined });
  }
  return options;
}

export function reviewDraft(q: ReviewQuestion) {
  return { content: q.content ?? "", explanation: q.explanation ?? "", difficulty: q.difficulty ?? undefined,
    topic_id: q.topic_id ?? undefined, options: editableOptions(q), auto_approve: undefined as boolean | undefined };
}

export function changedReviewFields(initial: ReturnType<typeof reviewDraft>, draft: ReturnType<typeof reviewDraft>): ReviewEdit {
  const changes: ReviewEdit = {};
  if (initial.content !== draft.content) changes.content = draft.content;
  if (initial.explanation !== draft.explanation) changes.explanation = draft.explanation;
  if (initial.difficulty !== draft.difficulty) changes.difficulty = draft.difficulty;
  if (initial.topic_id !== draft.topic_id) {
    if (draft.topic_id == null) changes.clear_topic = true;
    else changes.topic_id = draft.topic_id;
  }
  if (initial.options !== draft.options && JSON.stringify(initial.options) !== JSON.stringify(draft.options)) changes.options = draft.options;
  if (draft.auto_approve != null) changes.auto_approve = draft.auto_approve;
  return changes;
}

export const rejectionCode = submissionQuestion.shape.rejection_code.unwrap().unwrap();
export const questionIds = z.array(id).min(1);
export const rejectSchema = z.object({ question_ids: questionIds, rejection_code: rejectionCode.optional(), reason: z.string().max(1000).optional() });
export const reviewAction = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("approve"), questionIds }),
  z.object({ kind: z.literal("reject"), body: rejectSchema }),
  z.object({ kind: z.literal("edit"), questionId: id, changes: editSchema }),
  z.object({ kind: z.literal("retry"), questionId: id }),
  z.object({ kind: z.literal("complete") }),
]);
export type ReviewAction = z.input<typeof reviewAction>;
