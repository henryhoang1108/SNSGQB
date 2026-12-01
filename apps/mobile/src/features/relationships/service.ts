import { z } from "zod";
import { searchSystem } from "@/features/discovery/service";
import { api, ApiError, request } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { blockedPage, friendsPage, receivedPage, sentPage, followersPage, followingPage, publicUserSchema, relationshipStatsSchema, friendshipAck, followAck, blockAck, type RelationAction, type RelationList } from "./model";
import { blockPageProgress, type RelationPageParam } from "./pagination";
import { recordBlock, useBlockState } from "./block-state";
export function assertRelationOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}
function validId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID người dùng không hợp lệ."); }
function parse<T>(schema: z.ZodType<T>, raw: unknown): T { const result = schema.safeParse(raw); if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi quan hệ người dùng không hợp lệ.", 200); return result.data; }
export async function searchUsers(owner: string, term: string, after?: number, signal?: AbortSignal) {
  assertRelationOwner(owner); return searchSystem(owner, term, "USER", after, signal);
}
export async function getPublicUser(owner: string, id: number, signal?: AbortSignal) {
  assertRelationOwner(owner); validId(id);
  if (useBlockState.getState().owner === owner && useBlockState.getState().blocked[id]) throw new ApiError("BLOCKED", "Bạn đã chặn tài khoản này. Bỏ chặn để xem hồ sơ.", 403);
  const raw = await api.get<unknown>(`/users/${id}`, undefined, { signal }); assertRelationOwner(owner);
  const profile = parse(publicUserSchema, raw);
  if (profile.user_id != null && profile.user_id !== id) throw new ApiError("INVALID_RESPONSE", "Hồ sơ không khớp ID yêu cầu.", 200);
  return profile;
}
export async function getRelationshipStats(owner: string, id: number, signal?: AbortSignal) {
  assertRelationOwner(owner); validId(id);
  if (id !== useAuthStore.getState().user?.userId && useBlockState.getState().owner === owner && useBlockState.getState().blocked[id]) {
    throw new ApiError("BLOCKED", "Bạn đã chặn tài khoản này. Bỏ chặn để xem thống kê quan hệ.", 403);
  }
  const raw = await api.get<unknown>(`/users/${id}/relationship-stats`, undefined, { signal }); assertRelationOwner(owner);
  const stats = parse(relationshipStatsSchema, raw);
  if (stats.user_id != null && stats.user_id !== id) throw new ApiError("INVALID_RESPONSE", "Thống kê quan hệ không khớp ID yêu cầu.", 200);
  return stats;
}
export const listPaths = { friends: "/friendships", received: "/friendships/requests/received", sent: "/friendships/requests/sent", following: "/follows/following", followers: "/follows/followers", blocked: "/blocks" } as const;
export async function getRelationList(owner: string, kind: RelationList, page?: RelationPageParam, signal?: AbortSignal) {
  assertRelationOwner(owner);
  const blockRevision = useBlockState.getState().revision;
  const pagination = typeof page === "string" ? { cursor: page } : { after: page };
  const raw = await api.get<unknown>(listPaths[kind], { limit: 20, ...(page === undefined ? {} : pagination) }, { signal }); assertRelationOwner(owner);
  switch (kind) {
    case "friends": return { kind, data: parse(friendsPage, raw) } as const;
    case "received": return { kind, data: parse(receivedPage, raw) } as const;
    case "sent": return { kind, data: parse(sentPage, raw) } as const;
    case "following": return { kind, data: parse(followingPage, raw) } as const;
    case "followers": return { kind, data: parse(followersPage, raw) } as const;
    case "blocked": {
      const data = parse(blockedPage, raw);
      if (!Array.isArray(data.items) || (!("next_cursor" in data) && typeof data.pagination?.has_next !== "boolean")) throw new ApiError("BLOCK_UNKNOWN", "Phản hồi danh sách chặn chưa đầy đủ.", 0);
      if (data.items.some(item => item.user_id == null || !Number.isSafeInteger(item.user_id) || item.user_id <= 0)) throw new ApiError("BLOCK_UNKNOWN", "Danh sách chặn thiếu mã người dùng hợp lệ. Vui lòng tải lại.", 0);
      const observation: { blockRevision?: number } = { blockRevision };
      return { kind, data, ...observation } as const;
    }
  }
}
export function mapRelationAction(action: RelationAction, id: number) {
  validId(id);
  const mapping = {
    request: { path: "/friendships/request", method: "POST", body: { addressee_id: id } },
    accept: { path: "/friendships/accept", method: "POST", body: { requester_id: id } },
    decline: { path: "/friendships/decline", method: "POST", body: { requester_id: id } },
    cancel: { path: `/friendships/requests/sent/${id}`, method: "DELETE" },
    unfriend: { path: `/friendships/${id}`, method: "DELETE" },
    follow: { path: `/follows/${id}`, method: "POST" }, unfollow: { path: `/follows/${id}`, method: "DELETE" },
    block: { path: `/blocks/${id}`, method: "POST" }, unblock: { path: `/blocks/${id}`, method: "DELETE" },
  } as const;
  return mapping[action];
}
const pending = new Set<string>();
export async function mutateRelationship(owner: string, id: number, action: RelationAction) {
  assertRelationOwner(owner); validId(id);
  if (useAuthStore.getState().user?.userId === id) throw new ApiError("SELF", "Không thể tương tác quan hệ với chính mình.", 400);
  const key = `${owner}:${id}`; if (pending.has(key)) throw new Error("Quan hệ đang được xử lý. Vui lòng chờ."); pending.add(key); let sent = false;
  try {
    if (action === "request") {
      const profile = await getPublicUser(owner, id); assertRelationOwner(owner);
      if (profile.role != null && profile.role !== useAuthStore.getState().user?.role) throw new ApiError("ROLE", "Chỉ gửi lời mời kết bạn với tài khoản cùng vai trò.", 403);
    }
    const mapped = mapRelationAction(action, id);
    sent = true;
    const raw = await request<unknown>(mapped.path, { method: mapped.method, body: "body" in mapped ? mapped.body : undefined, skipRefresh: true }); assertRelationOwner(owner);
    if (action === "request" || action === "accept") return { action, data: parse(friendshipAck, raw) };
    if (action === "follow" || action === "unfollow") return { action, data: parse(followAck, raw) };
    if (action === "block" || action === "unblock") {
      const data = parse(blockAck, raw);
      if (data.blocked != null && data.blocked !== (action === "block")) throw new ApiError("UNCERTAIN", "Trạng thái chặn chưa khớp. Hãy tải lại.", 0);
      recordBlock(owner, id, action === "block", true); return { action, data };
    }
    return { action };
  } catch (error) {
    if (sent && error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Kết quả quan hệ chưa xác định do phản hồi không hợp lệ.", 0);
    throw error;
  } finally { pending.delete(key); }
}

export class BlockVerificationError extends ApiError {
  readonly blockVerificationFailed = true;
  constructor(error: unknown) {
    super(error instanceof ApiError ? error.code : "BLOCK_UNKNOWN",
      error instanceof Error ? error.message : "Chưa xác minh được danh sách chặn.",
      error instanceof ApiError ? error.status : 0);
  }
}

/** Walk every blocked-list page before a direct interaction; partial absence is not permission. */
async function checkBlockedList(owner: string, userId: number | undefined, signal?: AbortSignal) {
  assertRelationOwner(owner);
  if (userId !== undefined) validId(userId);
  const revision = useBlockState.getState().revision;
  let cursor: RelationPageParam | undefined; const used: RelationPageParam[] = [];
  for (let i = 0; i < 100; i++) {
    const page = await getRelationList(owner, "blocked", cursor, signal).catch(error => { throw new BlockVerificationError(error); });
    assertRelationOwner(owner);
    if (revision !== useBlockState.getState().revision) throw new ApiError("BLOCK_UNKNOWN", "Quan hệ chặn vừa thay đổi. Vui lòng thử lại sau khi đồng bộ.", 0);
    if (userId === undefined && page.data.items?.length) return true;
    if (userId !== undefined && page.data.items?.some(row => "user_id" in row && row.user_id === userId)) {
      recordBlock(owner, userId, true);
      throw new ApiError("BLOCKED", "Bạn đã chặn tài khoản này.", 403);
    }
    const progress = blockPageProgress(page.data, cursor, used);
    if (progress.state === "complete") {
      if (userId !== undefined) recordBlock(owner, userId, false);
      return false;
    }
    if (progress.state !== "more") break;
    cursor = progress.next;
    used.push(cursor);
  }
  throw new ApiError("BLOCK_UNKNOWN", "Chưa xác minh được danh sách chặn đầy đủ. Hãy tải lại.", 0);
}
export async function assertNotBlocked(owner: string, userId: number, signal?: AbortSignal) {
  await checkBlockedList(owner, userId, signal);
}
export function hasBlockedUsers(owner: string, signal?: AbortSignal) {
  return checkBlockedList(owner, undefined, signal);
}
export function relationshipError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "ROLE" || error.code === "SELF") return error.message;
    if (["NETWORK", "TIMEOUT", "UNCERTAIN"].includes(error.code)) return "Kết quả có thể chưa xác định do kết nối/phản hồi gián đoạn. Tải lại trạng thái trước khi thử tiếp; không tự gửi lại.";
    if (error.status === 401) return "Phiên backend chưa có hoặc đã hết hạn. Cần khôi phục phiên được cấp hợp lệ.";
    if (error.status === 403) return "Backend từ chối: tài khoản không hoạt động, quan hệ bị chặn hoặc thao tác không đủ quyền/cùng vai trò.";
    if (error.status === 404) return "Không tìm thấy tài khoản hoặc quan hệ/lời mời hiện không còn tồn tại.";
    if (error.status === 409) return "Quan hệ đã thay đổi, lời mời đang chờ/đã được chấp nhận hoặc người dùng đã bị chặn. Hãy tải lại dữ liệu.";
  }
  return error instanceof Error ? error.message : "Không thực hiện được thao tác quan hệ.";
}
