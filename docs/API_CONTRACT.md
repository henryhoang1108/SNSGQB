# Hợp đồng API

Bản OpenAPI 3.1.0 trong repo có **160 path, 183 operation và 365 schema**. [Đặc tả API](../api/v1/docs/openapi.json)

## Phạm vi và sinh type

Spec quy định: **“Các API dành cho admin không cần gọi và không được gọi.”** Áp dụng cho mọi client trong repo, gồm cả web shell mang tên `web-admin`. Không gọi `/admin/*` hoặc `/auth/admin/*` trên server được cung cấp.

```sh
npm run check:spec
npm run codegen
npm run check:generated
```

Generator clone spec, loại các path admin và dedupe enum trên bản sao; không sửa file nguồn. `packages/api-types/src/schema.d.ts` là type dùng chung và cần đưa vào version control. Có 28 operation admin bị loại khỏi tập path của client. Schema liên quan có thể vẫn còn để giữ `$ref` hợp lệ.

Bốn enum trùng đã biết từ upstream được báo warning; `$ref` treo, metadata thiếu và enum trùng mới làm kiểm tra thất bại. Khi nhận spec mới từ nguồn có thẩm quyền, chạy lại các lệnh trên và review thay đổi. Spec do backend local sinh chỉ mô tả controller local, chưa tương đương bản cung cấp.

## URL, xác thực và phản hồi

REST mặc định: `https://snsqb.duckdns.org/api/v1`. STOMP: `wss://snsqb.duckdns.org/api/v1/ws`. Base URL cấu hình trong `apps/mobile/.env`.

Header cho request được bảo vệ: `Authorization: Bearer <access_token>`. Endpoint xác thực công khai chỉ có `POST /auth/login` và `POST /auth/refresh`; không có đăng ký, OTP hay đặt lại mật khẩu công khai.

```json
{ "code": "1000", "message": "Thành công", "data": {} }
```

- `code` là string. API công bố và các module 12, 13, 15b, 15c, 16a, 17, 18 local trả `"1000"` khi thành công. Các controller cũ của scaffold local dùng `"0000"`. Field dùng snake_case.
- Response lỗi cũng dùng envelope; đọc cả HTTP status và mã/body lỗi.
- `data` có thể `null`. Nhiều schema upstream không khai báo `required`; không ép mọi field thành bắt buộc khi dùng type sinh.
- Danh sách có cursor thường dùng `after`, `limit` và `data.items`, `data.pagination { before, after, has_prev, has_next }`. Kiểm tra từng operation vì không phải mọi danh sách đều cùng shape.
- Bảng mã `3xxx` trong scaffold local còn tạm; ưu tiên thông điệp và mã thực tế của server, chưa coi đây là hợp đồng đã chốt.

## Phiên và thiết bị

`LoginRequest` yêu cầu `email`, `password`, `device_id`, `platform` (`IOS | ANDROID | DESKTOP | WEB`); các field `fid`, `device_name`, `os_version`, `app_version` tùy chọn.

`AuthResponse` có `user_id`, `username`, `role`, token và các field hồ sơ. Dùng `GET /users/me` (`ProfileResponse`) để khôi phục hồ sơ đầy đủ. Client hỗ trợ vai trò `STUDENT` và `LECTURER`.

`POST /auth/refresh` nhận `{ "refresh_token": "..." }`; gọi không kèm bearer cũ và không tự kích hoạt refresh nữa. Gộp request refresh đồng thời, retry request gốc tối đa một lần; token bị từ chối thì xóa phiên. Phân biệt lỗi mạng với token không hợp lệ để giữ phiên offline.

`POST /auth/logout` không được kích hoạt refresh. Thiết bị dùng `/devices`, `/devices/fid`, `/devices/fid/unregister` và các thao tác theo `deviceId` đúng spec. Firebase Installations cung cấp FID; Firebase Messaging cung cấp FCM token, hai giá trị khác nhau.

## Media

1. `POST /medias/presign` với `files[]`, mỗi phần tử gồm `file_name`, `file_size`, `content_type`, `purpose`; tối đa 10 tệp mỗi lần presign.
2. Nhận `data.presigned_urls[]` với `object_key`, `upload_url`, `public_url`, `expires_in_seconds`.
3. PUT binary trực tiếp lên `upload_url`, `Content-Type` đúng loại tệp, **không gửi bearer của API**.
4. Dùng `public_url` trong payload. `/medias/verify` dùng để kiểm tra URL khi cần.

Ngoài ra có `/medias/upload` multipart. Purpose: `AVATAR | COVER | QUESTION | POST | COMMENT | CHAT | DOCUMENT`. Ảnh không vượt 4 MB, tối đa 4 ảnh mỗi bài; chặn GIF theo yêu cầu đề tài. Giới hạn mỗi bài khác giới hạn số tệp của presign.

## Module 12 · Thông báo

Các endpoint dưới đây yêu cầu bearer token. Backend lấy tài khoản từ JWT.

| Method | Path | Dữ liệu trả về |
|---|---|---|
| GET | `/notifications?after=105&limit=20` | `items`, `pagination` và tổng `unread_count` của người nhận trên tất cả các trang |
| POST | `/notifications/{id}/read` | `notification_id`, `read`, `read_at` và `unread_count`. Gọi lại giữ nguyên thời điểm đọc đầu tiên. ID của người khác trả 403, ID không tồn tại trả 404 |
| POST | `/notifications/read-all` | Đánh dấu đã đọc toàn bộ thông báo của tài khoản hiện tại và trả `data: null` |
| GET | `/settings/push` | `push_enabled`, `categories`, `quiet_hours`, `sound_enabled`, `vibration_enabled` |
| PUT | `/settings/push` | Lưu các trường gửi lên và trả toàn bộ cài đặt sau cập nhật |

Ví dụ body để tắt một danh mục và bật giờ yên tĩnh qua đêm.

```json
{"categories":{"SOCIAL":{"enabled":false}},"quiet_hours":{"enabled":true,"start_time":"22:00","end_time":"07:00"}}
```

Backend local hỗ trợ `SOCIAL`, `ACADEMIC`, `GAMIFICATION` và `SYSTEM`. Mặc định local bật push, âm thanh, rung và cả bốn danh mục. Giờ yên tĩnh ban đầu tắt, thời gian dùng định dạng 24 giờ `HH:mm`. Cài đặt được lưu theo tài khoản. Quyền nhận push và đăng ký Firebase thuộc từng thiết bị.

Backend local có bộ gửi FCM HTTP v1 sau khi commit sự kiện `QUESTION_APPROVED`, đọc các token đang hoạt động trong `device_tokens.fcm_token` và tôn trọng `push_enabled`, danh mục, giờ yên tĩnh. Bộ gửi tắt mặc định; bật bằng `PUSH_ENABLED=true` và service account JSON qua `FIREBASE_SERVICE_ACCOUNT_PATH` hoặc `GOOGLE_APPLICATION_CREDENTIALS`. Hợp đồng API không đổi: chưa có endpoint nhận FCM registration token, và FID không thay thế được FCM registration token khi gửi HTTP v1.

## Module 13 · Dòng hoạt động

| Method | Path | Dữ liệu trả về |
|---|---|---|
| GET | `/activity-feeds?after=500&limit=20` | `items` và `pagination`. Mỗi sự kiện có `feed_id`, `target_type`, `target_id`, `action_type`, `actor`, `content`, `created_at` và `weight` |
| GET | `/activity-feeds/new-count?since=1735689600000` | `new_count` đếm các sự kiện có `created_at` sau mốc đã gửi. API nhận epoch milliseconds hoặc chuỗi ISO-8601 có múi giờ. Mốc sai trả 400. Backend local trả 0 khi thiếu `since` |

Hai danh sách thông báo và hoạt động sắp theo ID giảm dần. Bỏ `after` ở trang đầu, dùng `pagination.after` khi `has_next` bằng `true`. `limit` mặc định là 20 và nhận giá trị từ 1 đến 50.

Danh sách hoạt động và bộ đếm dùng cùng điều kiện hiển thị. Người dùng thấy hoạt động của mình, hoạt động công khai của người mình theo dõi và hoạt động công khai hoặc dành cho bạn bè của bạn đã kết bạn. Chặn ở một trong hai chiều loại tác giả khỏi cả hai kết quả.

`content` chứa metadata theo loại sự kiện. Đọc `target_type` cùng `target_id` khi mở chi tiết. Vai trò hiển thị tùy chọn `actor.role` nhận `STUDENT`, `LECTURER`, `ADMIN` hoặc `SYSTEM`. [OpenAPI công bố](https://hieudv.id.vn/api/v1/docs/openapi.json)

Flyway V3 tạo bảng `notifications`, `activity_feed_events` và cột `users.push_settings`. Dữ liệu thông báo và hoạt động do các module phát sinh sự kiện ghi vào. Database mới trả danh sách rỗng cho tới khi có dữ liệu.

## Module 15b và 15c · Danh mục môn học và chủ đề

| Method | Path | Hành vi |
|---|---|---|
| GET | `/subjects` | Người dùng đã đăng nhập xem các môn theo tên, gồm `subject_id`, `code`, `name` |
| GET | `/subjects/{subjectId}/topics` | Trả về các chủ đề đang dùng theo tên, gồm `id`, `name`, `active` |
| GET | `/lecturer/subjects/{subjectId}/topics` | Trả cả chủ đề đã ngừng sử dụng và `version` của từng chủ đề |
| POST | `/lecturer/subjects/{subjectId}/topics` | Nhận `name` và `active` tùy chọn. Giá trị mặc định của `active` là `true` |
| PUT | `/lecturer/subjects/{subjectId}/topics/{topicId}` | Nhận `name`, `version` đã đọc và `active` tùy chọn. Bỏ qua `active` để giữ trạng thái hiện tại |

Quản trị viên và giảng viên được phân công dạy môn có quyền quản lý. Tên chủ đề dài tối đa 100 ký tự và phải duy nhất trong môn khi so sánh không phân biệt hoa thường. Cập nhật với phiên bản cũ trả HTTP 412. Ngừng sử dụng một chủ đề vẫn giữ liên kết với câu hỏi đã gắn.

Flyway V4 tạo `subjects`, `subject_lecturers`, `subject_topics` và thêm `questions.topic_id`. Trên backend local, mỗi dòng `subject_lecturers(subject_id, lecturer_id)` cấp quyền quản lý chủ đề cho một giảng viên của môn đó. Danh mục mới khởi tạo rỗng.

## Module 16a · Quản lý lớp học phần

Giảng viên và quản trị viên dùng tài khoản đã xác thực để tra cứu lớp.

| Method | Đường dẫn | Hành vi |
|---|---|---|
| GET | `/lecturer/course-classes` | Danh sách chung trong kỳ đang mở. Quản trị viên có thể chọn `semester_id` |
| GET | `/lecturer/course-classes/my-classes` | Lớp do người gọi phụ trách trong kỳ đang mở. Truyền `include_history=true` để xem mọi kỳ. Nếu truyền `semester_id`, chỉ trả lớp của kỳ đó |
| GET | `/lecturer/course-classes/lecturers` | Danh bạ giảng viên đang hoạt động, gồm họ tên, email, mã cán bộ và khoa/viện |
| POST | `/lecturer/course-classes` | Tạo lớp từ `class_code` và `subject_id`. Bỏ qua `semester_id` để dùng kỳ đang mở. Mặc định người tạo phụ trách lớp. Chỉ quản trị viên được chỉ định `lecturer_id` |
| GET | `/lecturer/course-classes/{courseClassId}` | Chi tiết môn, kỳ, giảng viên và tổng số sinh viên |
| GET | `/lecturer/course-classes/{courseClassId}/students` | Danh sách ghi danh, thông tin sinh viên và thời điểm vào lớp |
| POST | `/lecturer/course-classes/{courseClassId}/students` | Giảng viên phụ trách hoặc quản trị viên ghi danh theo `student_codes`, `student_user_ids` hoặc cả hai |

Trên backend local, mã lớp là duy nhất trong từng học kỳ. Ghi danh đếm mỗi sinh viên một lần kể cả khi gửi cả MSSV và ID của cùng tài khoản. Kết quả trả `total_enrolled` (mới thêm), `already_enrolled_count` (đã có), `not_found_count` (tổng số định danh chưa khớp), `not_found_codes` (các MSSV chưa khớp) và `not_found_user_ids` (các ID tài khoản chưa khớp). Backend cũ có thể thiếu `not_found_user_ids`. ID tài khoản cần thuộc một sinh viên. MSSV có số 0 ở đầu được giữ nguyên.

Flyway V5 tạo `semesters`, `active_semester`, `course_classes` và `course_class_students`. Để dùng học kỳ mặc định trên DB local, tạo học kỳ trong `semesters` và đặt ID vào dòng duy nhất của `active_semester(semester_id)`. Khi bảng này rỗng, danh sách kỳ hiện tại rỗng và tạo lớp cần `semester_id` cụ thể. Giảng viên phụ trách lớp của kỳ đang mở cũng có quyền quản lý chủ đề của môn ở module 15c.

Sinh viên đọc các lớp đã ghi danh qua `GET /sessions/my-enrolled-course-classes`. Lớp của kỳ trước vẫn xuất hiện với `can_propose=false`.

## Module 17 · Phiên đề xuất câu hỏi

Các đường dẫn sau yêu cầu tài khoản đã xác thực.

| Method | Đường dẫn | Hành vi |
|---|---|---|
| GET | `/sessions/my-enrolled-course-classes` | Trả lớp đang học và lịch sử ghi danh, kèm `can_propose` |
| POST | `/sessions/propose` | Nhận tiêu đề, lớp đã ghi danh trong kỳ đang mở và ít nhất 3 câu hỏi. Trả HTTP 201, ID, mã phiên và trạng thái `PENDING` |
| GET | `/sessions/my-submissions` | Tìm trong các phiên của người gọi theo `subject_id`, `status` và `q` tối đa 200 ký tự. Từ khóa khớp mã phiên, tiêu đề, mô tả, tên hoặc mã môn. Sau khi chốt, tác giả thấy số câu được duyệt |
| GET | `/sessions/my-submissions/{sessionId}` | Tác giả xem câu hỏi theo thứ tự, phương án, ảnh, nguồn, độ khó, độ tự tin và phản hồi duyệt |
| PUT | `/sessions/my-submissions/{sessionId}` | Tác giả sửa phiên `PENDING`. Có thể cập nhật tiêu đề, mô tả, nguồn, lớp hoặc danh sách câu hỏi |
| DELETE | `/sessions/my-submissions/{sessionId}` | Tác giả xóa phiên `PENDING` cùng các câu hỏi và liên kết ảnh. PUT và DELETE thành công trả HTTP 200 với `data: null` |
| GET | `/sessions/practice-catalog` | Danh mục phiên `RESOLVED` cho người đã đăng nhập. Lọc theo `subject_id`, tìm tiêu đề hoặc mã phiên bằng `q` tối đa 120 ký tự. Dữ liệu công khai gồm thông tin bộ câu hỏi, môn, số câu và tương tác |

Cả hai danh sách trả `data.contents` và `data.pagination`, sắp theo ID giảm dần. Trang sau dùng `pagination.after` cùng bộ lọc. Giá trị mặc định của `limit` là 10, tối đa 50.

Trên backend local, PUT giữ các trường được bỏ qua. Nếu gửi `questions`, danh sách phải có ít nhất 3 phần tử và xác định thứ tự cuối cùng. Câu có `question_id` giữ ID và các thuộc tính được bỏ qua. ID trùng hoặc thuộc phiên khác trả 400. Câu mới có ID rỗng và cần nội dung, phương án có đáp án đúng, nguồn và độ tự tin từ 0 đến 4. Độ khó ban đầu là `UNCLASSIFIED`. Đổi sang lớp của môn khác sẽ gỡ chủ đề cũ. Trong cùng môn, chủ đề đã ngừng dùng được giữ đến khi tác giả gỡ hoặc thay thế. Lỗi ở một câu hoàn tác toàn bộ yêu cầu. Truy cập chi tiết của người khác hoặc sửa/xóa phiên đã bắt đầu duyệt trả 403. Phiên không tồn tại trả 404.

Backend tạo bản sao riêng cho ảnh từ địa chỉ công khai của kho R2 đã cấu hình. Ảnh tải tạm đã hết hạn trả 404 khi nộp. Các URL ngoài kho là liên kết tham chiếu. Khi gỡ ảnh hoặc xóa phiên, tác vụ nền thu hồi các bản sao đã hết liên kết. [Cấu hình kho ảnh](../infra/r2/README.md)

## Module 18 · Giảng viên duyệt câu hỏi

Giảng viên duyệt các phiên thuộc lớp mình phụ trách, kể cả lớp của kỳ trước. Quản trị viên có thể dùng các API này cho mọi lớp. Tài khoản sinh viên nhận HTTP 403. [Hợp đồng OpenAPI](../api/v1/docs/openapi.json)

| Method | Đường dẫn | Hành vi |
|---|---|---|
| GET | `/lecturer/sessions/reviewable` | Liệt kê phiên `PENDING` và `REVIEWING` trong `data.items`. Hỗ trợ `course_class_id`, `q`, `sort_by` và `limit` từ 1 đến 50, mặc định 10. Dùng một trong hai mốc `pagination.after` hoặc `pagination.before` cùng bộ lọc |
| GET | `/lecturer/sessions/{sessionId}` | Mở phiên đang chờ sẽ chuyển sang `REVIEWING`. Trả môn học, câu hỏi, đáp án, cảnh báo chất lượng, trạng thái dò trùng, cảnh báo đã lưu và lần biên tập gần nhất. Phiên đã chốt vẫn đọc được |
| PUT | `/lecturer/questions/{questionId}` | Sửa từng phần bằng `content`, `options`, `explanation`, `difficulty`, `topic_id` hoặc `clear_topic`. Bỏ qua `auto_approve` để giữ quyết định, gửi `true` để duyệt hoặc `false` để đưa về chờ |
| GET | `/lecturer/sessions/{sessionId}/questions/{questionId}/duplicate-matches` | Trả mảng câu đối sánh của đúng câu và phiên, gồm nội dung, ảnh, phương án có cờ đáp án đúng và lời giải |
| POST | `/lecturer/questions/{questionId}/retry-duplicate-check` | Đưa câu đang chờ duyệt có lượt dò lỗi về hàng đợi. Chi tiết câu cho biết `can_retry_duplicate_check` |
| POST | `/lecturer/sessions/approve` | Gửi `question_ids`. Duyệt thành công trả `points_earned: 0` |
| POST | `/lecturer/sessions/reject` | Gửi `question_ids`, mã `rejection_code` và ghi chú `reason` tùy chọn, tối đa 1.000 ký tự. Các quyết định trong một yêu cầu được ghi cùng giao dịch |
| POST | `/lecturer/sessions/{sessionId}/complete-review` | Chốt phiên, chuyển câu còn chờ sang `REJECTED` với mã `AUTO_REJECTED_ON_COMPLETION`. Phiên rỗng trả 400. Chốt lại phiên `RESOLVED` trả 200 |

`q` tìm theo tiêu đề, mã bộ câu hỏi, môn, mã lớp, học kỳ hoặc ID phiên. Backend local sắp theo `created_at` hoặc `id` giảm dần, hoặc `title` tăng dần. Danh sách trả bí danh tác giả. Nguồn và độ tự tin thuộc chi tiết riêng của tác giả ở module 17.

Cảnh báo dùng `question_id` để gắn với câu được dò. `scope` cho biết câu đối sánh ở cùng phiên hay trong ngân hàng của môn. `kind` phân biệt trùng hoàn toàn, khác đáp án đúng và tương tự. Worker local so sánh nội dung, đáp án và trigram. Ngưỡng tương tự trigram là 0,75. Khi có sẵn mã băm ảnh hoặc vector, worker cũng xét khoảng cách Hamming tối đa 5 bit và độ tương đồng cosine từ 0,90. Chỉnh nội dung hoặc phương án sẽ xóa kết quả cũ của phiên và xếp lịch dò lại.

Backend local cảnh báo khi đáp án đúng duy nhất dài ít nhất gấp đôi phương án sai dài nhất và chênh ít nhất 16 ký tự. Ở cấp phiên, cảnh báo xuất hiện khi có ít nhất ba câu với bốn phương án và một đáp án đúng, trong đó ít nhất 70% có đáp án đúng ở cùng một vị trí.

Khi chốt, các câu đã duyệt được đưa vào ngân hàng. Nếu có ít nhất một câu được duyệt, tác giả nhận điểm và một thông báo `QUESTION_APPROVED` liệt kê các câu đó. Cả hai được ghi trong cùng giao dịch với trạng thái `RESOLVED`. Hợp đồng quy định thời điểm cộng điểm. Backend local mặc định **1 điểm cho mỗi câu được duyệt**, cấu hình qua `REVIEW_POINTS_PER_APPROVED_QUESTION`. Sau khi chốt, sửa câu, đổi quyết định hoặc yêu cầu dò lại trả HTTP 409 với mã `SESSION_REVIEW_FINALIZED`.

## Module 19 · Luyện tập và đánh giá câu hỏi

Người dùng đã đăng nhập mở bộ luyện tập từ danh mục phiên đã chốt. Tác giả cũng có thể mở và làm thử bộ của mình khi phiên đang chờ hoặc đang duyệt. Danh sách gồm toàn bộ câu trong phiên theo thứ tự đề xuất. Thông tin xét duyệt từng câu nằm trong luồng riêng của tác giả và giảng viên. [Đặc tả OpenAPI](../api/v1/docs/openapi.json)

| Method | Đường dẫn | Hành vi |
|---|---|---|
| GET | `/sessions/{sessionId}/questions` | Trả thông tin bộ, môn, phương án và `my_interaction` riêng của người gọi. Trước lần nộp đầu tiên, phản hồi ẩn `hidden_fields` và `options[].is_correct` |
| POST | `/questions/{questionId}/answer` | Nhận `selected_options` và `question_updated_at` tùy chọn. Chấm đúng khi tập khóa đã chọn khớp chính xác tập đáp án đúng. Trả kết quả, đáp án và lời giải. Khóa lạ hoặc danh sách trống trả HTTP 400, đã nộp trả 409, phiên bản câu hỏi cũ trả 412 |
| POST | `/questions/{questionId}/rate` | Lưu hoặc thay thế điểm nguyên 0–4 và nhận xét tùy chọn tối đa 500 ký tự. Phản hồi có `new_avg_rating` và `new_rating_count`. Mỗi tài khoản có một điểm cho mỗi câu |
| PUT | `/questions/{questionId}/report` | Ghi hoặc thay mô tả báo lỗi bằng `description` tối đa 500 ký tự. Mô tả trống hoặc chỉ có khoảng trắng trả HTTP 400. Thành công trả `data: null` |
| GET | `/questions/{questionId}/ratings` | Danh sách đánh giá của người học khác theo ID người đánh giá giảm dần. Backend trả `items` và `pagination`. Truyền `after` để tải tiếp, `limit` mặc định 10, tối đa 50 |
| GET | `/questions/{questionId}/statistics` | Tổng lượt trả lời, tỷ lệ đúng 0–1, số lượt chọn từng phương án, điểm trung bình và số lượt theo từng mức 0–4. Điểm trung bình là `null` khi chưa có đánh giá |
| GET | `/users/{userId}/sessions` | API tương thích cho client cũ. ID phải trùng tài khoản đang đăng nhập. Hỗ trợ `after`, `limit`, `subject_id`, `status` và dùng cùng kết quả với `/sessions/my-submissions` |

Backend local lưu một lượt trả lời cho mỗi cặp tài khoản và câu hỏi, kể cả khi nhận hai yêu cầu đồng thời. Sau khi nộp, `selected_options` giữ khóa và văn bản lúc chọn, `was_correct` giữ kết quả chấm lúc đó. Nếu câu hỏi được biên tập, `question_updated_since_answer` chuyển thành `true`, còn đáp án và lời giải hiển thị theo phiên bản hiện tại. Trong thống kê, mỗi phương án của câu nhiều đáp án được đếm một lần cho mỗi lượt nộp.

Đánh giá và báo lỗi mở khi phiên chuyển sang `RESOLVED`. Người học có thể dùng độc lập hai thao tác này, kể cả trước khi nộp đáp án. Nội dung báo lỗi riêng tư. Số sao trên ứng dụng bằng giá trị API cộng một.

## Module 20 · Đề thi và xuất tài liệu

Giảng viên tạo đề cho các lớp mình phụ trách trong học kỳ hiện tại. Quản trị viên có thể chọn lớp của giảng viên khác trong cùng môn và kỳ hiện tại. Mỗi yêu cầu cần xác thực. Tài khoản sinh viên nhận HTTP 403 ở cả sáu API. [Đặc tả OpenAPI](../api/v1/docs/openapi.json)

| Method | Đường dẫn | Hành vi |
|---|---|---|
| GET | `/lecturer/exams/question-bank/{subjectId}/summary` | Trả tổng số câu, thống kê độ khó và số câu theo chủ đề. Quyền xem dành cho quản trị viên, giảng viên được phân công theo môn hoặc có lớp của môn trong kỳ hiện tại |
| POST | `/lecturer/exams/generate` | Nhận `subject_id`, mảng `class_ids` chứa ít nhất một ID lớp và các tùy chọn `title`, `question_count`, `difficulty_distribution`, `topic_weights`, `shuffle_options`, `include_answer_key`. Trả đề vừa lưu cùng ma trận yêu cầu và số câu thực tế |
| GET | `/lecturer/exams/my-exams` | Liệt kê đề do người gọi tạo theo ID giảm dần. Có thể lọc bằng `subject_id`. Giữ cùng bộ lọc khi dùng `pagination.after` hoặc `pagination.before`. `limit` mặc định 10, tối đa 20 |
| GET | `/lecturer/exams/{examId}` | Người tạo và quản trị viên xem bản chụp câu hỏi, thứ tự phương án, URL ảnh, chủ đề và ma trận. Cờ `is_correct` xuất hiện khi đã chọn kèm đáp án lúc tạo |
| GET | `/lecturer/exams/{examId}/export` | Người tạo và quản trị viên xuất đúng bản chụp của đề. Tham số `include_answer_key` điều khiển bảng đáp án trong tệp, mặc định `false`, độc lập với tùy chọn hiển thị đáp án lúc tạo |
| GET | `/lecturer/questions/export` | Xuất tài liệu ôn tập cho `subject_id` ở mọi trạng thái và mọi học kỳ, gồm cả câu cũ chưa liên kết phiên. Giảng viên cần có lớp phụ trách của môn trong kỳ hiện tại. Quản trị viên có thể xuất mọi môn. `include_answer` mặc định `true`, gồm đáp án và lời giải hiện có |

Ngân hàng để tạo đề chỉ tính câu `APPROVED` trong phiên `RESOLVED`. Tổng toàn môn bao gồm cả câu thuộc chủ đề đã ngừng dùng. Danh sách chủ đề để đặt trọng số gồm chủ đề đang hoạt động và nhóm có `topic_id` rỗng. Khóa của `topic_weights` là chuỗi ID chủ đề hoặc `untagged` cho nhóm này.

Backend local lấy ngẫu nhiên tối đa 10 câu đủ điều kiện khi bỏ qua `question_count`. Khi tiêu đề để trống, hệ thống ghép “Đề thi” với tên môn. Đảo phương án và hiển thị đáp án đều mặc định tắt. Mỗi nhóm tỷ lệ được chỉ định phải có tổng bằng 1. Backend lấy phần nguyên rồi phân các câu còn lại theo phần dư lớn nhất. Khi có cả hai nhóm tỷ lệ, đề phải khớp đồng thời số câu theo độ khó và chủ đề. Nếu kho câu không đáp ứng được, yêu cầu trả HTTP 400 và giao dịch tạo đề được hoàn tác.

Cả hai API xuất chấp nhận `format=pdf` (mặc định), `xlsx` hoặc `excel`. Hai giá trị Excel đều tạo tệp XLSX. Phản hồi JSON chứa `data.download_url`, `file_size_mb`, `questions_count` và `expires_at`. Tải tệp bằng GET trực tiếp từ URL đã ký trước khi hết hạn. [Cấu hình kho tệp xuất](../infra/r2/README.md#tệp-xuất-đề-thi-và-ôn-tập)

## STOMP

| STOMP | Destination/header |
|---|---|
| Handshake | `/api/v1/ws` |
| CONNECT | `Authorization: Bearer <access_token>` |
| SEND | `/app/chat.send`, `/app/chat.read`, `/app/chat.typing` |
| SUBSCRIBE | `/user/queue/messages`, `/topic/conv.{conversation_id}.typing` |

Payload dùng snake_case; tra mô tả operation cho các field cụ thể. Backend có context-path `/api/v1` nên đăng ký endpoint `/ws` một lần. Broker prefix là `/topic`, `/queue`; `/user` là user destination prefix.

Skeleton local xác thực CONNECT và chặn SEND/SUBSCRIBE chưa đăng nhập; chưa có handler chat, kiểm tra thành viên hội thoại hay phân quyền destination. Chỉ triển khai các phần đó cùng module messaging.
