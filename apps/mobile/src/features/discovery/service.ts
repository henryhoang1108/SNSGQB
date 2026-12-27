import { errorMessage } from "@/utils/errors";
import { z } from "zod";
import { api, request, ApiError } from "@/api/client";
import { useNetworkStore, OfflineError } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { id, searchType, searchPageSchema, notificationPageSchema, readAck, type SearchType } from "./model";
export function assertDiscoveryOwner(owner: string) {
  if (owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
  if (useNetworkStore.getState().online === false) throw new OfflineError();
}
export function parseResponse<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.output<S> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Không đọc được dữ liệu. Vui lòng thử lại.", 200);
  return parsed.data;
}
export async function searchSystem(owner: string, term: string, type: SearchType, after?: number, signal?: AbortSignal) {
  assertDiscoveryOwner(owner); const query = term.trim(); if (!query) throw new Error("Nhập từ khóa tìm kiếm."); searchType.parse(type);
  const raw = await api.get<unknown>("/search", { query, type, limit: 10, ...(after == null ? {} : { after }) }, { signal });
  assertDiscoveryOwner(owner); return parseResponse(searchPageSchema, raw);
}
export async function getNotifications(owner: string, after?: number, signal?: AbortSignal) {
  assertDiscoveryOwner(owner);
  if (after != null) id.parse(after);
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
      if (result.notification_id != null && result.notification_id !== notificationId) throw new ApiError("INVALID_RESPONSE", "Dữ liệu nhận về chưa khớp. Vui lòng tải lại.", 200);
      return result;
    }
    return null;
  } finally { writing.delete(owner); }
}
export function discoveryError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Bạn cần đăng nhập để dùng chức năng này.";
    if (error.status === 403) return "Bạn không có quyền truy cập tài nguyên này.";
    if (["NETWORK", "TIMEOUT"].includes(error.code)) return "Kết nối bị gián đoạn. Tải lại dữ liệu để kiểm tra trạng thái trước khi thử tiếp.";
  }
  return errorMessage(error, "Không tải được dữ liệu.");
}

const savedSearchSchema = z.object({ saved_search_id: id, query_text: z.string(), last_searched_at: z.string().nullish() });
export const savedSearchesSchema = z.object({ saved_searches: z.array(savedSearchSchema).nullish(), trending_searches: z.array(z.string()).nullish() });
export type SavedSearch = z.infer<typeof savedSearchSchema>;
export async function getSavedSearches(owner: string, signal?: AbortSignal) {
  assertDiscoveryOwner(owner);
  const raw = await api.get<unknown>("/search/saved", undefined, { signal });
  assertDiscoveryOwner(owner); return parseResponse(savedSearchesSchema, raw);
}
/** Only for confirmed searches (Enter, or opening a result); live typing must not call this. */
export async function recordSearch(owner: string, term: string) {
  assertDiscoveryOwner(owner); const query = term.trim();
  if (query.length < 2 || query.length > 200) return;
  await request<unknown>("/search/saved", { method: "POST", body: { query }, skipRefresh: true });
}
export async function deleteSavedSearch(owner: string, savedId: number) {
  assertDiscoveryOwner(owner);
  await request<unknown>(`/search/saved/${id.parse(savedId)}`, { method: "DELETE", skipRefresh: true });
}
