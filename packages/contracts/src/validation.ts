import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Email không đúng định dạng."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu."),
});
export const positiveIdSchema = z.coerce.number().int().positive("ID phải là số nguyên dương.");
export const mediaPurposeSchema = z.enum(["AVATAR", "COVER", "QUESTION", "POST", "COMMENT", "CHAT", "DOCUMENT"]);
export const POST_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const mediaFileSchema = z.object({
  file_name: z.string().trim().min(1),
  // Swagger caps POST videos at 100 MiB; every other file keeps the 15 MB client limit.
  file_size: z.number().int().positive().max(POST_VIDEO_MAX_BYTES, "Tệp vượt quá 100 MB."),
  content_type: z.string().trim().min(1),
  purpose: mediaPurposeSchema,
}).superRefine((file, ctx) => {
  const mime = file.content_type.toLowerCase();
  const isImage = mime.startsWith("image/") || /\.(png|jpe?g|webp|heic|heif|gif)$/i.test(file.file_name);
  if (file.purpose !== "CHAT" && (mime === "image/gif" || /\.gif$/i.test(file.file_name))) {
    ctx.addIssue({ code: "custom", message: "Không hỗ trợ ảnh GIF." });
  }
  if (isImage && file.file_size > 4 * 1024 * 1024) {
    ctx.addIssue({ code: "custom", message: "Ảnh vượt quá 4 MB." });
  }
  const postVideo = file.purpose === "POST" && mime.startsWith("video/");
  if (!postVideo && file.file_size > 15 * 1024 * 1024) {
    ctx.addIssue({ code: "custom", message: "Tệp vượt quá 15 MB." });
  }
});
export const presignSchema = z.object({ files: z.array(mediaFileSchema).min(1).max(10) }).superRefine(({ files }, ctx) => {
  if (files.filter(f => f.purpose === "POST" && !f.content_type.toLowerCase().startsWith("video/")).length > 4) {
    ctx.addIssue({ code: "custom", message: "Mỗi bài viết chỉ được đính kèm tối đa 4 ảnh." });
  }
});
export const clientRoleSchema = z.enum(["STUDENT", "LECTURER"]);
export type ClientRole = z.infer<typeof clientRoleSchema>;
export function canReview(role: string | undefined): boolean { return role === "LECTURER"; }
export function requireLecturer(role: string | undefined): void {
  if (!canReview(role)) throw new Error("Chỉ giảng viên được thực hiện thao tác này.");
}
