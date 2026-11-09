import { z } from "zod";
const id = z.number().int().positive().safe();
const str = z.string().nullish(); const num = z.number().int().safe().nullish();
export const difficultySchema = z.object({ easy: z.number().min(0).max(1), medium: z.number().min(0).max(1), hard: z.number().min(0).max(1), unclassified: z.number().min(0).max(1) })
  .refine(d => Math.abs(d.easy + d.medium + d.hard + d.unclassified - 1) < 1e-6, "Tổng tỷ lệ độ khó phải bằng 1");
export const generateExamSchema = z.object({ subject_id: id, class_ids: z.array(id).min(1, "Chọn ít nhất một lớp"),
  title: z.string().optional(), question_count: z.number().int().positive("Số câu phải là số nguyên dương").max(2147483647).optional(),
  difficulty_distribution: difficultySchema.optional(), topic_weights: z.record(z.number().finite()).optional(),
  shuffle_options: z.boolean().optional(), include_answer_key: z.boolean().optional() });
export type GenerateExam = z.infer<typeof generateExamSchema>;
const statisticSchema = z.object({ easy_count: num, medium_count: num, hard_count: num, unclassified_count: num });
export const examQuestionSchema = z.object({ order: num, question_id: num, content: str, image_urls: z.array(z.string()).nullish(),
  options: z.array(z.object({ key: str, text: str, media_url: str, is_correct: z.boolean().nullish() })).nullish(),
  difficulty: z.enum(["UNCLASSIFIED", "EASY", "MEDIUM", "HARD"]).nullish(), topic: str });
const fields = { exam_id: id.nullish(), title: str, subject_name: str, question_count: num, created_at: str, statistic: statisticSchema.nullish() };
export const examDetailSchema = z.object({ ...fields, questions: z.array(examQuestionSchema).nullish() });
export const examListSchema = z.object({ items: z.array(z.object({ ...fields, download_url: str })).nullish(),
  pagination: z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish() });
export const lecturerClassSchema = z.object({ course_class_id: id.nullish(), class_code: str, subject_id: id.nullish(), subject_name: str, subject_code: str,
  semester_id: num, semester_name: str, active_semester: z.boolean().nullish(), lecturer_id: num, lecturer_name: str, total_students: num, created_at: str });
export const exportOptionsSchema = z.object({ format: z.enum(["pdf", "xlsx"]), include_answer_key: z.boolean(), paper_size: z.literal("A4") });
export const exportResponseSchema = z.object({ download_url: z.string().url().refine(value => new URL(value).protocol === "https:" && !new URL(value).username && !new URL(value).password, "URL tải phải dùng HTTPS"),
  file_size_mb: z.number().nullish(), questions_count: num, expires_at: z.string().datetime({ offset: true }).nullish() });
export type ExamDetail = z.infer<typeof examDetailSchema>;
export type ExportOptions = z.infer<typeof exportOptionsSchema>;
export interface GenerateForm { subjectId: number | null; classIds: number[]; title: string; count: string; useDifficulty: boolean; easy: string; medium: string; hard: string; unclassified: string; topics: { name: string; weight: string }[]; shuffle: boolean; answerKey: boolean }
function decimal(value: string) { return value.trim() ? Number(value.replace(",", ".")) : NaN; }
export function mapGenerateForm(form: GenerateForm): GenerateExam {
  const topic_weights: Record<string, number> = Object.create(null);
  for (const topic of form.topics) {
    const name = topic.name.trim();
    if (!name || Object.hasOwn(topic_weights, name)) throw new Error("Tên chủ đề phải có nội dung và không trùng.");
    const weight = decimal(topic.weight); if (!Number.isFinite(weight)) throw new Error("Trọng số chủ đề phải là số hữu hạn.");
    topic_weights[name] = weight;
  }
  return generateExamSchema.parse({ subject_id: form.subjectId, class_ids: [...new Set(form.classIds)],
    ...(form.title.trim() ? { title: form.title.trim() } : {}), ...(form.count.trim() ? { question_count: decimal(form.count) } : {}),
    ...(form.useDifficulty ? { difficulty_distribution: { easy: decimal(form.easy), medium: decimal(form.medium), hard: decimal(form.hard), unclassified: decimal(form.unclassified) } } : {}),
    ...(form.topics.length ? { topic_weights } : {}), shuffle_options: form.shuffle, include_answer_key: form.answerKey });
}
