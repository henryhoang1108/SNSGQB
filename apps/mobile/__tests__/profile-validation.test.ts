import { loginSchema } from "@sqb/contracts";
import { editProfileSchema, profileFormUpdate, profileFormValues, profileSchema, updateProfileSchema } from "../src/features/profile/model";

const form = { full_name: "Nguyễn An", bio: "", gender: "" as const, date_of_birth: "", timezone: "" };
test("login rejects malformed email and empty password without changing password whitespace", () => {
  expect(loginSchema.safeParse({ email: "invalid", password: "" }).success).toBe(false);
  expect(loginSchema.parse({ email: " student@example.org ", password: " pass " })).toEqual({ email: "student@example.org", password: " pass " });
});
test("profile editing enforces limits, actual dates and supported timezones", () => {
  expect(editProfileSchema.safeParse({ ...form, full_name: " " }).success).toBe(false);
  expect(editProfileSchema.safeParse({ ...form, full_name: "x".repeat(101) }).success).toBe(false);
  expect(editProfileSchema.safeParse({ ...form, bio: "x".repeat(501) }).success).toBe(false);
  expect(editProfileSchema.safeParse({ ...form, date_of_birth: "29/02/2025" }).success).toBe(false);
  expect(editProfileSchema.safeParse({ ...form, date_of_birth: "01/01/2999" }).success).toBe(false);
  expect(editProfileSchema.safeParse({ ...form, timezone: "Invalid/Zone" }).success).toBe(false);
  expect(editProfileSchema.safeParse({ ...form, date_of_birth: "29/02/2004", timezone: "Asia/Ho_Chi_Minh" }).success).toBe(true);
  expect(profileFormUpdate({ ...form, date_of_birth: "29/02/2004" }).date_of_birth).toBe("2004-02-29");
});
test("sends only fields supported by UpdateProfileRequest and omits unspecified date/gender/timezone", () => {
  expect(profileFormUpdate(form)).toEqual({ full_name: "Nguyễn An", bio: "" });
  expect(updateProfileSchema.safeParse({ role: "LECTURER", full_name: "Name" }).success).toBe(false);
  expect(updateProfileSchema.safeParse({ avatar_url: "http://example.org/avatar.jpg" }).success).toBe(false);
});
test("prefills real nullable fields without fabricating personal information", () => {
  const p = profileSchema.parse({ user_id: 12, role: "STUDENT", full_name: null, bio: null });
  expect(profileFormValues(p)).toEqual({ ...form, full_name: "" });
  expect(profileSchema.safeParse({ user_id: 12, role: "ADMIN" }).success).toBe(false);
});
