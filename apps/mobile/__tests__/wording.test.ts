import { plainWording } from "../src/utils/wording";

test("server text never shows the word phiên, but phiên bản (version) stays", () => {
  expect(plainWording("Chúc mừng! Phiên đề xuất câu hỏi môn [Web] đã có câu hỏi được chấp nhận."))
    .toBe("Chúc mừng! Đề xuất câu hỏi môn [Web] đã có câu hỏi được chấp nhận.");
  expect(plainWording("Phiên đăng nhập đã hết hạn.")).toBe("Bạn đã bị đăng xuất.");
  expect(plainWording("Không tìm thấy phiên luyện tập")).toBe("Không tìm thấy bộ câu hỏi");
  expect(plainWording("Cập nhật phiên bản mới")).toBe("Cập nhật phiên bản mới");
  expect(plainWording("Phiên chơi đã kết thúc")).toBe("Lượt chơi đã kết thúc");
  expect(plainWording(null)).toBeNull();
});
