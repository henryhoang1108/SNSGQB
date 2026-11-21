import { reactionFields } from "@/features/social/model";
import { z } from "zod";
import { proposalSchema, proposalQuestionSchema, type Proposal } from "./proposal.model";

const str = z.string().nullish();
const num = z.number().int().safe().nullish();
export const submissionStatus = z.enum(["PENDING", "REVIEWING", "RESOLVED"]);
const option = z.object({ key: str, text: str, is_correct: z.boolean().nullish(), media_url: str, media_id: num });
export const submissionQuestion = z.object({
  question_id: num, content: str, image_urls: z.array(z.string()).nullish(), options: z.array(option).nullish(),
  explanation: str, source: z.enum(["LLM", "HOMO_SAPIENS"]).nullish(), confidence_score: z.number().nullish(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).nullish(),
  rejection_code: z.enum(["DUPLICATE", "INCORRECT_ANSWER", "AMBIGUOUS_OR_INCOMPLETE", "OUT_OF_SCOPE", "LOW_QUALITY", "OTHER", "UNSPECIFIED", "AUTO_REJECTED_ON_COMPLETION"]).nullish(),
  rejection_reason: str, comment_count: num, ...reactionFields, rating_count: num,
});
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
  if (!mayManageSubmission(item)) throw new Error("Chỉ phiên PENDING được chỉnh sửa.");
  if (!item.course_class_id || !item.questions) throw new Error("Chi tiết thiếu lớp hoặc danh sách câu hỏi; không thể prefill an toàn.");
  return {
    title: item.title ?? "", content: item.content ?? "", course_class_id: item.course_class_id,
    // source_url is absent from detail DTO: never fabricate or overwrite it with an empty value.
    questions: item.questions.map(q => {
      if (!q.question_id || q.source == null || q.confidence_score == null || !q.options) throw new Error("Chi tiết câu hỏi thiếu ID/nguồn/độ tự tin/phương án. Không thể chỉnh sửa an toàn.");
      return { question_id: q.question_id, content: q.content ?? "", media_urls: q.image_urls ?? undefined,
        explanation: q.explanation ?? undefined, llm_generated: q.source === "LLM", confidence: q.confidence_score,
        options: q.options.map(o => {
          if (o.key == null || o.is_correct == null) throw new Error("Phương án thiếu ký hiệu hoặc đáp án đúng; không thể prefill an toàn.");
          return { key: o.key, text: o.text ?? "", is_correct: o.is_correct, media_url: o.media_url ?? undefined, media_id: o.media_id ?? undefined };
        }) };
    }),
  };
}
const updateQuestion = proposalQuestionSchema.omit({ llm_generated: true }).extend({
  question_id: z.number().int().positive().safe().nullable(), source: z.enum(["LLM", "HOMO_SAPIENS"]),
});
export const submissionUpdateSchema = z.object({ title: z.string(), content: z.string().optional(),
  course_class_id: z.number().int().positive().safe(), questions: z.array(updateQuestion).min(3).max(2147483647) });
export function mapSubmissionUpdate(draft: EditProposal) {
  const clean = proposalSchema.parse(draft);
  return submissionUpdateSchema.parse({ title: clean.title, content: clean.content, course_class_id: clean.course_class_id,
    questions: clean.questions.map((q, i) => {
      const { llm_generated, ...rest } = q;
      return { ...rest, question_id: draft.questions[i]?.question_id ?? null, source: llm_generated ? "LLM" : "HOMO_SAPIENS" };
    }) });
}
export function nextSubmissionCursor(page: z.infer<typeof submissionsPage>, previous?: number) {
  const after = page.pagination?.after;
  return page.pagination?.has_next === true && after != null && after > 0 && after !== previous ? after : undefined;
}
