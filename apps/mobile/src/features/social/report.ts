import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { assertSocialOwner, getPost } from "./service";
import { isMine } from "./model";
export const reportSchema = z.object({ target_type: z.enum(["POST", "COMMENT", "USER"]), target_id: z.number().int().positive().safe(), violation_type: z.enum(["HARASSMENT", "HATE_STATEMENT", "SPAM", "OTHER"]), description: z.string().max(500).optional(), evidence_keys: z.array(z.string().min(1).max(160)).max(1).optional() });
const response = z.object({ report_id: z.number().int().positive().safe().nullish(), target_type: z.enum(["POST", "COMMENT", "USER"]).nullish(), target_id: z.number().int().safe().nullish(), status: z.enum(["PENDING", "RESOLVED"]).nullish(), created_at: z.string().nullish() });
const locks = new Set<string>();
export async function reportPost(owner: string, input: z.input<typeof reportSchema>, authorId?: number | null) {
  assertSocialOwner(owner); const body = reportSchema.parse(input); const key = `${owner}:${body.target_type}:${body.target_id}`;
  if (locks.has(key)) throw new Error("Báo cáo đang được gửi."); locks.add(key);
  try {
    const me = useAuthStore.getState().user?.userId;
    if (body.target_type === "POST") {
      const post = await getPost(owner, body.target_id); assertSocialOwner(owner);
      if (isMine(post.author, me)) throw new Error("Không thể báo cáo bài viết của chính mình.");
    } else if (body.target_type === "USER" ? body.target_id === me : authorId != null && authorId === me) {
      throw new Error(body.target_type === "USER" ? "Không thể báo cáo chính mình." : "Không thể báo cáo bình luận của chính mình.");
    }
    let raw: unknown;
    try {
      raw = await api.post<unknown>("/report", body, { skipRefresh: true });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status >= 500 ||
        (error.status >= 200 && error.status < 300))) {
        throw new ApiError("UNCERTAIN", "Chưa xác nhận được báo cáo. Không gửi lại ngay.", 0);
      }
      throw error;
    }
    assertSocialOwner(owner);
    const data = response.safeParse(raw);
    if (!data.success || data.data.target_id != null && data.data.target_id !== body.target_id || data.data.target_type != null && data.data.target_type !== body.target_type) throw new ApiError("UNCERTAIN", "Chưa xác nhận được báo cáo. Không gửi lại ngay.", 0);
    return data.data;
  } finally { locks.delete(key); }
}

export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
const evidenceTypes: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/gif": "gif", "image/webp": "webp" };
export type EvidenceImage = { uri: string; mimeType?: string | null; fileSize?: number | null };
export function evidenceProblem(image: EvidenceImage) {
  const type = image.mimeType?.toLowerCase();
  if (type && !evidenceTypes[type]) return "Chỉ dùng ảnh PNG, JPEG, GIF hoặc WebP.";
  if (image.fileSize != null && image.fileSize > EVIDENCE_MAX_BYTES) return "Ảnh bằng chứng tối đa 5 MB.";
  return null;
}
/** POST /report/evidence (multipart). Returns the private object key to send in evidence_keys. */
export async function uploadEvidence(owner: string, image: EvidenceImage) {
  assertSocialOwner(owner);
  const problem = evidenceProblem(image); if (problem) throw new Error(problem);
  const type = image.mimeType?.toLowerCase() && evidenceTypes[image.mimeType.toLowerCase()] ? image.mimeType.toLowerCase() : "image/jpeg";
  const form = new FormData();
  form.append("file", { uri: image.uri, name: `evidence.${evidenceTypes[type]}`, type } as unknown as Blob);
  const raw = await api.upload<unknown>("/report/evidence", form);
  assertSocialOwner(owner);
  const parsed = z.object({ key: z.string().min(1).max(160) }).safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Không tải được ảnh bằng chứng. Vui lòng thử lại.", 200);
  return parsed.data.key;
}
