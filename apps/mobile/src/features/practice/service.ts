import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { answerResponseSchema, mapAnswer, rateRequestSchema, rateResponseSchema, ratingsSchema, reportRequestSchema, sessionQuestionsSchema, statisticsSchema, type PracticeQuestion } from "./model";
import { DEMO_PRACTICE_SESSION, demoPracticeSession } from "./demo";

export function assertPracticeOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}
function idPath(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID không hợp lệ."); return id; }
function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi luyện tập không hợp lệ.", 200);
  return result.data;
}
export async function loadPracticeSession(owner: string, id: number, signal?: AbortSignal) {
  assertPracticeOwner(owner); idPath(id);
  if (DEMO_MODE) {
    if (id !== DEMO_PRACTICE_SESSION) throw new ApiError("404", "Chỉ phiên luyện tập minh họa có sẵn trong Demo.", 404);
    return demoPracticeSession();
  }
  const raw = await api.get<unknown>(`/sessions/${id}/questions`, undefined, { signal });
  assertPracticeOwner(owner); const data = parse(sessionQuestionsSchema, raw);
  if (data.session_id != null && data.session_id !== id) throw new ApiError("INVALID_RESPONSE", "ID phiên phản hồi không khớp.", 200);
  return data;
}
export async function loadQuestionStatistics(owner: string, id: number, signal?: AbortSignal) {
  assertPracticeOwner(owner); idPath(id);
  if (DEMO_MODE) return statisticsSchema.parse({}); // No invented interaction counts.
  const raw = await api.get<unknown>(`/questions/${id}/statistics`, undefined, { signal });
  assertPracticeOwner(owner); return parse(statisticsSchema, raw);
}
export async function loadQuestionRatings(owner: string, id: number, after?: number, signal?: AbortSignal) {
  assertPracticeOwner(owner); idPath(id);
  if (DEMO_MODE) return ratingsSchema.parse({ items: [], pagination: { has_next: false } });
  const raw = await api.get<unknown>(`/questions/${id}/ratings`, { limit: 10, ...(after == null ? {} : { after }) }, { signal });
  assertPracticeOwner(owner); return parse(ratingsSchema, raw);
}
export type PracticeAction = { kind: "answer"; question: PracticeQuestion; selected: string[] } | { kind: "rate"; rating: number; comment?: string } | { kind: "report"; description: string };
const inFlight = new Set<string>();
export async function sendPracticeAction(owner: string, questionId: number, action: PracticeAction) {
  assertPracticeOwner(owner); idPath(questionId);
  if (DEMO_MODE) throw new Error("Demo không gửi đáp án/đánh giá/báo lỗi. Cần Live Mode.");
  const lock = `${owner}:${questionId}:${action.kind}`;
  if (inFlight.has(lock)) throw new Error("Yêu cầu đang được gửi. Vui lòng chờ.");
  if (action.kind === "answer" && action.question.question_id !== questionId) throw new Error("ID câu hỏi không khớp.");
  const body = action.kind === "answer" ? mapAnswer(action.question, action.selected)
    : action.kind === "rate" ? rateRequestSchema.parse(action) : reportRequestSchema.parse(action);
  inFlight.add(lock);
  try {
    const raw = await request<unknown>(`/questions/${questionId}/${action.kind}`, { method: action.kind === "report" ? "PUT" : "POST", body, skipRefresh: true });
    assertPracticeOwner(owner);
    if (action.kind === "answer") return { kind: "answer" as const, data: parse(answerResponseSchema, raw) };
    if (action.kind === "rate") return { kind: "rate" as const, data: parse(rateResponseSchema, raw) };
    return { kind: "report" as const };
  } catch (error) {
    if (error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Kết quả chưa xác định do phản hồi không hợp lệ. Không tự gửi lại.", 0);
    throw error;
  } finally { inFlight.delete(lock); }
}
export function practiceError(error: unknown) {
  if (error instanceof ApiError) {
    if (["TIMEOUT", "NETWORK", "UNCERTAIN", "CANCELLED"].includes(error.code)) return "Kết quả chưa xác định do kết nối hoặc phản hồi gián đoạn. Không gửi lại ngay; hãy tải lại để kiểm tra trạng thái.";
    if (error.status === 401) return "Phiên backend chưa có hoặc đã hết hạn. Cần khôi phục phiên hợp lệ; yêu cầu không được tự gửi lại.";
    if (error.status === 403) return "Backend từ chối quyền truy cập hoặc phiên chưa xét duyệt. Không thể thực hiện thao tác này.";
    if (error.status === 404) return "Không tìm thấy phiên hoặc câu hỏi.";
    if (error.status === 409) return "Bạn đã trả lời câu này. Không được nộp lại; hãy tải lại để xem kết quả server cho phép.";
    if (error.status === 412) return "Câu hỏi đã thay đổi. Hãy tải lại câu hỏi, đọc lại và chọn đáp án mới.";
  }
  return error instanceof Error ? error.message : "Không thực hiện được yêu cầu.";
}
