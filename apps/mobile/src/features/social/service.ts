import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { canWriteLecturerNote, commentSort, commentTargetType, matchesCommentTarget, isUnavailableComment, type Comment, type CommentSort, type CommentTarget, commentPageSchema, commentSchema, commentWriteSchema, createPostSchema, type CreatePost, feedPageSchema, isMine, lecturerNoteSchema, postPageSchema, postSchema, updatePostSchema, reactionResponseSchema, reactionRequestSchema, type ReactionTarget, type ReactionType, nextCursor, type PostWrite } from "./model";
import { assertNotBlocked } from "@/features/relationships/service";
export function assertSocialOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}
function validId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID không hợp lệ."); }
function parse<T>(schema: z.ZodType<T>, raw: unknown): T { const result = schema.safeParse(raw); if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi mạng xã hội không hợp lệ.", 200); return result.data; }
export async function getSocialFeed(owner: string, after?: number, signal?: AbortSignal) {
  assertSocialOwner(owner);
  if (after != null) validId(after);
  const raw = await api.get<unknown>("/activity-feeds", { limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertSocialOwner(owner);
  const result = feedPageSchema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Không đọc được dữ liệu Bảng tin. Hãy thử tải lại.", 200);
  return result.data;
}
const feedCount = z.object({ new_count: z.number().int().nonnegative().safe().optional() });
export async function getNewFeedCount(owner: string, since: number, signal?: AbortSignal) {
  assertSocialOwner(owner);
  z.number().int().safe().parse(since);
  const raw = await api.get<unknown>("/activity-feeds/new-count", { since }, { signal });
  assertSocialOwner(owner);
  return parse(feedCount, raw);
}
export async function getPost(owner: string, id: number, signal?: AbortSignal) {
  assertSocialOwner(owner); validId(id); const raw = await api.get<unknown>(`/posts/${id}`, undefined, { signal }); assertSocialOwner(owner);
  const data = parse(postSchema, raw); if (data.post_id != null && data.post_id !== id) throw new ApiError("INVALID_RESPONSE", "ID bài viết không khớp.", 200); return data;
}
export type PostCollection = { kind: "mine" } | { kind: "user"; userId: number } | { kind: "videos"; subjectId?: number };
export async function getPostCollection(owner: string, collection: PostCollection, after?: number, signal?: AbortSignal, limit = collection.kind === "videos" ? 2 : 10) {
  assertSocialOwner(owner); if (after != null) validId(after);
  z.number().int().min(1).max(collection.kind === "videos" ? 3 : 50).parse(limit);
  let path: string; let subject: { subject_id?: number } = {};
  if (collection.kind === "mine") path = "/posts/me";
  else if (collection.kind === "user") {
    validId(collection.userId);
    if (collection.userId !== useAuthStore.getState().user?.userId) { await assertNotBlocked(owner, collection.userId, signal); assertSocialOwner(owner); }
    path = `/users/${collection.userId}/posts`;
  } else { path = "/video-posts"; if (collection.subjectId != null) { validId(collection.subjectId); subject = { subject_id: collection.subjectId }; } }
  const raw = await api.get<unknown>(path, { limit, ...(after == null ? {} : { after }), ...subject }, { signal });
  assertSocialOwner(owner); const data = parse(postPageSchema, raw);
  if (collection.kind !== "videos") {
    const expected = collection.kind === "mine" ? useAuthStore.getState().user?.userId : collection.userId;
    if (data.items?.some(post => post.author?.user_id != null && post.author.user_id !== expected)) throw new ApiError("INVALID_RESPONSE", "Danh sách không khớp tác giả được yêu cầu.", 200);
  }
  return data;
}
function assertCommentTarget(target: CommentTarget) {
  commentTargetType.parse(target.type);
  validId(target.id);
}
export async function getComments(owner: string, target: CommentTarget, parentId?: number, after?: number, signal?: AbortSignal, sort: CommentSort = "newest", verifiedParent?: Comment) {
  assertSocialOwner(owner); assertCommentTarget(target);
  if (parentId != null) validId(parentId);
  if (after != null) validId(after);
  const raw = await api.get<unknown>("/comments", {
    ...(parentId == null ? { target_type: target.type, target_id: target.id } : { parent_comment_id: parentId }),
    sort: commentSort.parse(sort), limit: 20, ...(after == null ? {} : { after }),
  }, { signal });
  assertSocialOwner(owner);
  const page = parse(commentPageSchema, raw);
  function scopedRows(rows: Comment[], parent?: number, scoped = false): Comment[] {
    return rows.flatMap(row => {
      if ((row.target_type != null && row.target_type !== target.type) ||
          (row.target_id != null && row.target_id !== target.id) ||
          (row.parent_comment_id != null && row.parent_comment_id !== parent)) return [];
      if (!scoped && !matchesCommentTarget(row, target)) return [];
      const available = !isUnavailableComment(row);
      return [{
        ...row, target_type: target.type, target_id: target.id,
        content: available ? row.content : null, media_url: available ? row.media_url : null,
        replies: row.replies ? scopedRows(row.replies, row.comment_id ?? undefined, true) : row.replies,
      }];
    });
  }
  const scoped = parentId == null || (verifiedParent?.comment_id === parentId && matchesCommentTarget(verifiedParent, target));
  return { ...page, items: page.items ? scopedRows(page.items, parentId, scoped) : page.items };
}
export async function findCommentParent(owner: string, target: CommentTarget, parentId: number, signal?: AbortSignal) {
  function find(rows: Comment[]): Comment | undefined {
    for (const row of rows) {
      if (row.comment_id === parentId) return row;
      const nested = row.replies && find(row.replies);
      if (nested) return nested;
    }
  }
  const cursors: number[] = [];
  let after: number | undefined;
  do {
    const page = await getComments(owner, target, undefined, after, signal);
    const parent = find(page.items ?? []);
    if (parent) return parent;
    after = nextCursor(page, after, cursors);
    if (after != null) cursors.push(after);
  } while (after != null);
  return null;
}
export type SocialAction = { kind: "createPost"; body: CreatePost } | { kind: "updatePost"; postId: number; body: PostWrite } | { kind: "deletePost"; postId: number }
  | { kind: "lecturerNote"; postId: number; content: string }
  | { kind: "comment"; target: CommentTarget; content: string; parent?: Comment; mediaUrl?: string }
  | { kind: "updateComment"; target: CommentTarget; comment: Comment; content: string; mediaUrl?: string }
  | { kind: "deleteComment"; target: CommentTarget; comment: Comment }
  | { kind: "reaction"; target: ReactionTarget; reaction: ReactionType };
const locks = new Set<string>();
export async function writeSocial(owner: string, action: SocialAction) {
  assertSocialOwner(owner);
  const target = action.kind === "reaction" ? `reaction:${action.target.type}:${action.target.id}` : action.kind === "createPost" ? "new" : "comment" in action ? `comment:${action.comment.comment_id}` : "target" in action ? `comment:${action.target.type}:${action.target.id}` : `post:${action.postId}`;
  const key = `${owner}:${target}`; if (locks.has(key)) throw new Error("Thao tác đang được gửi. Vui lòng chờ."); locks.add(key);
  let sent = false;
  try {
    let path: string; let body: unknown; let method: "POST" | "PUT" | "DELETE" = "POST";
    if ("target" in action && action.kind !== "reaction") assertCommentTarget(action.target);
    if ("postId" in action) validId(action.postId);
    if (action.kind === "createPost") {
      const post = createPostSchema.parse(action.body);
      if (post.post_type === "LEARNING_VIDEO" && useAuthStore.getState().user?.role !== "LECTURER") {
        throw new ApiError("FORBIDDEN", "Chỉ giảng viên được đăng video bài giảng.", 403);
      }
      path = "/posts"; body = post;
    }
    else if (action.kind === "updatePost" || action.kind === "deletePost") {
      const current = await getPost(owner, action.postId); assertSocialOwner(owner);
      if (!isMine(current.author, useAuthStore.getState().user?.userId)) throw new ApiError("FORBIDDEN", "Chỉ tác giả được sửa/xóa bài viết.", 403);
      path = `/posts/${action.postId}`; method = action.kind === "deletePost" ? "DELETE" : "PUT";
      if (action.kind === "updatePost") {
        const update = updatePostSchema.parse(action.body);
        if (current.post_type === "LEARNING_VIDEO" && update.media_urls && !update.media_urls.some(item => item.type === "VIDEO")) {
          throw new Error("Bài giảng cần có video.");
        }
        body = update;
      }
    } else if (action.kind === "lecturerNote") {
      body = lecturerNoteSchema.parse({ content: action.content });
      const current = await getPost(owner, action.postId); assertSocialOwner(owner);
      if (!canWriteLecturerNote(current, useAuthStore.getState().user?.role)) throw new ApiError("FORBIDDEN", "Chỉ giảng viên được backend cho phép trên bài vinh danh này mới có thể ghi chú.", 403);
      path = `/posts/${action.postId}/lecturer-notes`; method = "PUT";
    } else if (action.kind === "reaction") {
      path = "/react"; body = reactionRequestSchema.parse({ target_type: action.target.type, target_id: action.target.id, reaction_type: action.reaction });
    } else if (action.kind === "comment") {
      const parent = action.parent;
      if (parent && (!matchesCommentTarget(parent, action.target) || isUnavailableComment(parent) || parent.comment_id == null)) {
        throw new ApiError("FORBIDDEN", "Không thể trả lời bình luận này trên đối tượng đang mở.", 403);
      }
      if (parent?.comment_id != null) validId(parent.comment_id);
      path = "/comments";
      body = { ...commentWriteSchema.parse({ content: action.content, media_url: action.mediaUrl }),
        target_type: action.target.type, target_id: action.target.id, ...(parent?.comment_id == null ? {} : { parent_comment_id: parent.comment_id }) };
    } else {
      const comment = commentSchema.parse(action.comment); if (comment.comment_id == null) throw new Error("Bình luận thiếu ID."); validId(comment.comment_id);
      if (!matchesCommentTarget(comment, action.target)) throw new ApiError("FORBIDDEN", "Bình luận không thuộc đối tượng đang mở.", 403);
      if (!isMine(comment.author, useAuthStore.getState().user?.userId) || isUnavailableComment(comment)) throw new ApiError("FORBIDDEN", "Chỉ tác giả được sửa/xóa bình luận còn tồn tại.", 403);
      path = `/comments/${comment.comment_id}`; method = action.kind === "deleteComment" ? "DELETE" : "PUT";
      if (action.kind === "updateComment") {
        const parsed = commentWriteSchema.parse({ content: action.content, media_url: action.mediaUrl ?? comment.media_url ?? undefined });
        body = { content: parsed.content, ...(action.mediaUrl === undefined ? {} : { media_url: action.mediaUrl }) };
      }
    }
    assertSocialOwner(owner); sent = true;
    const raw = await request<unknown>(path, { method, body, skipRefresh: true }); assertSocialOwner(owner);
    if (action.kind === "createPost") return { kind: action.kind, data: parse(postSchema, raw) };
    if (action.kind === "comment" || action.kind === "updateComment") return { kind: action.kind, data: parse(commentSchema, raw) };
    if (action.kind === "reaction") return { kind: action.kind, data: parse(reactionResponseSchema, raw) };
    if (action.kind === "updatePost" || action.kind === "deletePost") {
      parse(z.object({ post_id: z.literal(action.postId).nullish(), updated_at: z.string().nullish() }), raw);
    }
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
