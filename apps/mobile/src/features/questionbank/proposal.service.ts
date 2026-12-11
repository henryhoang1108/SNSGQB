import { errorMessage } from "@/utils/errors";
import { api, ApiError } from "@/api/client";
import { getEnrolledCourseClasses } from "./service";
import { questionBankScope } from "./selection.store";
import { proposalSchema, proposalResponseSchema, type Proposal } from "./proposal.model";
import { useProposalDraft } from "./proposal.store";
import { invalidateSubmissions } from "./submissions.cache";

const inFlight = new Set<string>();
export async function submitProposal(owner: string, input: Proposal, revision: number) {
  const assertOwner = () => {
    if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi", 0);
  };
  assertOwner();
  if (inFlight.has(owner)) throw new Error("Đề xuất đang được gửi. Vui lòng chờ.");
  const body = proposalSchema.parse(input);
  inFlight.add(owner);
  try {
    const classes = await getEnrolledCourseClasses();
    assertOwner();
    const selected = classes.find(c => c.course_class_id === body.course_class_id);
    if (!selected || selected.can_propose !== true) throw new ApiError("NOT_ELIGIBLE", "Lớp chưa được phép đề xuất. Hãy chọn lại lớp.", 403);
    // POST is never replayed: even automatic refresh/retry is disabled for this operation.
    const raw = await api.post<unknown>("/sessions/propose", body, { skipRefresh: true });
    assertOwner();
    const parsed = proposalResponseSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError("UNCERTAIN", "Chưa chắc đề xuất đã được gửi. Hãy kiểm tra mục Đề xuất của tôi trước khi gửi lại.", 0);
    const state = useProposalDraft.getState();
    if (state.owner === owner && state.revision === revision) state.clear();
    void invalidateSubmissions(owner);
    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError && error.status >= 200 && error.status < 300) {
      throw new ApiError("UNCERTAIN", "Chưa chắc đề xuất đã được gửi. Hãy kiểm tra mục Đề xuất của tôi trước khi gửi lại.", 0);
    }
    throw error;
  } finally { inFlight.delete(owner); }
}
export function proposalError(error: unknown) {
  if (error instanceof ApiError) {
    if (["TIMEOUT", "NETWORK", "UNCERTAIN", "CANCELLED"].includes(error.code)) return "Kết quả gửi chưa xác định do kết nối hoặc phản hồi bị gián đoạn. Bản nháp được giữ; không gửi lại ngay để tránh trùng phiên. Hãy kiểm tra với người quản lý.";
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi gửi; bản nháp vẫn được giữ.";
    if (error.status === 409) return "Phiên đề xuất vừa thay đổi hoặc đã được gửi. Không gửi lại ngay; hãy kiểm tra danh sách phiên.";
  }
  return errorMessage(error, "Không gửi được đề xuất. Bản nháp được giữ lại.");
}
