import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { canWriteLecturerNote, commentPageSchema, commentSchema, commentWriteSchema, feedPageSchema, isMine, lecturerNoteSchema, postPageSchema, postSchema, postWriteSchema, reactionResponseSchema, reactionType, type Comment, type PostWrite } from "./model";
import { assertNotBlocked } from "@/features/relationships/service";
export function assertSocialOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
  if (DEMO_MODE) throw new Error("Social Feed chỉ dùng Live Mode. Tắt Demo và đăng nhập tài khoản backend.");
}
function validId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID không hợp lệ."); }
function parse<T>(schema: z.ZodType<T>, raw: unknown): T { const result = schema.safeParse(raw); if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi mạng xã hội không hợp lệ.", 200); return result.data; }
export async function getSocialFeed(owner: string, after?: number, signal?: AbortSignal) {
  assertSocialOwner(owner); const raw = await api.get<unknown>("/activity-feeds", { limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertSocialOwner(owner); return parse(feedPageSchema, raw);
}
export async function getPost(owner: string, id: number, signal?: AbortSignal) {
  assertSocialOwner(owner); validId(id); const raw = await api.get<unknown>(`/posts/${id}`, undefined, { signal }); assertSocialOwner(owner);
  const data = parse(postSchema, raw); if (data.post_id != null && data.post_id !== id) throw new ApiError("INVALID_RESPONSE", "ID bài viết không khớp.", 200); return data;
}
export type PostCollection = { kind: "mine" } | { kind: "user"; userId: number } | { kind: "videos"; subjectId?: number };
export async function getPostCollection(owner: string, collection: PostCollection, after?: number, signal?: AbortSignal) {
  assertSocialOwner(owner); if (after != null) validId(after);
  let path: string; let subject: { subject_id?: number } = {};
  if (collection.kind === "mine") path = "/posts/me";
  else if (collection.kind === "user") {
    validId(collection.userId);
    if (collection.userId !== useAuthStore.getState().user?.userId) { await assertNotBlocked(owner, collection.userId, signal); assertSocialOwner(owner); }
    path = `/users/${collection.userId}/posts`;
  } else { path = "/video-posts"; if (collection.subjectId != null) { validId(collection.subjectId); subject = { subject_id: collection.subjectId }; } }
  const raw = await api.get<unknown>(path, { limit: collection.kind === "videos" ? 2 : 10, ...(after == null ? {} : { after }), ...subject }, { signal });
  assertSocialOwner(owner); const data = parse(postPageSchema, raw);
  if (collection.kind !== "videos") {
    const expected = collection.kind === "mine" ? useAuthStore.getState().user?.userId : collection.userId;
    if (data.items?.some(post => post.author?.user_id != null && post.author.user_id !== expected)) throw new ApiError("INVALID_RESPONSE", "Danh sách không khớp tác giả được yêu cầu.", 200);
  }
  return data;
}
export async function getComments(owner: string, postId: number, parentId?: number, after?: number, signal?: AbortSignal) {
  assertSocialOwner(owner); validId(postId); if (parentId != null) validId(parentId);
  const raw = await api.get<unknown>("/comments", { ...(parentId == null ? { target_type: "POST", target_id: postId } : { parent_comment_id: parentId }), sort: "oldest", limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertSocialOwner(owner); return parse(commentPageSchema, raw);
}
export type SocialAction = { kind: "createPost"; body: PostWrite } | { kind: "updatePost"; postId: number; body: PostWrite } | { kind: "deletePost"; postId: number }
  | { kind: "lecturerNote"; postId: number; content: string }
  | { kind: "comment"; postId: number; content: string; parentId?: number; mediaUrl?: string }
  | { kind: "updateComment"; postId: number; comment: Comment; content: string; mediaUrl?: string }
  | { kind: "deleteComment"; postId: number; comment: Comment }
  | { kind: "reaction"; postId: number; reaction: z.infer<typeof reactionType> };
const locks = new Set<string>();
export async function writeSocial(owner: string, action: SocialAction) {
  assertSocialOwner(owner);
  const target = action.kind === "createPost" ? "new" : "comment" in action ? `comment:${action.comment.comment_id}` : `post:${action.postId}`;
  const key = `${owner}:${target}`; if (locks.has(key)) throw new Error("Thao tác đang được gửi. Vui lòng chờ."); locks.add(key);
  let sent = false;
  try {
    let path: string; let body: unknown; let method: "POST" | "PUT" | "DELETE" = "POST";
    if (action.kind !== "createPost") validId(action.postId);
    if (action.kind === "createPost") { path = "/posts"; body = { ...postWriteSchema.parse(action.body), post_type: "SOCIAL_POST" }; }
    else if (action.kind === "updatePost" || action.kind === "deletePost") {
      const current = await getPost(owner, action.postId); assertSocialOwner(owner);
      if (!isMine(current.author, useAuthStore.getState().user?.userId)) throw new ApiError("FORBIDDEN", "Chỉ tác giả được sửa/xóa bài viết.", 403);
      path = `/posts/${action.postId}`; method = action.kind === "deletePost" ? "DELETE" : "PUT";
      if (action.kind === "updatePost") body = postWriteSchema.parse(action.body);
    } else if (action.kind === "lecturerNote") {
      body = lecturerNoteSchema.parse({ content: action.content });
      const current = await getPost(owner, action.postId); assertSocialOwner(owner);
      if (!canWriteLecturerNote(current, useAuthStore.getState().user?.role)) throw new ApiError("FORBIDDEN", "Chỉ giảng viên được backend cho phép trên bài vinh danh này mới có thể ghi chú.", 403);
      path = `/posts/${action.postId}/lecturer-notes`; method = "PUT";
    } else if (action.kind === "reaction") {
      path = "/react"; body = { target_type: "POST", target_id: action.postId, reaction_type: reactionType.parse(action.reaction) };
    } else if (action.kind === "comment") {
      if (action.parentId != null) validId(action.parentId);
      path = "/comments"; body = { ...commentWriteSchema.parse({ content: action.content, media_url: action.mediaUrl }), target_type: "POST", target_id: action.postId, ...(action.parentId == null ? {} : { parent_comment_id: action.parentId }) };
    } else {
      const comment = commentSchema.parse(action.comment); if (comment.comment_id == null) throw new Error("Bình luận thiếu ID."); validId(comment.comment_id);
      if ((comment.target_id != null && comment.target_id !== action.postId) || (comment.target_type != null && comment.target_type !== "POST")) throw new ApiError("FORBIDDEN", "Bình luận không thuộc bài viết đang mở.", 403);
      if (!isMine(comment.author, useAuthStore.getState().user?.userId) || comment.deleted) throw new ApiError("FORBIDDEN", "Chỉ tác giả được sửa/xóa bình luận còn tồn tại.", 403);
      path = `/comments/${comment.comment_id}`; method = action.kind === "deleteComment" ? "DELETE" : "PUT";
      if (action.kind === "updateComment") body = commentWriteSchema.parse({ content: action.content, media_url: action.mediaUrl });
    }
    assertSocialOwner(owner); sent = true;
    const raw = await request<unknown>(path, { method, body, skipRefresh: true }); assertSocialOwner(owner);
    if (action.kind === "createPost") return { kind: action.kind, data: parse(postSchema, raw) };
    if (action.kind === "comment" || action.kind === "updateComment") return { kind: action.kind, data: parse(commentSchema, raw) };
    if (action.kind === "reaction") return { kind: action.kind, data: parse(reactionResponseSchema, raw) };
    if (action.kind === "updatePost" || action.kind === "deletePost") parse(z.object({ post_id: z.number().int().safe().nullish(), updated_at: z.string().nullish() }), raw);
    return { kind: action.kind };
  } catch (error) {
    if (sent && error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Kết quả thao tác chưa xác định do phản hồi không hợp lệ.", 0);
    throw error;
  } finally { locks.delete(key); }
}
export function socialError(error: unknown) {
  if (error instanceof ApiError) {
    if (["NETWORK", "TIMEOUT", "UNCERTAIN"].includes(error.code)) return "Kết quả thao tác có thể chưa xác định. Không gửi lại ngay; hãy tải lại dữ liệu để kiểm tra.";
    if (error.status === 401) return "Phiên backend chưa có hoặc đã hết hạn. Cần khôi phục phiên được cấp hợp lệ.";
    if (error.status === 403) return "Không có quyền truy cập/thao tác, bài viết riêng tư hoặc tài khoản bị chặn.";
    if (error.status === 404) return "Bài viết/bình luận không còn tồn tại hoặc không được phép xem.";
  }
  return error instanceof z.ZodError ? error.issues.map(i => i.message).join("\n") : error instanceof Error ? error.message : "Không thực hiện được yêu cầu.";
}
