import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { demoExam, demoExamClasses } from "./demo";
import { examDetailSchema, examListSchema, exportOptionsSchema, exportResponseSchema, generateExamSchema, lecturerClassSchema, type GenerateExam, type ExportOptions } from "./model";
export function assertExamOwner(owner: string | null, lecturer = false) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
  if (lecturer && useAuthStore.getState().user?.role !== "LECTURER") throw new ApiError("FORBIDDEN", "Tạo và quản lý đề thi dành cho giảng viên.", 403);
}
function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw); if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi đề thi không hợp lệ.", 200); return result.data;
}
function checkId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID đề không hợp lệ."); }
export async function loadExamClasses(owner: string, signal?: AbortSignal) {
  assertExamOwner(owner); if (DEMO_MODE) return demoExamClasses(); assertExamOwner(owner, true);
  const raw = await api.get<unknown>("/lecturer/course-classes/my-classes", undefined, { signal });
  assertExamOwner(owner, true); return parse(z.array(lecturerClassSchema), raw);
}
export async function loadMyExams(owner: string, after?: number, signal?: AbortSignal) {
  assertExamOwner(owner); if (DEMO_MODE) return examListSchema.parse({ items: after ? [] : [demoExam()], pagination: { has_next: false } });
  assertExamOwner(owner, true);
  const raw = await api.get<unknown>("/exams/my-exams", { limit: 10, ...(after == null ? {} : { after }) }, { signal });
  assertExamOwner(owner, true); return parse(examListSchema, raw);
}
export async function loadExam(owner: string, id: number, signal?: AbortSignal) {
  assertExamOwner(owner); checkId(id);
  if (DEMO_MODE) { if (id !== 8501) throw new ApiError("404", "Không có đề demo này.", 404); return demoExam(); }
  assertExamOwner(owner, true);
  const raw = await api.get<unknown>(`/exams/${id}`, undefined, { signal }); assertExamOwner(owner, true);
  const result = parse(examDetailSchema, raw);
  if (result.exam_id != null && result.exam_id !== id) throw new ApiError("INVALID_RESPONSE", "ID đề phản hồi không khớp.", 200);
  return result;
}
const generating = new Set<string>();
export async function generateExam(owner: string, input: GenerateExam) {
  assertExamOwner(owner); if (DEMO_MODE) throw new Error("Demo không tạo đề trên server."); assertExamOwner(owner, true);
  if (generating.has(owner)) throw new Error("Đang tạo đề. Vui lòng chờ.");
  const body = generateExamSchema.parse(input); generating.add(owner); let submitted = false;
  try {
    const classes = await loadExamClasses(owner); assertExamOwner(owner, true);
    if (!body.class_ids.every(id => classes.some(c => c.course_class_id === id && c.subject_id === body.subject_id))) throw new ApiError("INVALID_CLASSES", "Chọn lớp hiện tại do bạn phụ trách, đúng môn học.", 400);
    submitted = true;
    const raw = await api.post<unknown>("/exams/generate", body, { skipRefresh: true }); assertExamOwner(owner, true);
    return parse(examDetailSchema, raw);
  } catch (error) {
    if (submitted && error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Server trả phản hồi không hợp lệ; kết quả tạo đề chưa xác định.", 0);
    throw error;
  } finally { generating.delete(owner); }
}
export async function requestExamExport(owner: string, id: number, options: ExportOptions, signal?: AbortSignal) {
  assertExamOwner(owner); checkId(id); if (DEMO_MODE) throw new Error("Demo không xuất hoặc tải file giả.");
  assertExamOwner(owner, true);
  const query = exportOptionsSchema.parse(options);
  const raw = await api.get<unknown>(`/exams/${id}/export`, query, { signal, skipRefresh: true }); assertExamOwner(owner, true);
  const data = parse(exportResponseSchema, raw);
  if (data.expires_at && Date.parse(data.expires_at) <= Date.now()) throw new Error("Liên kết export đã hết hạn. Hãy yêu cầu xuất lại.");
  return data;
}
export function examError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("\n");
  if (error instanceof ApiError) {
    if (["TIMEOUT", "NETWORK", "UNCERTAIN"].includes(error.code)) return "Kết quả yêu cầu chưa xác định do mạng/phản hồi gián đoạn. Không tự tạo đề lại; hãy tải lại danh sách trước.";
    if (error.status === 401) return "Phiên backend chưa có hoặc đã hết hạn. Cần khôi phục phiên hợp lệ; yêu cầu không tự gửi lại.";
    if (error.status === 403) return "Backend từ chối quyền. Tạo đề/danh sách đề của tôi dành cho giảng viên.";
    if (error.status === 404) return "Không tìm thấy đề hoặc tài nguyên tải đã hết hạn.";
  }
  return error instanceof Error ? error.message : "Không thực hiện được yêu cầu đề thi.";
}
