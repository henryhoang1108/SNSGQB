# Hợp đồng API

Nguồn chân lý: [`api/v1/docs/openapi.json`](../api/v1/docs/openapi.json), OpenAPI 3.1.0. Bản hiện tại có **128 path, 146 operation, 312 schema**; `description.md` chỉ bổ sung nghiệp vụ khi spec không nói.

## Phạm vi và sinh type

Spec quy định: **“Các API dành cho admin không cần gọi và không được gọi.”** Áp dụng cho mọi client trong repo, gồm cả web shell mang tên `web-admin`. Không gọi `/admin/*` hoặc `/auth/admin/*` trên server được cung cấp.

```sh
npm run check:spec
npm run codegen
npm run check:generated
```

Generator clone spec, loại các path admin và dedupe enum trên bản sao; không sửa file nguồn. `packages/api-types/src/schema.d.ts` là type dùng chung và cần đưa vào version control. Có 22 operation admin bị loại khỏi tập path của client. Schema liên quan có thể vẫn còn để giữ `$ref` hợp lệ.

Năm enum trùng đã biết từ upstream được báo warning; `$ref` treo, metadata thiếu và enum trùng mới làm kiểm tra thất bại. Khi nhận spec mới từ nguồn có thẩm quyền, chạy lại các lệnh trên và review thay đổi. Spec do backend local sinh chỉ mô tả controller local, chưa tương đương bản cung cấp.

## URL, xác thực và phản hồi

REST mặc định: `https://snsqb.duckdns.org/api/v1`. STOMP: `wss://snsqb.duckdns.org/api/v1/ws`. Base URL cấu hình trong `apps/mobile/.env`.

Header cho request được bảo vệ: `Authorization: Bearer <access_token>`. Endpoint xác thực công khai chỉ có `POST /auth/login` và `POST /auth/refresh`; không có đăng ký, OTP hay đặt lại mật khẩu công khai.

```json
{ "code": "0000", "message": "Thành công", "data": {} }
```

- `code` là string, thành công là `"0000"`; field dùng snake_case.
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

## Feed và STOMP

Feed trả `ActivityFeedItemDto { feed_id, target_type, target_id, action_type, actor, content, created_at, weight }`, không phải DTO bài viết. `actor` là `AuthorDto`; `content` là object cần phân loại khi triển khai module sau.

| STOMP | Destination/header |
|---|---|
| Handshake | `/api/v1/ws` |
| CONNECT | `Authorization: Bearer <access_token>` |
| SEND | `/app/chat.send`, `/app/chat.read`, `/app/chat.typing` |
| SUBSCRIBE | `/user/queue/messages`, `/topic/conv.{conversation_id}.typing` |

Payload dùng snake_case; tra mô tả operation cho các field cụ thể. Backend có context-path `/api/v1` nên đăng ký endpoint `/ws` một lần. Broker prefix là `/topic`, `/queue`; `/user` là user destination prefix.

Skeleton local xác thực CONNECT và chặn SEND/SUBSCRIBE chưa đăng nhập; chưa có handler chat, kiểm tra thành viên hội thoại hay phân quyền destination. Chỉ triển khai các phần đó cùng module messaging.
