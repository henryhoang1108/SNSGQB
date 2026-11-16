import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { reviewDetail, reviewPage, rejectSchema, type ReviewAction } from "./model";
export function assertReviewer(owner: string) {
  if (owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
  if (DEMO_MODE || useAuthStore.getState().user?.role !== "LECTURER") throw new ApiError("FORBIDDEN", "Xét duyệt chỉ dành cho giảng viên trong Live Mode.", 403);
}
function parse<T>(schema: z.ZodType<T>, raw: unknown): T { const result = schema.safeParse(raw); if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi xét duyệt không hợp lệ.", 200); return result.data; }
function id(value: number) { return z.number().int().positive().safe().parse(value); }
export async function getReviewable(owner: string, after?: number, signal?: AbortSignal) {
  assertReviewer(owner); const raw = await api.get<unknown>("/lecturer/sessions/reviewable", { limit: 10, ...(after == null ? {} : { after: id(after) }) }, { signal }); assertReviewer(owner); return parse(reviewPage, raw);
}
export async function getReview(owner: string, sessionId: number, signal?: AbortSignal) {
  assertReviewer(owner); const raw = await api.get<unknown>(`/lecturer/sessions/${id(sessionId)}`, undefined, { signal, skipRefresh: true }); assertReviewer(owner); return parse(reviewDetail, raw);
}
const locks = new Set<string>();
export async function writeReview(owner: string, sessionId: number, action: ReviewAction) {
  assertReviewer(owner); id(sessionId); const key = `${owner}:${sessionId}`;
  if (locks.has(key)) throw new Error("Phiên đang được xét duyệt. Vui lòng chờ."); locks.add(key);
  let sent = false;
  try {
    const body = action.kind === "complete" ? undefined : action.kind === "reject" ? rejectSchema.parse(action.body) : { question_ids: z.array(z.number().int().positive().safe()).min(1).parse(action.questionIds) };
    const current = await getReview(owner, sessionId); assertReviewer(owner);
    if (current.session_status === "RESOLVED") throw new ApiError("FINALIZED", "Phiên đã chốt; chỉ có thể xem.", 409);
    if (!current.items.length) throw new Error("Phiên chưa có câu hỏi.");
    if (body && !body.question_ids.every(q => current.items.some(item => item.question_id === q))) throw new Error("Câu hỏi không thuộc phiên đang xét duyệt.");
    sent = true;
    const raw = await api.post<unknown>(action.kind === "complete" ? `/lecturer/sessions/${sessionId}/complete-review` : `/lecturer/sessions/${action.kind}`, body, { skipRefresh: true }); assertReviewer(owner);
    if (action.kind === "approve") parse(z.object({ points_earned: z.number().nullish() }), raw);
  } catch (e) {
    if (sent && e instanceof ApiError && e.status >= 200 && e.status < 300) throw new ApiError("UNCERTAIN", "Chưa xác nhận kết quả duyệt. Tải lại trước khi thao tác tiếp.", 0);
    throw e;
  } finally { locks.delete(key); }
}
