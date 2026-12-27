import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { pinSchema } from "./model";

function assertOwner(owner: string) {
  if (owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
}

const unlockResponse = z.object({ expires_at: z.string().datetime({ offset: true }) });

export async function manageChatPin(owner: string, action: "set" | "unlock", input: { pin: string; old_pin?: string }) {
  assertOwner(owner);
  const parsed = pinSchema.parse(input);
  const data = await api.post<unknown>(action === "set" ? "/users/me/hidden-chat-pin" : "/conversations/hidden/unlock",
    action === "set" ? parsed : { pin: parsed.pin }, { skipRefresh: true }).catch(error => {
      if (error instanceof ApiError && error.status === 429) {
        throw new ApiError(error.code, "Bạn đã thử PIN quá nhiều lần. Hãy chờ trước khi thử lại.", 429);
      }
      throw error;
    });
  assertOwner(owner);
  if (action === "unlock") {
    const result = unlockResponse.safeParse(data);
    if (!result.success) throw new ApiError("INVALID_RESPONSE", "Máy chủ chưa xác nhận hạn mở khóa hợp lệ.", 200);
    return Date.parse(result.data.expires_at);
  }
}
