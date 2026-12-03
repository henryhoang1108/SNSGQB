import { z } from "zod";
const id = z.number().int().positive().safe();
const str = z.string().nullish(); const num = z.number().int().safe().nullish();
const ratio = z.number({ invalid_type_error: "Nhập một số từ 0 đến 1." }).finite("Nhập một số từ 0 đến 1.").min(0, "Giá trị nhỏ nhất là 0.").max(1, "Giá trị lớn nhất là 1.");
const distribution = z.object({ easy: ratio.optional(), medium: ratio.optional(), hard: ratio.optional(), unclassified: ratio.optional() });
const sumsToOne = (values: (number | undefined)[]) => Math.abs(values.reduce<number>((sum, v) => sum + (v ?? 0), 0) - 1) <= 1e-6;
export const difficultySchema = distribution.refine(d => sumsToOne(Object.values(d)), "Tổng tỷ lệ độ khó phải bằng 1");
const topicKey = z.string().refine(key => key === "untagged" || (/^[1-9]\d*$/.test(key) && Number.isSafeInteger(Number(key))), "Chọn chủ đề của môn học");
const topicWeights = z.record(topicKey, ratio).refine(values => sumsToOne(Object.values(values)), "Tổng trọng số chủ đề phải bằng 1");
const examSubject = z.number({ invalid_type_error: "Chọn môn học để tạo đề.", required_error: "Chọn môn học để tạo đề." }).int().positive().safe();
export const generateExamSchema = z.object({ subject_id: examSubject, class_ids: z.array(id).min(1, "Chọn ít nhất một lớp"),
  title: z.string().optional(), question_count: z.number({ invalid_type_error: "Nhập số câu bằng chữ số." }).int("Số câu phải là số nguyên.").positive("Số câu phải là số nguyên dương").max(2147483647, "Số câu vượt quá giới hạn.").optional(),
  difficulty_distribution: difficultySchema.optional(), topic_weights: topicWeights.optional(),
  shuffle_options: z.boolean().optional(), include_answer_key: z.boolean().optional() });
export type GenerateExam = z.infer<typeof generateExamSchema>;
const statisticSchema = z.object({ easy_count: num, medium_count: num, hard_count: num, unclassified_count: num });
export const bankSummarySchema = z.object({ subject_id: id.nullish(), total_questions: num, statistic: statisticSchema.nullish(),
  topics: z.array(z.object({ topic_id: id.nullish(), topic_name: str, total_questions: num, statistic: statisticSchema.nullish() })).nullish() });
export type BankSummary = z.infer<typeof bankSummarySchema>;
const topicMatrixRow = z.object({ topic_id: id.nullish(), topic_name: str, requested_weight: ratio.nullish(), requested_count: num,
  actual_count: num, actual_by_difficulty: statisticSchema.nullish() });
export const examQuestionSchema = z.object({ order: num, question_id: num, content: str, image_urls: z.array(z.string()).nullish(),
  options: z.array(z.object({ key: str, text: str, media_url: str, is_correct: z.boolean().nullish() })).nullish(),
  difficulty: z.enum(["UNCLASSIFIED", "EASY", "MEDIUM", "HARD"]).nullish(), topic: str });
const fields = { exam_id: id.nullish(), title: str, subject_name: str, question_count: num, created_at: str, statistic: statisticSchema.nullish() };
export const examDetailSchema = z.object({ ...fields, questions: z.array(examQuestionSchema).nullish(),
  difficulty_matrix: z.object({ requested: distribution.nullish(), actual: statisticSchema.nullish() }).nullish(),
  topic_matrix: z.object({ rows: z.array(topicMatrixRow).nullish() }).nullish() });
export const examFilters = z.object({ subject_id: id.optional(), after: id.optional(), before: id.optional(),
  limit: z.number().int().min(1).max(20).default(10) }).refine(f => f.after == null || f.before == null, "Chọn một chiều phân trang");
export type ExamFilters = z.input<typeof examFilters>;
export const examListSchema = z.object({ items: z.array(z.object({ ...fields, download_url: str })).nullish(),
  pagination: z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish() });
export { lecturerClassSchema } from "@/features/questionbank/teaching-classes.model";
const format = z.enum(["pdf", "xlsx", "excel"]);
export const exportOptionsSchema = z.object({ format, include_answer_key: z.boolean() });
export const subjectExportOptions = z.object({ format, include_answer: z.boolean() });
export const exportResponseSchema = z.object({ download_url: z.string().url(),
  file_size_mb: z.number().nullish(), questions_count: num, expires_at: z.string().datetime({ offset: true }).nullish() });
export type ExamDetail = z.infer<typeof examDetailSchema>;
export type ExportOptions = z.infer<typeof exportOptionsSchema>;
export type SubjectExportOptions = z.infer<typeof subjectExportOptions>;
export interface GenerateForm { subjectId: number | null; classIds: number[]; title: string; count: string; useDifficulty: boolean; easy: string; medium: string; hard: string; unclassified: string; topics: { key: string; weight: string }[]; shuffle: boolean; answerKey: boolean }
function decimal(value: string) { return value.trim() ? Number(value.replace(",", ".")) : NaN; }
export function ratioProgress(inputs: readonly string[]) {
  const values = inputs.map(decimal);
  if (values.some(value => !ratio.safeParse(value).success)) {
    return { tone: "info", message: "Điền đủ các giá trị từ 0 đến 1 để tính tổng." } as const;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  const number = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 8 }).format(value);
  if (sumsToOne(values)) return { tone: "success", message: "Tổng bằng 1. Đã đủ." } as const;
  const remainder = number(Math.abs(1 - total));
  return total < 1
    ? { tone: total >= 0.9 ? "warning" : "info", message: `Tổng ${number(total)}/1 · Còn thiếu ${remainder}` } as const
    : { tone: "error", message: `Tổng ${number(total)}/1 · Vượt ${remainder}` } as const;
}
export function mapGenerateForm(form: GenerateForm): GenerateExam {
  const topic_weights: Record<string, number> = Object.create(null);
  for (const topic of form.topics) {
    const name = topic.key;
    if (Object.hasOwn(topic_weights, name)) throw new Error("Các chủ đề phải không trùng.");
    topic_weights[name] = decimal(topic.weight);
  }
  return generateExamSchema.parse({ subject_id: form.subjectId, class_ids: [...new Set(form.classIds)],
    ...(form.title.trim() ? { title: form.title.trim() } : {}), ...(form.count.trim() ? { question_count: decimal(form.count) } : {}),
    ...(form.useDifficulty ? { difficulty_distribution: { easy: decimal(form.easy), medium: decimal(form.medium), hard: decimal(form.hard), unclassified: decimal(form.unclassified) } } : {}),
    ...(form.topics.length ? { topic_weights } : {}), shuffle_options: form.shuffle, include_answer_key: form.answerKey });
}
