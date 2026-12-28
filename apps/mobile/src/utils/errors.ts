import { z } from "zod";
import { plainWording } from "./wording";

const fallback = "Không thể hoàn tất thao tác. Vui lòng thử lại.";
const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/iu;
/** Words and shapes that only make sense to developers: codes, ids, protocol and backend terms. */
const TECHNICAL = /\b(ID|API|HTTPS?|JWT|[Tt]oken|[Bb]ackend|[Ss]erver|WebSocket|[Ss]ocket|[Cc]ache|FID|DTO|JSON|[Ss]chema|endpoint|payload|null|undefined|NaN|[Ee]xception|SQL|stack|PENDING|REVIEWING|APPROVED|REJECTED|RESOLVED|prefill|snapshot|cursor|Zod|UUID|metadata)\b|[A-Z]{2,}_[A-Z_]{2,}|[a-z]+_[a-z_]+|#\d|[{}<>]|=>|\bat [\w.]+ \(/;

/** Request-level wording ("Tham số 'after' không đúng kiểu dữ liệu"): about how the app called the server, never something the user can act on. */
const REQUEST_DETAIL = /tham số|kiểu dữ liệu|định dạng tham|\bparam(eter)?s?\b|['"`][a-z][a-z0-9_]*['"`]/iu;

/** Server and library text is shown only when it reads as plain Vietnamese for end users. */
export function isFriendlyText(message: string) {
  const text = message.trim().normalize("NFC");
  return !!text && VIETNAMESE.test(text) && !TECHNICAL.test(text) && !REQUEST_DETAIL.test(text);
}
export function userFacingErrorText(message: string, replacement = fallback): string {
  const text = message.trim().normalize("NFC");
  return isFriendlyText(text) ? plainWording(text) : replacement;
}

export function validationMessage(issue: z.ZodIssue): string {
  if (issue.code === "invalid_type" && ["null", "undefined"].includes(issue.received)) return "Vui lòng điền hoặc chọn mục này.";
  return userFacingErrorText(issue.message, "Giá trị chưa hợp lệ. Vui lòng kiểm tra lại.");
}

/** The one sentence every screen shows when there is no network (same situation, same words). */
export const OFFLINE_MESSAGE = "Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.";

export function isOfflineError(error: unknown): boolean {
  if (!error) return false;
  if (isApiError(error) && (error.code === "NETWORK" || error.code === "TIMEOUT")) return true;
  if (error instanceof Error && (error.name === "OfflineError" || error.message.includes("Không có kết nối mạng"))) return true;
  return errorMessage(error, "") === OFFLINE_MESSAGE;
}

/** A plain-language message for any status the screen did not map itself. */
type ApiLike = { code: string; status: number; message: string };
/** Duck-typed so this file stays free of the network client (and its native imports). */
function isApiError(error: unknown): error is ApiLike {
  return error instanceof Error && error.name === "ApiError" && typeof (error as { status?: unknown }).status === "number";
}
export function statusMessage(error: ApiLike): string | null {
  if (["NETWORK", "TIMEOUT"].includes(error.code)) return "Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.";
  if (error.status === 401) return "Bạn đã bị đăng xuất. Vui lòng đăng nhập lại.";
  if (error.status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (error.status === 404) return "Nội dung không còn tồn tại hoặc đã bị gỡ.";
  if (error.status === 409) return "Dữ liệu vừa thay đổi. Hãy tải lại rồi thử lại.";
  if (error.status === 413) return "Tệp quá lớn.";
  if (error.status === 429) return "Bạn thao tác hơi nhanh. Vui lòng chờ một chút rồi thử lại.";
  if (error.status >= 500) return "Hệ thống đang bận. Vui lòng thử lại sau ít phút.";
  if (error.status === 400 || error.status === 422) return "Thông tin gửi đi chưa hợp lệ. Vui lòng kiểm tra lại.";
  return null;
}

export function errorMessage(error: unknown, replacement = fallback): string {
  if (error instanceof z.ZodError) {
    const own = error.issues.map(i => i.message).filter(isFriendlyText);
    return own.length === error.issues.length && own.length ? own.join("\n") : "Dữ liệu chưa hợp lệ. Vui lòng thử lại.";
  }
  if (isApiError(error)) return isFriendlyText(error.message) ? error.message.trim() : statusMessage(error) ?? replacement;
  return error instanceof Error ? userFacingErrorText(error.message, replacement) : replacement;
}
