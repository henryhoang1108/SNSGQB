# agent.md — Nhật ký công việc và phần để sau

> **Quy tắc nguồn:** `api/v1/docs/openapi.json` là nguồn chân lý (OpenAPI 3.1.0). `description.md` chỉ bổ sung ngữ nghĩa nghiệp vụ khi spec không nói. Có xung đột thì theo spec và ghi rõ chỗ lệch.

Cập nhật: **2026-11-07**

## 1. Phạm vi & Mục tiêu triển khai

Dự án phát triển **Mobile App (React Native / Expo)** kết nối trực tiếp vào backend đã triển khai sẵn của giảng viên.

- **Backend Live Server:** `https://hieudv.id.vn/api/v1`
  - Swagger UI tham chiếu: `https://hieudv.id.vn/api/v1/swagger-ui/index.html`
  - WebSocket STOMP Endpoint: `wss://hieudv.id.vn/api/v1/ws`
  - Base URL được cấu hình trong `apps/mobile/.env` (`EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_WS_BASE_URL`).
- **Mục tiêu chính:** Tập trung hoàn thiện giao diện (UI/UX) và logic nghiệp vụ phía **Frontend Mobile** (`apps/mobile`), thay thế các màn hình giữ chỗ (placeholder) bằng các màn hình tính năng thật. Backend local (`backend/`) chỉ dùng làm scaffold/tham khảo nếu cần.
- **Quy tắc bảo mật quan trọng:** Tuyệt đối **không gọi các API dành cho Admin** (`/admin/*`, `/auth/admin/*`) trên server được cung cấp. Client mobile chỉ phục vụ hai vai trò người dùng: `STUDENT` và `LECTURER`.

---

## 2. Hướng dẫn & Quy ước lập trình theo API Spec

### 2.1 Cấu trúc Phản hồi (Envelope Wrapper)
Tất cả các REST API đều bọc trong cấu trúc chuẩn:
```json
{
  "code": "0000",
  "message": "Thành công",
  "data": { ... }
}
```
- Mã thành công: `code === "0000"` (kiểu `string`).
- Định dạng thuộc tính: Toàn bộ JSON dùng **`snake_case`**.
- **Lưu ý đặc biệt về mã lỗi (400, 401, 403, 500):**
  - Trong tài liệu Swagger/OpenAPI, phần `Example Value` của các mã lỗi bị Springdoc gán nhầm schema thành công (hiện cả `data` có token). **Bỏ qua phần example này khi gặp lỗi.**
  - Khi có lỗi, backend thực tế trả về `data: null`. Client đọc `code` và `message` qua class `ApiError` trong `apps/mobile/src/api/client.ts` để hiển thị thông báo cho người dùng.
  - Khi gặp lỗi `401 Unauthorized`: Client tự động thử `/auth/refresh` một lần; nếu thất bại thì xóa phiên đăng nhập (`invalidateSession()`) và điều hướng về màn hình login.

### 2.2 Quy ước Request & Dữ liệu đầu vào
- **Đầy đủ trường bắt buộc:** Đọc kỹ schema trong `openapi.json` trước khi gọi. Ví dụ `LoginRequest` bắt buộc đủ 4 trường: `email`, `password`, `device_id`, `platform` (`"IOS" | "ANDROID" | "WEB"`). Sử dụng helper `getDeviceMetadata()` có sẵn trong `apps/mobile/src/features/auth/device.ts`.
- **Validation:** Sử dụng Zod schema trong `@sqb/contracts` để validate form trước khi gửi lên API.
- **Type Safety:** Import types trực tiếp từ `@sqb/api-types` (`components["schemas"]["..."]`).
- **Xử lý Null-safety:** Các thuộc tính trong response DTO hầu hết là optional, luôn sử dụng optional chaining (`data?.items`, `actor?.avatar_url`, `item?.created_at`) để tránh lỗi render.

### 2.3 Phân trang danh sách (Cursor Pagination)
- Request params: `after` (con trỏ cursor - `number`) và `limit` (số lượng - mặc định 20).
- Response data: `items[]` và `pagination: { before, after, has_prev, has_next }`.
- Sử dụng `useInfiniteQuery` của TanStack React Query kết hợp với `@shopify/flash-list` như đã triển khai mẫu tại `apps/mobile/app/(tabs)/index.tsx`.

### 2.4 Tải lên tệp đa phương tiện (Media Upload)
Tuân thủ quy trình 2 bước qua Cloudflare R2 (helper tại `apps/mobile/src/api/media.ts`):
1. Gọi `POST /medias/presign` với danh sách tệp (`file_name`, `file_size`, `content_type`, `purpose`).
2. Tải binary trực tiếp lên `upload_url` bằng HTTP `PUT` (**không kèm Bearer token**).
3. Sử dụng `public_url` nhận được để gán vào request nghiệp vụ (ảnh bài viết, avatar, ảnh câu hỏi...).
- Giới hạn: Tối đa 4 MB/ảnh, tối đa 4 ảnh/bài viết, không hỗ trợ định dạng GIF.

### 2.5 Realtime WebSocket STOMP (Chat & Trực tuyến)
- Kết nối tới `wss://hieudv.id.vn/api/v1/ws` với header `Authorization: Bearer <access_token>` khi `CONNECT`.
- Kênh gửi (SEND):
  - `/app/chat.send`: Gửi tin nhắn mới (`SendWsMessageRequestDto`).
  - `/app/chat.read`: Báo đã đọc tin nhắn (`ReadWsMessageRequestDto`).
  - `/app/chat.typing`: Báo đang soạn tin (`TypingWsRequestDto`).
- Kênh nhận (SUBSCRIBE):
  - `/user/queue/messages`: Nhận tin nhắn cá nhân, thông báo hệ thống và biên nhận đọc.
  - `/topic/conv.{conversation_id}.typing`: Nhận sự kiện đang gõ trong cuộc trò chuyện.
- Đã có client wrapper tại `apps/mobile/src/realtime/stomp.ts`.

---

## 3. Lộ trình triển khai các Module Mobile (Checklist)

### 3.1 Module Xác thực & Tài khoản (Auth & User Profile)
- [x] Khung đăng nhập `LoginScreen` (`/auth/login`) kèm lấy device metadata, lưu token vào SecureStore.
- [x] Khôi phục phiên làm việc (hydrate) và tự động refresh token (`/auth/refresh`).
- [x] Đăng xuất (`/auth/logout`) và dọn dẹp bộ nhớ phiên.
- [ ] Màn hình Đổi mật khẩu (`POST /auth/change-password`).
- [ ] Màn hình Hồ sơ cá nhân (`GET /users/me`, `PUT /users/me`): Xem/sửa tên, bio, ngày sinh, giới tính.
- [ ] Đổi ảnh đại diện & ảnh bìa (`AVATAR`, `COVER`) qua presigned URL.
- [ ] Xem trang cá nhân người dùng khác (`GET /users/{userId}`).

### 3.2 Module Bảng tin & Tương tác (Social & Activity Feed)
- [x] Bảng tin dòng hoạt động cơ bản (`GET /activity-feeds`) với FlashList và infinite scroll.
- [ ] Chi tiết bài viết (`GET /posts/{id}`), tạo bài viết mới (`POST /posts`) hỗ trợ đính kèm tối đa 4 ảnh.
- [ ] Tương tác cảm xúc đa hình (`POST /reactions`, `DELETE /reactions`): LIKE, LOVE, WOW trên bài viết, bình luận.
- [ ] Bình luận phân cấp lồng nhau (nested comments) trên bài viết (`GET /comments`, `POST /comments`).
- [ ] Quan hệ & Theo dõi: Theo dõi/bỏ theo dõi (`POST /follows/{userId}`), danh sách Followers / Following / Bạn bè.

### 3.3 Module Ngân hàng Câu hỏi (Question Bank)
- [ ] Danh sách câu hỏi công khai & câu hỏi theo môn học / phiên đề xuất (`GET /questions`).
- [ ] Sinh viên nộp câu hỏi trắc nghiệm mới (`POST /questions`): tiêu đề, nội dung, 4 đáp án, đáp án đúng, giải thích, ảnh đính kèm.
- [ ] Giảng viên duyệt / chỉnh sửa / từ chối câu hỏi (`POST /questions/{id}/review`).
- [ ] Sinh viên luyện tập & chấm điểm câu hỏi (`POST /questions/{id}/practice`, đánh giá chất lượng câu hỏi).

### 3.4 Module Đề thi & Luyện thi (Exam)
- [ ] Danh sách đề thi (`GET /exams`), lịch sử thi cá nhân.
- [ ] Làm bài thi: Giao diện đếm ngược thời gian, chọn câu trả lời, nộp bài (`POST /exams/{id}/submit`).
- [ ] Xem kết quả bài thi: Điểm số, biểu đồ thống kê, đáp án chi tiết và giải thích.
- [ ] (Dành riêng Giảng viên): Quản lý lớp học phần, tạo đề thi tự động từ ngân hàng câu hỏi.

### 3.5 Module Tin nhắn Trực tuyến (Chat / Messaging)
- [ ] Danh sách các cuộc trò chuyện (`GET /conversations`).
- [ ] Màn hình Chat 1-1 và Chat nhóm:
  - Tải lịch sử tin nhắn dạng phân trang cursor ngược.
  - Gửi & nhận tin nhắn realtime qua STOMP (`/app/chat.send`, `/user/queue/messages`).
  - Gửi ảnh trong chat (tải ảnh lên trước, gửi kèm media URL).
  - Hiển thị trạng thái đang soạn tin (`is_typing`) và trạng thái đã đọc (`read_receipt`).

### 3.6 Module Gamification, Bảng xếp hạng & Thông báo
- [ ] Bảng xếp hạng sinh viên theo điểm tích lũy / chuỗi ngày học (`GET /gamification/leaderboard`).
- [ ] Danh sách huy hiệu đã đạt và kho vật phẩm trang trí (khung avatar, huy hiệu danh dự).
- [ ] Trung tâm thông báo (`GET /notifications`): Đánh dấu đã đọc, phân loại thông báo học tập / tương tác xã hội.
- [ ] Tích hợp Tìm kiếm Toàn văn (`GET /search`): Tìm kiếm bài viết, câu hỏi, người dùng qua Elasticsearch.

---

## 4. Hợp đồng đã đối chiếu (Từ phiên Skeleton)

Spec hiện có **128 path, 146 operation, 312 schema**, gồm **22 operation admin bị cấm với client**.

| Nội dung | Theo spec/yêu cầu |
|---|---|
| Envelope | `{"code":"0000","message":"…","data":…}`; code là string |
| Naming | JSON snake_case |
| Public auth | Chỉ login và refresh; không có public register/OTP/reset |
| Profile | `GET /users/me` trả `ProfileResponse` |
| Platform | `IOS \| ANDROID \| DESKTOP \| WEB` |
| Feed | `ActivityFeedItemDto`, actor là `AuthorDto`, content là object |
| Media | `/medias/upload\|presign\|verify`, `presigned_urls[]`; PUT binary không bearer |
| Giới hạn ảnh | ≤4 MB, ≤4 ảnh/bài; chặn GIF theo yêu cầu đề tài |
| STOMP | `/api/v1/ws`, SEND `/app/chat.send\|read\|typing`, SUB user queue/typing topic |
| Vai trò client | STUDENT và LECTURER; chức năng giảng viên có guard |
| Enum upstream | 5 vị trí trùng đã biết báo warning; lỗi mới vẫn fail |

Xem [docs/API_CONTRACT.md](docs/API_CONTRACT.md). Spec nguồn không bị sửa bằng tay; generator lọc path admin và dedupe enum trên bản sao.

---

## 5. Kết quả kiểm chứng trạng thái gốc

| Kiểm tra | Kết quả thực tế |
|---|---|
| `npm run check:spec` | PASS, 0 lỗi, 5 warning enum upstream |
| `npm run check:generated` | PASS, schema.d.ts khớp spec |
| `npm run typecheck` | PASS cả 4 workspace |
| `npm test` | PASS 3 test spec/codegen |
| `expo export --platform android` | PASS, 1011 modules, JS/Hermes bundle và assets |
| Maven wrapper `verify` | PASS, 5 test, build/repackage JAR; JDK local 22.0.2, target release 21 |
| `docker-compose.exe … config --quiet` | PASS; có warning không đọc được Docker user config trong sandbox |
| CI YAML và liên kết Markdown | Parse/kiểm tra local PASS; chưa chạy GitHub Actions từ xa |

Lần export Android đầu phát hiện alias Metro không resolve; đã sửa và export lại thành công. Maven/dependency đã tải cho build lần đầu; kết quả verify cuối dùng cache offline. Build backend/unit test **không khởi động DB/Redis hoặc chứng minh JPA/Flyway integration**.

## 6. Phần dành cho giai đoạn module (Phía Backend Scaffold nếu cần)

Các mục dưới đây **dành riêng cho backend scaffold local**:

- [ ] Chốt phạm vi backend tự viết/web nghiệp vụ khi bắt đầu feature; giữ scaffold hiện có trong lúc này.
- [ ] Local auth: lưu/xoay refresh Redis, refresh/logout hoàn chỉnh, device registration và endpoint hồ sơ.
- [ ] Chốt bảng mã `3xxx` đang tạm; không tự invent hợp đồng mới.
- [ ] Đồng bộ User entity với SQL draft (kiểu TEXT/độ dài, field profile); kiểm tra Flyway/JPA trên PostgreSQL.
- [ ] Module social/feed, relationship, messaging, question bank, exam, gamification, cosmetic, badge, notification, search, media, AI.
- [ ] Chat handler, quyền thành viên/destination, lifecycle token STOMP và kiểm tra realtime end-to-end.
- [ ] Schema/migration nghiệp vụ, cache/search index, adapter R2/MinIO/AI và dữ liệu seed.
- [ ] Tests feature và integration có ý nghĩa khi hành vi module được triển khai.

AuthService local hiện có refresh token mẫu chưa được lưu, refresh chưa hoàn chỉnh và logout/device còn thiếu. Draft migration hiện chỉ có users/device_tokens/questions, không đại diện DB đầy đủ của server cung cấp.

## 7. Cần môi trường/tài khoản khi demo

- [ ] Đăng nhập API thật bằng tài khoản được cấp; không dùng API admin.
- [ ] Android/iOS native build trên máy thật; cấu hình Firebase riêng đúng project.
- [ ] FID/push, media upload và STOMP end-to-end.
- [ ] PostgreSQL/Flyway/JPA, Redis health và dịch vụ Compose đang chạy.
- [ ] Build với JDK 21 chính xác trong CI/thiết bị chuẩn; local hiện dùng JDK 22 để target 21.

Không có tài khoản/private Firebase config trong phiên này; chưa start các dịch vụ Compose. Không coi typecheck, bundle hoặc unit test là kết quả demo thiết bị/tích hợp.
