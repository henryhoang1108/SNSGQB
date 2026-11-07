/**
 * Map mã phản hồi -> thông điệp hiển thị.
 *
 * Nguồn: api/v1/docs/openapi.json. Mã thành công là "0000".
 * Mã 3xxx là tạm thời (xem backend ApiCode) — cập nhật khi backend chốt.
 */
export const API_CODE_MESSAGES: Record<string, string> = {
  "0000": "Thành công",

  "1001": "Lỗi kết nối cơ sở dữ liệu",
  "1002": "Thiếu tham số bắt buộc",
  "1003": "Kiểu dữ liệu tham số không hợp lệ",
  "1004": "Giá trị dữ liệu không hợp lệ",
  "1005": "Lỗi không xác định phía hệ thống",
  "1006": "Dung lượng tệp vượt quá mức cho phép",
  "1007": "Lỗi lưu trữ tệp",
  "1008": "Vượt số lượng ảnh quy định",
  "1009": "Không có quyền thực thi",
  "1010": "Hành động đã được thực hiện trước đó",
  "1011": "Vi phạm tiêu chuẩn cộng đồng",

  "2001": "Không tìm thấy câu hỏi",
  "2002": "Câu hỏi đã được duyệt",
  "2003": "Phát hiện câu hỏi trùng lặp",
  "2004": "Định dạng câu hỏi không hợp lệ",
  "2005": "Tệp nộp chứa mã độc",
  "2006": "Không có quyền duyệt câu hỏi",
  "2007": "Câu hỏi đã bị ẩn hoặc xóa",
  "2008": "Phiên đề xuất không tồn tại",
  "2009": "Không tìm thấy bài viết",

  "2101": "Dịch vụ AI không khả dụng",
  "2102": "AI trả về định dạng không hợp lệ",
  "2103": "Phát hiện ảo giác trong nội dung sửa",
  "2104": "Không hỗ trợ AI vẽ lại hình/biểu đồ",
  "2105": "Vượt ngưỡng gọi AI",

  "3001": "Tài khoản chưa được kích hoạt",
  "3002": "Email hoặc mật khẩu không đúng",
  "3003": "Không thể tương tác do quan hệ chặn",
  "3004": "Không tìm thấy người dùng",
  "3005": "Email đã được đăng ký",
  "3006": "Không thể thao tác với chính mình",
  "3007": "Không tìm thấy tài nguyên",
  "3008": "Hành động không được phép",
  "3009": "Không tìm thấy hội thoại",
  "3010": "Không tìm thấy tin nhắn",
  "3011": "Không phải chủ sở hữu tin nhắn",
  "3012": "Hai người đã là bạn",
  "3013": "Lời mời kết bạn đang chờ xử lý",
  "3014": "Người dùng đã bị chặn",
  "3015": "Không tìm thấy thiết bị",
  "3016": "Không tìm thấy huy hiệu",
  "3017": "Tên huy hiệu đã tồn tại",
  "3018": "Chưa sở hữu vật phẩm",
  "3019": "Vật phẩm đã hết hạn",
  "3020": "Không có học kỳ đang hoạt động",
  "3021": "Không tìm thấy môn học",
  "3022": "Môn học đã tồn tại",
  "3023": "Không tìm thấy lớp học phần",
  "3024": "Lớp học phần đã tồn tại",
  "3025": "Không đáp ứng ràng buộc nghiệp vụ",
  "3026": "Mã PIN không đúng",
  "3027": "Chưa thiết lập mã PIN",
  "3028": "Đã hết dữ liệu",

  "9992": "Tài khoản chưa xác thực email",
  "9993": "Mã xác thực sai hoặc đã hết hạn",
  "9997": "Phương thức HTTP không đúng",
  "9998": "Phiên đăng nhập đã hết hạn",
  "9999": "Lỗi hệ thống, vui lòng thử lại",
};

export function messageForCode(code: string, fallback?: string): string {
  return API_CODE_MESSAGES[code] ?? fallback ?? "Đã xảy ra lỗi.";
}
