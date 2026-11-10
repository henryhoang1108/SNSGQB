import { z } from "zod";
import { api, request, ApiError } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { useNetworkStore, OfflineError } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { id, searchType, searchPageSchema, notificationPageSchema, readAck, type SearchType } from "./model";
export function assertDiscoveryOwner(owner: string) {
  if (DEMO_MODE) throw new Error("Chức năng này cần Live Mode, không có dữ liệu mẫu.");
  if (owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
  if (useNetworkStore.getState().online === false) throw new OfflineError();
}
export function parseResponse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi backend không đúng định dạng.", 200);
  return parsed.data;
}
export async function searchSystem(owner: string, term: string, type: SearchType, after?: number, signal?: AbortSignal) {
  assertDiscoveryOwner(owner); const query = term.trim(); if (!query) throw new Error("Nhập từ khóa tìm kiếm."); searchType.parse(type);
  const raw = await api.get<unknown>("/search", { query, type, limit: 10, ...(after == null ? {} : { after }) }, { signal });
  assertDiscoveryOwner(owner); return parseResponse(searchPageSchema, raw);
}
export async function getNotifications(owner: string, after?: number, signal?: AbortSignal) {
  assertDiscoveryOwner(owner);
  const raw = await api.get<unknown>("/notifications", { limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertDiscoveryOwner(owner); return parseResponse(notificationPageSchema, raw);
}
const writing = new Set<string>();
export async function markNotifications(owner: string, notificationId?: number) {
  assertDiscoveryOwner(owner); if (notificationId != null) id.parse(notificationId);
  if (writing.has(owner)) throw new Error("Đang cập nhật thông báo. Vui lòng chờ.");
  writing.add(owner);
  try {
    const raw = await request<unknown>(notificationId == null ? "/notifications/read-all" : `/notifications/${notificationId}/read`, { method: "POST", skipRefresh: true });
    assertDiscoveryOwner(owner);
    if (notificationId != null) {
      const result = parseResponse(readAck, raw);
      if (result.notification_id != null && result.notification_id !== notificationId) throw new ApiError("INVALID_RESPONSE", "ID thông báo không khớp.", 200);
      return result;
    }
    return null;
  } finally { writing.delete(owner); }
}
export function discoveryError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Chưa có phiên backend khả dụng. Cần JWT được cấp hợp lệ để dùng chức năng này.";
    if (error.status === 403) return "Bạn không có quyền truy cập tài nguyên này.";
    if (["NETWORK", "TIMEOUT"].includes(error.code)) return "Kết nối bị gián đoạn. Tải lại dữ liệu để kiểm tra trạng thái trước khi thử tiếp.";
  }
  return error instanceof Error ? error.message : "Không tải được dữ liệu.";
}
