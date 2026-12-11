import { errorMessage } from "@/utils/errors";
import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { answerResponseSchema, mapAnswer, rateRequestSchema, rateResponseSchema, ratingsSchema, reportRequestSchema, sessionQuestionsSchema, statisticsSchema, type PracticeQuestion } from "./model";
import { practiceCatalogFilters, practiceCatalogPage, type PracticeCatalogFilters } from "./model";
import { usePracticeState } from "./practice.store";
import { useAuthStore } from "@/store/auth.store";

export function assertPracticeOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}
function idPath(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Đường dẫn không hợp lệ. Hãy mở lại từ danh sách."); return id; }
function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi luyện tập không hợp lệ.", 200);
  return result.data;
}
export async function loadPracticeCatalog(owner: string, filters: PracticeCatalogFilters = {}, after?: number, signal?: AbortSignal) {
  assertPracticeOwner(owner);
  const raw = await api.get<unknown>("/sessions/practice-catalog", { ...practiceCatalogFilters.parse(filters), after, limit: 10 }, { signal });
  assertPracticeOwner(owner);
  return parse(practiceCatalogPage, raw);
}
export async function loadPracticeSession(owner: string, id: number, signal?: AbortSignal) {
  assertPracticeOwner(owner); idPath(id);
  const previous = usePracticeState.getState();
  const raw = await api.get<unknown>(`/sessions/${id}/questions`, undefined, { signal });
  assertPracticeOwner(owner); const data = parse(sessionQuestionsSchema, raw);
  if (data.session_id != null && data.session_id !== id) throw new ApiError("INVALID_RESPONSE", "Dữ liệu nhận về chưa khớp. Vui lòng tải lại.", 200);
  if (previous.owner === owner && !signal?.aborted) {
    for (const q of data.questions ?? []) {
      const key = `${id}:${q.question_id}`;
      const prior = previous.answers[key];
      if (prior?.blocked !== "uncertain" && prior?.blocked !== "stale") continue;
      const state = usePracticeState.getState();
      const answered = q.my_interaction?.answered;
      // Only a read started after this failed submission can establish its outcome.
      if (state.answers[key] !== prior || answered == null) continue;
      if (!answered && prior.blocked === "stale" && q.updated_at != null && q.updated_at === prior.version) continue;
      state.set(owner, key, { blocked: answered ? "answered" : undefined, version: q.updated_at,
        selected: prior.version === q.updated_at ? prior.selected : [], result: undefined });
    }
  }
  return data;
}
export async function loadQuestionStatistics(owner: string, id: number, signal?: AbortSignal) {
  assertPracticeOwner(owner); idPath(id);
  const raw = await api.get<unknown>(`/questions/${id}/statistics`, undefined, { signal });
  assertPracticeOwner(owner); return parse(statisticsSchema, raw);
}
export async function loadQuestionRatings(owner: string, id: number, after?: number, signal?: AbortSignal) {
  assertPracticeOwner(owner); idPath(id);
  if (after != null) idPath(after);
  const raw = await api.get<unknown>(`/questions/${id}/ratings`, { limit: 10, ...(after == null ? {} : { after }) }, { signal });
  assertPracticeOwner(owner); return parse(ratingsSchema, raw);
}
export type PracticeAction = { kind: "answer"; question: PracticeQuestion; selected: string[] } | { kind: "rate"; rating: number; comment?: string } | { kind: "report"; description: string };
const inFlight = new Set<string>();

const errorReviewRequest = z.object({ is_comfirmed: z.boolean(), notes: z.string().trim().optional() }).strict();
export type ErrorReviewDecision = z.input<typeof errorReviewRequest>;
const errorReviewMessages: Readonly<Record<number, string>> = {
  400: "Đánh giá này không phải là báo lỗi hợp lệ.",
  401: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.",
  403: "Bạn không có quyền thẩm định báo lỗi này.",
  404: "Không tìm thấy câu hỏi hoặc đánh giá.",
};

export async function reviewQuestionError(owner: string, questionId: number, ratingUserId: number, decision: ErrorReviewDecision) {
  assertPracticeOwner(owner);
  if (useAuthStore.getState().user?.role !== "LECTURER") {
    throw new ApiError("FORBIDDEN", errorReviewMessages[403]!, 403);
  }
  idPath(questionId);
  idPath(ratingUserId);
  const { is_comfirmed, notes } = errorReviewRequest.parse(decision);
  const key = `review-error:${owner}:${questionId}:${ratingUserId}`;
  if (inFlight.has(key)) throw new Error("Đang gửi quyết định thẩm định. Vui lòng chờ.");
  inFlight.add(key);
  try {
    const raw = await request<unknown>(`/questions/${questionId}/ratings/${ratingUserId}/review-error`, {
      method: "POST", body: { is_comfirmed, ...(notes ? { notes } : {}) }, skipRefresh: true,
    });
    assertPracticeOwner(owner);
    const response = z.string().safeParse(raw);
    if (!response.success) {
      throw new ApiError("UNCERTAIN", "Chưa xác nhận được quyết định. Hãy tải lại dữ liệu trước khi gửi lại.", 200);
    }
    return response.data;
  } catch (error) {
    if (error instanceof ApiError && errorReviewMessages[error.status]) {
      throw new ApiError(error.code, errorReviewMessages[error.status]!, error.status);
    }
    throw error;
  } finally {
    inFlight.delete(key);
  }
}

export async function sendPracticeAction(owner: string, questionId: number, action: PracticeAction) {
  assertPracticeOwner(owner); idPath(questionId);
  const lock = `${owner}:${questionId}:${action.kind}`;
  if (inFlight.has(lock)) throw new Error("Yêu cầu đang được gửi. Vui lòng chờ.");
  if (action.kind === "answer" && action.question.question_id !== questionId) throw new Error("Dữ liệu nhận về chưa khớp. Vui lòng tải lại.");
  const body = action.kind === "answer" ? mapAnswer(action.question, action.selected)
    : action.kind === "rate" ? rateRequestSchema.parse(action) : reportRequestSchema.parse(action);
  inFlight.add(lock);
  try {
    const raw = await request<unknown>(`/questions/${questionId}/${action.kind}`, { method: action.kind === "report" ? "PUT" : "POST", body, skipRefresh: true });
    assertPracticeOwner(owner);
    if (action.kind === "answer") return { kind: "answer" as const, data: parse(answerResponseSchema, raw) };
    if (action.kind === "rate") return { kind: "rate" as const, data: parse(rateResponseSchema, raw) };
    parse(z.null().nullish(), raw);
    return { kind: "report" as const };
  } catch (error) {
    if (error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Kết quả chưa xác định do phản hồi không hợp lệ. Không tự gửi lại.", 0);
    throw error;
  } finally { inFlight.delete(lock); }
}
export function answerFailureBlock(error: unknown) {
  if (!(error instanceof ApiError)) return undefined;
  if (error.status === 409) return "answered";
  if (error.status === 412) return "stale";
  if (["TIMEOUT", "NETWORK", "UNCERTAIN", "CANCELLED"].includes(error.code)) return "uncertain";
  return undefined;
}

export function practiceError(error: unknown) {
  if (error instanceof ApiError) {
    if (["TIMEOUT", "NETWORK", "UNCERTAIN", "CANCELLED"].includes(error.code)) return "Kết quả chưa xác định do kết nối gián đoạn. Hãy tải lại để kiểm tra trạng thái.";
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    if (error.status === 403) return "Tài khoản chưa có quyền thực hiện thao tác này hoặc phiên câu hỏi chưa được chốt.";
    if (error.status === 404) return "Không tìm thấy phiên hoặc câu hỏi.";
    if (error.status === 409) return "Bạn đã trả lời câu này. Hãy tải lại để xem kết quả.";
    if (error.status === 412) return "Câu hỏi đã thay đổi. Hãy tải lại câu hỏi, đọc lại và chọn đáp án mới.";
  }
  return errorMessage(error, "Không thực hiện được yêu cầu.");
}
