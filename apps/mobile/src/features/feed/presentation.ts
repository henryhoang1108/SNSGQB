import type { components } from "@sqb/api-types";
// The upstream spec leaves content unstructured; keep it unknown until rendering.
export type FeedItem = Omit<components["schemas"]["ActivityFeedItemDto"], "content"> & { content?: unknown };
export type FeedPage = Omit<components["schemas"]["CursorResponseActivityFeedItemDto"], "items"> & { items?: FeedItem[] };
const actions: Record<NonNullable<FeedItem["action_type"]>, string> = {
  CREATED_POST: "đã đăng bài viết", PUBLISHED_LECTURE_VIDEO: "đã đăng video bài giảng",
  SESSION_RESOLVED_APPROVED: "có phiên câu hỏi được duyệt", LEADERBOARD_HONOR_PUBLISHED: "được vinh danh trên bảng xếp hạng", EARNED_BADGE: "đã nhận huy hiệu", REACHED_MILESTONE: "đã đạt cột mốc mới",
};
export function feedAction(item: FeedItem): string { return item.action_type ? actions[item.action_type] ?? "có hoạt động mới" : "có hoạt động mới"; }
export function feedText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!content || typeof content !== "object") return "";
  // The spec leaves content unstructured. Render only understood text fields.
  const fields = content as Record<string, unknown>;
  return ["text", "content", "title", "description"].map(k => fields[k]).find(v => typeof v === "string") as string | undefined ?? "";
}
