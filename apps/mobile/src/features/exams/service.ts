import { errorMessage } from "@/utils/errors";
import { z } from "zod";
import { api, ApiError, API_BASE_URL } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { teachingClasses } from "@/features/questionbank/teaching-classes.service";
import { bankSummarySchema, examDetailSchema, examFilters, examListSchema, exportOptionsSchema, exportResponseSchema,
  generateExamSchema, subjectExportOptions, type ExamFilters, type GenerateExam, type ExportOptions, type SubjectExportOptions } from "./model";
const exams = "/lecturer/exams";
export function isMissingExam(error: unknown) {
  return error instanceof ApiError && error.status === 400;
}
export function assertExamOwner(owner: string | null, lecturer = false) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
  if (lecturer && useAuthStore.getState().user?.role !== "LECTURER") throw new ApiError("FORBIDDEN", "Tạo và quản lý đề thi dành cho giảng viên.", 403);
}
function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw); if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi đề thi không hợp lệ.", 200); return result.data;
}
function checkId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Đường dẫn không hợp lệ. Hãy mở lại từ danh sách."); }
export async function loadExamClasses(owner: string, signal?: AbortSignal) {
  return teachingClasses(owner, { kind: "mine" }, signal);
}
export async function loadMyExams(owner: string, filters: ExamFilters = {}, signal?: AbortSignal) {
  assertExamOwner(owner, true);
  const raw = await api.get<unknown>(`${exams}/my-exams`, examFilters.parse(filters), { signal });
  assertExamOwner(owner, true); return parse(examListSchema, raw);
}
export async function loadExamBank(owner: string, subject: number, signal?: AbortSignal) {
  assertExamOwner(owner, true); checkId(subject);
  const raw = await api.get<unknown>(`${exams}/question-bank/${subject}/summary`, undefined, { signal });
  assertExamOwner(owner, true);
  const bank = parse(bankSummarySchema, raw);
  if (bank.subject_id != null && bank.subject_id !== subject) throw new ApiError("INVALID_RESPONSE", "Môn học phản hồi không khớp.", 200);
  return bank;
}
export async function loadExam(owner: string, id: number, signal?: AbortSignal) {
  assertExamOwner(owner, true); checkId(id);
  const raw = await api.get<unknown>(`${exams}/${id}`, undefined, { signal }); assertExamOwner(owner, true);
  const result = parse(examDetailSchema, raw);
  if (result.exam_id != null && result.exam_id !== id) throw new ApiError("INVALID_RESPONSE", "Dữ liệu nhận về chưa khớp. Vui lòng tải lại.", 200);
  return result;
}
const generating = new Set<string>();
export async function generateExam(owner: string, input: GenerateExam) {
  assertExamOwner(owner, true);
  if (generating.has(owner)) throw new Error("Đang tạo đề. Vui lòng chờ.");
  const body = generateExamSchema.parse(input); generating.add(owner); let submitted = false;
  try {
    const classes = await loadExamClasses(owner); assertExamOwner(owner, true);
    if (!body.class_ids.every(id => classes.some(c => c.course_class_id === id && c.subject_id === body.subject_id && c.active_semester !== false))) throw new ApiError("INVALID_CLASSES", "Chọn lớp hiện tại do bạn phụ trách, đúng môn học.", 400);
    submitted = true;
    const raw = await api.post<unknown>(`${exams}/generate`, body, { skipRefresh: true }); assertExamOwner(owner, true);
    return parse(examDetailSchema, raw);
  } catch (error) {
    if (submitted && error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Chưa chắc đề đã được tạo. Hãy kiểm tra danh sách đề trước khi tạo lại.", 0);
    throw error;
  } finally { generating.delete(owner); }
}
export async function requestExamExport(owner: string, id: number, options: ExportOptions, signal?: AbortSignal) {
  assertExamOwner(owner, true); checkId(id);
  return requestExport(owner, `${exams}/${id}/export`, exportOptionsSchema.parse(options), signal);
}
export async function requestSubjectExport(owner: string, subject: number, options: SubjectExportOptions, signal?: AbortSignal) {
  assertExamOwner(owner, true); checkId(subject);
  return requestExport(owner, "/lecturer/questions/export", { subject_id: subject, ...subjectExportOptions.parse(options) }, signal);
}
async function requestExport(owner: string, path: string, query: Record<string, number | string | boolean>, signal?: AbortSignal) {
  const raw = await api.get<unknown>(path, query, { signal, skipRefresh: true }); assertExamOwner(owner, true);
  const data = parse(exportResponseSchema, raw);
  const url = new URL(data.download_url);
  const localStorage = url.protocol === "http:" && API_BASE_URL?.startsWith("http://") && url.hostname === new URL(API_BASE_URL).hostname;
  if (url.username || url.password || (url.protocol !== "https:" && !localStorage)) throw new ApiError("INVALID_RESPONSE", "Đường dẫn tải tệp không hợp lệ.", 200);
  if (data.expires_at && Date.parse(data.expires_at) <= Date.now()) throw new Error("Liên kết export đã hết hạn. Hãy yêu cầu xuất lại.");
  return data;
}
export function examError(error: unknown, action: "read" | "generate" | "export" = "read") {
  if (error instanceof z.ZodError) return errorMessage(error, "Thông tin đề thi chưa hợp lệ.");
  if (error instanceof ApiError) {
    if (action === "generate" && ["TIMEOUT", "NETWORK", "UNCERTAIN"].includes(error.code)) return "Chưa xác nhận được kết quả tạo đề. Hãy tải lại danh sách đề trước khi tạo lại.";
    if (action === "export" && error.code === "1007") return "Không lưu được tệp xuất. Hãy thử lại sau.";
    if (action === "export" && error.code === "3025") return "Môn học chưa có câu hỏi để xuất.";
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    if (error.status === 403) return "Bạn chưa có quyền thực hiện thao tác này.";
    if (error.status === 404) return "Không tìm thấy đề hoặc tài nguyên tải đã hết hạn.";
  }
  return errorMessage(error, "Không thực hiện được yêu cầu đề thi.");
}
