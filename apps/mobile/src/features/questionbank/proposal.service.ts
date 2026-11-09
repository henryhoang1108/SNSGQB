import { api, ApiError } from "@/api/client";
import { DEMO_MODE } from "@/demo";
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
  if (DEMO_MODE) throw new Error("Demo không gửi API. Cần Live Mode để gửi thật.");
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
    if (!parsed.success) throw new ApiError("UNCERTAIN", "Server trả dữ liệu không hợp lệ; kết quả gửi chưa xác định. Không gửi lại ngay.", 0);
    const state = useProposalDraft.getState();
    if (state.owner === owner && state.revision === revision) state.clear();
    void invalidateSubmissions(owner);
    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError && error.status >= 200 && error.status < 300) {
      throw new ApiError("UNCERTAIN", "Phản hồi server chưa xác định kết quả gửi. Không gửi lại ngay.", 0);
    }
    throw error;
  } finally { inFlight.delete(owner); }
}
export function proposalError(error: unknown) {
  if (error instanceof ApiError) {
    if (["TIMEOUT", "NETWORK", "UNCERTAIN", "CANCELLED"].includes(error.code)) return "Kết quả gửi chưa xác định do kết nối hoặc phản hồi bị gián đoạn. Bản nháp được giữ; không gửi lại ngay để tránh trùng phiên. Hãy kiểm tra với người quản lý.";
    if (error.status === 401) return "Phiên hết hạn. Đăng nhập lại trước khi gửi; yêu cầu chưa được tự động gửi lại.";
    if (error.status === 409) return `Có xung đột dữ liệu. Không gửi lại ngay. ${error.message}`;
  }
  return error instanceof Error ? error.message : "Không gửi được đề xuất. Bản nháp được giữ lại.";
}
