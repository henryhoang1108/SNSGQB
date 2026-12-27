import { z } from "zod";
import { ApiError } from "@/api/client";
import { errorMessage, isFriendlyText, userFacingErrorText } from "@/utils/errors";

test("plain Vietnamese passes; developer text never reaches the user", () => {
  expect(isFriendlyText("Bạn đã trả lời câu này.")).toBe(true);
  for (const leak of ["Request failed with status 500", "Backend từ chối yêu cầu", "ID bài viết không hợp lệ", "Lỗi SESSION_NOT_FOUND",
    "Không khớp question_id", "Lớp #12", "Token hết hạn", "Máy chủ chưa bật WebSocket", "Giá trị null"]) {
    expect(isFriendlyText(leak)).toBe(false);
  }
  expect(userFacingErrorText("java.lang.NullPointerException", "Thử lại")).toBe("Thử lại");
});

test("server errors are shown only when readable, otherwise by status in plain words", () => {
  expect(errorMessage(new ApiError("2001", "Đề xuất đã được duyệt, không thể sửa.", 409))).toBe("Đề xuất đã được duyệt, không thể sửa.");
  expect(errorMessage(new ApiError("9999", "could not execute statement; SQL [n/a]", 500))).toBe("Hệ thống đang bận. Vui lòng thử lại sau ít phút.");
  expect(errorMessage(new ApiError("RATE", "Too Many Requests", 429))).toContain("thao tác hơi nhanh");
  expect(errorMessage(new ApiError("9998", "question_id must not be null", 400))).toBe("Thông tin gửi đi chưa hợp lệ. Vui lòng kiểm tra lại.");
  const parsed = z.object({ n: z.number() }).safeParse({ n: "x" });
  expect(errorMessage(parsed.error)).toBe("Dữ liệu chưa hợp lệ. Vui lòng thử lại.");
});

test("chat day labels read like a messenger", () => {
  const { chatDayLabel } = require("@/utils/date-time");
  const now = new Date("2026-12-11T05:00:00Z");
  expect(chatDayLabel("2026-12-11T03:00:00Z", now)).toBe("Hôm nay");
  expect(chatDayLabel("2026-12-10T03:00:00Z", now)).toBe("Hôm qua");
  expect(chatDayLabel("2026-12-08T03:00:00Z", now)).toMatch(/^Thứ .+, 08\/12$/);
  expect(chatDayLabel("2025-12-08T03:00:00Z", now)).toBe("08/12/2025");
});

test("notification types added to the live API are accepted", () => {
  const { notificationPageSchema } = require("../src/features/discovery/model");
  const page = notificationPageSchema.parse({ items: [
    { notification_id: 1, type: "COMMENT_REPLY", title: "A trả lời bạn" },
    { notification_id: 2, type: "FRIEND_ACCEPTED", title: "B đã chấp nhận" },
  ] });
  expect(page.items.map((n: { type: unknown }) => n.type)).toEqual(["COMMENT_REPLY", "FRIEND_ACCEPTED"]);
});

test("server wording about request parameters never reaches the screen", () => {
  for (const text of ["Tham số 'after' không đúng kiểu dữ liệu", "Giá trị 'limit' vượt quá giới hạn", "Sai định dạng tham số truy vấn"]) {
    expect(isFriendlyText(text)).toBe(false);
  }
  expect(isFriendlyText("Bạn đã trả lời câu hỏi này rồi.")).toBe(true);
});
