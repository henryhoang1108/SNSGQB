import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { formatDateTime } from "@/utils/date-time";
import { errorMessage } from "@/utils/errors";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => formatDateTime(value) !== null);
const streak = z.number().int().nonnegative().safe();
const checkInStatus = z.object({
  today: day,
  current_streak: streak,
  has_checked_in_today: z.boolean(),
  last_check_in_date: day.nullish(),
});
const checkInReceipt = z.object({
  check_in_date: day,
  coin_earned: z.number().finite().nonnegative(),
  current_coin_balance: z.number().finite(),
  current_streak: streak,
  message: z.string().optional(),
});
export type CheckInStatus = z.infer<typeof checkInStatus>;

const path = "/games/check-in";
const submitting = new Set<string>();

function assertOwner(owner: string) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}

export async function getCheckInStatus(owner: string, signal?: AbortSignal) {
  assertOwner(owner);
  const raw = await api.get<unknown>(path, undefined, { signal });
  assertOwner(owner);
  const result = checkInStatus.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Không đọc được trạng thái điểm danh. Hãy thử tải lại.", 200);
  return result.data;
}

export async function submitCheckIn(owner: string) {
  assertOwner(owner);
  if (submitting.has(owner)) throw new ApiError("IN_FLIGHT", "Đang gửi điểm danh. Vui lòng chờ.", 0);
  submitting.add(owner);
  try {
    const raw = await api.post<unknown>(path, undefined, { skipRefresh: true });
    assertOwner(owner);
    const result = checkInReceipt.safeParse(raw);
    if (!result.success) throw new ApiError("INVALID_RESPONSE", "Chưa xác nhận được kết quả điểm danh. Hãy tải lại trạng thái.", 200);
    return result.data;
  } finally {
    submitting.delete(owner);
  }
}

// Swagger documents one HTTP 400 case for the bodyless POST: already checked in today.
export function alreadyCheckedIn(error: unknown) {
  return error instanceof ApiError && error.status === 400;
}

export function checkInError(error: unknown, writing = false) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để điểm danh.";
    if (error.status === 403) return "Tài khoản hiện tại không có quyền điểm danh.";
    if (error.status === 404) return "Không tìm thấy tài khoản để điểm danh. Hãy kiểm tra lại phiên đăng nhập.";
    if (writing && alreadyCheckedIn(error)) return "Bạn đã điểm danh hôm nay.";
    if (["NETWORK", "TIMEOUT"].includes(error.code) || error.status >= 500) {
      return writing ? "Chưa xác nhận được lượt điểm danh. Hãy tải lại trạng thái trước khi thử lại."
        : "Không tải được trạng thái điểm danh. Hãy kiểm tra mạng rồi thử lại.";
    }
  }
  return errorMessage(error, "Không thể hoàn tất điểm danh. Vui lòng thử lại.");
}
