# SQB mobile — Expo Go

Expo **58.0.23**, React Native **0.88.1**, React **19.3.0**.
Hướng dẫn nâng cấp nằm ở [UPGRADE.md](UPGRADE.md). Chỉ mobile được nâng;
backend local và web admin không cần chạy khi sử dụng API được cung cấp.

## Mở app không cần tài khoản

Mặc định app bật chế độ demo: vào thẳng Bảng tin, dùng hồ sơ và bài viết mẫu,
không gọi API hoặc WebSocket, không đọc/xóa token đã lưu. Các chức năng chưa
triển khai vẫn là placeholder. Dừng Metro rồi chạy lại để nhận cấu hình mới:

```sh
# Nếu đang ở apps/mobile
npm run start -- --clear
```

Để dùng server thật, đặt `EXPO_PUBLIC_DEMO_MODE=false` trong `.env`, khởi động
lại Metro, rồi đăng nhập bằng tài khoản được cấp. Phần tài khoản/API bên dưới
chỉ cần cho chế độ này; demo không cần tài khoản hoặc cấu hình API.

## Chuẩn bị điện thoại thật

1. Cài Expo Go tương thích SDK của app trên iPhone/Android. Máy tính và điện
   thoại dùng cùng Wi-Fi, cho phép truy cập mạng nội bộ khi iPhone hỏi.
2. Dùng Node.js 24.3+ trong nhánh 24 LTS (đã kiểm tra với 24.22.1).
   Tại gốc monorepo, cài dependency bằng `npm ci` (PowerShell: `npm.cmd ci`).
3. Copy `.env.example` trong thư mục này thành `.env`. Xác nhận địa chỉ HTTPS/WSS
   với người cấp server: `agent.md` ghi hieudv.id.vn, mẫu cấu hình cũ dùng
   snsqb.duckdns.org. Không commit `.env`, token hay cấu hình Firebase riêng.
4. Xin tài khoản STUDENT/LECTURER từ người cấp backend. Không dùng API admin.

## Chạy từ gốc repo

```sh
npm ci
npm run mobile -- --clear
```

`npm run mobile` chạy `expo start --go`, không cần Android Studio, JDK, Xcode
hoặc development build để mở trong Expo Go. Quét QR bằng Camera trên iPhone
hoặc trình quét trong Expo Go trên Android. Cho phép Metro qua firewall và
kiểm tra máy tính/điện thoại cùng LAN nếu không kết nối được.

Lệnh trực tiếp tương đương từ thư mục này: `npx expo start --go --clear`.
Nếu cần native Firebase sau này, dùng `npm run start:dev-client` sau khi tạo
development build; không dùng lệnh này cho mục tiêu Expo Go.

`.npmrc` gốc dùng install-strategy=shallow để web React 18 và mobile React 19
không dùng lẫn runtime/types. Giữ cấu hình này khi cài mới từ lockfile.

## Firebase

`ENABLE_FIREBASE=false` là mặc định. FID và các dịch vụ Firebase native không
hoạt động trong Expo Go; đăng nhập vẫn gửi device_id, không giả mạo FID.
Firebase chỉ được cấu hình khi ENABLE_FIREBASE=true và có file Firebase riêng;
điều này dành cho development build, không dành cho Expo Go. Runtime luôn chặn
import React Native Firebase trong Expo Go ngay cả khi bật nhầm cờ.

## Kiểm tra trên máy thật

- Mở màn hình đăng nhập, thử email sai định dạng và đăng nhập bằng tài khoản cấp.
- Mở bảng tin: tải dữ liệu, kéo refresh, cuộn phân trang và thử mất/kết nối mạng.
- Mở Cá nhân, đăng xuất; đóng/mở app để kiểm tra khôi phục phiên.
- Các trang câu hỏi, đề thi, chat, game, cài đặt vẫn là placeholder.

Kiểm tra tĩnh/bundle không chứng minh đăng nhập hoặc chạy thành công trên máy
thật. Cần kiểm tra riêng trên cả iPhone và Android, với tài khoản và API thật.

## Kết quả kiểm tra nâng cấp

Doctor 20/20; dependency check và typecheck cả 4 workspace đạt. 3 test spec/codegen
và 2 test chặn Firebase đạt. Spec giữ nguyên 5 cảnh báo enum upstream; types sinh
tự động khớp spec. Bundle Android/iOS và build web đạt. Chưa kiểm chứng máy thật.

CI đã chuyển sang Node 24; các đoạn hướng dẫn SDK 51/dev-client trong agent.md
và docs/DEVELOPMENT.md là tài liệu scaffold cũ. Dùng README này cho Expo Go SDK 58.
