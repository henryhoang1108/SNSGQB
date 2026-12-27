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
| Question Bank | Tab Ngân hàng câu hỏi cho phép tìm môn, xem chủ đề và chọn lớp đã tham gia theo phiên. Người soạn có thể gắn chủ đề cho từng câu hỏi. Giảng viên mở **Quản lý chủ đề** từ chi tiết môn được phân công |
| Lớp học phần | **Ngân hàng câu hỏi → Quản lý lớp học phần** cho phép giảng viên tra cứu lớp theo kỳ, xem danh bạ giảng viên, tạo lớp cho mình và ghi danh sinh viên bằng MSSV hoặc ID tài khoản |
| Phiên đề xuất | Chọn lớp đã ghi danh trong kỳ đang mở và soạn ít nhất 3 câu. Mỗi câu có đáp án, nguồn, độ tự tin 0–4, độ khó tùy chọn và ảnh ở đề bài hoặc phương án |
| Quản lý đề xuất | Tìm phiên theo từ khóa, môn và trạng thái. Tác giả xem phản hồi và sửa hoặc xóa phiên đang chờ duyệt. Có thể đổi lớp, cập nhật nguồn tài liệu và gỡ chủ đề khi sửa |
| Giảng viên duyệt câu hỏi | **Ngân hàng câu hỏi → Xét duyệt câu hỏi** cho phép lọc phiên theo lớp, biên tập câu và đáp án, xem câu đối sánh, duyệt hoặc từ chối nhiều câu và chốt phiên |
| Luyện tập và đánh giá | Ngân hàng câu hỏi → Luyện tập → tìm bộ theo môn, tiêu đề hoặc mã. Nộp đáp án, xem lời giải, chấm 1–5 sao, báo lỗi và xem thống kê của câu |
| Đề thi | Giảng viên xem số câu trong ngân hàng, tạo đề theo môn và lớp, lọc danh sách đề đã tạo, xuất đề hoặc tài liệu ôn tập ra PDF/XLSX |
| Quan hệ | Tìm người dùng, hồ sơ công khai, lời mời nhận/gửi, bạn bè, follow/unfollow, block/unblock; mở hồ sơ từ tác giả bài/bình luận |
| Chat | Tab Tin nhắn có hội thoại riêng, trạng thái hoạt động, quản lý nhóm và lời mời, kho ẩn/PIN, lịch sử, gửi tin và thu hồi |
| Thông báo/tìm kiếm | REST notifications phân trang/read/read-all/badge, polling foreground khi online; search debounce theo loại backend hỗ trợ |
| Profile | Hồ sơ thật, chỉnh sửa, avatar/cover, cài đặt Light/Dark/System và đăng xuất |

Mobile lấy dữ liệu nghiệp vụ từ backend. Khi mất mạng, dữ liệu đã tải trong phiên có thể vẫn hiển thị và thao tác gửi mới báo lỗi. Mock chỉ dùng trong kiểm thử tự động.
Bài minh họa cũ không nằm trong Home Live.

Thư viện dùng `allowsMultipleSelection`, `selectionLimit` và `orderedSelection`
theo [Expo ImagePicker](https://docs.expo.dev/versions/latest/sdk/imagepicker/).
Toàn bộ ảnh trong một lượt được kiểm tra trước presign, upload theo batch và
verify trước khi gắn vào draft; hủy/không đủ URL/verify lỗi không gắn batch một phần.
Ảnh tải lên khi chọn; POST/PUT bài viết chỉ chạy sau khi xác nhận bản xem trước.
Không tự retry gửi bài, không bịa ID/ngày đăng hoặc tài khoản trong preview.
Editor ảnh câu hỏi vẫn chọn một ảnh mỗi lần, không đổi theo luồng multi-select bài viết.

## Module 18 · Xét duyệt câu hỏi

Giảng viên có thể tìm phiên theo mã, tiêu đề, môn, lớp hoặc học kỳ. Mở phiên đang chờ sẽ bắt đầu xét duyệt và khóa phần sửa của tác giả. Mỗi câu hiển thị cảnh báo chất lượng, kết quả dò trùng và lần chỉnh sửa gần nhất nếu có.

- **Xem câu đối sánh** mở nội dung, phương án đúng, ảnh và lời giải của câu đã khớp. Khi một lượt dò lỗi, dùng **Yêu cầu dò trùng lại** rồi **Cập nhật kết quả dò trùng** để xem kết quả mới.
- **Sửa câu** cho phép đổi nội dung, phương án và ảnh phương án, lời giải, chủ đề, độ khó. Khi lưu, chọn giữ quyết định hiện tại, phê duyệt hoặc chuyển về chờ.
- Duyệt từng câu hoặc dùng **Chọn nhiều câu**. Khi từ chối có thể chọn lý do và ghi phản hồi tối đa 1.000 ký tự. **Hoàn tất xét duyệt** khóa phiên và tự từ chối các câu còn chờ. Điểm và thông báo cho tác giả được ghi khi chốt. [Hợp đồng module 18](../../docs/API_CONTRACT.md#module-18--giảng-viên-duyệt-câu-hỏi)

## Module 19 · Luyện tập và đánh giá câu hỏi

Mở bộ đã chốt trong **Ngân hàng câu hỏi → Luyện tập**. Tác giả có thể chọn **Mở câu hỏi luyện tập** từ chi tiết đề xuất của mình. Mỗi câu cho chọn một hoặc nhiều phương án và nộp một lần. Sau khi nộp, màn hình hiển thị kết quả, phương án đã chọn và lời giải. Nếu kết nối gián đoạn lúc nộp, chọn **Tải lại câu hỏi** để kiểm tra lượt làm. Nếu câu đã thay đổi trước khi nộp, đọc lại và chọn lại phương án.

Trong bộ đã chốt, người học có thể cập nhật đánh giá 1–5 sao hoặc gửi mô tả báo lỗi. Màn hình hiển thị tỷ lệ đúng, phân bố phương án, số lượt theo mức sao và các nhận xét của người học khác. **Tải thêm đánh giá** mở trang tiếp theo. [Hợp đồng Module 19](../../docs/API_CONTRACT.md#module-19--luyện-tập-và-đánh-giá-câu-hỏi)

## Module 20 · Đề thi và xuất tài liệu

Mở tab **Đề thi** bằng tài khoản giảng viên. Chọn **Tạo đề thi**, chọn môn và ít nhất một lớp đang phụ trách. Màn hình hiển thị số câu đã duyệt trong các phiên đã chốt theo độ khó và chủ đề. Có thể nhập số câu, đặt tỷ lệ độ khó, chọn chủ đề hoặc **Chưa gắn chủ đề** rồi nhập trọng số. Mỗi nhóm tỷ lệ đã bật cần có tổng bằng 1.

Trong danh sách đề, chọn môn để lọc và dùng **Trang trước** hoặc **Trang sau**. **Xem thống kê ngân hàng** mở số liệu của môn được phân công. Chọn **Xem đề thi** để đọc câu hỏi và ma trận đã lưu lúc tạo. Bảng đáp án mặc định tắt khi xuất đề và có thể bật riêng cho lần xuất.

Với môn có lớp đang phụ trách trong kỳ hiện tại, bộ lọc môn còn mở mục **Xuất tài liệu ôn tập của môn**. Tài liệu lấy câu ở mọi học kỳ và trạng thái xét duyệt, mặc định kèm đáp án và lời giải. Chọn **PDF** hoặc **Excel (XLSX)** rồi **Tải và lưu/chia sẻ**. Ứng dụng tải tệp từ liên kết có thời hạn, mở bảng chia sẻ của thiết bị và xóa bản tạm sau khi kết thúc. [Hợp đồng Module 20](../../docs/API_CONTRACT.md#module-20--đề-thi-và-xuất-tài-liệu)

## Posts: danh sách, video và ghi chú giảng viên

Module 04 dùng hợp đồng trong [OpenAPI của dự án](../../api/v1/docs/openapi.json).

| Thao tác | API / DTO | Lối vào |
|---|---|---|
| Đăng bài thảo luận | POST /posts, CreatePostRequest với SOCIAL_POST | Soạn bài → Xem trước → Đăng bài |
| Đăng video bài giảng | POST /posts, CreatePostRequest với LEARNING_VIDEO và subject_id | Giảng viên → Video bài giảng → Chọn môn → Đăng video bài giảng |
| Xem chi tiết | GET /posts/{id}, PostResponseDto | Bấm vào bài viết |
| Sửa hoặc xóa | PUT hoặc DELETE /posts/{id} | Menu ba chấm trên bài của mình |
| Bài viết của tôi | GET /posts/me, CursorResponsePostResponseDto | Hiển thị ngay dưới hồ sơ cá nhân |
| Bài của người khác | GET /users/{userId}/posts, CursorResponsePostResponseDto | Hiển thị ngay dưới hồ sơ người dùng |
| Video bài giảng | GET /video-posts, CursorResponseVideoPostItemDto / VideoPostItemDto | Bảng tin, Ngân hàng câu hỏi, chi tiết môn/lớp |
| Thêm/sửa ghi chú | PUT /posts/{id}/lecturer-notes, UpdateLecturerNoteRequest {content}, GlobalResponseVoid | Ba chấm trên bài vinh danh → Ghi chú giảng viên |

Hai danh sách bài viết dùng limit=10; video limit=2, lọc subject_id từ danh mục
môn học thật. Cả ba dùng cursor after, pull-to-refresh, tải tiếp, empty/error/retry,
dedupe post_id. Các query keys theo phiên, loại danh sách, userId và subjectId.
CRUD/reaction/ghi chú làm mới các danh sách; xóa thành công bỏ bài khỏi cache.
HTTP 401/403/404 ẩn nội dung cache cũ; kiểm tra block trước khi đọc bài người khác.
Server vẫn quyết định quyền riêng tư PUBLIC/FRIENDS/ONLY_ME và quyền môn học video.

Từ chi tiết môn hoặc lớp, Video môn học mở thư viện với subject_id thật của môn;
không dùng course_class_id làm bộ lọc video. Quyền xem video độc lập với
can_propose; backend vẫn kiểm tra quyền truy cập. Không bịa liên kết nếu thiếu subject_id.

Danh sách quan hệ có ô tìm người và một bộ chọn icon cho sáu danh sách, thay
cho sáu nút lớn. Bấm avatar/tên mở hồ sơ; hủy kết bạn nằm trong menu ba chấm,
vẫn xác nhận và đợi server. Trạng thái/ngày giờ được định dạng dễ đọc. Header
native chỉ hiện mũi tên quay lại, không kèm tên màn trước. Giữ nguyên tone sage.

Kiểm tra sau cập nhật điều hướng này: typecheck 4 workspaces PASS;
678 mobile tests / 42 suites, 3 spec/codegen tests và bundle Android/iOS PASS.
Chưa kiểm thử backend hoặc điện thoại thật trong phiên cập nhật này.

Hồ sơ cá nhân dùng một vùng cuộn chung với bài viết. Menu ba chấm chứa thông tin
cá nhân đầy đủ, đổi ảnh đại diện/ảnh bìa, giao diện, thông báo và đăng xuất có xác
nhận. Thông tin riêng không trải dài trên bảng tin cá nhân; các thao tác ảnh và
phiên vẫn dùng service cũ. Múi giờ Việt Nam hiển thị dễ đọc, không đổi dữ liệu API.

Đổi ảnh đại diện/ảnh bìa từ menu: đóng sheet có animation trước; trên iOS,
chờ [Modal.onDismiss](https://reactnative.dev/docs/modal#ondismiss) rồi mới mở
thư viện ảnh. Không mở picker ngay lúc gỡ modal khỏi cây UI và không dùng delay
cố định. Khóa bấm trùng, hủy thao tác chờ khi đổi tài khoản/rời màn; ảnh chỉ được
cập nhật sau upload → verify → PUT hồ sơ, rồi cập nhật cache và thông tin tài khoản.

Kiểm tra bản sửa đổi ảnh: typecheck 4 workspaces, 695 mobile tests / 43 suites,
3 spec/codegen tests và bundle Android/iOS PASS. Thư viện ảnh/native dismissal
vẫn cần thử trên điện thoại thật; unit tests và bundle không chứng minh phần này.

Chỉ role LECTURER + post_type QUESTION_APPROVED_NOTIFICATION +
can_edit_lecturer_note=true mới hiện thao tác ghi chú. Service GET lại chi tiết
để xác minh quyền trước PUT, không tự suy ra phụ trách lớp từ vai trò. Chỉ gửi
content không rỗng, giữ lỗi khi backend từ chối; không tự retry mutation hoặc giả
ghi chú thành công. Ghi chú hiển thị tên giảng viên và thời gian do server trả về.

Video dùng expo-video đã cài, không đổi SDK/dependency. Chỉ tạo player khi bấm
Phát, có native controls/toàn màn hình; unmount khi offscreen, blur, background,
offline hoặc đổi tài khoản. URL media phải HTTPS; không gắn JWT API vào CDN.
Danh sách video dùng trạng thái cảm xúc trong VideoPostItemDto. Với phản hồi cũ
thiếu trạng thái này, ứng dụng đọc chi tiết bài trước khi hiển thị các thao tác.

Khi đăng hoặc thay video bài giảng, chọn MP4 hoặc WebM. Ứng dụng gửi metadata
để mở phiên tải, đọc từng phần theo kích thước máy chủ cấp và PUT lên URL ký sẵn.
Trong khi màn soạn còn mở, có thể dừng rồi tiếp tục với cùng UUID. Ứng dụng chỉ
tải các phần còn thiếu và đưa MediaItem đã được máy chủ xác minh vào bản xem trước.
Xác nhận đăng sẽ gửi subject_id của môn đã chọn. Khi sửa bài, PUT chỉ gửi nội dung,
quyền xem và danh sách media.

Kiểm thử Live bằng hai tài khoản Student/Lecturer hợp lệ: bài của mình/người khác,
quyền FRIENDS/ONLY_ME và block; hơn 10 bài để phân trang, lọc video theo môn đã học;
play/pause/seek/fullscreen rồi background/cuộn ra ngoài. Với Lecturer, thử ghi chú
trên bài được giao và bài không có quyền. Chưa có phiên backend/điện thoại nối vào
môi trường agent: không coi unit tests hoặc bundle là bằng chứng backend/device PASS.

Kiểm tra ngày 13/11/2026: typecheck 4 workspaces PASS; 645 mobile tests/40 suites
và 3 spec/codegen tests PASS; check:spec PASS (5 warning enum upstream giữ nguyên),
check:generated PASS; export Hermes Android/iOS PASS. Không thay SDK, dependency,
backend, OpenAPI nguồn hoặc generated API types; không commit/push.

## Chat và block: mức xác nhận

### Thu gọn giao diện và đồng bộ bỏ chặn — 13/11/2026

Tin nhắn dùng bong bóng gọn, giờ gửi và dấu kiểm cho bản ghi đã có trên server;
dấu kiểm không có nghĩa người nhận đã đọc. Nhấn giữ hoặc ba chấm để Trả lời,
Chọn văn bản, Ẩn hoặc Thu hồi. Thu hồi chỉ dành cho tin của mình; thao tác xóa
vẫn có xác nhận và kiểm tra lại phiên/tin hiện tại sau khi menu đóng.
Ô soạn dùng nút đính kèm chung cho ảnh/tệp và nút gửi bằng icon. Bỏ banner xác
nhận kỹ thuật sau mỗi tin; giữ lỗi gửi và kiểm tra kết quả khi chưa xác định.

Danh sách chặn đầy đủ từ server có thể xóa trạng thái chặn cũ trên máy. Mỗi
ACK chặn/bỏ chặn tăng phiên bản quan hệ, kể cả khi chưa có cache; phản hồi
đến trễ và trang chặn cũ không được khôi phục trạng thái trước thao tác.
Lỗi mạng hoặc dữ liệu phân trang thiếu không được hiểu là đã bỏ chặn.
Bỏ chặn không tự khôi phục bạn bè/theo dõi, không bỏ qua quyền backend và
không chứng minh người kia đã bỏ chặn mình. Nguyên nhân từ chối riêng tài
khoản My chưa được xác minh bằng phiên backend thật trong môi trường agent.

Trên điện thoại: Reload Expo Go, thử chặn → bỏ chặn → mở lại hồ sơ → Nhắn tin;
kiểm tra cả hai tài khoản. Nếu vẫn bị từ chối, cần đối chiếu lỗi server của
thao tác đó, không gán mọi HTTP 403 thành lỗi block hoặc WebSocket.

Kiểm tra bản cập nhật này: typecheck 4 workspaces PASS; 737 mobile tests /
44 suites và 3 Node spec/codegen tests PASS; bundle Hermes Android/iOS PASS.
Tests có mock HTTP/native UI, không thay thế kiểm chứng quan hệ hai tài khoản
trên backend và Android/iPhone thật.

### Sửa kết nối Expo Go — 13/11/2026

Kiểm tra handshake công khai trên cả snsqb.duckdns.org và hieudv.id.vn:

| Yêu cầu | Kết quả thực tế |
|---|---|
| WebSocket Upgrade /api/v1/ws | HTTP 400 |
| GET /api/v1/ws/info | HTTP 200, websocket=true |
| WebSocket Upgrade /api/v1/ws/websocket | HTTP 101, v12.stomp |

Server live đang dùng SockJS. Client cũ dùng brokerURL=/ws trực tiếp nên không
mở được WebSocket dù REST đã tạo hội thoại. Client mới đọc /info công khai để
chọn transport native /websocket; endpoint đã có đuôi /websocket giữ nguyên,
server STOMP raw không có /info vẫn giữ URL đã cấu hình. Không đổi .env thật.
JWT chỉ nằm trong STOMP CONNECT như trước, không đưa vào URL hoặc request discovery.
Tham khảo [SockJS discovery](https://docs.spring.io/spring-framework/reference/web/websocket/fallback.html)
và [vòng đời StompJS](https://stomp-js.github.io/guide/stompjs/using-stompjs-v5.html).

Discovery có timeout 5 giây, hủy khi logout/đổi tài khoản/background; reconnect
giữ subscription theo phiên, không tự gửi lại tin. Nút kết nối lại kiểm tra transport
lại từ đầu. Draft vẫn nhập được khi mất kết nối; nút Gửi chờ đúng phiên connected.
Danh sách chỉ inverted khi có tin, nên empty/loading không bị lật ngược. Thanh
công cụ dùng icon và phòng có mũi tên quay lại khi vào từ hồ sơ.

Typecheck 4 workspaces, 726 mobile tests / 44 suites, 3 spec/codegen tests và
bundle Android/iOS PASS. Handshake thật đã xác minh; STOMP CONNECT bằng JWT,
gửi/nhận hai tài khoản và thiết bị vật lý chưa được kiểm chứng trong môi trường agent.
Lỗi REST 403 riêng một tài khoản vẫn là luồng quyền/quan hệ riêng, không được
bỏ kiểm tra hoặc gán thành lỗi WebSocket. Cần phản hồi backend cụ thể để xác nhận.

Module 10 có 20 thao tác REST cho hội thoại và Module 11 có hai thao tác REST cho
lịch sử và xóa/thu hồi tin. Danh sách thường và kho ẩn chuyển nguyên `next_cursor`
vào tham số `cursor` của trang sau. Phản hồi cũ dùng `pagination.after`. Ứng dụng
hỏi `/conversations/presence` theo lô cho các cuộc trò chuyện riêng đang hiển thị.
Chỉ trạng thái `active: true` từ máy chủ mới hiện “Đang hoạt động”.

Khi tạo nhóm, có thể chọn ảnh và chọn 2–99 người theo `maxItems` của
`CreateGroupConversationDto`. Mô tả thao tác ghi 199. Danh sách ứng viên và
danh sách lời mời đều có phân trang. Khi chấp nhận, ứng dụng gửi ID lời mời và
mở phòng bằng ID hội thoại trả về trong `data`. Quản lý nhóm hỗ trợ đổi tên,
ảnh, vai trò, thêm/xóa thành viên và chọn người kế nhiệm khi rời nhóm.
Khi đóng kho ẩn, ứng dụng khóa phiên với máy chủ và dọn dữ liệu riêng trên thiết bị.

Thông báo mở chat giữ lý do thực tế từ server. Chỉ mã rõ ràng như USER_IS_BLOCKED,
HIDDEN_CHAT_LOCKED hoặc GROUP_MEMBER_REMOVED/INACTIVE mới được diễn giải theo
nghiệp vụ tương ứng; HTTP 403 đơn lẻ không chứng minh bị chặn hoặc cần kết bạn.
Không áp mã số 3xxx tạm thời của backend local cho server live. Lỗi nhắn tin trên
hồ sơ hiển thị dưới toàn bộ hàng thao tác, gắn với đúng người dùng/phiên; không
nằm trong cột nút hẹp. Không đổi API, bỏ kiểm tra JWT/block hoặc giả lập chat thành công.
Kiểm tra bản sửa thông báo: typecheck 4 workspaces, 706 mobile tests / 43 suites
và 3 spec/codegen tests PASS; nguyên nhân từ chối của tài khoản thật chưa xác minh.

Payload STOMP gửi được đối chiếu trong `info.description` của OpenAPI:
`/app/chat.send` nhận conversation_id, content, message_type, media_urls,
reply_to_message_id. App gửi TEXT, IMAGE, VIDEO, GIF và trả lời. Private queue `/user/queue/messages` kích hoạt
đồng bộ REST, không tự diễn giải event/ACK chưa có schema chi tiết.

Trước gửi, đọc lịch sử/quyền; publish một lần; đối chiếu tối đa 4 lần REST cách
2 giây. Chỉ báo xác nhận khi thấy đúng một bản ghi mới khớp người gửi/nội dung,
loại tin, danh sách URL và ID tin được trả lời.
Không chèn tin đã gửi giả và không coi publish là người nhận đã đọc. Khi chưa xác
nhận, giữ draft, khóa gửi lại và cho Kiểm tra lại bằng GET. Không tự resend khi
reconnect/timeout. Dừng xác nhận khi background/rời màn/đổi tài khoản. Giữ lượt gửi
chưa xác nhận trong RAM theo phiên qua các lần mở lại phòng; logout xóa cache.
Kill app không giữ lượt này: cần đối chiếu lịch sử trước khi gửi lại.

Ảnh tĩnh và video được chọn từ thư viện. GIF được chọn bằng trình chọn tệp.
Ứng dụng xin URL với purpose CHAT, PUT dữ liệu lên kho, xác minh rồi gửi qua STOMP.
Mỗi tin chứa tối đa 10 tệp cùng loại. Ảnh/GIF tối đa 4 MiB, video tối đa 15 MiB.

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
Lịch sử và bản xem trước trong danh sách hỗ trợ dòng `SYSTEM` của nhóm. Lịch sử
cũ có đính kèm `FILE` vẫn mở được. `last_read_message_id` là mốc đọc của người gọi.
Không có tài khoản thử trong môi trường agent: chưa xác minh gửi/nhận thật,
R2, FCM hay hành vi iPhone/Android. Test mock và bundle không thay kiểm thử này.

Để thử chat với backend mới, tại apps/mobile (PowerShell), sau khi đã cài dependency:

```powershell
$env:EXPO_PUBLIC_API_BASE_URL='https://hieudv.id.vn/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://hieudv.id.vn/api/v1/ws'
npm.cmd run start -- --clear
```

Đăng nhập hai tài khoản thật trên hai thiết bị: mở hội thoại, gửi TEXT/IMAGE/VIDEO/GIF,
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
thể cần kiểm tra thủ công nếu tin đã ra khỏi trang. Khi trả lời một tin cũ, ứng dụng
đọc tiếp lịch sử theo con trỏ đến khi tìm thấy tin gốc, hết trang hoặc gặp con trỏ lặp.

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

Hai file client nằm đúng thư mục `apps/mobile/`:

- `google-services.json` cho Android, package `vn.hust.sqb` phải khớp client trong file.
- `GoogleService-Info.plist` cho iOS, bundle `vn.hust.sqb`; `app.config.ts` cũng tự
  nhận `GoogleService-Info_3910.plist` nếu tên mặc định không có.

Không commit hai file riêng tư này (`.gitignore` đã chặn `google-services*.json`,
`GoogleService-Info*.plist`, `*service-account*.json`). Với build local, copy
`.env.example` thành `.env` và đặt `ENABLE_FIREBASE=true`; profile EAS
`development`, `preview`, `production` đã bật sẵn. Với EAS cloud, thêm secret file
`GOOGLE_SERVICES_JSON` và/hoặc `GOOGLE_SERVICE_INFO_PLIST` để build có config.
Cấu hình APNs/signing tương ứng: `APNS_ENVIRONMENT=development` cho development
profile, `production` cho preview/production; upload APNs key trong Firebase Console.
Sau đó tạo native build:

```powershell
# Android: cần sẵn Android SDK/JDK
npm.cmd run android
```

Trên macOS có Xcode/signing: `npm run ios`. Chạy development client bằng
`npm run start:dev-client`. Không dùng các lệnh native này cho luồng Expo Go.
Không nâng phiên bản Firebase hoặc SDK chỉ để bỏ qua vấn đề hợp đồng push.

Để thử nhận push ngay từ Firebase Console: mở Cá nhân → Cài đặt thông báo đẩy, cấp
quyền thông báo, rồi bấm **Sao chép mã FCM để thử** và dán token vào Firebase Console
→ Cloud Messaging → Send test message. Nút này hiện khi `__DEV__` hoặc khi build có
`EXPO_PUBLIC_PUSH_DEBUG=true`. Cách này kiểm chứng 2 file cấu hình, quyền và native
messaging mà không cần backend.

Workflow `.github/workflows/ios-ipa.yml` build **Ad Hoc IPA có ký** (không phải IPA
unsigned) với `ENABLE_FIREBASE=true`, `APNS_ENVIRONMENT=production` và
`EXPO_PUBLIC_PUSH_DEBUG=true`. Cần cấu hình GitHub secrets:

- `GOOGLE_SERVICE_INFO_PLIST_BASE64`: base64 của `GoogleService-Info.plist`.
- `IOS_CERT_P12_BASE64`: certificate Apple Distribution + private key, xuất dạng `.p12`.
- `IOS_CERT_PASSWORD`: mật khẩu của file `.p12`.
- `IOS_PROVISIONING_PROFILE_BASE64`: base64 của Ad Hoc provisioning profile cho App ID
  `vn.hust.sqb`, đã bật Push Notifications và chứa UDID của máy thử.
- `APPLE_TEAM_ID`: Team ID trên Apple Developer.

Trên Apple Developer cần bật Push Notifications cho App ID `vn.hust.sqb` và upload APNs
key vào Firebase Console. Sau khi cài IPA, cấp quyền thông báo, bấm sao chép mã FCM
và gửi test từ Firebase Console. Máy thật phải có UDID trong profile Ad Hoc; tài
khoản Apple ID miễn phí không bật được push.

Workflow `.github/workflows/android-apk.yml` build **APK release** ký bằng debug keystore
của Expo (cài trực tiếp lên máy Android thật, không dùng để phát hành Play Store) với
`ENABLE_FIREBASE=true` và `EXPO_PUBLIC_PUSH_DEBUG=true`. Workflow tự chạy khi push lên
nhánh `build-android` hoặc chạy thủ công từ tab Actions. Cần cấu hình GitHub secret:

- `GOOGLE_SERVICES_JSON_BASE64`: base64 của `google-services.json`, phải có Android client
  cho package `vn.hust.sqb`.

Tạo secret bằng PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("apps/mobile/google-services.json")) | Set-Clipboard
```

Workflow kiểm tra `google-services.json`, quyền `POST_NOTIFICATIONS` và plugin Gradle
`com.google.gms.google-services` trước khi build. Sau khi tải artifact
`SQB-android-apk`, cài APK lên máy thật, mở Cá nhân → Cài đặt thông báo đẩy, cấp quyền,
bấm **Sao chép mã FCM để thử** rồi dán token vào Firebase Console → Cloud Messaging →
Send test message (đưa app ra nền để thấy thông báo hệ thống). Workflow in
SHA-1/SHA-256 của chứng chỉ ký APK; nếu API key Android của Firebase bị giới hạn theo
SHA-1, thêm fingerprint đó vào Android app trong Firebase Project settings rồi build lại.

Muốn backend tự gửi push, cần thêm Firebase service account JSON phía server (không
phải 2 file client trên): đặt `PUSH_ENABLED=true`,
`FIREBASE_SERVICE_ACCOUNT_PATH=/duong/dan/service-account.json` (hoặc
`GOOGLE_APPLICATION_CREDENTIALS`). Backend local đã có bộ gửi FCM HTTP v1 đọc token
từ `device_tokens.fcm_token` và gửi sau khi duyệt câu hỏi; token này phải do backend
ghi nhận qua hợp đồng API. Spec hiện chưa có endpoint đăng ký FCM token, nên cần
thống nhất với chủ backend trước khi nối end-to-end.

## Giới hạn và kiểm thử

- Backend, quyền sở hữu tài nguyên và server block vẫn là thẩm quyền cuối cùng.
- Chưa có API sửa/xóa Exams được xác minh; không tự tạo các thao tác đó.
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
