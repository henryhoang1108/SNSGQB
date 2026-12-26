import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { OfflineError } from "@/store/network.store";
import { isFriendlyText } from "@/utils/errors";
import { assertReviewer } from "./service";
import { refineId, refineRequest, refineResponse, type RefineRequest } from "./ai-refine.model";

const inFlight = new Set<string>();
export const AI_TIMEOUT_MS = 180_000;

export async function refineQuestion(owner: string, questionId: number, input: RefineRequest) {
  assertReviewer(owner);
  const path = `/questions/${refineId.parse(questionId)}/ai-refine`;
  const body = refineRequest.parse(input);
  const key = `${owner}:${questionId}`;
  if (inFlight.has(key)) throw new ApiError("REFINE_PENDING", "Câu hỏi này đang được tinh chỉnh.", 0);
  inFlight.add(key);
  try {
    // An expired access token is renewed first (a 401 means the AI never ran, so retrying is safe), and the
    // LLM plus the BTProp hallucination audit routinely take longer than the default 30 s timeout.
    const raw = await api.post<unknown>(path, body, { timeoutMs: AI_TIMEOUT_MS }).catch((error: unknown) => {
      // Developer-only trace so a failing AI call can be diagnosed from the Metro log; never shown to users.
      if (__DEV__ && error instanceof ApiError) console.warn("[ai-refine]", error.status, error.code, error.message);
      throw error;
    });
    assertReviewer(owner);
    const response = refineResponse.safeParse(raw);
    if (!response.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi tinh chỉnh không hợp lệ.", 200);
    return response.data;
  } finally {
    inFlight.delete(key);
  }
}

export function refineError(error: unknown) {
  if (error instanceof OfflineError) return "Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.";
  if (!(error instanceof ApiError)) return "Chưa gửi được yêu cầu tinh chỉnh. Kiểm tra nội dung rồi thử lại.";
  if (error.status === 409 || error.code === "SESSION_REVIEW_FINALIZED") return "Phiên đã chốt kết quả duyệt. Không thể tinh chỉnh thêm.";
  if (error.status === 404 || ["2001", "QUESTION_NOT_FOUND"].includes(error.code)) return "Không tìm thấy câu hỏi.";
  if (error.status === 403) return error.code === "2006" || error.code === "REVIEW_PERMISSION_DENIED"
    ? "Bạn không có quyền duyệt câu hỏi này."
    : "Yêu cầu bị từ chối. Kiểm tra quyền duyệt và nội dung lời nhắc.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.";
  if (error.code === "REFINE_PENDING") return "Câu hỏi này đang được tinh chỉnh. Vui lòng chờ.";
  if (error.code === "SESSION_CHANGED") return "Phiên đăng nhập đã thay đổi.";
  if (error.code === "INVALID_RESPONSE") return "Không đọc được kết quả từ AI. Vui lòng thử lại.";
  if (error.status === 400) return "Yêu cầu tinh chỉnh không hợp lệ. Kiểm tra nội dung rồi thử lại.";
  if (error.code === "TIMEOUT") return "AI phản hồi quá lâu (hơn 3 phút). Bấm thử lại sẽ gửi một yêu cầu mới; nên viết yêu cầu ngắn gọn hơn.";
  if (error.code === "NETWORK") return "Mất kết nối mạng khi đang chờ AI. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.";
  if (error.status >= 500) return isFriendlyText(error.message) ? error.message : "Dịch vụ AI đang bận hoặc tạm lỗi. Vui lòng thử lại sau ít phút.";
  if (error.status === 0) return "Chưa nhận được kết quả từ AI. Thử lại sẽ gửi một yêu cầu mới.";
  return "Không thể tinh chỉnh lúc này. Vui lòng thử lại.";
}

export function isRefinementUnavailable(error: unknown) {
  return error instanceof ApiError && ([401, 404, 409].includes(error.status) ||
    ["2001", "QUESTION_NOT_FOUND", "SESSION_REVIEW_FINALIZED", "2006", "REVIEW_PERMISSION_DENIED", "SESSION_CHANGED"].includes(error.code));
}

const applyResponse = z.object({ question_id: refineId.nullish(), status: z.string().nullish() });
export type ApplyDecision = { editLogId: number; approve: boolean; acknowledged?: boolean };

/** POST /questions/{id}/ai-apply: write the AI version into the question, or discard it. */
export async function applyRefinement(owner: string, questionId: number, decision: ApplyDecision) {
  assertReviewer(owner);
  const body = { edit_log_id: refineId.parse(decision.editLogId), approve: decision.approve,
    ...(decision.acknowledged ? { audit_acknowledged: true } : {}) };
  const raw = await api.post<unknown>(`/questions/${refineId.parse(questionId)}/ai-apply`, body);
  assertReviewer(owner);
  const parsed = applyResponse.safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi không hợp lệ.", 200);
  return parsed.data;
}

export function applyError(error: unknown) {
  if (error instanceof OfflineError) return "Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.";
  if (!(error instanceof ApiError)) return "Chưa xử lý được bản AI. Vui lòng thử lại.";
  if (error.status === 422) return "Bản AI có cảnh báo kiểm định. Hãy xác nhận đã tự rà soát rồi áp dụng lại.";
  if (error.status === 412) return "Câu hỏi đã thay đổi sau khi gửi yêu cầu. Hãy tinh chỉnh lại để có bản mới.";
  if (error.status === 409) return "Phiên đã chốt hoặc bản AI này đã được xử lý.";
  if (error.status === 404) return "Không tìm thấy câu hỏi.";
  if (error.status === 403) return "Bạn không có quyền duyệt câu hỏi này.";
  if (error.status === 400) return "Không tìm thấy bản chỉnh sửa AI này.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.";
  return "Chưa xử lý được bản AI. Vui lòng thử lại.";
}
