import type { IconName } from "@/components/design";

export type HelpTopicId = "start" | "gestures" | "feed" | "chat" | "practice" | "proposal" | "import" | "review" | "exams" | "games" | "offline" | "account";
export type HelpTopic = { id: HelpTopicId; title: string; icon: IconName; who?: "STUDENT" | "LECTURER"; items: { q: string; a: string }[] };

/** Frequently asked questions, grouped by feature. Shown on the Trợ giúp screen; "?" buttons open one group. */
export const helpTopics: HelpTopic[] = [
  {
    id: "start", title: "Bắt đầu", icon: "home", items: [
      { q: "App có những phần chính nào?", a: "Thanh dưới cùng có 4 mục: Trang chủ (bảng tin và lối tắt), Câu hỏi (ngân hàng câu hỏi, luyện tập, đề xuất hoặc duyệt), Tin nhắn và Cá nhân. Giảng viên có thêm mục Đề thi." },
      { q: "Làm sao để tạo tài khoản?", a: "Tài khoản do nhà trường cấp. Lần đầu đăng nhập, bạn đổi mật khẩu ban đầu và xác minh email theo hướng dẫn trên màn hình." },
      { q: "Xem lại hướng dẫn nhanh ở đâu?", a: "Vào Cài đặt (biểu tượng bánh răng ở Trang chủ) → Xem lại hướng dẫn nhanh." },
    ]
  },
  {
    id: "gestures", title: "Thao tác nhanh", icon: "sparkle", items: [
      { q: "Lỡ tay xóa bài viết hay bình luận thì sao?", a: "Ngay sau khi xóa, thanh \"Đã xóa · Hoàn tác\" hiện ở cuối màn hình trong 5 giây. Bấm Hoàn tác (hoặc lắc máy) để lấy lại. Đổi ý thì thanh chuyển thành \"Đã hoàn tác · Làm lại\" thêm 5 giây nữa. Áp dụng cho xóa bài viết, xóa bình luận, thu hồi hoặc ẩn tin nhắn, ẩn hội thoại, và khi soạn đề xuất: xóa câu hỏi, xóa phương án, xóa bản nháp cũ." },
      { q: "Lắc máy để làm gì?", a: "Nếu vừa xóa hoặc thu hồi thứ gì đó, lắc máy để hoàn tác; nếu vừa hoàn tác, lắc máy để làm lại. Các trường hợp khác, lắc máy để mở màn Trợ giúp. Có thể tắt trong Cài đặt → Lắc máy." },
      { q: "Giữ lâu để làm gì?", a: "Giữ lâu một tin nhắn để trả lời, chọn văn bản, thu hồi hoặc ẩn. Giữ lâu nút Thích để chọn cảm xúc khác. Giữ lâu bình luận để mở menu." },
      { q: "Làm mới danh sách thế nào?", a: "Kéo danh sách xuống rồi thả ra ở bất kỳ màn nào có danh sách." },
    ]
  },
  {
    id: "feed", title: "Bảng tin và bài viết", icon: "home", items: [
      { q: "Đăng bài thế nào?", a: "Trang chủ → chạm ô \"Bạn đang nghĩ gì?\". Viết nội dung, thêm tối đa 4 ảnh (mỗi ảnh tối đa 4 MB) hoặc 1 video (tối đa 100 MB), chọn ai được xem, rồi xem trước và đăng." },
      { q: "Ai thấy bài của tôi?", a: "Tùy lựa chọn khi đăng: Công khai, Bạn bè hoặc Chỉ mình tôi. Bảng xác nhận trước khi đăng ghi rõ ai sẽ thấy." },
      { q: "Sửa hoặc xóa bài thế nào?", a: "Chạm nút ba chấm trên bài của bạn → Sửa hoặc Xóa. Sau khi xóa có 5 giây để Hoàn tác." },
      { q: "Báo cáo nội dung xấu thế nào?", a: "Nút ba chấm trên bài, bình luận hoặc trang cá nhân → Báo cáo. Chọn loại vi phạm, mô tả và có thể kèm 1 ảnh bằng chứng." },
    ]
  },
  {
    id: "chat", title: "Tin nhắn và kho ẩn", icon: "chat", items: [
      { q: "Nhắn tin cho ai được?", a: "Bạn bè và người bạn theo dõi hoặc theo dõi bạn. Vào tab Tin nhắn → biểu tượng kính lúp để tìm người, hoặc bấm Nhắn tin trên trang cá nhân của họ." },
      { q: "Tạo nhóm thế nào?", a: "Tin nhắn → Tạo nhóm → thêm thành viên. Bạn bè vào nhóm ngay, người chỉ theo dõi sẽ nhận lời mời." },
      { q: "Kho trò chuyện ẩn là gì?", a: "Nơi cất các hội thoại riêng tư, mở bằng mã PIN 6 số. Để ẩn: mở hội thoại → nút ba chấm → Ẩn hội thoại. Mở kho: Tin nhắn → Kho trò chuyện ẩn. Có thể đổi PIN và khóa kho bất cứ lúc nào." },
      { q: "Gửi tin lúc mất kết nối thì sao?", a: "Tin chữ được giữ lại với nhãn \"Đang chờ mạng\" và tự gửi khi có mạng. Ảnh và video cần mạng để tải lên." },
    ]
  },
  {
    id: "practice", title: "Luyện tập", icon: "book", who: "STUDENT", items: [
      { q: "Luyện tập ở đâu?", a: "Tab Câu hỏi → Kho luyện tập. Chọn một bộ câu hỏi, hoặc nhập mã số bộ nếu bạn biết mã." },
      { q: "Làm bài và nộp thế nào?", a: "Các câu nằm liền nhau, cuộn để làm. Dải số ở cuối màn cho biết bạn đang ở câu nào; chạm số để nhảy tới câu đó. Chọn xong thì bấm Nộp bài để chấm cả bộ." },
      { q: "Đề quá dài, đọc đáp án bị trôi mất đề?", a: "Khi cuộn xuống phần đáp án, đề bài tự ghim ở đầu màn hình. Chạm vào thanh đó để đọc toàn bộ đề." },
      { q: "Câu hỏi sai đề thì báo ở đâu?", a: "Dưới mỗi câu → Đánh giá · báo lỗi · thống kê → Báo lỗi, mô tả lỗi rồi gửi." },
    ]
  },
  {
    id: "proposal", title: "Đề xuất câu hỏi", icon: "edit", who: "STUDENT", items: [
      { q: "Đề xuất câu hỏi thế nào?", a: "Tab Câu hỏi → chọn lớp học phần → Đề xuất → nút +. Nhập tiêu đề, từng câu hỏi với các phương án, đáp án đúng, giải thích và độ khó, rồi Kiểm tra & gửi." },
      { q: "Gửi rồi có sửa được không?", a: "Được, khi đề xuất còn ở trạng thái Chờ duyệt: mở đề xuất → Chỉnh sửa đề xuất. Khi giảng viên đã mở duyệt (Đang duyệt) hoặc đã xử lý thì không sửa được nữa." },
      { q: "Các trạng thái nghĩa là gì?", a: "Chờ duyệt: giảng viên chưa xem. Đang duyệt: giảng viên đang xem. Đã xử lý: đã có kết quả cho từng câu, câu bị từ chối có lý do." },
      { q: "Đang soạn dở mà tắt app thì sao?", a: "Bản nháp được lưu trên máy. Mở lại màn đề xuất là thấy nội dung cũ." },
    ]
  },
  {
    id: "import", title: "Nhập câu hỏi từ file", icon: "attachment", who: "STUDENT", items: [
      { q: "Nhập từ file ở đâu?", a: "Màn tạo đề xuất → Nhập từ file (PDF, DOCX). Chọn file, app tự tách câu hỏi để bạn duyệt lại từng câu trước khi đưa vào bản nháp." },
      { q: "File cần trình bày thế nào?", a: "Mỗi câu bắt đầu bằng \"Câu 1.\", \"Câu 2.\"…; các phương án bắt đầu bằng A. B. C. D. Đánh dấu đáp án đúng bằng dấu * trước phương án, in đậm phương án đó, hoặc thêm dòng \"Đáp án: B\". Có thể thêm dòng \"Giải thích:\" và \"Độ khó:\"." },
      { q: "Câu bị báo thiếu thông tin?", a: "Sửa ngay trong màn nhập (thêm phương án, chọn đáp án đúng), hoặc bỏ câu đó. Chỉ những câu bạn giữ mới được đưa vào bản nháp." },
      { q: "File có bị gửi đi đâu không?", a: "Không. File chỉ được đọc trên máy của bạn; chỉ các câu hỏi bạn gửi đề xuất mới lên hệ thống." },
    ]
  },
  {
    id: "review", title: "Duyệt câu hỏi", icon: "check", who: "LECTURER", items: [
      { q: "Duyệt ở đâu?", a: "Tab Câu hỏi → Xét duyệt. Lọc theo lớp hoặc tìm theo tiêu đề, mã đề xuất, môn." },
      { q: "Duyệt cả đề xuất hay từng câu?", a: "Trong màn duyệt chọn Cách duyệt: cả đề xuất một lần, hoặc từng câu. Có thể chọn nhiều câu để từ chối cùng lúc kèm phản hồi. Xong thì Hoàn tất xét duyệt." },
      { q: "Tinh chỉnh bằng AI là gì?", a: "AI viết lại đề, phương án và giải thích, rồi kiểm tra độ chính xác. Thường mất 30 giây đến 2 phút. Bạn so sánh Bản gốc với AI đề xuất rồi chọn Áp dụng hoặc Bỏ." },
      { q: "Câu trùng lặp là gì?", a: "Hệ thống tìm câu giống trong ngân hàng và hiện ở phần đối sánh. Bấm Yêu cầu dò trùng lại nếu vừa sửa câu." },
    ]
  },
  {
    id: "exams", title: "Đề thi và lớp học phần", icon: "exam", who: "LECTURER", items: [
      { q: "Tạo đề thi thế nào?", a: "Tab Đề thi → Tạo đề thi. Chọn môn, số câu, tỉ lệ độ khó, trọng số chủ đề; hệ thống bốc ngẫu nhiên từ các câu đã duyệt." },
      { q: "Xuất đề ra file?", a: "Mở đề → Xuất đề thi → PDF hoặc Excel, có thể kèm bảng đáp án, rồi Tải và lưu/chia sẻ." },
      { q: "Thêm sinh viên vào lớp?", a: "Tab Câu hỏi → Lớp học phần → chọn lớp → Ghi danh sinh viên, nhập mã số tài khoản sinh viên." },
    ]
  },
  {
    id: "games", title: "Trò chơi, xếp hạng, huy hiệu", icon: "trophy", who: "STUDENT", items: [
      { q: "Điểm danh để làm gì?", a: "Mỗi ngày điểm danh một lần để nhận xu và giữ chuỗi ngày liên tiếp." },
      { q: "Các game dự đoán chơi thế nào?", a: "Mỗi game hỏi bạn dự đoán một con số của lượt chơi (ví dụ số câu được duyệt). Xem lại rồi nộp trước khi lượt chơi đóng; kết quả thực tế và điểm có trong Lịch sử dự đoán." },
      { q: "Xem hạng của người khác?", a: "Bảng xếp hạng → ô tìm, gõ tên hoặc mã sinh viên rồi chạm để nhảy tới vị trí của họ. Chạm vào người để mở trang cá nhân." },
      { q: "Xu dùng để làm gì?", a: "Mua khung ảnh đại diện và vật phẩm trong Cửa hàng, rồi trang bị trong Túi đồ." },
    ]
  },
  {
    id: "offline", title: "Mất kết nối và đồng bộ", icon: "globe", items: [
      { q: "Mất kết nối thì app còn làm được gì?", a: "Xem lại nội dung đã tải, soạn bài và bình luận, thả cảm xúc, nhắn tin, sửa hồ sơ. Các thao tác này được xếp hàng và tự gửi khi có mạng lại." },
      { q: "Xem các thao tác đang chờ ở đâu?", a: "Chạm dải báo \"Mất kết nối\" ở đầu màn hình, hoặc Cài đặt → Đang chờ đồng bộ. Ở đó có thể thử lại hoặc xóa từng thao tác." },
      { q: "Tiết kiệm dữ liệu là gì?", a: "Cài đặt → Tiết kiệm dữ liệu: ảnh và video chỉ tải khi bạn chạm vào, có thể chỉ bật khi dùng 4G." },
    ]
  },
  {
    id: "account", title: "Tài khoản và bảo mật", icon: "lock", items: [
      { q: "Đăng xuất máy khác thế nào?", a: "Cài đặt → Quản lý thiết bị → chọn máy → Đăng xuất thiết bị hoặc Xóa thiết bị." },
      { q: "Chặn ai đó thế nào?", a: "Mở trang cá nhân của họ → nút ba chấm → Chặn. Bỏ chặn trong Bạn bè và lời mời → Đã chặn." },
      { q: "Đổi ảnh đại diện, ảnh bìa, thông tin?", a: "Cá nhân → nút ba chấm → Chỉnh sửa hồ sơ, hoặc Đổi ảnh đại diện / Đổi ảnh bìa." },
    ]
  },
];

/** Plain-text search across questions and answers, ignoring Vietnamese accents. */
export function searchHelp(query: string, topics = helpTopics) {
  const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const q = fold(query.trim());
  if (!q) return topics;
  return topics.map(t => ({ ...t, items: t.items.filter(i => fold(`${t.title} ${i.q} ${i.a}`).includes(q)) })).filter(t => t.items.length);
}
