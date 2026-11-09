import { z } from "zod";
export function errorMessage(error: unknown): string {
  if (error instanceof z.ZodError) return "Dữ liệu phản hồi không hợp lệ. Vui lòng thử lại hoặc liên hệ người quản lý.";
  return error instanceof Error && error.message ? error.message : "Không thể hoàn tất thao tác. Vui lòng thử lại.";
}
