# SQB mobile — Expo Go

Expo **58.0.23**, React Native **0.88.1**, React **19.3.0**.
Hướng dẫn nâng cấp nằm ở [UPGRADE.md](UPGRADE.md). Chỉ mobile được nâng;
backend local và web admin không cần chạy khi sử dụng API được cung cấp.

## Core Function 06 — Social Feed (Live mặc định)

Trang chủ lấy Activity Feed thật, mở bài viết/bình luận/reply; tạo/sửa/xóa bài của
mình, tối đa4 ảnh verified, reaction LIKE/LOVE/WOW qua POST `/react`.
`EXPO_PUBLIC_DEMO_MODE=false` là mặc định từ Core06. Social không có mock fallback
hoặc dữ liệu demo. Xem [CORE06.md](CORE06.md) về mapping DTO, quyền, file và checklist.

```powershell
# Đứng tại apps/mobile; dừng Metro cũ trước khi đổi biến môi trường
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
npm.cmd run start -- --clear
```

## Question Bank — Core Function 01

Tab **Khám phá** có danh mục môn học, lớp học phần đang tham gia, tìm kiếm và
chọn lớp theo phiên. Xem [CORE01.md](CORE01.md) để biết hợp đồng API, file thay đổi,
kiểm thử và cách chạy demo/live. Form và quản lý đề xuất đã có ở Core02–03.

## Giai đoạn 1: Calm Study, Authentication & Profile

Từ Core06, mặc định là **Live Mode** (`EXPO_PUBLIC_DEMO_MODE=false`), cần đăng nhập
tài khoản backend được cấp. Login, Profile,
Edit Profile và Settings/Appearance đã có implementation API/theme; xem
[PHASE1.md](PHASE1.md) để biết endpoint, file thay đổi, kết quả kiểm tra và giới hạn.
Trong gốc repo dùng `npm run mobile -- --clear`; trong `apps/mobile` dùng
`npm run start -- --clear`. Nếu Metro đang chạy, dừng và khởi động lại sau khi đổi `.env`.

## Xem trước không cần tài khoản (demo tùy chọn)

Bật `EXPO_PUBLIC_DEMO_MODE=true` chỉ để xem các module demo cũ như Profile,
Question Bank, Practice, Exams; không gọi API hoặc WebSocket, không đọc/xóa token
đã lưu. Social Feed không hiển thị bài mẫu và yêu cầu Live Mode.
Dừng Metro rồi chạy lại để nhận cấu hình mới:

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
- Mở Cá nhân → Chỉnh sửa hồ sơ; thử ảnh avatar/cover nhỏ hơn 4 MB.
- Mở Settings → đổi Light/Dark/System, đóng/mở app để kiểm tra lựa chọn đã lưu.
- Các trang câu hỏi, đề thi, chat, game vẫn là placeholder.

Kiểm tra tĩnh/bundle không chứng minh đăng nhập hoặc chạy thành công trên máy
thật. Cần kiểm tra riêng trên cả iPhone và Android, với tài khoản và API thật.

## Core Function 05 — Tạo và xuất đề thi

Khám phá → Đề thi của tôi / Tạo đề. Live tạo/danh sách dành cho giảng viên theo
Swagger; demo cho xem form/đề minh họa và không tạo/export giả. Tạo theo môn,
lớp phụ trách, cấu hình độ khó/chủ đề; xem chi tiết và xuất PDF/XLSX qua URL
backend. Đã thêm Expo FileSystem/Sharing đúng SDK58 để lưu/chia sẻ file thật.
Xem [CORE05.md](CORE05.md) về DTO, phân quyền, export và kiểm thử thiết bị.

## Core Function 04 — Luyện tập và đánh giá câu hỏi

Khám phá → Luyện tập theo ID phiên. Demo mở câu hỏi minh họa, không gửi/chấm giả.
Live dùng ID được cung cấp, API kiểm tra quyền; có thêm lối vào từ detail đề xuất
RESOLVED. Trả lời, xem kết quả server, đánh giá0–4, báo lỗi và xem thống kê/ratings.
Xem [CORE04.md](CORE04.md) về DTO, giới hạn khám phá phiên và checklist kiểm thử.

## Core Function 03 — Quản lý đề xuất

Khám phá → Đề xuất của tôi: danh sách phân trang và chi tiết câu hỏi/phản hồi.
Live Mode cho sửa/xóa phiên PENDING sau khi kiểm tra lại từ server; Demo chỉ xem.
Xem [CORE03.md](CORE03.md) về DTO, giới hạn hợp đồng, file và cách kiểm thử.

## Core Function 02 — Đề xuất câu hỏi

Khám phá → Lớp của tôi → chọn lớp được phép đề xuất → Đề xuất câu hỏi.
Demo mặc định cho nhập/kiểm tra bản nháp; không gửi API hoặc giả lập thành công.
Live Mode hỗ trợ POST `/sessions/propose` sau khi kiểm tra lại quyền lớp.
Xem [CORE02.md](CORE02.md) về DTO, kiểm thử, file thay đổi và cách chạy.
Bản nháp chỉ trong RAM, bị xóa khi đóng/reload app hoặc đổi phiên tài khoản.

## Kết quả kiểm tra nâng cấp

Doctor 20/20; dependency check và typecheck cả 4 workspace đạt. 3 test spec/codegen
và 2 test chặn Firebase đạt. Spec giữ nguyên 5 cảnh báo enum upstream; types sinh
tự động khớp spec. Bundle Android/iOS và build web đạt. Chưa kiểm chứng máy thật.

CI đã chuyển sang Node 24; các đoạn hướng dẫn SDK 51/dev-client trong agent.md
và docs/DEVELOPMENT.md là tài liệu scaffold cũ. Dùng README này cho Expo Go SDK 58.
