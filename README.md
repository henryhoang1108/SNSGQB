
## 1. Giới thiệu chung
# SQB — Social Network Student-Generated Question Bank

Nền tảng mạng xã hội học tập cho sinh viên **đề xuất — đánh giá — luyện tập** câu hỏi trắc nghiệm, tổ chức theo mô hình crowdsourcing. Bài tập lớn môn **IT4788**.

Sinh viên nộp câu hỏi theo phiên, giảng viên duyệt và biên tập (có AI hỗ trợ), câu hỏi đã duyệt đi vào ngân hàng đề dùng để sinh đề thi tự động. Song song đó hệ thống có đầy đủ tính năng mạng xã hội (bài viết, bình luận, kết bạn, nhắn tin realtime) và gamification (minigame dự đoán, huy hiệu, vật phẩm trang trí).

---

## 2. Kiến trúc đề xuất

```
┌──────────────────┐   ┌──────────────────┐
│ Mobile (RN/TS)   │   │ Web Admin (React)│
└────────┬─────────┘   └────────┬─────────┘
         │  REST /api/v1  +  STOMP /api/v1/ws
         └───────────┬──────────┘
                     ▼
        ┌──────────────────────────┐
        │ Spring Boot 3 (Java 21)  │
        │ REST + WebSocket STOMP   │
        └──┬────────┬──────────┬───┘
           │        │          │
    ┌──────▼──┐ ┌───▼────┐ ┌───▼───────────┐
    │Postgres │ │ Redis  │ │ Elasticsearch │
    │pgvector │ │ cache  │ │ full-text     │
    │pg_trgm  │ │ pubsub │ └───────────────┘
    │JSONB    │ │ zset   │
    └─────────┘ └────────┘
           │
    ┌──────▼───────────────┐   ┌──────────────────┐
    │ Cloudflare R2 (media)│   │ LLM/VLM + BTPROP │
    └──────────────────────┘   └──────────────────┘
```

---

## 3. Tech stack

| Tầng | Công nghệ |
|---|---|
| Backend | Java 21, Spring Boot 3, Spring Security + JWT, Spring Data JPA, Flyway |
| Realtime | Spring WebSocket + STOMP (`/app`, `/topic`, `/user`) |
| Database | PostgreSQL 16 + `pgvector` (semantic search) + `pg_trgm` (fuzzy) + JSONB (AI logs, belief tree) |
| Cache/Leaderboard | Redis 7 — feed cache, sorted set leaderboard, pub/sub |
| Search | Elasticsearch |
| Media | Cloudflare R2 (presigned PUT) |
| AI | LLM/VLM adapter + kiểm toán ảo giác BTPROP |
| Mobile | Expo SDK 58 / Expo Go, React Native + TypeScript, expo-router, TanStack Query, `@stomp/stompjs` |
| Web Admin | React + Vite + TypeScript |
| Push | Firebase Installations (FID) + Firebase Messaging (FCM token) |
 
Trạng thái hiện tại: **skeleton**. Mobile mặc định dùng API được cung cấp; backend local và web giữ làm scaffold. Spec cấm gọi API admin trên server được cung cấp, áp dụng cho cả mobile và web. Các công nghệ/luồng nghiệp vụ trong kiến trúc là định hướng, chưa phải toàn bộ chức năng đã triển khai. Firebase Installations cung cấp FID; Firebase Messaging cung cấp FCM token.


---

## 4. Cấu trúc repo

```
SNSGQB/
├── api/v1/docs/openapi.json     # swagger ui
├── backend/                     # Spring Boot — vn.hust.sqb
│   └── src/main/java/vn/hust/sqb/
│       ├── common/              # response, exception, security, config, pagination, util
│       └── modules/             # auth, user, device, social, relationship, messaging,
│                                # questionbank, exam, gamification, cosmetic, badge,
│                                # media, notification, search, ai, admin
├── apps/
│   ├── mobile/                  # React Native (Expo)
│   └── web-admin/               # React + Vite
├── packages/
│   ├── api-types/               # type sinh từ openapi.json
│   └── contracts/               # zod schema + map mã lỗi dùng chung
├── scripts/                     # codegen, check-spec, seed
├── infra/                       # docker-compose, init.sql, R2
└── docs/                        # TECH_STACK, API_CONTRACT, DATABASE, CONVENTIONS
```

---

## 5. API contract

Base path `/api/v1`, xác thực `BearerAuth`.

```json
{ "code": "0000", "message": "Thành công", "data": { } }
```

- `code` là **string**; thành công là `"0000"`.
- Field dùng **snake_case**.
- Response lỗi (400/401/403/404/413/5xx) **vẫn bọc envelope** — client đọc `message` trong body.
- Phân trang cursor: query `after` + `limit`; response `data.items` + `data.pagination { before, after, has_prev, has_next }`.
- Media: presign → `PUT upload_url` → dùng `public_url`; hoặc upload multipart qua backend. Giới hạn 4 MB, tối đa 4 ảnh.
- WebSocket: `ws(s)://<domain>/api/v1/ws`, header `Authorization: Bearer <token>` khi CONNECT.

---

## 6. Chạy dev

Chuẩn bị Node.js 24.3 trở lên trong nhánh 24 LTS, JDK 21 (nếu dùng backend) và chạy `npm ci` tại gốc repo. PowerShell có thể cần dùng `npm.cmd` / `npx.cmd` khi execution policy chặn script. Hướng dẫn mobile SDK 58: [apps/mobile/README.md](apps/mobile/README.md); tài liệu scaffold cũ: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

### 6.1 Hạ tầng

```bash
docker compose -f infra/docker-compose.yml up -d
```

Dựng: PostgreSQL 16 (pgvector + pg_trgm), Redis 7, Elasticsearch 8, MinIO (giả lập R2).

### 6.2 Backend

```bash
cd backend
./mvnw spring-boot:run          # http://localhost:8080
# Swagger UI: http://localhost:8080/api/v1/swagger-ui/index.html
# OpenAPI:    http://localhost:8080/api/v1/docs/openapi.json
```

Windows dùng `.\mvnw.cmd spring-boot:run`; hoặc từ gốc repo chạy `npm run backend`. Backend đọc biến môi trường process theo `backend/.env.example`; refresh/logout/device và các module local chưa hoàn chỉnh. Build unit không kiểm chứng Flyway/JPA khởi động với DB thật.

### 6.3 Sinh type từ spec

```bash
npm run codegen                 # scripts/codegen.mjs, lọc path admin cho mọi client
npm run check:spec              # phát hiện enum trùng / $ref thiếu
npm run check:generated         # kiểm tra schema.d.ts khớp spec, không ghi file
```

### 6.4 Mobile

```bash
npm ci
npm run mobile -- --clear              # Metro --go, quét QR bằng Expo Go
```

Copy `apps/mobile/.env.example` thành `.env` trong cùng thư mục, xác nhận API URL với người cấp backend. Dùng Expo Go hỗ trợ SDK 58 trên iPhone/Android thật, cùng Wi-Fi với máy tính. Firebase mặc định tắt (`ENABLE_FIREBASE=false`) và không được tải trong Expo Go; FID/push native cần development build riêng. SDK 58 đã nâng React/RN, Router, FlashList, Reanimated/Worklets, Metro và Jest; xem [nhật ký nâng cấp](apps/mobile/UPGRADE.md). Các route nghiệp vụ vẫn có placeholder; đăng nhập/bảng tin trên máy thật cần tài khoản được cấp để kiểm chứng.

### 6.5 Web Admin

```bash
npm run web                     # http://localhost:5173, shell tĩnh
```

### 6.6 Kiểm tra skeleton

```bash
npm run check:spec
npm run check:generated
npm run typecheck
npm test
npm run build:web
```

Backend: `cd backend` rồi `sh ./mvnw -B verify` (Windows: `.\mvnw.cmd -B verify`). Các test backend kiểm tra hạ tầng dùng chung, không cần DB. Mobile chưa có test feature; Jest cho phép zero tests trong giai đoạn skeleton.

Tài liệu: [API contract](docs/API_CONTRACT.md), [Database draft](docs/DATABASE.md), [Quy ước](docs/CONVENTIONS.md), [Tech stack](docs/TECH_STACK.md), [Nhật ký công việc](agent.md).

---

## 7. Quy ước bắt buộc

1. Màu sắc khai báo tập trung bằng mã HEX trong `theme/colors.ts` — **không hard-code tên màu**.
2. Validate offline bằng zod trước mọi request; mất mạng thì báo ngay.
3. Không cho người dùng xóa vĩnh viễn tài khoản.
4. Trường `source` (`HUMAN`/`LLM`) của câu hỏi **ẩn hoàn toàn** với giảng viên.
5. Mọi client **không gọi** `/admin/*` và `/auth/admin/*` của server được cung cấp.
6. Feature-first: không import chéo giữa các feature; chia sẻ qua `common/` hoặc `packages/`.
7. Conventional Commits; PR ghi rõ endpoint/tag bị ảnh hưởng.

---

## 8. Lộ trình

| GĐ | Nội dung | Tiêu chí |
|---|---|---|
| 0 | Scaffold, CI, Compose, envelope + exception handler | Spec/typecheck/build/unit test qua; integration và máy thật kiểm tra sau |
| 1 | Auth, user, device, upload R2 | Login/refresh/upload chạy trên máy thật |
| 2 | Post, comment, reaction, feed, search | Feed cuộn vô hạn, block lọc đúng |
| 3 | Friendship, follow, block, chat STOMP | Chat 1-1 realtime, typing, read receipt |
| 4 | Question bank, review, exam | Nộp phiên, duyệt, sinh đề, export |
| 5 | Gamification, badges, cosmetics | Leaderboard Redis, minigame |
| 6 | AI refine/apply, BTPROP audit | Audit log JSONB đầy đủ |

Ưu tiên : hoàn thành ≥ 70% chức năng cốt lõi trước khi làm AI và gamification.

---


