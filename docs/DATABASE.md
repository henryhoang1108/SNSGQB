# Database scaffold

Tài liệu này mô tả bản draft đã có trong [`V1__init.sql`](../backend/src/main/resources/db/migration/V1__init.sql). OpenAPI mô tả hợp đồng API, không xác nhận cấu trúc database của server được cung cấp. Chưa triển khai thêm schema nghiệp vụ trong giai đoạn skeleton.

## Hạ tầng

PostgreSQL 16 dùng image `pgvector/pgvector:pg16`; extensions `vector`, `pg_trgm`, `unaccent` được chuẩn bị bởi init script và Flyway. `application.yml` đặt Hibernate `ddl-auto: validate`, múi giờ JDBC UTC, tắt Open Session in View. Flyway chạy migration khi khởi động backend có DB.

| Bảng draft | Nội dung hiện có | Quan hệ/index |
|---|---|---|
| `users` | Email/hash mật khẩu, tên, vai trò, URL ảnh, bio, khoa/ngành/mã, trạng thái xác minh, thời điểm tạo | Email unique; GIN trigram email |
| `device_tokens` | Thiết bị, FCM token, platform, metadata, trạng thái hoạt động | `user_id` → `users.id`, unique `(user_id, device_id)` |
| `questions` | Nội dung, options/image JSONB, đáp án, nguồn, trạng thái, embedding 1536 chiều, hash | `reviewed_by` → `users.id`; HNSW cosine, GIN trigram, content hash |

`questions.session_id` và `subject_id` chưa có foreign key vì các bảng tương ứng chưa tồn tại. Draft chưa có đầy đủ dữ liệu tương ứng `ProfileResponse`, FID hoặc các nghiệp vụ khác. Quan hệ cascade của draft cần review theo yêu cầu không xóa vĩnh viễn tài khoản khi làm module.

Entity `User` hiện có chưa đồng bộ hoàn toàn độ dài/kiểu cột với draft SQL; kiểm tra và thống nhất mapping khi bắt đầu module user. `mvnw verify` trong skeleton không chứng minh Flyway/JPA khởi động thành công với DB thật.

## Chính sách migration

- Đặt tên `V<N>__<description>.sql`, mỗi migration có phiên bản duy nhất và thứ tự rõ ràng.
- Không sửa migration đã áp dụng/phát hành; bổ sung migration mới để giữ checksum Flyway ổn định.
- DTO snake_case thuộc API; tên entity/field Java theo camelCase và mapping cột tường minh khi cần.
- Review unique, foreign key, index và dữ liệu cũ cùng thay đổi schema. Không sinh toàn bộ schema nghiệp vụ từ DTO trong giai đoạn skeleton.
- Kiểm tra tích hợp PostgreSQL/Flyway/JPA thuộc giai đoạn triển khai backend, dùng DB test độc lập hoặc Testcontainers.

## Các dịch vụ còn lại

Compose có Redis 7, Elasticsearch 8.13.4, MinIO cùng persistent volumes. MinIO dùng để thử object storage local; chưa có adapter hoặc tự tạo bucket. Redis health của backend cần Redis đang chạy. Cache, refresh token rotation, search index và tích hợp media sẽ được triển khai cùng module tương ứng.
