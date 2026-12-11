import { reactionFields, reactionType } from "@/features/social/model";
import { z } from "zod";
import { submissionFilters, submissionsPage } from "@/features/questionbank/submissions.model";
const str = z.string().nullish();
const num = z.number().int().safe().nullish();
export const practiceCatalogFilters = submissionFilters.pick({ subject_id: true }).extend({ q: z.string().trim().max(120).optional() });
export type PracticeCatalogFilters = z.infer<typeof practiceCatalogFilters>;
const practiceSet = z.object({ session_id: z.number().int().safe().positive().nullish(), session_code: str, title: str, content: str,
  subject_name: str, subject_code: str, question_counts: num, created_at: str,
  react_count: num, my_reaction: reactionType.nullish(), comment_count: num });
export const practiceCatalogPage = z.object({ contents: z.array(practiceSet).nullish(), pagination: submissionsPage.shape.pagination });
const practiceQuestionFields = z.object({
  question_id: num, question_code: str, content: str, image_urls: z.array(z.string()).nullish(),
  options: z.array(z.object({ key: str, text: str, is_correct: z.boolean().nullish(), media_url: str, media_id: num })).nullish(),
  source: z.enum(["LLM", "HOMO_SAPIENS"]).nullish(), created_at: str, updated_at: z.string().datetime({ offset: true }).nullish(),
  my_interaction: z.object({ answered: z.boolean().nullish(), rated: z.boolean().nullish(), reported: z.boolean().nullish(),
    my_rating: z.number().nullish(), rating_comment: str, my_reaction: reactionType.nullish() }).nullish(),
  hidden_fields: z.object({ correct_answer: str, explanation: str, was_correct: z.boolean().nullish(),
    question_updated_since_answer: z.boolean().nullish(), selected_options: z.array(z.object({ key: str, text: str })).nullish() }).nullish(),
  ...reactionFields, comment_count: num, rating_count: num,
});
export const practiceQuestionSchema = practiceQuestionFields.transform((question): z.infer<typeof practiceQuestionFields> => {
  if (question.my_interaction?.answered === true) return question;
  const { hidden_fields, ...visible } = question;
  if (visible.options) visible.options = visible.options.map(({ is_correct, ...option }) => option);
  return visible;
});
export const sessionQuestionsSchema = z.object({ ...reactionFields, session_id: num, session_code: str, title: str, content: str,
  subject_id: num, subject_name: str, subject_code: str, created_at: str, total_questions: num,
  questions: z.array(practiceQuestionSchema).nullish() });
export const answerRequestSchema = z.object({ selected_options: z.array(z.string().min(1)).min(1, "Chọn ít nhất một phương án"),
  question_updated_at: z.string().datetime({ offset: true }).optional() });
export const answerResponseSchema = z.object({ is_correct: z.boolean().nullish(), correct_answer: str, explanation: str });
export const rateRequestSchema = z.object({ rating: z.number().int().min(0).max(4), comment: z.string().max(500, "Nhận xét tối đa 500 ký tự").optional() });
export const rateResponseSchema = z.object({ new_avg_rating: z.number().nullish(), new_rating_count: num });
export const reportRequestSchema = z.object({ description: z.string().trim().min(1, "Nhập mô tả lỗi").max(500, "Mô tả tối đa 500 ký tự") });
export const statisticsSchema = z.object({ total_answer: num, correct_rate: z.number().nullish(),
  option_distribution: z.record(z.number().int().safe()).nullish(), rating_summary: z.object({
    avg_rating: z.number().nullish(), total_ratings: num, distribution: z.record(z.number().int().safe()).nullish(),
  }).nullish() });
export const ratingsSchema = z.object({ items: z.array(z.object({ user_id: num, reviewer_name: str, rating: z.number().nullish(), comment: str, created_at: str })).nullish(),
  pagination: z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish() });
export type PracticeQuestion = z.infer<typeof practiceQuestionSchema>;
export type AnswerResult = z.infer<typeof answerResponseSchema>;
export function toggleAnswer(selected: string[], key: string) {
  return selected.includes(key) ? selected.filter(v => v !== key) : [...selected, key];
}
export function mapAnswer(question: PracticeQuestion, selected: string[]) {
  if (question.my_interaction?.answered !== false) throw new Error("Câu đã trả lời hoặc chưa xác định trạng thái. Hãy tải lại dữ liệu.");
  const keys = question.options?.map(o => o.key) ?? [];
  if (!keys.length || keys.some(key => !key?.trim()) || new Set(keys).size !== keys.length || selected.some(key => !keys.includes(key))) {
    throw new Error("Phương án không hợp lệ. Hãy tải lại câu hỏi.");
  }
  return answerRequestSchema.parse({ selected_options: [...new Set(selected)], ...(question.updated_at ? { question_updated_at: question.updated_at } : {}) });
}
export function visibleResult(question: PracticeQuestion, result?: AnswerResult) {
  if (question.my_interaction?.answered !== true || !question.hidden_fields) return result ?? null;
  return { is_correct: question.hidden_fields.was_correct, correct_answer: question.hidden_fields.correct_answer, explanation: question.hidden_fields.explanation };
}

/** Question keys of `option.key` that the backend says are correct, e.g. "A,B" -> ["A", "B"]. */
export function correctKeys(answer?: string | null) {
  return (answer ?? "").split(/[,;\s]+/).map(k => k.trim()).filter(Boolean);
}
