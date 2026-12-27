import { z } from "zod";

export const badgeId = z.number().int().positive().safe();
const text = z.string().nullish();
const instant = z.string().datetime({ offset: true });
const tier = z.enum(["BRONZE", "SILVER", "GOLD", "PLATINUM"]);
const events = {
  APPROVED_QUESTIONS: "câu hỏi được duyệt",
  PROPOSED_QUESTIONS: "câu hỏi được đề xuất",
  REVIEWED_SESSIONS: "đề xuất đã phản biện",
  ACCEPTED_FRIENDS: "lời mời kết bạn được chấp nhận",
  PUBLIC_POINTS: "điểm công khai",
  STUDY_STREAK: "chuỗi học tập",
  LEADERBOARD_RANK: "thứ hạng",
  MANUAL_GRANT: "trao thủ công",
} as const;
const event = z.enum(["APPROVED_QUESTIONS", "PROPOSED_QUESTIONS", "REVIEWED_SESSIONS", "ACCEPTED_FRIENDS", "PUBLIC_POINTS", "STUDY_STREAK", "LEADERBOARD_RANK", "MANUAL_GRANT"]);
const roles = { ALL: "Tất cả vai trò", STUDENT: "Sinh viên", LECTURER: "Giảng viên", ADMIN: "Quản trị viên" } as const;
const criteria = z.discriminatedUnion("type", [
  z.object({ type: z.literal("COUNTER_THRESHOLD"), threshold: badgeId.nullish(), target_role: z.enum(["ALL", "STUDENT", "LECTURER", "ADMIN"]).nullish() }),
  z.object({ type: z.literal("STREAK"), streak_days: badgeId.nullish() }),
  z.object({ type: z.literal("SUBJECT_MASTERY"), subject_id: badgeId.nullish(), subject_code: text, approved_questions_count: badgeId.nullish() }),
  z.object({ type: z.literal("LEADERBOARD_RANK"), target_rank: badgeId.max(10).nullish(), period: z.enum(["SUBJECT", "SEMESTER"]).nullish() }),
  z.object({ type: z.literal("MANUAL_GRANT"), description: text }),
]);
const base = z.object({ badge_id: badgeId, name: z.string().trim().min(1), description: text, badge_tier: tier, icon_url: text, active: z.boolean() });
export const badgeSchema = base.extend({
  badge_trigger_event: event.nullish(),
  criteria: criteria.nullish(),
  total_earned_users: z.number().int().nonnegative().safe().nullish(),
  created_at: instant.nullish(),
});
export const earnedBadgeSchema = base.extend({ earned_at: instant });
export type Badge = z.infer<typeof badgeSchema>;
export type EarnedBadge = z.infer<typeof earnedBadgeSchema>;
export const tierLabels: Record<z.infer<typeof tier>, string> = { BRONZE: "Đồng", SILVER: "Bạc", GOLD: "Vàng", PLATINUM: "Bạch kim" };

export function badgeCriteria(badge: Badge): string[] {
  const rule = badge.criteria;
  if (!rule) return [];
  switch (rule.type) {
    case "COUNTER_THRESHOLD": {
      const metric = badge.badge_trigger_event && events[badge.badge_trigger_event];
      return [
        rule.threshold != null ? `Đạt ít nhất ${rule.threshold} ${metric ?? "theo tiêu chí bộ đếm"}` : metric ? `Chỉ số xét thưởng · ${metric}` : null,
        rule.target_role ? roles[rule.target_role] : null,
      ].filter(label => label != null);
    }
    case "STREAK":
      return rule.streak_days == null ? [] : [`Duy trì chuỗi ${rule.streak_days} ngày liên tiếp`];
    case "SUBJECT_MASTERY":
      return [
        rule.subject_code ? `Môn học · ${rule.subject_code}` : rule.subject_id != null ? "Áp dụng cho một môn học" : null,
        rule.approved_questions_count != null ? `Có ít nhất ${rule.approved_questions_count} câu hỏi được duyệt` : null,
      ].filter(label => label != null);
    case "LEADERBOARD_RANK":
      return [
        rule.target_rank != null ? `Đạt top ${rule.target_rank}` : null,
        rule.period === "SUBJECT" ? "Bảng xếp hạng theo môn" : rule.period === "SEMESTER" ? "Bảng xếp hạng theo học kỳ" : null,
      ].filter(label => label != null);
    case "MANUAL_GRANT":
      return ["Trao thủ công", ...(rule.description ? [rule.description] : [])];
  }
}

export function recentBadges(rows: EarnedBadge[]) {
  return [...rows].sort((a, b) => Date.parse(b.earned_at) - Date.parse(a.earned_at));
}

export function badgeOwnership(rows: EarnedBadge[] | undefined, id: number): boolean | undefined {
  return rows?.some(row => row.badge_id === id);
}
