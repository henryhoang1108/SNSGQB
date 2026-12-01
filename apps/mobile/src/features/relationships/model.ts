import { z } from "zod";
const str = z.string().nullish(); const num = z.number().int().safe().nullish();
export const relationStatus = z.enum(["NONE", "PENDING", "ACCEPTED", "DECLINED"]);
export const personSchema = z.object({ user_id: num, full_name: str, avatar_url: str, frame_url: str });
const details = { role: z.enum(["ADMIN", "LECTURER", "STUDENT"]).nullish(), school_faculty: str, code: str };
export const friendSchema = personSchema.extend({ friends_since: str, mutual_friends_count: num });
export const sentSchema = z.object({ receiver: personSchema.nullish(), status: relationStatus.nullish(), created_at: str, mutual_friends_count: num });
export const receivedSchema = z.object({ requester: personSchema.nullish(), status: relationStatus.nullish(), created_at: str, mutual_friends_count: num });
export const followingSchema = personSchema.extend({ ...details, followed_at: str, following_me: z.boolean().nullish(), friend: z.boolean().nullish() });
export const followerSchema = personSchema.extend({ ...details, followed_me_at: str, following_back: z.boolean().nullish(), friend: z.boolean().nullish() });
export const blockedSchema = personSchema.extend({ blocked_at: str });
const pagination = z.object({ before: num, after: num, has_prev: z.boolean().nullish(), has_next: z.boolean().nullish() }).nullish();
const next_cursor = z.string().min(1).nullable().optional();
export const friendsPage = z.object({ items: z.array(friendSchema).nullish(), pagination, next_cursor, total_friends: num });
export const sentPage = z.object({ items: z.array(sentSchema).nullish(), pagination, next_cursor, total_sent: num });
export const receivedPage = z.object({ items: z.array(receivedSchema).nullish(), pagination, next_cursor, total_pending: num });
export const followingPage = z.object({ items: z.array(followingSchema).nullish(), pagination, next_cursor, total_following: num });
export const followersPage = z.object({ items: z.array(followerSchema).nullish(), pagination, next_cursor, total_followers: num });
export const blockedPage = z.object({ items: z.array(blockedSchema).nullish(), pagination, next_cursor, total_blocked: num });
// Whitelist public display fields. Deliberately discard email/date_of_birth even if returned.
export const publicUserSchema = personSchema.extend({ ...details, cover_url: str, bio: str, major: str, class_name: str, student_lecturer_code: str,
  friends_count: num, followers_count: num, following_count: num,
  relationships: z.object({ is_friend: z.boolean().nullish(), is_following: z.boolean().nullish(), is_followed: z.boolean().nullish(), friend_request_status: relationStatus.nullish() }).nullish() });
export const searchUserSchema = personSchema.extend({ ...details, avatar_frame_url: str, bio: str, major: str, student_lecturer_code: str, total_proposed_questions: num, badges_count: num, followers_count: num });
export const searchPage = z.object({ items: z.array(z.object({ type: z.enum(["ALL", "POST", "USER", "QUESTION", "SESSION", "SUBJECT"]).nullish(), user: searchUserSchema.nullish() })).nullish(), pagination, total_hits: num });
export const friendshipAck = z.object({ requester_id: num, addressee_id: num, status: relationStatus.nullish(), created_at: str, accepted_at: str });
export const followAck = z.object({ target_user_id: num, new_followers_count: num, followed_at: str, following: z.boolean().nullish() });
export const blockAck = z.object({ blocked_user_id: num, unblocked_user_id: num, blocked: z.boolean().nullish() });
export const relationshipStatsSchema = z.object({
  user_id: num,
  counts: z.object({ friends_count: num, followers_count: num, following_count: num }).nullish(),
  relationship_with_me: z.object({
    friend_request_status: relationStatus.nullish(),
    followed_by: z.boolean().nullish(),
    friend: z.boolean().nullish(),
    blocked: z.boolean().nullish(),
    following: z.boolean().nullish(),
  }).nullish(),
  friends_count: num,
  followers_count: num,
  following_count: num,
}).transform(data => ({
  user_id: data.user_id,
  counts: data.counts ?? undefined,
  relationship_with_me: data.relationship_with_me ?? undefined,
  friends_count: data.counts?.friends_count ?? data.friends_count,
  followers_count: data.counts?.followers_count ?? data.followers_count,
  following_count: data.counts?.following_count ?? data.following_count,
}));
export type RelationshipStats = z.infer<typeof relationshipStatsSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
export type Person = z.infer<typeof personSchema>;
export type RelationList = "friends" | "received" | "sent" | "following" | "followers" | "blocked";
export const listLabels: Record<RelationList, string> = { friends: "Bạn bè", received: "Lời mời đã nhận", sent: "Lời mời đã gửi", following: "Đang theo dõi", followers: "Người theo dõi", blocked: "Đã chặn" };
export type RelationAction = "request" | "accept" | "decline" | "cancel" | "unfriend" | "follow" | "unfollow" | "block" | "unblock";
export function profileActions(profile: PublicUser, viewer: { userId: number; role: string }) {
  if (profile.user_id == null || profile.user_id === viewer.userId) return [] as RelationAction[];
  const r = profile.relationships; const result: RelationAction[] = [];
  if (r?.is_friend === true) result.push("unfriend");
  else if (r?.is_friend === false && (r.friend_request_status === "NONE" || r.friend_request_status === "DECLINED") && profile.role === viewer.role) result.push("request");
  if (r?.is_followed === true) result.push("unfollow"); else if (r?.is_followed === false) result.push("follow");
  result.push("block"); return result;
}
