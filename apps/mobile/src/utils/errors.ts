import { z } from "zod";

const fallback = "Không thể hoàn tất thao tác. Vui lòng thử lại.";

export function userFacingErrorText(message: string, replacement = fallback): string {
  const text = message.trim().normalize("NFC");
  return /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/iu.test(text) ? text : replacement;
}

export function validationMessage(issue: z.ZodIssue): string {
  if (issue.code === "invalid_type" && ["null", "undefined"].includes(issue.received)) return "Vui lòng điền hoặc chọn mục này.";
  return userFacingErrorText(issue.message, "Giá trị chưa hợp lệ. Vui lòng kiểm tra lại.");
}

export function errorMessage(error: unknown, replacement = fallback): string {
  if (error instanceof z.ZodError) return "Dữ liệu phản hồi không hợp lệ. Vui lòng thử lại hoặc liên hệ người quản lý.";
  return error instanceof Error ? userFacingErrorText(error.message, replacement) : replacement;
}
