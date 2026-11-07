# SQB — Tech stack và cấu trúc dự án

Nguồn chân lý: [OpenAPI cung cấp](../api/v1/docs/openapi.json), OpenAPI 3.1.0 với 128 path, 146 operation và 312 schema. `description.md` bổ sung nghiệp vụ. Trạng thái hiện tại là skeleton; các chức năng mô tả trong đề tài là lộ trình triển khai sau.

## Phạm vi hiện tại

Mobile là client chính, mặc định dùng server HTTPS/WSS được cung cấp. Giữ `backend/` và `apps/web-admin/` làm scaffold đã có; chưa triển khai thêm module nghiệp vụ. Web chỉ có layout/menu/placeholder. Spec cấm gọi API admin của server được cung cấp, áp dụng cho mọi client dù tên thư mục là `web-admin`.

## Công nghệ đã cấu hình

| Tầng | Công nghệ | Trạng thái skeleton |
|---|---|---|
| Mobile | Expo SDK 51, React Native 0.74.5, React 18.2, TypeScript | Router, provider, protected layout, placeholder, Babel/Metro, dev client |
| State/HTTP | Zustand, TanStack Query, openapi-fetch | API client/envelope, phiên và offline infrastructure đã có |
| Realtime | @stomp/stompjs, fast-text-encoding | Polyfill, reconnect, subscription infrastructure; module chat để sau |
| Native | SecureStore, NetInfo, Expo Device/Crypto, Firebase | Private Firebase config và native build cần chuẩn bị riêng |
| UI/media | FlashList, expo-image, expo-video, Reanimated | Dependency đã có; không đồng nghĩa feature đã hoàn chỉnh |
| Shared | openapi-typescript 7.4.4, zod | Type sinh từ spec và contract dùng chung |
| Web | React 18.2, Vite 5, React Router, TypeScript | Shell tĩnh, build độc lập |
| Backend | Java target 21, Spring Boot 3.3.5 | Common response, exception, JWT, CORS, STOMP config |
| Persistence | Spring Data JPA, Flyway, PostgreSQL driver | Migration draft; tích hợp DB chưa kiểm chứng |
| Infra | PostgreSQL 16/pgvector, Redis 7, Elasticsearch 8.13.4, MinIO | Compose local và persistent volumes |
| Build/CI | npm workspaces/lockfile, Maven wrapper 3.3.2/Maven 3.9.9 | Spec, generated type, typecheck, test, web build và Compose validation |

Firebase Installations cung cấp FID, Firebase Messaging cung cấp FCM token. Plugin Firebase bật khi file config nền tảng tồn tại. Mobile cần custom dev build, không dùng Expo Go cho các native module này.

Backend dùng simple broker `/topic`, `/queue` và user destination prefix `/user`. JWT xác thực CONNECT; quyền hội thoại, handler, token lifecycle của session và broker phân tán thuộc phần messaging triển khai sau. Redis chưa làm broker chat.

Cloudflare R2 là dịch vụ media trong API cung cấp; MinIO chỉ chuẩn bị môi trường local. Compose chưa có ClamAV. LLM/VLM, BTPROP, refresh rotation Redis, feed cache, leaderboard và search index là dự kiến, chưa phải implementation của skeleton.

## Cấu trúc

```text
SNSGQB/
├── api/v1/docs/openapi.json   # spec nguồn
├── backend/
│   ├── mvnw, mvnw.cmd, pom.xml, .mvn/wrapper/
│   └── src/
│       ├── main/java/vn/hust/sqb/{common,modules}/
│       ├── main/resources/{application.yml,db/migration}/
│       └── test/java/vn/hust/sqb/
├── apps/
│   ├── mobile/
│   │   ├── app/              # (auth), (tabs), chat, question, exam, game, settings
│   │   ├── src/              # api, components, features, realtime, store, theme…
│   │   └── app.config.ts, babel.config.js, metro.config.js, eas.json
│   └── web-admin/src/        # layout/menu/route placeholders
├── packages/
│   ├── api-types/src/schema.d.ts
│   └── contracts/src/        # zod và map mã
├── scripts/                  # codegen.mjs, check-spec.mjs, backend.mjs, spec tests
├── infra/                    # Compose, postgres init, R2 notes
├── docs/
└── .github/workflows/ci.yml
```

Các thư mục module/feature có `.gitkeep` là vị trí dành cho công việc sau; không phải module đã triển khai.

## Hợp đồng và kiểm tra

Chi tiết tại [API_CONTRACT.md](API_CONTRACT.md): code thành công `"0000"` dạng string, snake_case, login/refresh công khai, cursor theo từng operation, presign media và destination STOMP. Type client lọc path admin cho cả mobile và web. Generator dedupe enum trên bản sao; spec nguồn giữ nguyên.

[CONVENTIONS.md](CONVENTIONS.md) quy định feature-first, validate/offline, guard giảng viên, ẩn trường `source` và bảo vệ secret. [DATABASE.md](DATABASE.md) mô tả SQL draft. [DEVELOPMENT.md](DEVELOPMENT.md) có lệnh chạy và giới hạn kiểm chứng.

CI dùng `npm ci`, kiểm tra spec/type sinh, typecheck cả bốn workspace, test scripts/mobile, build web và bundle JS Android; backend chạy wrapper với Temurin 21; Compose chỉ kiểm tra cấu hình. Mobile test hiện chưa có feature test và cho phép zero tests trong giai đoạn skeleton. Test backend hiện kiểm tra common infrastructure, không mở DB.

## Lộ trình sau skeleton

| Giai đoạn | Công việc |
|---|---|
| Auth/user/device/media | Chốt phạm vi backend, mapping DB, refresh/logout/device, chạy máy thật |
| Social | Post, comment, reaction, feed, search |
| Relationship/messaging | Bạn bè, follow/block, quyền hội thoại và chat realtime |
| Question bank/exam | Phiên, đề xuất/duyệt/luyện tập, đề thi và export |
| Gamification | Minigame, leaderboard, badges, cosmetics |
| AI | Refine/apply, audit và BTPROP |

Chỉ bắt đầu các phần nghiệp vụ khi có yêu cầu tiếp theo. Kết quả kiểm tra của phiên gần nhất ghi tại [agent.md](../agent.md).
