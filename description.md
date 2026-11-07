# TÀI LIỆU ĐẶC TẢ HỆ THỐNG VÀ YÊU CẦU DỰ ÁN
## ĐỀ TÀI: MẠNG XÃ HỘI CHO SINH VIÊN ĐỀ XUẤT VÀ ĐÁNH GIÁ CÂU HỎI TRONG NGÂN HÀNG ĐỀ (CROWDSOURCED QUESTION BANK)

---

## 1. TỔNG QUAN HỆ THỐNG (SYSTEM OVERVIEW)

### 1.1. Giới thiệu đề tài
- **Tên đề tài**: Mạng xã hội cho sinh viên đề xuất và đánh giá câu hỏi trong ngân hàng đề.
- **Mục tiêu cốt lõi**: Xây dựng một nền tảng kết hợp mô hình huy động nguồn lực đám đông (**Crowdsourcing**) và mạng xã hội (**Social Network**), cho phép sinh viên đóng góp, đánh giá và thảo luận về câu hỏi thi (giữa kỳ/cuối kỳ). Hệ thống tích hợp trí tuệ nhân tạo (**AI/LLM**) để hỗ trợ duyệt đề, phát hiện đạo văn/ảo giác, cùng cơ chế trò chơi hóa (**Gamification**) nhằm kích thích tinh thần đóng góp của cộng đồng sinh viên.

### 1.2. Kiến trúc & Công nghệ khuyến nghị (Tech Stack)
- **Backend**: Java Spring Boot (RESTful API + WebSocket STOMP).
- **Database đa mô hình (Multi-model)**:
  - **PostgreSQL**: RDBMS chính, lưu trữ cấu trúc quan hệ cốt lõi.
  - **pgvector**: Lưu trữ vector embedding để AI search, kiểm tra đạo văn, phát hiện trùng lặp câu hỏi/ảnh biểu đồ.
  - **JSONB**: Lưu trữ AI Logs, cấu trúc không cố định của cuộc hội thoại AI và cây Belief Tree (kiểm toán ảo giác - hallucination check).
- **In-Memory Cache & Message Broker**: **Redis** (hỗ trợ Cache Newsfeed, Leaderboard Real-time bằng Sorted Sets, Pub/Sub).
- **AI/ML Engine**: LLM/VLM của nhà trường kết hợp nghiên cứu/Framework **BTPROP** (*A probabilistic framework for LLM hallucination detection via belief tree propagation*, Hou et al., 2025).
- **Client**: 
  - Web Frontend: Framework tùy chọn (React, Vue, hoặc Next.js) làm việc kết hợp Admin Panel.
  - Mobile App: React Native hoặc Flutter (chạy thực tế trên thiết bị thật).
- **Push Notification**: Firebase Cloud Messaging (FCM).

---

## 2. QUY TRÌNH & ĐẶC TẢ NGHIỆP VỤ (BUSINESS LOGIC)

### 2.1. Phân loại tác nhân (Actors)
1. **Sinh viên (SV)**:
   - Đăng bài, tương tác xã hội (Like, Comment 1 cấp, Chat 1-1, Kết bạn, Follow giảng viên).
   - Đề xuất câu hỏi vào ngân hàng đề (theo Session).
   - Làm bài thử nghiệm, đánh giá độ khó ($[0; 4]$), phản hồi lỗi câu hỏi.
   - Tham gia các minigame dự đoán để nhận điểm thưởng/huy hiệu/vật phẩm.
2. **Giảng viên (GV)**:
   - Theo dõi, duyệt câu hỏi (Approve / Reject / Yêu cầu chỉnh sửa).
   - Tương tác với LLM để hỗ trợ sửa câu chữ, format câu hỏi.
   - Tạo đề thi tự động từ ngân hàng câu hỏi (theo ma trận chủ đề và độ khó).
   - Đăng bài giảng, video hướng dẫn.
3. **Quản trị viên (Admin)**:
   - Quản trị toàn bộ dữ liệu, người dùng, báo cáo vi phạm qua Web Admin Panel.

### 2.2. Các "Bẫy nghiệp vụ" trọng yếu (Business Logic Traps)
- **Bẫy Chặn (Block)**:
  - Khi User A chặn User B $\rightarrow$ Hủy kết bạn lập tức; hai bên không thể xem trang cá nhân, không thể tìm thấy nhau để chat, không nhận được thông báo của nhau.
  - Bình luận và Like cũ của B trên trang của A **không bị xóa**, nhưng A sẽ không thấy hiển thị.
  - Feed query bắt buộc phải lọc: `WHERE author_id NOT IN (SELECT blocked_user_id FROM user_blocks WHERE user_id = :current_user)`.
- **Bẫy Nguồn gốc AI (AI Privacy)**:
  - Khi SV nộp câu hỏi có trường khai báo nguồn gốc: Tự làm (**Human - H**) hay AI tạo (**LLM**).
  - **Thông tin này bắt buộc phải ẩn hoàn toàn với Giảng viên** trong giao diện duyệt (dùng DTO loại bỏ trường này hoặc `@JsonIgnore` theo vai trò).
- **Bẫy Xóa / Sửa bài & Bình luận**:
  - Không cho phép người dùng tự xóa tài khoản.
  - Bình luận: Chỉ hỗ trợ Text, URL, Emote. Chủ bài viết **không thể xóa** bình luận của người khác. Chủ bình luận **không thể chỉnh sửa** bình luận đã đăng (chỉ có thể xóa).
  - Đăng bài: Tối đa 500 từ, ảnh hiển thị trọng tâm (center crop), upload tối đa 4 ảnh đối với bài cá nhân.
- **Quan hệ Hai chiều vs. Một chiều**:
  - `Friends`: Quan hệ 2 chiều (SV - SV, GV - GV).
  - `Follows`: Quan hệ 1 chiều (SV theo dõi GV để nhận cập nhật thông báo học tập mà không cần GV đồng ý kết bạn).

### 2.3. Quy trình phát hiện trùng lặp Đa tầng (Multi-tier Deduplication)
Hệ thống xử lý câu hỏi SV nộp qua 3 lớp kiểm tra trước khi duyệt:
1. **Tầng 1 (File/Text Exact Match)**: SHA-256 / MD5 Hash để chặn câu hỏi hoặc file tải lên giống hệt nhau $100\%$.
2. **Tầng 2 (Fuzzy & Perceptual Match)**:
   - Văn bản: Dùng `pg_trgm` (Postgres Trigram) kiểm tra độ tương đồng câu từ.
   - Hình ảnh: Dùng thuật toán **pHash** (Perceptual Hash) để phát hiện ảnh/biểu đồ bị nén, cắt xén, đổi kích thước.
3. **Tầng 3 (Semantic & Diagram Embedding)**: Dùng **pgvector** lưu vector embedding của câu hỏi và biểu đồ nhằm ngăn việc paraphrase, vẽ lại đề bài.

---

## 3. YÊU CẦU CHỨC NĂNG (FUNCTIONAL REQUIREMENTS)

### 3.1. Phân loại MoSCoW
- **Must-Have (Cốt lõi - Bắt buộc)**:
  - Xác thực & Phân quyền: Đăng ký (Email trường cấp), Đăng nhập, JWT Refresh Token, Đổi mật khẩu.
  - Quản lý quan hệ: Kết bạn (Request/Accept/Decline), Follow, Block, Report nội dung vi phạm.
  - Mạng xã hội: Đăng bài viết (Public, $\le 500$ từ, tối đa 4 ảnh), Like (chỉ có 1 cảm xúc Like), Comment ($\le 500$ từ, 1 ảnh/link/emote), Feed trang chủ (ưu tiên bạn bè, sắp xếp thời gian).
  - Nhắn tin 1-1 Realtime qua WebSocket STOMP (gửi tin, typing indicator, đã xem).
  - Đề xuất câu hỏi (Session Propose), hiển thị danh sách câu hỏi đã nộp.
  - Giảng viên duyệt/từ chối câu hỏi, tạo đề thi tự động.
- **Should-Have (Gia tăng điểm)**:
  - Push Notifications với FCM (Like, Comment, Tin nhắn, Đăng nhập nơi khác, Bạn đăng bài).
  - Tùy biến cài đặt âm thanh thông báo (âm thanh ghi âm giọng nói SV hoặc âm mặc định).
  - Tìm kiếm Full-text (bài viết, người dùng, câu hỏi) hỗ trợ đảo từ/không dấu.
  - Trình duyệt xem video, bộ sưu tập ảnh kiểu Facebook.
- **Could-Have (Điểm tối đa / Điểm A+)**:
  - Tích hợp AI Chat hỗ trợ Giảng viên chỉnh sửa câu hỏi trực tiếp (`/ai-refine`, `/ai-apply`).
  - Kiểm toán ảo giác AI (**BTPROP Hallucination Audit**) đánh giá rủi ro thông tin sai lệch.
  - Hệ thống Gamification: 6 Minigame dự đoán + Bảng xếp hạng Redis Real-time + Hệ thống Vật phẩm Cosmetics (Khung avatar, Badge, Hiệu ứng chat).

### 3.2. Chi tiết 6 Minigame Dự đoán (Gamification)
1. **Minigame 1 (Đoán số lượng người tham gia)**: SV dự đoán số lượng người đề xuất câu hỏi trong ngày hôm sau (sai số $\pm 5\%$ sẽ nhận thưởng).
2. **Minigame 2 (Đoán tỷ lệ duyệt)**: Dự đoán chính xác số câu hỏi của chính mình được GV duyệt (chia theo nhóm AI hoặc Tự làm).
3. **Minigame 3 (Đoán mức độ yêu thích)**: Trong 10 câu hỏi của phiên, SV dự đoán mức độ ưa thích của bạn học. Đúng từ $50\%$ trở lên nhận $+0.25$ điểm.
4. **Minigame 4 (Đoán dung lượng ngân hàng đề)**: Dự đoán tổng số câu hỏi trong ngân hàng đề môn học. Dành cho 3 người đoán chính xác và sớm nhất.
5. **Minigame 5 (Báo câu hỏi lỗi)**: Phát hiện câu bị sai/lỗi và đánh giá 0 sao; nếu câu đó từng được duyệt vào ngân hàng đề, chủ câu bị trừ điểm, người báo cáo được cộng điểm (công bố cuối kỳ).
6. **Minigame 6 (Phát hiện câu của AI)**: Xem 7 câu hỏi và đoán câu nào do LLM sinh ra. Người trả lời đúng hết và sớm nhất được cộng điểm.

---

## 4. YÊU CẦU PHI CHỨC NĂNG (NON-FUNCTIONAL REQUIREMENTS)

1. **Hiệu năng & Caching**:
   - Tối ưu hóa tải trang chủ: Toàn bộ Newsfeed trang chủ phải có cơ chế cache (Redis) để load tức thì từ lần thứ 2 trở đi.
   - Bảng xếp hạng Gamification Top 10 Real-time tính toán qua Redis Sorted Set ($O(\log N)$) để tránh quá tải I/O Database quan hệ.
2. **Trải nghiệm người dùng Mobile (UX/UI)**:
   - Các hiệu ứng chuyển động (Animation), xem Media, thao tác "Pull down to refresh", "Pull up to load more" tương đương trải nghiệm ứng dụng Facebook.
   - Xem bài viết dài: Hỗ trợ nút "Xem thêm" để mở rộng văn bản (sau khi mở rộng không cho thu gọn lại).
   - Validate Offline: Toàn bộ dữ liệu nhập (Regex Email trường, mật khẩu, format số điện thoại) phải được kiểm tra phía Client trước khi gọi mạng. Nếu không có Internet, Client phải cảnh báo ngay lập tức.
   - Tắt ứng dụng: Ứng dụng di động cần có nút Thoát/Đóng hoàn toàn.
3. **An toàn & Bảo mật (Security & Privacy)**:
   - Mã hóa dữ liệu nhạy cảm của người dùng cả ở tầng truyền tải (HTTPS/WSS) và tầng lưu trữ.
   - Quét mã độc (Antivirus scan như ClamAV) cho các tệp zip/media tải lên.
   - Chặn người dùng tự ý xóa vĩnh viễn tài khoản trong hệ thống.
   - Giới hạn file tải lên: Ảnh tối đa 4MB, không hỗ trợ ảnh GIF động.
4. **Quy chuẩn mã nguồn & Thiết kế**:
   - Các màu sắc trong ứng dụng không được hard-code tên màu mà phải định nghĩa tập trung bằng mã HEX trong một file hằng số (Constants file).

---

## 5. THIẾT KẾ CƠ SỞ DỮ LIỆU CỐT LÕI (DATABASE SCHEME)

Hệ thống sử dụng cơ sở dữ liệu quan hệ **PostgreSQL**, tích hợp **JSONB** và extension **pgvector**:

1. **`users`**: `id`, `email`, `password_hash`, `full_name`, `role` (STUDENT, LECTURER, ADMIN), `avatar_url`, `cover_url`, `frame_url`, `bio`, `faculty`, `major`, `code` (MSSV/Mã cán bộ), `is_verified`, `created_at`.
2. **`device_tokens`**: `id`, `user_id`, `fcm_token`, `platform` (IOS, ANDROID), `device_name`, `is_active`, `last_active_at`.
3. **`posts`**: `id`, `user_id`, `content`, `media_urls` (JSONB/Array), `post_type` (SOCIAL_POST, LEARNING_VIDEO, QUESTION_APPROVED_NOTIFICATION), `subject_id`, `session_id`, `like_count`, `comment_count`, `is_edited`, `created_at`, `updated_at`.
4. **`comments`**: `id`, `target_type` (POST, QUESTION, SESSION), `target_id`, `user_id`, `parent_comment_id`, `content`, `media_url`, `is_edited`, `is_deleted`, `created_at`.
5. **`reactions`**: `id`, `target_type`, `target_id`, `user_id`, `reaction_type` (LIKE), `created_at`.
6. **`friendships`**: `id`, `requester_id`, `addressee_id`, `status` (PENDING, ACCEPTED, DECLINED), `created_at`, `updated_at`.
7. **`follows`**: `id`, `follower_id`, `following_id`, `created_at`.
8. **`user_blocks`**: `id`, `blocker_id`, `blocked_id`, `created_at`.
9. **`reports`**: `id`, `reporter_id`, `target_type` (POST, COMMENT, USER, QUESTION), `target_id`, `violation_type`, `description`, `evidence_urls`, `status`, `created_at`.
10. **`propose_sessions`**: `id`, `user_id`, `subject_id`, `title`, `content`, `status` (PENDING, REVIEWING, RESOLVED), `questions_count`, `created_at`.
11. **`questions`**: `id`, `session_id`, `subject_id`, `content`, `image_urls`, `options` (JSONB: key, text, media_url), `correct_answer`, `explanation`, `source` (HUMAN, LLM - *ẩn với GV*), `confidence_score`, `status` (PENDING, EDIT_NEEDED, APPROVED, REJECTED), `reviewed_by`, `embedding` (VECTOR), `p_hash`, `content_hash`.
12. **`question_ratings`**: `id`, `question_id`, `user_id`, `rating` (0 đến 4), `comment`, `created_at`.
13. **`exams`**: `id`, `subject_id`, `title`, `created_by`, `difficulty_distribution` (JSONB), `topic_weights` (JSONB), `questions_count`, `created_at`.
14. **`conversations` & `conversation_members`**: `id`, `type` (DIRECT), `last_message_id`, `created_at`.
15. **`messages`**: `id`, `conversation_id`, `sender_id`, `content`, `media_urls`, `message_type`, `reply_to_message_id`, `is_edited`, `is_deleted_me`, `is_deleted_everyone`, `created_at`.
16. **`ai_edit_logs`**: `id`, `question_id`, `lecturer_id`, `prompt`, `raw_response`, `belief_tree_audit` (JSONB BTPROP), `is_hallucinated`, `status` (APPLIED, DISCARDED), `created_at`.
17. **`predictions` & `leaderboards`**: Lưu trữ dữ liệu minigame dự đoán của SV và điểm tích lũy.

---

## 6. DANH MỤC API ĐẶC TẢ (API SPECIFICATION)

Mọi API tuân thủ tiền tố: `/api/v1`

### 6.1. Nhóm 1: Xác thực & Quản lý người dùng (Authentication & User Management)
- `POST /auth/register`: Đăng ký tài khoản sinh viên với Email trường cấp.
- `POST /auth/verify`: Xác thực mã OTP gửi về email, kích hoạt tài khoản.
- `POST /auth/resend-verify`: Gửi lại mã kích hoạt.
- `POST /auth/login`: Đăng nhập, trả về Access Token, Refresh Token, User Profile.
- `POST /auth/logout`: Đăng xuất, hủy session thiết bị và Refresh Token.
- `POST /auth/change-password`: Đổi mật khẩu tài khoản.
- `POST /auth/reset-password`: Quên mật khẩu qua mã OTP.
- `POST /auth/refresh`: Cấp mới Access Token bằng Refresh Token.
- `GET /users/me`: Lấy thông tin cá nhân của người đang đăng nhập.
- `GET /users/{userId}`: Lấy profile người dùng khác (kèm trạng thái quan hệ bạn bè, follow, block).
- `PUT /users/me`: Cập nhật bio, tên hiển thị, ảnh đại diện, ảnh bìa.
- `DELETE /users/me`: API đánh dấu xóa tài khoản (bị hạn chế hoặc xử lý theo quyền hệ thống).
- `POST /devices/register`: Đăng ký Device Token (FCM token, Device OS, Version).
- `DELETE /devices/register`: Xóa Device Token khi logout thiết bị.

### 6.2. Nhóm 2: Ngân hàng đề thi & Nguồn lực đám đông (Exam Bank & Crowdsourcing)
- `POST /sessions/propose`: Nộp danh sách câu hỏi theo phiên; trả về cảnh báo trùng lặp từ 3 tầng phát hiện (MD5, pHash, Embedding).
- `GET /sessions/my-submissions`: Danh sách các phiên gửi đề của bản thân (phân trang bằng Cursor: `after`).
- `GET /sessions/my-submissions/{sessionId}`: Chi tiết câu hỏi trong phiên nộp của SV.
- `PUT /sessions/my-submissions/{sessionId}`: Sửa nội dung câu hỏi trong phiên nộp khi chưa duyệt.
- `DELETE /sessions/my-submissions/{sessionId}`: Thu hồi/Xóa phiên đề xuất.
- `GET /users/{userId}/questions`: Lấy danh sách câu hỏi công khai của 1 người dùng.
- `POST /questions/{questionId}/answer`: SV làm thử bài và kiểm tra đáp án đúng.
- `GET /questions/{questionId}/statistics`: Thống kê tần suất chọn đáp án ($A, B, C, D$) và phân phối rate sao.
- `POST /questions/{questionId}/rate`: Đánh giá chất lượng/độ khó câu hỏi ($[0; 4]$ sao) kèm lý do.
- `GET /questions/{questionId}/ratings`: Danh sách đánh giá của câu hỏi.
- `GET /sessions/pending`: Giảng viên lấy danh sách phiên nộp đang chờ duyệt (hỗ trợ sắp xếp theo rate/react).
- `GET /sessions/{sessionId}`: Giảng viên xem chi tiết phiên duyệt.
- `POST /sessions/approve`: Giảng viên chấp thuận đưa danh sách câu hỏi vào ngân hàng đề.
- `POST /sessions/reject`: Giảng viên từ chối câu hỏi.
- `PUT /questions/{questionId}`: Giảng viên trực tiếp sửa nội dung/đáp án câu hỏi.
- `POST /questions/{questionId}/ai-refine`: GV prompt cho AI sửa đổi văn phong, sinh thêm lựa chọn; nhận kèm kết quả kiểm toán ảo giác (Hallucination Audit).
- `POST /questions/{questionId}/ai-apply`: GV chấp nhận hoặc từ chối áp dụng bản sửa của AI vào đề bài.
- `GET /questions/export`: Giảng viên xuất dữ liệu ngân hàng câu hỏi.
- `POST /exams/generate`: Tạo đề thi trắc nghiệm theo ma trận cấu hình (số lượng, tỉ lệ độ khó, tỉ lệ chương).
- `GET /exams/{examId}`: Xem chi tiết cấu trúc đề thi đã sinh.
- `GET /exams/my-exams`: Danh sách đề thi đã tạo.
- `GET /exams/{examId}/export`: Tải file đề thi (PDF, DOCX) kèm hoặc không kèm đáp án.

### 6.3. Nhóm 3: Gamification & Minigames
- `POST /games/prediction/participants`: Tham gia Minigame 1 (Dự đoán số người nộp câu hỏi hôm sau).
- `POST /games/prediction/approved-questions`: Tham gia Minigame 2 (Đoán số câu của mình được duyệt).
- `POST /games/prediction/bank-size`: Tham gia Minigame 4 (Đoán dung lượng ngân hàng đề môn học).
- `GET /games/my-predictions`: Xem lịch sử và kết quả các phiên dự đoán của bản thân.
- `GET /games/leaderboard`: Lấy bảng xếp hạng điểm tích lũy sinh viên (tuần, tháng, all-time qua Redis).
- `GET /cosmetics/my-inventory`: Xem bộ sưu tập khung đại diện, huy hiệu đã mở khóa.
- `GET /cosmetics/shop`: Xem cửa hàng đổi vật phẩm bằng điểm tích lũy.
- `PUT /cosmetics/equip`: Trang bị khung avatar/huy hiệu đại diện.
- `PUT /cosmetics/unequip`: Gỡ trang bị trở về mặc định.

### 6.4. Nhóm 4: Mạng xã hội cốt lõi (Social Network Core)
- `POST /posts`: Đăng bài viết cộng đồng, chia sẻ video bài giảng của GV (tối đa 4 ảnh, $\le 500$ từ).
- `GET /posts/{id}`: Xem chi tiết bài viết.
- `PUT /posts/{id}`: Chỉnh sửa bài viết cá nhân.
- `PUT /posts/{id}/lecturer-notes`: Giảng viên đính kèm ghi chú học thuật lên bài viết.
- `DELETE /posts/{id}`: Xóa bài viết.
- `GET /video-posts`: Lấy feed chuyên biệt dành cho video bài giảng.
- `POST /comments`: Bình luận vào bài viết / câu hỏi / session (tối đa 500 từ, 1 ảnh/link/emote).
- `GET /comments`: Lấy danh sách bình luận (lồng 1 cấp replies, lọc nội dung người bị block).
- `PUT /comments/{commentId}`: Chỉnh sửa bình luận (nếu cho phép).
- `DELETE /comments/{commentId}`: Xóa bình luận của chính người dùng.
- `POST /react`: Bày tỏ cảm xúc (Chỉ có Like hoặc gỡ Like).
- `GET /activity-feeds`: Bảng tin trang chủ người dùng (ưu tiên bài bạn bè, áp dụng thuật toán trọng số).
- `GET /activity-feeds/new-count`: Kiểm tra số lượng tin mới kể từ timestamp gần nhất.
- `GET /search`: Tìm kiếm tổng hợp (bài viết, sinh viên, câu hỏi) hỗ trợ không dấu, hoán vị từ.
- `GET /search/saved`: Xem lịch sử từ khóa đã tìm kiếm và từ khóa thịnh hành.
- `DELETE /search/saved/{id}`: Xóa lịch sử từ khóa tìm kiếm.
- `POST /media/upload`: Tải tệp tin ảnh/video trực tiếp (Multipart, kích thước $\le 4$MB).
- `POST /media/presign`: Lấy đường dẫn Presigned S3 URL để Client tự upload trực tiếp lên Cloud Storage.

### 6.5. Nhóm 5: Mối quan hệ, Quyền riêng tư & An toàn (Relationships & Privacy)
- `POST /friendships/request`: Gửi lời mời kết bạn (2 chiều).
- `POST /friendships/accept`: Chấp nhận lời mời kết bạn.
- `POST /friendships/decline`: Từ chối lời mời kết bạn.
- `DELETE /friendships/{friendId}`: Hủy kết bạn.
- `GET /friendships`: Xem danh sách bạn bè hiện tại.
- `GET /friendships/requests/received`: Xem các lời mời kết bạn được gửi đến.
- `GET /friendships/requests/sent`: Xem các lời mời kết bạn bản thân đã gửi đi.
- `POST /follows/{targetUserId}`: Theo dõi tài khoản (1 chiều, dành cho theo dõi Giảng viên).
- `DELETE /follows/{targetUserId}`: Bỏ theo dõi tài khoản.
- `GET /follows/following`: Danh sách những người đang theo dõi.
- `GET /follows/followers`: Danh sách người đang theo dõi tài khoản này.
- `GET /users/{userId}/relationship-stats`: Kiểm tra quan hệ chéo (is_friend, is_following, is_blocked).
- `POST /blocks/{targetUserId}`: Chặn người dùng.
- `DELETE /blocks/{targetUserId}`: Bỏ chặn người dùng.
- `GET /blocks`: Xem danh sách tài khoản đã chặn.
- `POST /report`: Gửi báo cáo vi phạm tiêu chuẩn cộng đồng (Spam, Quấy rối, Đề bài sai quy định).

### 6.6. Nhóm 6: Nhắn tin & Thông báo (Messaging & Notifications)
- `GET /conversations`: Lấy danh sách hội thoại trực tiếp (1-1).
- `POST /conversations/direct`: Tạo hoặc mở hội thoại trực tiếp với 1 người dùng.
- `GET /conversations/{id}/messages`: Tải lịch sử tin nhắn của cuộc trò chuyện (phân trang Cursor).
- `DELETE /messages/{id}`: Xóa tin nhắn (xóa phía tôi hoặc thu hồi phía mọi người).
- `GET /notifications`: Danh sách thông báo nội bộ (like, comment, bạn mới, cảnh báo đăng nhập).
- `POST /notifications/{id}/read`: Đánh dấu đã đọc 1 thông báo.
- `POST /notifications/read-all`: Đánh dấu đọc tất cả thông báo.
- `GET /settings/push`: Lấy cấu hình bật/tắt push notification và âm thanh thông báo.
- `PUT /settings/push`: Cập nhật cấu hình push notification và tùy biến âm thanh/rung.

#### WebSocket STOMP Endpoints (Real-time Messaging)
- **`SUB /user/queue/messages`**: Lắng nghe tin nhắn mới gửi đến riêng tài khoản.
- **`SUB /topic/conv.{id}.typing`**: Lắng nghe trạng thái đang gõ phím của đối phương trong cuộc hội thoại `id`.
- **`SEND /app/chat.send`**: Gửi tin nhắn mới vào phòng trò chuyện.
- **`SEND /app/chat.read`**: Gửi sự kiện đã đọc tin nhắn.
- **`SEND /app/chat.typing`**: Gửi trạng thái đang gõ phím (`is_typing: true/false`).

---

## 7. QUY CHUẨN MÃ TRẢ VỀ CỦA HỆ THỐNG (SYSTEM RESPONSE CODES)

Tất cả các API tuân theo cấu trúc trả về chuẩn:
```json
{
  "code": "1000",
  "message": "SUCCESS",
  "data": { ... }
}
```

### Bảng mã phản hồi tiêu biểu:
| Code | Message Key | Ý nghĩa / Giải thích |
| :--- | :--- | :--- |
| **1000** | `SUCCESS` | Yêu cầu xử lý thành công |
| **1001** | `DATABASE_CONNECTION_ERROR` | Lỗi kết nối Cơ sở dữ liệu |
| **1002** | `MISSING_REQUIRED_PARAMETER` | Thiếu tham số bắt buộc trong Request |
| **1003** | `INVALID_PARAMETER_TYPE` | Kiểu dữ liệu tham số không hợp lệ |
| **1004** | `INVALID_PARAMETER_VALUE` | Giá trị dữ liệu gửi lên không hợp lệ |
| **1005** | `UNKNOWN_SYSTEM_ERROR` | Lỗi không xác định phía hệ thống |
| **1006** | `FILE_SIZE_EXCEEDED` | Dung lượng tệp vượt quá mức cho phép ($\le 4$MB) |
| **1007** | `FILE_UPLOAD_FAILED` | Lỗi lưu trữ tệp lên kho Media |
| **1008** | `MEDIA_LIMIT_EXCEEDED` | Vượt số lượng ảnh quy định (Tối đa 4 ảnh) |
| **1009** | `ACCESS_DENIED` | Không có quyền thực thi (Role-based Authorization) |
| **1010** | `ACTION_ALREADY_PERFORMED` | Hành động đã được thực hiện trước đó |
| **1011** | `CONTENT_VIOLATES_POLICY` | Vi phạm tiêu chuẩn nội dung cộng đồng |
| **2001** | `QUESTION_NOT_FOUND` | Không tìm thấy câu hỏi tương ứng |
| **2002** | `QUESTION_ALREADY_REVIEWED` | SV cố tình sửa câu hỏi khi GV đã duyệt (`APPROVED`) |
| **2003** | `DUPLICATE_QUESTION_DETECTED` | Phát hiện câu trùng lặp bởi hệ thống Multi-tier Deduplication |
| **2004** | `INVALID_QUESTION_FORMAT` | Không đọc hoặc parse được định dạng câu hỏi (.txt/.zip) |
| **2005** | `FILE_CONTAINS_MALWARE` | Quét virus phát hiện mã độc trong file nộp |
| **2006** | `REVIEW_PERMISSION_DENIED` | SV gọi API duyệt bài chỉ dành riêng cho GV |
| **2007** | `QUESTION_HIDDEN_BY_AUTHOR` | Câu hỏi đã bị tác giả ẩn hoặc xóa |
| **2008** | `SESSION_NOT_FOUND` | Phiên đề xuất câu hỏi không tồn tại hoặc đã kết thúc |
| **2009** | `POST_NOT_FOUND` | Không tìm thấy bài viết |
| **2101** | `AI_SERVICE_UNAVAILABLE` | Máy chủ AI Local quá tải hoặc không khả dụng |
| **2102** | `AI_RESPONSE_FORMAT_INVALID` | AI trả về định dạng sai lệch chuẩn JSON quy định |
| **2103** | `HALLUCINATION_DETECTED` | Phát hiện ảo giác học thuật trong nội dung câu hỏi sửa |
| **2104** | `AI_IMAGE_MODIFICATION_NOT_SUPPORTED` | Cố tình prompt yêu cầu AI vẽ lại hình/biểu đồ kỹ thuật |
| **2105** | `AI_RATE_LIMIT_EXCEEDED` | Vượt ngưỡng tần suất gọi dịch vụ AI |
| **9992** | `USER_NOT_VERIFIED` | Tài khoản chưa xác thực kích hoạt email |
| **9993** | `VERIFICATION_CODE_INVALID` | Mã OTP kích hoạt sai hoặc đã hết hạn |
| **9994** | `NO_MORE_DATA` | Đã duyệt hết dữ liệu ở trang cuối (Cursor kết thúc) |
| **9995** | `USER_NOT_FOUND` | Người dùng không tồn tại |
| **9996** | `USER_ALREADY_EXISTS` | Email người dùng đã được đăng ký trên hệ thống |
| **9997** | `METHOD_NOT_ALLOWED` | Phương thức HTTP (GET, POST, ...) không đúng |
| **9998** | `TOKEN_INVALID_OR_EXPIRED` | JWT Access Token hết hạn hoặc sai chữ ký |
| **9999** | `UNHANDLED_EXCEPTION` | Ngoại lệ hệ thống chưa được kiểm soát |

---

## 8. QUY TRÌNH BẢO VỆ VÀ TIÊU CHÍ ĐÁNH GIÁ (BÀI TẬP LỚN IT4788)

1. **Phân công đội ngũ (Nhóm tối đa 5 người)**:
   - 01 thành viên làm giao diện Mobile (React Native / Flutter).
   - 02 thành viên cài đặt mô hình nghiệp vụ, Backend Core & Database.
   - 01 thành viên AI Algorithm & Data deduplication / Web Admin.
   - 01 thành viên Tester & Merge Code / QA / DevOps.
2. **Yêu cầu môi trường Demo bảo vệ**:
   - Sử dụng tối thiểu **2 thiết bị di động THẬT** kết nối mạng di động độc lập (3G/4G).
   - **Không chấp nhận máy ảo/giả lập**.
   - Thiết bị di động phải chia sẻ màn hình trực tiếp lên laptop qua cổng USB để thực hiện kiểm thử ngắt mạng đột ngột (Offline Handling).
3. **Tiêu chuẩn tính điểm**:
   - Hoàn thành tối thiểu **$70\%$ khối lượng chức năng** cốt lõi để đạt điểm tối đa phần cơ bản.
   - Thứ tự ưu tiên triển khai: Core Features (Đề xuất câu hỏi, Duyệt đề, Tạo đề thi, Bài viết, Bình luận, Chat WebSocket, Friends) trước $\rightarrow$ Tích hợp AI (Chat sửa câu hỏi, Kiểm soát ảo giác BTPROP, Deduplication Vector/pHash) & Gamification sau để đạt điểm A+.