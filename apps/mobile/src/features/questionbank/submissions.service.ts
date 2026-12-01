import { api, ApiError, request } from "@/api/client";
import { z } from "zod";
import { questionBankScope } from "./selection.store";
import { mapSubmissionUpdate, mayManageSubmission, submissionDetail, submissionFilters, submissionsPage, type EditProposal, type SubmissionFilters } from "./submissions.model";

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi phiên đề xuất không hợp lệ.", 200);
  return result.data;
}
export function assertSubmissionScope(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}
export async function getMySubmissions(owner: string, after?: number, signal?: AbortSignal, filters: SubmissionFilters = {}) {
  assertSubmissionScope(owner);
  const raw = await api.get<unknown>("/sessions/my-submissions", { ...submissionFilters.parse(filters), limit: 10, after }, { signal });
  assertSubmissionScope(owner); return parse(submissionsPage, raw);
}
export async function getMySubmission(owner: string, id: number, signal?: AbortSignal) {
  assertSubmissionScope(owner);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Mã phiên không hợp lệ.");
  const raw = await api.get<unknown>(`/sessions/my-submissions/${id}`, undefined, { signal });
  assertSubmissionScope(owner);
  const detail = parse(submissionDetail, raw);
  if (detail.session_id != null && detail.session_id !== id) throw new ApiError("INVALID_RESPONSE", "Chi tiết trả về không khớp mã phiên.", 200);
  return detail;
}
const locks = new Set<string>();
export function submissionMutationError(error: unknown) {
  if (error instanceof ApiError) {
    if (["NETWORK", "TIMEOUT", "UNCERTAIN", "CANCELLED"].includes(error.code)) return "Kết quả sửa/xóa chưa xác định do kết nối hoặc phản hồi bị gián đoạn. Không gửi lại ngay; hãy tải lại chi tiết hoặc xác minh với người quản lý.";
    if (error.status === 401) return "Cần phiên backend hợp lệ. Yêu cầu sửa/xóa không được tự gửi lại.";
    if (error.status === 403) return `Backend từ chối: không có quyền hoặc phiên không còn được phép sửa/xóa. Đang làm mới dữ liệu. ${error.message}`;
    if (error.status === 404) return "Không tìm thấy phiên hoặc phiên đã bị xóa. Danh sách và chi tiết đang được làm mới.";
    if (error.status === 409) return `Phiên đã thay đổi hoặc có xung đột. Đang làm mới dữ liệu; nội dung sửa được giữ lại. ${error.message}`;
  }
  return error instanceof Error ? error.message : "Không thực hiện được thao tác. Không có dữ liệu nào bị xóa ở phía ứng dụng.";
}
export async function mutateSubmission(owner: string, id: number, draft?: EditProposal) {
  assertSubmissionScope(owner);
  const key = `${owner}:${id}`;
  if (locks.has(key)) throw new Error("Phiên đang được xử lý. Vui lòng chờ.");
  const payload = draft ? mapSubmissionUpdate(draft) : undefined;
  locks.add(key);
  try {
    const current = await getMySubmission(owner, id);
    assertSubmissionScope(owner);
    if (!mayManageSubmission(current)) throw new ApiError("STATE_CHANGED", "Phiên đã đổi trạng thái; chỉ phiên PENDING được sửa/xóa.", 409);
    // Explicitly disable token-refresh replay for both PUT and DELETE.
    await request<unknown>(`/sessions/my-submissions/${id}`, { method: draft ? "PUT" : "DELETE", body: payload, skipRefresh: true });
    assertSubmissionScope(owner);
  } catch (error) {
    if (error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Kết quả cập nhật/xóa chưa xác định. Không tự gửi lại.", 0);
    throw error;
  } finally { locks.delete(key); }
}
