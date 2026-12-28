import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { canRetryCheck, duplicateMatch, editedQuestion, reviewAction, reviewDetail,
  reviewFilters, reviewPage, type ReviewAction, type ReviewFilters } from "./model";

export function assertReviewer(owner: string) {
  if (owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
  if (useAuthStore.getState().user?.role !== "LECTURER") throw new ApiError("FORBIDDEN", "Xét duyệt chỉ dành cho giảng viên.", 403);
}

function parse<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi xét duyệt không hợp lệ.", 200);
  return result.data;
}
const id = z.number().int().positive().safe();

export async function getReviewable(owner: string, filters: ReviewFilters | number = {}, signal?: AbortSignal) {
  assertReviewer(owner);
  const query = reviewFilters.parse(typeof filters === "number" ? { after: filters } : filters);
  const raw = await api.get<unknown>("/lecturer/sessions/reviewable", query, { signal });
  assertReviewer(owner);
  return parse(reviewPage, raw);
}

export async function getReview(owner: string, sessionId: number, signal?: AbortSignal) {
  assertReviewer(owner);
  const raw = await api.get<unknown>(`/lecturer/sessions/${id.parse(sessionId)}`, undefined, { signal, skipRefresh: true });
  assertReviewer(owner);
  return parse(reviewDetail, raw);
}

export async function getDuplicateMatches(owner: string, sessionId: number, questionId: number, signal?: AbortSignal) {
  assertReviewer(owner);
  const path = `/lecturer/sessions/${id.parse(sessionId)}/questions/${id.parse(questionId)}/duplicate-matches`;
  const raw = await api.get<unknown>(path, undefined, { signal });
  assertReviewer(owner);
  return parse(z.array(duplicateMatch), raw);
}

export const bankConflictRequest = z.object({
  action: z.enum(["WITHDRAW", "REQUEST_REVIEW"]),
  reason: z.string().trim().min(1, "Vui lòng nhập lý do xử lý mâu thuẫn.").max(500, "Lý do tối đa 500 ký tự."),
});
export type BankConflictInput = z.infer<typeof bankConflictRequest>;

export async function resolveBankConflict(owner: string, sessionId: number, questionId: number, matchId: number, input: BankConflictInput) {
  assertReviewer(owner);
  const body = bankConflictRequest.parse(input);
  const path = `/lecturer/sessions/${id.parse(sessionId)}/questions/${id.parse(questionId)}/duplicate-matches/${id.parse(matchId)}/resolve`;
  const key = `conflict:${owner}:${sessionId}:${questionId}:${matchId}`;
  if (locks.has(key)) throw new Error("Đang xử lý mâu thuẫn câu hỏi. Vui lòng chờ.");
  locks.add(key);
  try {
    await api.post(path, body, noReplay);
    assertReviewer(owner);
  } finally {
    locks.delete(key);
  }
}

const locks = new Set<string>();
const noReplay = { skipRefresh: true };
export async function writeReview(owner: string, sessionId: number, input: ReviewAction) {
  assertReviewer(owner);
  id.parse(sessionId);
  const action = reviewAction.parse(input);
  const key = `${owner}:${sessionId}`;
  if (locks.has(key)) throw new Error("Đề xuất đang được xét duyệt. Vui lòng chờ.");
  locks.add(key);
  let sent = false;
  try {
    const current = await getReview(owner, sessionId);
    assertReviewer(owner);
    if (current.session_status === "RESOLVED" && action.kind !== "complete")
      throw new ApiError("SESSION_REVIEW_FINALIZED", "Đề xuất đã chốt kết quả xét duyệt.", 409);
    if (current.session_status !== "RESOLVED" && !current.items.length) throw new Error("Đề xuất chưa có câu hỏi.");
    const requireMember = (questionId: number) => {
      const q = current.items.find(item => item.question_id === questionId);
      if (!q) throw new Error("Câu hỏi không thuộc đề xuất đang xét duyệt.");
      return q;
    };

    switch (action.kind) {
      case "edit": {
        requireMember(action.questionId);
        sent = true;
        const raw = await api.put<unknown>(`/lecturer/questions/${action.questionId}`, action.changes, noReplay);
        const edited = parse(editedQuestion, raw);
        if (edited.question_id !== action.questionId) throw new ApiError("INVALID_RESPONSE", "Sai mã câu hỏi.", 200);
        break;
      }
      case "retry":
        if (!canRetryCheck(requireMember(action.questionId))) throw new Error("Câu hỏi chưa đủ điều kiện dò trùng lại.");
        sent = true;
        await api.post(`/lecturer/questions/${action.questionId}/retry-duplicate-check`, undefined, noReplay);
        break;
      case "approve":
      case "reject": {
        const body = action.kind === "approve" ? { question_ids: action.questionIds } : action.body;
        body.question_ids.forEach(requireMember);
        sent = true;
        const raw = await api.post<unknown>(`/lecturer/sessions/${action.kind}`, body, noReplay);
        if (action.kind === "approve") parse(z.object({ points_earned: z.literal(0) }), raw);
        break;
      }
      case "complete":
        sent = true;
        await api.post(`/lecturer/sessions/${sessionId}/complete-review`, undefined, noReplay);
        break;
    }
    assertReviewer(owner);
  } catch (e) {
    assertReviewer(owner);
    if (sent && e instanceof ApiError && e.status >= 200 && e.status < 300)
      throw new ApiError("UNCERTAIN", "Chưa xác nhận kết quả duyệt. Tải lại trước khi thao tác tiếp.", 0);
    throw e;
  } finally {
    locks.delete(key);
  }
}
