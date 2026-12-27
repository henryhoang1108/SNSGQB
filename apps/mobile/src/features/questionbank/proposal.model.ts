import { z } from "zod";

const text = z.string().trim().min(1, "Không được để trống");
export const questionDifficulty = z.enum(["UNCLASSIFIED", "EASY", "MEDIUM", "HARD"]);
export const difficultyLabels = { UNCLASSIFIED: "Chưa phân loại", EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };
export const proposalQuestionSchema = z.object({
  topic_id: z.number().int().positive().safe().optional(),
  difficulty: questionDifficulty.optional(),
  content: text, explanation: z.string().optional(), media_urls: z.array(z.string()).optional(),
  options: z.array(z.object({ key: text, text: z.string().trim(), is_correct: z.boolean(), media_url: z.string().optional(), media_id: z.number().int().positive().safe().optional() })).min(1, "Cần ít nhất một phương án")
    .superRefine((options, ctx) => {
      options.forEach((o, i) => {
        if (!o.text && !o.media_url && o.media_id == null) ctx.addIssue({ code: "custom", path: [i, "text"], message: "Nhập nội dung hoặc thêm ảnh" });
      });
      if (!options.some(o => o.is_correct)) ctx.addIssue({ code: "custom", message: "Chọn ít nhất một đáp án đúng" });
      if (new Set(options.map(o => o.key)).size !== options.length) ctx.addIssue({ code: "custom", message: "Ký hiệu phương án phải khác nhau" });
    }),
  llm_generated: z.boolean(), confidence: z.number({ invalid_type_error: "Nhập độ tự tin từ 0 đến 4" }).min(0).max(4),
});
export const proposalSchema = z.object({
  title: text, content: z.string().optional(), source_url: z.string().optional(),
  course_class_id: z.number().int().positive().safe(),
  questions: z.array(proposalQuestionSchema).min(3, "Mỗi đề xuất cần ít nhất 3 câu hỏi").max(2147483647),
});
export type DraftQuestion = z.infer<typeof proposalQuestionSchema> & { originalTopic?: { id: number; name?: string } };
export type Proposal = Omit<z.infer<typeof proposalSchema>, "questions"> & { questions: DraftQuestion[] };
export const proposalResponseSchema = z.object({
  session_id: z.number().int().safe().optional(), session_code: z.string().optional(),
  subject_id: z.number().int().safe().optional(), course_class_id: z.number().int().safe().optional(),
  semester_name: z.string().optional(), question_count: z.number().int().optional(),
  status: z.enum(["PENDING", "REVIEWING", "RESOLVED"]).optional(), created_at: z.string().datetime({ offset: true }).optional(),
});
export function newQuestion(): DraftQuestion {
  return { content: "", explanation: "", llm_generated: false, confidence: 3,
    options: ["A", "B", "C", "D"].map(key => ({ key, text: "", is_correct: false })) };
}
