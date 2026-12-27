import { reactionFields } from "@/features/social/model";
import { z } from "zod";
import { proposalSchema, proposalQuestionSchema, questionDifficulty, type Proposal } from "./proposal.model";

const str = z.string().nullish();
const num = z.number().int().safe().nullish();
export const submissionStatus = z.enum(["PENDING", "REVIEWING", "RESOLVED"]);
export const statusLabels = { PENDING: "Chờ duyệt", REVIEWING: "Đang duyệt", RESOLVED: "Đã xử lý" };
export const submissionFilters = z.object({ subject_id: z.number().int().positive().safe().optional(),
  q: z.string().trim().max(200).optional(), status: submissionStatus.optional() });
export type SubmissionFilters = z.infer<typeof submissionFilters>;
const option = z.object({ key: str, text: str, is_correct: z.boolean().nullish(), media_url: str, media_id: num });
export const submissionQuestion = z.object({
  topic_id: num, topic_name: str, difficulty: questionDifficulty.nullish(),
  question_id: num, content: str, image_urls: z.array(z.string()).nullish(), options: z.array(option).nullish(),
  explanation: str, source: z.enum(["LLM", "HOMO_SAPIENS"]).nullish(), confidence_score: z.number().nullish(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).nullish(),
  rejection_code: z.enum(["DUPLICATE", "INCORRECT_ANSWER", "AMBIGUOUS_OR_INCOMPLETE", "OUT_OF_SCOPE", "LOW_QUALITY", "OTHER", "UNSPECIFIED", "AUTO_REJECTED_ON_COMPLETION"]).nullish(),
  rejection_reason: str, comment_count: num, ...reactionFields, rating_count: num,
});
export type QuestionStatus = NonNullable<z.infer<typeof submissionQuestion>["status"]>;
export const questionStatusLabels: Record<QuestionStatus, string> = { PENDING: "Chờ duyệt", APPROVED: "Đã duyệt", REJECTED: "Bị từ chối" };
export const rejectionLabels: Record<NonNullable<z.infer<typeof submissionQuestion>["rejection_code"]>, string> = {
  DUPLICATE: "Trùng lặp", INCORRECT_ANSWER: "Sai đáp án", AMBIGUOUS_OR_INCOMPLETE: "Chưa rõ hoặc còn thiếu",
  OUT_OF_SCOPE: "Ngoài phạm vi", LOW_QUALITY: "Chất lượng thấp", OTHER: "Khác", UNSPECIFIED: "Chưa phân loại",
  AUTO_REJECTED_ON_COMPLETION: "Tự động từ chối khi chốt kết quả",
};
/** Counts per review status, taken from the statuses the backend returns for each question. */
export function questionStatusCounts(questions: { status?: QuestionStatus | null }[]) {
  const counts = { total: questions.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
  for (const q of questions) if (q.status) counts[q.status]++;
  return counts;
}
const fields = {
  session_id: num, session_code: str, title: str, content: str, subject_id: num, subject_name: str, subject_code: str,
  course_class_id: num, class_code: str, semester_id: num, semester_name: str,
  status: submissionStatus.nullish(), created_at: str, comment_count: num, ...reactionFields,
};
export const submissionSummary = z.object({ ...fields, question_counts: num, approved_question_count: num });
export const submissionDetail = z.object({ ...fields, reviewed_by_lecturer: str, reviewed_at: str, questions: z.array(submissionQuestion).nullish() });
export const submissionsPage = z.object({ contents: z.array(submissionSummary).nullish(), pagination: z.object({
  before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish(),
}).nullish() });
export type SubmissionDetail = z.infer<typeof submissionDetail>;
export type SubmissionSummary = z.infer<typeof submissionSummary>;
export type EditProposal = Omit<Proposal, "questions"> & { questions: (Proposal["questions"][number] & { question_id?: number })[] };
export function mayManageSubmission(item: Pick<SubmissionDetail, "status"> | null | undefined) { return item?.status === "PENDING"; }

export function prefillSubmission(item: SubmissionDetail): EditProposal {
  if (!mayManageSubmission(item)) throw new Error("Chỉ sửa được đề xuất đang chờ duyệt.");
  if (!item.course_class_id || !item.questions) throw new Error("Đề xuất này thiếu dữ liệu nên chưa mở được để sửa. Vui lòng thử lại sau.");
  return {
    title: item.title ?? "", content: item.content ?? "", course_class_id: item.course_class_id,
    // source_url is absent from detail DTO: never fabricate or overwrite it with an empty value.
    questions: item.questions.map(q => {
      if (!q.question_id || q.source == null || q.confidence_score == null || !q.options) throw new Error("Đề xuất này thiếu dữ liệu nên chưa mở được để sửa. Vui lòng thử lại sau.");
      return { question_id: q.question_id, content: q.content ?? "", media_urls: q.image_urls ?? undefined,
        difficulty: q.difficulty ?? undefined,
        ...(q.topic_id != null && { topic_id: q.topic_id, originalTopic: { id: q.topic_id, name: q.topic_name ?? undefined } }),
        explanation: q.explanation ?? undefined, llm_generated: q.source === "LLM", confidence: q.confidence_score,
        options: q.options.map(o => {
          if (o.key == null || o.is_correct == null) throw new Error("Đề xuất này thiếu dữ liệu nên chưa mở được để sửa. Vui lòng thử lại sau.");
          return { key: o.key, text: o.text ?? "", is_correct: o.is_correct, media_url: o.media_url ?? undefined, media_id: o.media_id ?? undefined };
        }) };
    }),
  };
}
const updateQuestion = proposalQuestionSchema.omit({ llm_generated: true }).extend({
  clear_topic: z.literal(true).optional(),
  question_id: z.number().int().positive().safe().nullable(), source: z.enum(["LLM", "HOMO_SAPIENS"]),
});
export const submissionUpdateSchema = z.object({ title: z.string(), content: z.string().optional(),
  source_url: z.string().optional(),
  course_class_id: z.number().int().positive().safe(), questions: z.array(updateQuestion).min(3).max(2147483647) });
export function mapSubmissionUpdate(draft: EditProposal) {
  const clean = proposalSchema.parse(draft);
  return submissionUpdateSchema.parse({ title: clean.title, content: clean.content, course_class_id: clean.course_class_id,
    ...(clean.source_url !== undefined && { source_url: clean.source_url }),
    questions: clean.questions.map((q, i) => {
      const { llm_generated, topic_id, ...rest } = q;
      const original = draft.questions[i];
      // Omitting both fields preserves even a retired topic when editing unrelated content.
      const topicChange = topic_id === original?.originalTopic?.id ? {}
        : topic_id == null ? { clear_topic: true } : { topic_id };
      return { ...rest, ...topicChange, question_id: original?.question_id ?? null, source: llm_generated ? "LLM" : "HOMO_SAPIENS" };
    }) });
}
export function nextSubmissionCursor(page: Pick<z.infer<typeof submissionsPage>, "pagination">, previous?: number) {
  const after = page.pagination?.after;
  return page.pagination?.has_next === true && after != null && after > 0 && after !== previous ? after : undefined;
}
