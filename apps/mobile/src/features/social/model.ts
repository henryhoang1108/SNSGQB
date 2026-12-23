import { z } from "zod";
import { countWords, SOCIAL_WORD_LIMIT } from "./content";
const str = z.string().nullish(); const num = z.number().int().safe().nullish();
const id = z.number().int().positive().safe();
export const reactionType = z.enum(["LIKE", "LOVE", "WOW"]);
export const reactionTargetType = z.enum(["POST", "SESSION", "QUESTION", "BADGE_AWARD"]);
export const reactionRequestSchema = z.object({ target_type: reactionTargetType, target_id: id, reaction_type: reactionType });
export type ReactionTarget = { type: z.infer<typeof reactionTargetType>; id: number };
export type ReactionType = z.infer<typeof reactionType>;
export const reactionCounts = z.record(z.number().int().nonnegative()).nullish();
export const reactionFields = { my_reaction: reactionType.nullish(), reaction_counts: reactionCounts, react_count: num };
export const visibility = z.enum(["PUBLIC", "ONLY_ME", "FRIENDS"]);
export const authorSchema = z.object({ user_id: num, full_name: str, avatar_url: str, frame_url: str, role: str });
export const mediaSchema = z.object({ key: str, url: str, type: z.enum(["IMAGE", "VIDEO", "DOCUMENT"]).nullish(), width: num, height: num, size: num, duration: num, name: str, thumbnail_url: str });
export const postSchema = z.object({ post_id: num, content: str, post_type: z.enum(["LEARNING_VIDEO", "SOCIAL_POST", "QUESTION_APPROVED_NOTIFICATION", "LEADERBOARD_HONOR"]).nullish(),
  media_urls: z.array(mediaSchema).nullish(), visibility: visibility.nullish(), author: authorSchema.nullish(), ...reactionFields, comment_count: num,
  reacted_by_me: z.boolean().nullish(), created_at: str, updated_at: str, lecturer_note: str, lecturer_note_added_at: str,
  can_edit_lecturer_note: z.boolean().nullish(), noted_lecturer: authorSchema.nullish(), subject_id: num, subject_name: str, subject_code: str, session_id: num });
export const feedItemSchema = z.object({ feed_id: num, target_id: num, target_type: z.enum(["POST", "QUESTION", "SESSION", "BADGE", "COSMETIC", "USER", "SUBJECT"]).nullish(),
  action_type: str, actor: authorSchema.nullish(), content: z.record(z.unknown()).nullish(), created_at: str, weight: num });
const pagination = z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish();
export const feedPageSchema = z.object({ items: z.array(feedItemSchema).nullish(), pagination });
export const postPageSchema = z.object({ items: z.array(postSchema).nullish(), pagination });
export const lecturerNoteSchema = z.object({ content: z.string().trim().min(1, "Nhập nội dung ghi chú.") });
export function canWriteLecturerNote(post: Post, role?: string) {
  return role === "LECTURER" && post.post_type === "QUESTION_APPROVED_NOTIFICATION" && post.can_edit_lecturer_note === true;
}
export function mergePostPages(pages: z.infer<typeof postPageSchema>[]) {
  const seen = new Set<number>();
  return pages.flatMap(page => page.items ?? []).filter(post => post.post_id != null && post.post_id > 0 && !seen.has(post.post_id) && !!seen.add(post.post_id));
}
export const commentTargetType = z.enum(["POST", "SESSION", "QUESTION", "BADGE_AWARD"]);
export const commentSort = z.enum(["newest", "oldest"]);
export type CommentTarget = { type: z.infer<typeof commentTargetType>; id: number };
export type CommentSort = z.infer<typeof commentSort>;
export function matchesCommentTarget(comment: Comment, target: CommentTarget) {
  return comment.target_type === target.type && comment.target_id === target.id;
}
export function isUnavailableComment(comment: Comment) {
  return comment.hidden === true || comment.deleted === true;
}
export interface Comment { comment_id?: number | null; target_type?: string | null; target_id?: number | null; parent_comment_id?: number | null; content?: string | null; media_url?: string | null; author?: z.infer<typeof authorSchema> | null; created_at?: string | null; deleted?: boolean | null; hidden?: boolean | null; reply_count?: number | null; has_more_replies?: boolean | null; replies?: Comment[] | null }
export const commentSchema: z.ZodType<Comment> = z.lazy(() => z.object({ comment_id: num, target_type: str, target_id: num, parent_comment_id: num, content: str, media_url: str, author: authorSchema.nullish(), created_at: str, deleted: z.boolean().nullish(), hidden: z.boolean().nullish(), reply_count: num, has_more_replies: z.boolean().nullish(), replies: z.array(commentSchema).nullish() }));
export const commentPageSchema = z.object({ items: z.array(commentSchema).nullish(), pagination });
const requestMedia = mediaSchema.transform(item => Object.fromEntries(Object.entries(item).filter(([, value]) => value != null)));
const socialContent = z.string().refine(value => countWords(value) <= SOCIAL_WORD_LIMIT, "Nội dung không được vượt quá 500 từ");
const postFields = z.object({ content: socialContent.optional(), visibility, media_urls: z.array(requestMedia).optional() })
  .refine(v => (v.media_urls?.filter(m => m.type === "IMAGE").length ?? 0) <= 4, "Tối đa 4 ảnh mỗi bài")
  .refine(v => (v.media_urls?.filter(m => m.type === "VIDEO").length ?? 0) <= 1, "Mỗi bài chỉ đính kèm 1 video");
export const postWriteSchema = postFields.refine(v => !!v.content?.trim() || !!v.media_urls?.length, "Bài viết cần nội dung hoặc tệp đính kèm");
export const updatePostSchema = postFields.refine(v => v.content === undefined || v.media_urls === undefined || !!v.content.trim() || !!v.media_urls.length,
  "Bài viết cần nội dung hoặc tệp đính kèm");
export const lectureMediaSchema = mediaSchema.extend({
  key: z.string().trim().min(1), url: z.string().url().startsWith("https://"), type: z.literal("VIDEO"),
});
export const createPostSchema = postWriteSchema.and(z.union([
  z.object({ post_type: z.literal("SOCIAL_POST").default("SOCIAL_POST"), subject_id: z.never().optional() }),
  z.object({ post_type: z.literal("LEARNING_VIDEO"), subject_id: id }),
])).refine(post => post.post_type !== "LEARNING_VIDEO" || post.media_urls?.some(media => lectureMediaSchema.safeParse(media).success),
  "Bài giảng cần có video đã tải lên.");
export type CreatePost = z.input<typeof createPostSchema>;
export const commentWriteSchema = z.object({ content: socialContent, media_url: z.string().optional() })
  .refine(v => v.content.trim().length > 0 || !!v.media_url, "Bình luận cần nội dung hoặc ảnh");
export const reactionResponseSchema = z.object({ my_reaction: reactionType.nullish(), total_count: num, reaction_counts: reactionCounts });
export type ReactionResponse = z.infer<typeof reactionResponseSchema>;
export type Post = z.infer<typeof postSchema>; export type FeedItem = z.infer<typeof feedItemSchema>;
export type PostPage = z.infer<typeof postPageSchema>;
export type Media = z.infer<typeof mediaSchema>;
export type PostWrite = z.input<typeof postWriteSchema>;
export function isMine(author: Post["author"], userId?: number) { return userId != null && author?.user_id === userId; }
export function nextCursor(page: { pagination?: { has_next?: boolean | null; after?: number | null } | null }, previous?: number, cursors: (number | undefined)[] = []) {
  const after = page.pagination?.after;
  return page.pagination?.has_next === true && after != null && after > 0 && after !== previous && !cursors.includes(after) ? after : undefined;
}
