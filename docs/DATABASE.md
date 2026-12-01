# Database scaffold

Tài liệu này mô tả schema local ban đầu và phần mở rộng cho danh mục môn học. OpenAPI mô tả hợp đồng API của server được cung cấp. [Migration ban đầu](../backend/src/main/resources/db/migration/V1__init.sql)

## Hạ tầng

PostgreSQL 16 dùng image `pgvector/pgvector:pg16`; extensions `vector`, `pg_trgm`, `unaccent` được chuẩn bị bởi init script và Flyway. `application.yml` đặt Hibernate `ddl-auto: validate`, múi giờ JDBC UTC, tắt Open Session in View. Flyway chạy migration khi khởi động backend có DB.

| Bảng draft | Nội dung hiện có | Quan hệ/index |
|---|---|---|
| `users` | Email/hash mật khẩu, tên, vai trò, URL ảnh, bio, khoa/ngành/mã, trạng thái xác minh, thời điểm tạo | Email unique; GIN trigram email |
| `device_tokens` | Thiết bị, FCM token, platform, metadata, trạng thái hoạt động | `user_id` → `users.id`, unique `(user_id, device_id)` |
| `questions` | Nội dung, options/image JSONB, đáp án, nguồn, trạng thái, embedding 1536 chiều, hash | `reviewed_by` → `users.id`; HNSW cosine, GIN trigram, content hash |

V4 bổ sung môn học, phân công giảng viên theo môn và chủ đề. Câu hỏi cũ có `topic_id` rỗng. Khi gắn chủ đề, khóa ngoại ghép `(subject_id, topic_id)` bảo đảm chủ đề thuộc đúng môn và giữ liên kết khi chủ đề ngừng sử dụng. [Migration danh mục và chủ đề](../backend/src/main/resources/db/migration/V4__subject_topics.sql)

V5 bổ sung học kỳ, lớp học phần và ghi danh. `active_semester` trỏ đến kỳ đang mở. Mỗi lớp có một giảng viên phụ trách và mã lớp duy nhất trong kỳ. Khóa chính `(course_class_id, student_id)` giữ một bản ghi và thời điểm ghi danh ban đầu cho mỗi sinh viên trong lớp. [Migration lớp học phần](../backend/src/main/resources/db/migration/V5__course_classes.sql)

V6 lưu phiên trong `submission_sessions`. Khóa ngoại `questions.session_id` xóa các câu thuộc phiên khi tác giả hủy phiên. ID phiên từ V1 được bảo toàn trong `questions.legacy_session_id` vì V1 chưa có bảng phiên để đối chiếu. V6 cũng lưu thứ tự câu, độ khó, phản hồi xét duyệt và cảm xúc theo tài khoản. Bảng `submission_media_objects` theo dõi các bản sao ảnh trong R2 và thời điểm có thể thu hồi sau khi gỡ liên kết. [Migration phiên đề xuất](../backend/src/main/resources/db/migration/V6__submission_sessions.sql)

Entity `User` hiện có chưa đồng bộ hoàn toàn độ dài/kiểu cột với draft SQL; kiểm tra và thống nhất mapping khi bắt đầu module user. `mvnw verify` trong skeleton không chứng minh Flyway/JPA khởi động thành công với DB thật.

### Lưu kết quả xét duyệt

V7 bổ sung thời điểm duyệt, trạng thái dò trùng, số lần dò lỗi, thời điểm thử lại và vector ảnh tùy chọn cho câu hỏi. Worker xử lý các câu đến lượt trong phiên `REVIEWING`. Bảng `question_duplicate_matches` lưu từng cặp câu với phạm vi, loại trùng, phép so sánh, điểm hoặc khoảng cách Hamming. Bảng `question_edit_logs` lưu người sửa, thời điểm và dữ liệu trước/sau. Hai bảng có khóa ngoại tới câu hỏi. [Migration xét duyệt](../backend/src/main/resources/db/migration/V7__question_review.sql)

View `approved_question_bank` gồm câu đã duyệt trong phiên `RESOLVED` và câu đã duyệt từ dữ liệu cũ chưa có liên kết phiên. Giao dịch chốt khóa dòng phiên trước khi cập nhật câu, tăng `users.gamification_points` và tạo thông báo trong `notifications`. Yêu cầu chốt đồng thời sẽ đọc được kết quả đã ghi khi đến lượt giữ khóa.

### Lưu lượt luyện tập và đánh giá

V8 bổ sung `questions.updated_at` làm phiên bản nội dung, điền giá trị ban đầu cho các câu đã tồn tại. Bảng `question_answers` có khóa chính `(question_id, user_id)`, lưu phiên bản đã làm và kết quả chấm. `question_answer_options` lưu khóa, thứ tự và văn bản của từng phương án người học đã chọn. Khi tác giả xóa câu trong phiên đang chờ duyệt, khóa ngoại xóa cả lịch sử của câu đó. [Migration luyện tập](../backend/src/main/resources/db/migration/V8__question_interactions.sql)

Bảng `question_feedback` giữ điểm, nhận xét, thời điểm đánh giá, mô tả báo lỗi và cảm xúc theo từng tài khoản và câu hỏi. Gửi điểm và gửi báo lỗi cập nhật các cột riêng. Giao dịch khóa dòng câu hỏi khi chấm hoặc ghi phản hồi, giữ tổng số đánh giá nhất quán khi có nhiều yêu cầu đồng thời.

### Lưu đề thi đã tạo

V9 thêm `exams` để lưu người tạo, môn, tên môn và tiêu đề lúc tạo, thời gian, tổng số câu và số lượng theo từng độ khó. Cột `snapshot` chứa JSON với thứ tự câu, nội dung, URL ảnh, phương án sau khi đảo, đáp án và ma trận theo độ khó, chủ đề. Khi đọc hoặc xuất lại đề, backend lấy các giá trị đã lưu này. Các chỉ mục trên `(creator_id, id)` và `(creator_id, subject_id, id)` phục vụ danh sách đề và phân trang theo cả hai chiều. [Migration đề thi](../backend/src/main/resources/db/migration/V9__exams.sql)

`exam_course_classes` liên kết đề với từng lớp bằng khóa chính `(exam_id, course_class_id)`. Việc đọc ngân hàng, chọn câu và ghi bản chụp cùng các lớp thuộc một giao dịch `REPEATABLE READ`. Tệp PDF/XLSX được tạo theo yêu cầu và lưu trong bucket xuất riêng. [Kho tệp xuất](../infra/r2/README.md#tệp-xuất-đề-thi-và-ôn-tập)

## Chính sách migration

- Đặt tên `V<N>__<description>.sql`, mỗi migration có phiên bản duy nhất và thứ tự rõ ràng.
- Không sửa migration đã áp dụng/phát hành; bổ sung migration mới để giữ checksum Flyway ổn định.
- DTO snake_case thuộc API; tên entity/field Java theo camelCase và mapping cột tường minh khi cần.
- Review unique, foreign key, index và dữ liệu cũ cùng thay đổi schema. Không sinh toàn bộ schema nghiệp vụ từ DTO trong giai đoạn skeleton.
- Kiểm tra tích hợp PostgreSQL/Flyway/JPA thuộc giai đoạn triển khai backend, dùng DB test độc lập hoặc Testcontainers.

## Các dịch vụ còn lại

Compose có Redis 7, Elasticsearch 8.13.4, MinIO cùng persistent volumes. Module 17 dùng bucket S3/R2 đã cấu hình để lưu ảnh của phiên. Khi dùng MinIO local, tạo bucket và thiết lập URL đọc công khai cho ảnh. Redis health của backend cần Redis đang chạy.
