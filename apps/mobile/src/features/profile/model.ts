import { z } from "zod";
import { clientRoleSchema } from "@sqb/contracts";
import { formatDateTime } from "@/utils/date-time";

export const genderSchema = z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]);
export const genderLabels: Record<z.infer<typeof genderSchema>, string> = {
  MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác", PREFER_NOT_TO_SAY: "Không muốn chia sẻ",
};
const count = z.number().int().nonnegative().nullish();
export const profileSchema = z.object({
  user_id: z.number().int().safe().positive(), role: clientRoleSchema,
  full_name: z.string().nullish(), email: z.string().nullish(),
  avatar_url: z.string().nullish(), cover_url: z.string().nullish(), frame_url: z.string().nullish(),
  bio: z.string().nullish(), gender: genderSchema.nullish(),
  date_of_birth: z.string().nullish(), timezone: z.string().nullish(),
  school_faculty: z.string().nullish(), major: z.string().nullish(), class_name: z.string().nullish(),
  student_lecturer_code: z.string().nullish(), verified: z.boolean().nullish(),
  profile_completed: z.boolean().nullish(), hidden_chat_pin_configured: z.boolean().nullish(),
  total_proposed_questions: count, gamification_points: z.number().nullish(), badges_count: count,
  friends_count: count, followers_count: count, following_count: count, created_at: z.string().nullish(),
});
export type Profile = z.infer<typeof profileSchema>;

export const accountDeletionSchema = z.object({
  scheduled_for: z.string().datetime({ offset: true }).nullish(),
  can_cancel: z.boolean().nullish(),
});

export function validBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= today;
}
const httpsUrl = z.string().url("Đường dẫn ảnh không hợp lệ.").refine(value => value.startsWith("https://"), "Đường dẫn ảnh không hợp lệ.");
export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1, "Vui lòng nhập họ tên.").max(100, "Họ tên tối đa 100 ký tự.").optional(),
  bio: z.string().max(500, "Giới thiệu tối đa 500 ký tự.").optional(),
  gender: genderSchema.optional(),
  date_of_birth: z.string().refine(validBirthDate, "Nhập ngày hợp lệ theo YYYY-MM-DD, không ở tương lai.").optional(),
  timezone: z.string().refine(value => {
    try { new Intl.DateTimeFormat("vi-VN", { timeZone: value }); return value.length > 0; } catch { return false; }
  }, "Múi giờ không hợp lệ, ví dụ Asia/Ho_Chi_Minh.").optional(),
  avatar_url: httpsUrl.optional(), cover_url: httpsUrl.optional(),
}).strict();
export type ProfileUpdate = z.infer<typeof updateProfileSchema>;

function birthDateForApi(value: string) {
  return value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
}
export const editProfileSchema = z.object({
  full_name: updateProfileSchema.shape.full_name.unwrap(),
  bio: updateProfileSchema.shape.bio.unwrap(),
  gender: z.union([z.literal(""), genderSchema]),
  date_of_birth: z.string().refine(value => value === "" || (/^\d{2}\/\d{2}\/\d{4}$/.test(value) && validBirthDate(birthDateForApi(value))),
    "Nhập ngày sinh theo ngày/tháng/năm và chọn ngày không ở tương lai."),
  timezone: z.string().refine(value => value === "" || updateProfileSchema.shape.timezone.safeParse(value).success, "Múi giờ không hợp lệ."),
});
export type EditProfileValues = z.infer<typeof editProfileSchema>;
export function profileFormValues(profile: Profile): EditProfileValues {
  return { full_name: profile.full_name ?? "", bio: profile.bio ?? "", gender: profile.gender ?? "",
    date_of_birth: formatDateTime(profile.date_of_birth) ?? "", timezone: profile.timezone ?? "" };
}
export function profileFormUpdate(values: EditProfileValues): ProfileUpdate {
  const data = editProfileSchema.parse(values);
  return updateProfileSchema.parse({ full_name: data.full_name, bio: data.bio,
    ...(data.gender ? { gender: data.gender } : {}),
    ...(data.date_of_birth ? { date_of_birth: birthDateForApi(data.date_of_birth) } : {}),
    ...(data.timezone ? { timezone: data.timezone } : {}),
  });
}
