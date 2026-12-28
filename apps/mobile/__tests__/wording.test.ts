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

test("server size errors drop the stored file name and purpose code", () => {
  expect(plainWording("Tệp 'v10044g50000cp2cagfog65hijs53h80.mp4' vượt quá dung lượng tối đa cho phép (5.0 MB) đối với mục đích CHAT"))
    .toBe("Tệp quá nặng. Mỗi tệp được gửi tối đa 5 MB, hãy chọn tệp nhỏ hơn.");
});
