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
| Tương tác tại chỗ | Nhấn giữ icon để mở thanh 👍 ❤️ 😮, chọn loại và hiển thị emoji theo kết quả server; chạm để thả/gỡ. Bình luận/reply trong bảng nổi; menu ba chấm cho Sửa/Xóa/Báo cáo theo quyền. Nút quen thuộc chỉ hiện icon, vẫn giữ nhãn cho trình đọc màn hình |
| Nội dung và ảnh | Bài/bình luận tối đa 500 từ, tính theo whitespace; ảnh tối đa 4 MB, tối đa 4 ảnh/bài, không GIF; thư viện/camera, upload rồi verify; bài dài có Xem thêm |
| Soạn và xem trước | Thêm ảnh → chọn thư viện hoặc camera; thư viện chọn nhiều ảnh một lần theo số chỗ còn lại, lưới ảnh có nút gỡ từng ảnh. Quyền xem dùng một nút dropdown. Xem trước đầy đủ nội dung/ảnh/quyền xem rồi mới xác nhận Đăng/Lưu; quay lại sửa phải xem trước lại |
| Album ảnh bài viết | Bảng tin/chi tiết/xem trước cùng dùng collage cao tối đa 320 px: một ảnh theo tỷ lệ có giới hạn, hai ảnh chia đôi, từ ba ảnh là một ô lớn và hai ô nhỏ. Chỉ hiện ba ô; ảnh còn lại có +N. Bấm ảnh để mở album đầy đủ, vuốt hoặc dùng nút trước/sau; không điều hướng khỏi bài viết |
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

Thư viện dùng `allowsMultipleSelection`, `selectionLimit` và `orderedSelection`
theo [Expo ImagePicker](https://docs.expo.dev/versions/latest/sdk/imagepicker/).
Toàn bộ ảnh trong một lượt được kiểm tra trước presign, upload theo batch và
verify trước khi gắn vào draft; hủy/không đủ URL/verify lỗi không gắn batch một phần.
Ảnh tải lên khi chọn; POST/PUT bài viết chỉ chạy sau khi xác nhận bản xem trước.
Không tự retry gửi bài, không bịa ID/ngày đăng hoặc tài khoản trong preview.
Editor ảnh câu hỏi vẫn chọn một ảnh mỗi lần, không đổi theo luồng multi-select bài viết.

## Chat và block: mức xác nhận

Payload STOMP gửi được đối chiếu trong `info.description` của OpenAPI:
`/app/chat.send` nhận conversation_id, content, message_type, media_urls,
reply_to_message_id. App nối TEXT, IMAGE, FILE và trả lời; private queue `/user/queue/messages` kích hoạt
đồng bộ REST, không tự diễn giải event/ACK chưa có schema chi tiết.

Trước gửi, đọc lịch sử/quyền; publish một lần; đối chiếu tối đa 4 lần REST cách
2 giây. Chỉ báo xác nhận khi thấy đúng một bản ghi mới khớp người gửi/nội dung,
loại tin, danh sách URL và ID tin được trả lời.
Không chèn tin đã gửi giả và không coi publish là người nhận đã đọc. Khi chưa xác
nhận, giữ draft, khóa gửi lại và cho Kiểm tra lại bằng GET. Không tự resend khi
reconnect/timeout. Dừng xác nhận khi background/rời màn/đổi tài khoản. Giữ lượt gửi
chưa xác nhận trong RAM theo phiên qua các lần mở lại phòng; logout xóa cache.
Kill app không giữ lượt này: cần đối chiếu lịch sử trước khi gửi lại.

Ảnh chọn nhiều cùng lúc; tệp chọn qua picker hệ thống của expo-file-system,
không thêm dependency. Dùng media service cũ: presign (purpose CHAT) → binary PUT
không Bearer → verify → publish. Giữ validator hiện có: ảnh tối đa 4 MiB, không GIF;
tệp tối đa 15 MiB; giới hạn UI 10 tệp cùng loại/tin. Không trộn IMAGE/FILE trong
một tin vì DTO chỉ có một message_type. Cache copy của tệp được dọn sau upload;
không xóa tệp gốc. Tệp nhận mở qua URL HTTPS trong ứng dụng hệ thống.

Reply chọn từ lịch sử đã tải, gửi reply_to_message_id sau khi kiểm tra lại tin gốc.
Quote hiển thị từ ReplyMessagePreviewDto; unavailable/thu hồi không lộ nội dung cũ.
Xóa/thu hồi cập nhật cache sau ACK đúng ID/scope; sự kiện queue kích hoạt REST
refetch các trang. Dedupe theo message_id, revoked ưu tiên và xóa media/quote cũ.
Resync gộp sự kiện, giới hạn tối đa một lượt/giây, không chạy chồng nhau;
dừng background/offline/logout. Reconnect refresh JWT, backoff 3–30 giây,
đăng ký lại queue, đồng bộ REST; không phát lại tin tự động.

Đối chiếu ngày 11/11/2026 với [Swagger hiện tại](https://hieudv.id.vn/api/v1/docs/openapi.json):
`/app/chat.typing` gửi {conversation_id, typing} (khác is_typing của spec cũ);
throttle 3 giây, dừng sau 4 giây không nhập/blur/gửi. `/app/chat.read` gửi
{conversation_id, message_id} cho tin nhận đang hiển thị khi phòng foreground,
online và socket connected. Không coi publish read là người khác đã đọc.

Chưa có ACK/client_message_id nên hai thiết bị cùng tài khoản gửi nội dung giống
nhau có thể không tương quan duy nhất. Typing/read receipt nhận chưa được hiển thị
nếu thiếu schema event. REST đọc lịch sử vẫn cập nhật read receipt theo backend.
Swagger mới chỉ nêu tên WsTypingBroadcastDto/WsReadReceiptBroadcastDto, chưa có
schema JSON/discriminator/actor/cursor; chưa viết parser hoặc hiển thị typing/seen
phía người nhận. MESSAGE_REVOKED cũng dùng hint → REST thay vì đoán event wrapper.
STOMP công bố FILE nhưng enum MessageDto REST vẫn TEXT/IMAGE/VIDEO/GIF: runtime
chấp nhận FILE theo hợp đồng gửi, cần backend xác nhận đồng nhất enum lịch sử.
Không có tài khoản thử trong môi trường agent: chưa xác minh gửi/nhận thật,
R2, FCM hay hành vi iPhone/Android. Test mock và bundle không thay kiểm thử này.

Để thử chat với backend mới, tại apps/mobile (PowerShell), sau khi đã cài dependency:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://hieudv.id.vn/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://hieudv.id.vn/api/v1/ws'
npm.cmd run start -- --clear
```

Đăng nhập hai tài khoản thật trên hai thiết bị: mở hội thoại, gửi TEXT/IMAGE/FILE,
trả lời tin cũ/ảnh, thu hồi, phân trang; ngắt mạng sau publish rồi reconnect và
kiểm tra không trùng tin. Thử background/logout trong upload, quyền bị thu hồi,
tệp quá lớn và picker cancel. Chưa có tiêu chí PASS cho incoming typing/seen
cho tới khi có payload backend được xác minh. Không gửi credentials/token vào git.

Kiểm tra phiên triển khai Chat 11/11/2026: typecheck cả 4 workspaces PASS;
614 mobile tests/37 suites và 3 Node spec/codegen tests PASS; export Hermes
Android/iOS PASS. Các test bổ sung nằm trong chat-realtime.test.ts,
chat-attachments.test.ts, chat-composer.test.ts và các suites chat hiện có.
Đây là kiểm tra tự động với mock transport/native APIs, chưa phải backend/device E2E.
Giới hạn đối chiếu: xác nhận gửi đọc trang REST mới nhất; phòng quá nhiều tin có
thể cần kiểm tra thủ công nếu tin đã ra khỏi trang. Kiểm tra reply tối đa 50 trang
lịch sử mỗi lần gửi để tránh quét không giới hạn.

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

Ngày giờ bài/bình luận/chat/thông báo dùng định dạng ngày/tháng/năm và giờ:phút
theo múi giờ thiết bị; không hiện chuỗi ISO/offset hoặc dữ liệu ngày không hợp lệ.
Giữ tone sage, phối thẻ góc nhẹ/ô vuông với avatar, chip và sheet bo tròn.
Icon dùng SF Symbols Light trên iOS và Material Symbols 300 trên Android.
Thanh công cụ dùng nút phẳng, chỉ nhấn nền ở trạng thái chọn; thẻ dùng viền mảnh,
bóng nhẹ, nút nổi và bảng cảm xúc có độ nổi riêng. Nhãn trợ năng vẫn được giữ
cho các thao tác chỉ hiển thị icon; vùng chạm của nút chính tối thiểu 48 pt.

Chuyển tab cross-fade 240 ms; các màn chi tiết trượt ngang, bộ lọc có nền chọn
trượt 220 ms. Danh sách mới hiện mờ dần và dịch nhẹ, bảng cảm xúc có hiệu ứng
vào/ra, emoji đổi sau ACK có hiệu ứng phóng nhẹ. Panel bình luận/menu có lớp nền
mờ dần và trượt lên/xuống, chỉ unmount sau khi đóng xong; bấm đóng liên tục không
gọi callback nhiều lần. Không giữ panel riêng tư khi logout hoặc rời màn.
Tôn trọng Giảm chuyển động của thiết bị, không dùng animation để trì hoãn API.
Tái sử dụng Animated/Reanimated đã cài, không thêm dependency hoặc đổi Expo SDK.
Tham khảo [chuyển tab](https://reactnavigation.org/docs/bottom-tab-navigator/#animations)
và [enter/exit với Reduce Motion](https://docs.swmansion.com/react-native-reanimated/docs/layout-animations/entering-exiting-animations/).

Kiểm tra sau cập nhật album ảnh: typecheck 4 workspaces, 583 mobile tests /
34 suites, 3 Node spec/codegen tests và Android/iOS Hermes bundle PASS.
Các kiểm tra trước đó: check:spec PASS với 5 warning enum upstream,
check:generated PASS, Expo Doctor 20/20; chưa chạy lại ba kiểm tra này cho thay đổi UI.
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
   chọn nhiều ảnh/còn chỗ/đủ 4 ảnh/gỡ ảnh; đổi quyền xem, xem trước → chỉnh sửa →
   xem lại → xác nhận đăng; ảnh dọc/ngang, collage 1/2/3/4 ảnh, +1, mở/vuốt/đóng
   album và xoay màn hình; Xem thêm và báo cáo bài của người khác.
4. A/B gửi/nhận chat; ngắt mạng sau publish, background/reconnect; không tự resend.
5. A block B: kiểm tra friendship/follow, profile/direct/history ở cả hai phía;
   unblock không tự khôi phục quan hệ. Kiểm tra cả deep link và cache cũ.
6. Student không xem/export module đề giảng viên; Lecturer export/chia sẻ thật,
   kiểm tra quyền đề người khác và logout lúc tải.
7. Push từ backend trên native build: foreground/background/killed/tap, quyền thiết
   bị và logout; xác minh cơ chế FID/FCM cùng quản lý backend.

Backend E2E, native Firebase/APNs và Android/iOS vật lý vẫn chưa được kiểm chứng
trong phiên triển khai. Không ghi tài khoản/token thật vào checklist hoặc git.
