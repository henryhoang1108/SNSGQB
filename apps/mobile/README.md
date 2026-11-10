# SNSGQB Mobile — Expo SDK 58

Ứng dụng React Native / TypeScript dùng Expo Router, TanStack Query, Zustand và
Calm Study Light/Dark/System. Live Mode có đăng nhập là mặc định; dữ liệu và
quyền Student/Lecturer lấy từ backend. Không cần chạy backend local hoặc web admin.

Phiên bản đã kiểm tra: Expo 58.0.23, React Native 0.88.1, React 19.3.0; Node 24.
Giữ `.npmrc` và lockfile của monorepo để các workspace không dùng lẫn runtime.

## Chạy bằng Expo Go

Từ gốc repository, cài dependency nếu chưa có:

```powershell
npm.cmd ci
npm.cmd run mobile -- --clear
```

Nếu đang ở `apps/mobile`, dùng:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Máy tính và điện thoại dùng cùng Wi-Fi, cho phép Metro qua firewall và cấp quyền
mạng nội bộ trên iPhone nếu được hỏi. Quét QR bằng Expo Go hỗ trợ SDK 58.
`npm run mobile` là script ở gốc; trong `apps/mobile` dùng `npm run start`.

Đăng nhập trực tiếp trong app bằng tài khoản được cấp. Chưa có phiên thì mở Login;
đăng xuất/hết phiên trở về Login. Không có Register hoặc tài khoản/token mẫu.
Access token ở RAM; refresh token ở SecureStore; cache gắn với phiên đăng nhập.

Có thể copy `.env.example` thành `.env` riêng để đặt các URL/cờ công khai.
Không đưa mật khẩu, JWT, API key, `.env` thật hoặc config Firebase riêng vào git.
Xác nhận URL đang dùng với người quản lý backend nếu server đổi địa chỉ.
Lỗi HTTP 502/timeout cần kiểm tra server/đường dẫn, không thay bằng dữ liệu giả.

## Các luồng đã có implementation

| Chức năng | Lối vào và phạm vi |
|---|---|
| Social Feed | Trang chủ: feed thật, bài viết/bình luận/reply, reaction LIKE/LOVE/WOW, CRUD theo tác giả |
| Nội dung và ảnh | Bài/bình luận tối đa 500 từ, tính theo whitespace; ảnh tối đa 4 MB, tối đa 4 ảnh/bài, không GIF; thư viện/camera, upload rồi verify; bài dài có Xem thêm |
| Báo cáo bài | Chi tiết bài của người khác → Báo cáo; enum theo Swagger, mô tả tối đa 500 ký tự, không tự retry |
| Question Bank | Tab Ngân hàng câu hỏi: môn học, lớp đã tham gia, tìm kiếm, lựa chọn lớp theo phiên |
| Phiên đề xuất | Đề xuất → Tạo phiên → chọn lớp có can_propose; ít nhất 3 câu, phương án/đáp án, nguồn AI/tự làm và độ tự tin 0–4; thêm/gỡ ảnh nội dung câu hỏi |
| Quản lý đề xuất | Danh sách/chi tiết/phản hồi; chỉ sửa/xóa phiên PENDING sau khi kiểm tra lại server; draft ở RAM |
| Lecturer Review | Ngân hàng câu hỏi → Xét duyệt: danh sách lớp phụ trách, chi tiết/cảnh báo trùng, duyệt/từ chối từng câu kèm phản hồi, xác nhận chốt; RESOLVED chỉ đọc |
| Practice | Luyện tập theo ID phiên được phép: trả lời, kết quả server, đánh giá 0–4, báo lỗi, thống kê |
| Exams | Lecturer: tạo theo môn/lớp phụ trách, danh sách/chi tiết, export PDF/XLSX, tải và chia sẻ; guard quyền ở UI/query/service |
| Quan hệ | Tìm người dùng, hồ sơ công khai, lời mời nhận/gửi, bạn bè, follow/unfollow, block/unblock; mở hồ sơ từ tác giả bài/bình luận |
| Chat | Tab Tin nhắn: direct, nhóm/thành viên, lịch sử, gửi TEXT qua STOMP, thu hồi/xóa, hội thoại ẩn/PIN |
| Thông báo/tìm kiếm | REST notifications phân trang/read/read-all/badge, polling foreground khi online; search debounce theo loại backend hỗ trợ |
| Profile | Hồ sơ thật, chỉnh sửa, avatar/cover, cài đặt Light/Dark/System và đăng xuất |

Không gọi API admin. Live Mode không fallback mock hoặc giả lập thành công.
Demo cũ chỉ bật khi đặt `EXPO_PUBLIC_DEMO_MODE=true`; không đại diện API thật.
Bài minh họa cũ không nằm trong Home Live.

## Chat và block: mức xác nhận

Payload STOMP gửi được đối chiếu trong `info.description` của OpenAPI:
`/app/chat.send` nhận conversation_id, content, message_type, media_urls,
reply_to_message_id. App nối TEXT; private queue `/user/queue/messages` kích hoạt
đồng bộ REST, không tự diễn giải event/ACK chưa có schema chi tiết.

Trước gửi, đọc lịch sử/quyền; publish một lần; đối chiếu tối đa 4 lần REST cách
2 giây. Chỉ báo xác nhận khi thấy đúng một bản ghi mới khớp người gửi/nội dung/TEXT.
Không chèn tin đã gửi giả và không coi publish là người nhận đã đọc. Khi chưa xác
nhận, giữ draft, khóa gửi lại và cho Kiểm tra lại bằng GET. Không tự resend khi
reconnect/timeout. Dừng xác nhận khi background/rời màn/đổi tài khoản.

Chưa có ACK/client_message_id nên hai thiết bị cùng tài khoản gửi nội dung giống
nhau có thể không tương quan duy nhất. Typing/read receipt nhận chưa được hiển thị
nếu thiếu schema event. REST đọc lịch sử vẫn cập nhật read receipt theo backend.

Block đã được backend xác nhận sẽ ẩn hồ sơ, reset cache profile/chat và kiểm tra
đầy đủ các trang block trước tương tác direct. Không hiểu thiếu người ở trang đầu
là chưa block. Backend mô tả block tự hủy bạn bè/follow hai chiều; client không tự
gọi thêm unfriend hoặc giả trạng thái. Chiều người khác block mình và enforcement
server cần kiểm thử hai tài khoản thật.

## Firebase và push native

`ENABLE_FIREBASE=false` mặc định. Expo Go luôn bỏ qua React Native Firebase.
Auth vẫn gửi device_id/platform thật; không giả FID. Thông báo REST vẫn hoạt động.

Push có phần nhận native foreground/open/cold-start, xin quyền Android 13+/iOS,
cleanup theo phiên và config native có điều kiện. Cá nhân → Cài đặt thông báo đẩy.
Raw push không được dùng làm dữ liệu/ID điều hướng: app làm mới REST đúng tài khoản
và mở danh sách thông báo. Foreground không tự tạo system notification giả;
background data-only chưa có handler hiển thị riêng.

FID khác FCM registration token. Backend hiện chỉ có LoginRequest.fid và
POST /devices/fid; chưa xác minh backend ánh xạ FID tới nơi gửi thế nào. Không gửi
FCM token vào field fid hoặc tạo endpoint đăng ký token không có trong Swagger.
Push end-to-end chưa được xác minh.

Để thử native push: cung cấp config Firebase đúng project ở đường dẫn riêng trong
`.env.example`, đặt ENABLE_FIREBASE=true, cấu hình APNs/signing tương ứng.
APNS_ENVIRONMENT=development dành cho development profile; production cần profile
phân phối tương ứng. Không commit config riêng. Sau đó tạo native build:

```powershell
# Android: cần sẵn Android SDK/JDK
npm.cmd run android
```

Trên macOS có Xcode/signing: `npm run ios`. Chạy development client bằng
`npm run start:dev-client`. Không dùng các lệnh native này cho luồng Expo Go.
Không nâng phiên bản Firebase hoặc SDK chỉ để bỏ qua vấn đề hợp đồng push.

## Giới hạn và kiểm thử

- Backend, quyền sở hữu tài nguyên và server block vẫn là thẩm quyền cuối cùng.
- Chưa có API sửa/xóa Exams được xác minh; không tự tạo các thao tác đó.
- Editor sinh viên thêm ảnh nội dung câu hỏi; chưa có picker riêng cho ảnh phương án
  hoặc màn lecturer biên tập nội dung câu hỏi.
- Bỏ mục game chưa có nghiệp vụ khỏi Profile. Link cũ `/game` về Question Bank;
  `/exam` về luồng Exams thật.
- Swagger live có lúc trả 502/timeout. Hợp đồng phần bổ sung dùng spec nguồn và bản
  Swagger công khai đã lưu để đối chiếu; chưa thay thế kiểm chứng live hiện tại.

Kết quả gần nhất: typecheck 4 workspaces, 474 mobile tests / 29 suites và 3 Node
spec/codegen tests PASS; check:spec PASS với 5 warning enum upstream;
check:generated PASS; Expo Doctor 20/20; Android/iOS Hermes bundle PASS.
Bundle/unit tests không chứng minh backend hoặc điện thoại thật đã PASS.

Các lệnh tại gốc:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run check:spec
npm.cmd run check:generated
```

Tại apps/mobile: `npx.cmd expo-doctor`; xuất bundle bằng
`npx.cmd expo export --platform android --platform ios --output-dir ../../tmp/mobile-export --max-workers 2`.

Cần Student A, Student B và Lecturer phụ trách lớp để kiểm tra trên Android và iPhone:

1. Đăng nhập/restore/logout; đổi tài khoản không còn dữ liệu/cache người trước.
2. Tạo/sửa phiên có ảnh; Lecturer duyệt/từ chối/chốt; Student nhận phản hồi.
3. Tạo/sửa bài/bình luận ở biên 500/501 từ; ảnh 4 MB, camera từ chối/hủy, verify lỗi,
   Xem thêm và báo cáo bài của người khác.
4. A/B gửi/nhận chat; ngắt mạng sau publish, background/reconnect; không tự resend.
5. A block B: kiểm tra friendship/follow, profile/direct/history ở cả hai phía;
   unblock không tự khôi phục quan hệ. Kiểm tra cả deep link và cache cũ.
6. Student không xem/export module đề giảng viên; Lecturer export/chia sẻ thật,
   kiểm tra quyền đề người khác và logout lúc tải.
7. Push từ backend trên native build: foreground/background/killed/tap, quyền thiết
   bị và logout; xác minh cơ chế FID/FCM cùng quản lý backend.

Backend E2E, native Firebase/APNs và Android/iOS vật lý vẫn chưa được kiểm chứng
trong phiên triển khai. Không ghi tài khoản/token thật vào checklist hoặc git.
