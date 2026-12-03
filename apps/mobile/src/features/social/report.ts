import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { assertSocialOwner, getPost } from "./service";
import { isMine } from "./model";
export const reportSchema = z.object({ target_type: z.literal("POST"), target_id: z.number().int().positive().safe(), violation_type: z.enum(["HARASSMENT", "HATE_STATEMENT", "SPAM", "OTHER"]), description: z.string().max(500).optional() });
const response = z.object({ report_id: z.number().int().positive().safe().nullish(), target_type: z.enum(["POST", "COMMENT", "USER"]).nullish(), target_id: z.number().int().safe().nullish(), status: z.enum(["PENDING", "RESOLVED"]).nullish(), created_at: z.string().nullish() });
const locks = new Set<string>();
export async function reportPost(owner: string, input: z.input<typeof reportSchema>) {
  assertSocialOwner(owner); const body = reportSchema.parse(input); const key = `${owner}:${body.target_id}`;
  if (locks.has(key)) throw new Error("Báo cáo đang được gửi."); locks.add(key);
  try {
    const post = await getPost(owner, body.target_id); assertSocialOwner(owner);
    if (isMine(post.author, useAuthStore.getState().user?.userId)) throw new Error("Không thể báo cáo bài viết của chính mình.");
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
    if (!data.success || data.data.target_id != null && data.data.target_id !== body.target_id || data.data.target_type != null && data.data.target_type !== "POST") throw new ApiError("UNCERTAIN", "Chưa xác nhận được báo cáo. Không gửi lại ngay.", 0);
    return data.data;
  } finally { locks.delete(key); }
}
