import { z } from "zod";
import { plainWording } from "@/utils/wording";
import { searchUserSchema } from "@/features/relationships/model";
export const id = z.number().int().positive().safe();
const num = z.number().int().safe().nullish();
const str = z.string().nullish();
export const pagination = z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish();
export const searchType = z.enum(["ALL", "USER", "POST", "SUBJECT", "QUESTION", "SESSION"]);
export type SearchType = z.infer<typeof searchType>;
export const searchLabels: Record<SearchType, string> = { ALL: "Tất cả", USER: "Mọi người", POST: "Bài viết", SUBJECT: "Môn học", QUESTION: "Câu hỏi", SESSION: "Bộ câu hỏi" };
export const searchResult = z.object({ type: searchType.nullish(), relevance_score: z.number().nullish(), user: searchUserSchema.nullish(),
  post: z.object({ post_id: num, content: str, author_id: num, author_name: str, author_avatar_url: str, post_type: z.enum(["LEARNING_VIDEO", "SOCIAL_POST", "QUESTION_APPROVED_NOTIFICATION", "LEADERBOARD_HONOR"]).nullish(), media_urls: z.array(z.string()).nullish(), react_count: num, comment_count: num, created_at: str }).nullish(),
  subject: z.object({ subject_id: num, subject_name: str, subject_code: str }).nullish(),
  session: z.object({ session_id: num, title: str, content: str, subject_id: num, subject_name: str, status: z.enum(["PENDING", "REVIEWING", "RESOLVED"]).nullish(), question_count: num, created_at: str }).nullish(),
  question: z.object({ question_id: num, session_id: num, question_code: str, content: str, subject_id: num, subject_name: str, topic_name: str, difficulty: z.enum(["UNCLASSIFIED", "EASY", "MEDIUM", "HARD"]).nullish(), options: z.array(z.object({ key: str, text: str, media_url: str })).nullish(), image_urls: z.array(z.string()).nullish(), avg_rating: z.number().nullish(), rating_count: num }).nullish(),
});
export const searchPageSchema = z.object({ items: z.array(searchResult).nullish(), pagination, total_hits: num });
export type SearchResult = z.infer<typeof searchResult>;
export type Destination = { pathname: "/social/post" | "/social/user" | "/question/subject" | "/question/practice-session" | "/chat/room" | "/badges/detail"; params: Record<string, string> };
function target(pathname: Destination["pathname"], key: string, value: unknown): Destination | null {
  const parsed = id.safeParse(value); return parsed.success ? { pathname, params: { [key]: String(parsed.data) } } : null;
}
export function searchDestination(item: SearchResult): Destination | null {
  switch (item.type) {
    case "USER": return target("/social/user", "userId", item.user?.user_id);
    case "POST": return target("/social/post", "postId", item.post?.post_id);
    case "SUBJECT": return target("/question/subject", "subjectId", item.subject?.subject_id);
    case "SESSION": return target("/question/practice-session", "sessionId", item.session?.session_id);
    case "QUESTION": {
      const route = target("/question/practice-session", "sessionId", item.question?.session_id);
      if (route && id.safeParse(item.question?.question_id).success) route.params.questionId = String(item.question!.question_id);
      return route;
    }
    default: return null;
  }
}
export function searchSummary(item: SearchResult) {
  switch (item.type) {
    case "USER": return { title: item.user?.full_name ?? "Người dùng", body: [item.user?.school_faculty, item.user?.major, item.user?.bio].filter(Boolean).join(" · "), avatar: item.user?.avatar_url, frame: item.user?.avatar_frame_url ?? item.user?.frame_url };
    case "POST": return { title: item.post?.author_name ?? "Bài viết", body: item.post?.content };
    case "SUBJECT": return { title: item.subject?.subject_name ?? "Môn học", body: item.subject?.subject_code };
    case "QUESTION": return { title: item.question?.question_code ?? "Câu hỏi", body: item.question?.content };
    case "SESSION": return { title: item.session?.title ?? "Bộ câu hỏi", body: [item.session?.subject_name, item.session?.content, item.session?.status].filter(Boolean).join(" · ") };
    default: return { title: "Kết quả chưa xác định", body: null };
  }
}
export const notificationType = z.enum(["FRIEND_REQUEST", "NEW_COMMENT", "COMMENT_REPLY", "FRIEND_ACCEPTED", "QUESTION_APPROVED", "EARNED_BADGE", "BADGE_REVOKED", "QUESTION_ERROR_REPORTED", "QUESTION_ERROR_PENALTY", "GAME5_SEMESTER_RECAP", "LEADERBOARD_HONOR", "REPORT_REVIEWED", "MODERATION_NOTICE"]);
export const notificationLabels: Record<z.infer<typeof notificationType>, string> = {
  FRIEND_REQUEST: "Lời mời kết bạn", NEW_COMMENT: "Bình luận mới", COMMENT_REPLY: "Trả lời bình luận", FRIEND_ACCEPTED: "Đã chấp nhận kết bạn", QUESTION_APPROVED: "Câu hỏi được duyệt",
  EARNED_BADGE: "Huy hiệu", BADGE_REVOKED: "Thu hồi huy hiệu", QUESTION_ERROR_REPORTED: "Báo lỗi câu hỏi", QUESTION_ERROR_PENALTY: "Điều chỉnh câu hỏi",
  GAME5_SEMESTER_RECAP: "Tổng kết học kỳ", LEADERBOARD_HONOR: "Vinh danh",
  REPORT_REVIEWED: "Kết quả xử lý báo cáo", MODERATION_NOTICE: "Thông báo kiểm duyệt",
};
export const notificationSchema = z.object({ notification_id: num, type: notificationType.nullish().catch(null), title: str.transform(v => plainWording(v)), body: str.transform(v => plainWording(v)), icon_url: str, read_at: str, created_at: str,
  actor: z.object({ user_id: num, full_name: str, avatar_url: str, frame_url: str }).nullish(),
  target: z.object({ type: z.enum(["BADGE", "SESSION", "POST", "QUESTION", "USER", "CONVERSATION"]).nullish().catch(null), target_id: num, url: str }).nullish(),
  metadata: z.object({ confirmed_questions: z.array(z.object({ question_id: num, subject_name: str, question_snippet: str, points: z.number().nullish() })).nullish() }).nullish().catch(null),
});
export const notificationPageSchema = z.object({ items: z.array(notificationSchema).nullish(), pagination, unread_count: z.number().int().nonnegative().nullish() });
export const readAck = z.object({ notification_id: num, read_at: str, unread_count: z.number().int().nonnegative().nullish(), read: z.boolean().nullish() });
export type Notification = z.infer<typeof notificationSchema>;
export function notificationDestination(item: Notification): Destination | null {
  if (item.type === "QUESTION_ERROR_REPORTED") {
    const direct = item.target?.type === "QUESTION" ? target("/game/error-reports", "questionId", item.target.target_id) : null;
    return direct ?? { pathname: "/game/error-reports", params: {} };
  }
  // URL has no documented route contract. Never execute it or reinterpret an ID as another resource.
  switch (item.target?.type) {
    case "USER": return target("/social/user", "userId", item.target.target_id);
    case "POST": return target("/social/post", "postId", item.target.target_id);
    case "SESSION": return target("/question/practice-session", "sessionId", item.target.target_id);
    case "CONVERSATION": return target("/chat/room", "conversationId", item.target.target_id);
    case "BADGE": return target("/badges/detail", "badgeId", item.target.target_id);
    default: return null; // No standalone question endpoint/route.
  }
}
export function uniqueNotifications(pages: z.infer<typeof notificationPageSchema>[]) {
  const seen = new Set<number>(); return pages.flatMap(p => p.items ?? []).filter(n => n.notification_id == null || (!seen.has(n.notification_id) && !!seen.add(n.notification_id)));
}
