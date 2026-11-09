# Core 06 — Social Feed & Interactions

## Nguồn hợp đồng và chế độ chạy

Đọc https://snsqb.duckdns.org/api/v1/docs/openapi.json ngày10/11/2026,132 paths.
Hai lần đầu server trả502/rỗng; triển khai ban đầu dùng snapshot Core05 đã tải.
Lần đọc lại cuối đã HTTP200: đối chiếu lại toàn bộ paths/schema Social và Media.
PostResponseDto thêm can_edit_lecturer_note; mô tả comments/lecturer-notes có
thay đổi. Validator đã nhận field mới, không dùng quyền note để suy quyền sửa bài.

Từ Core06, app.config.ts mặc định demoMode=false; .env.example cũng false.
Không sửa .env thật. Biến môi trường được đặt true từ trước vẫn có thể ghi đè:
cần dừng Metro và chạy rõ EXPO_PUBLIC_DEMO_MODE=false khi kiểm thử Live.

Không thêm hoặc sử dụng fixtures/demo data trong src/features/social.
Legacy Demo giữ cho Core01–05, nhưng Social chỉ hiện thông báo cần Live, không
gọi API và không dùng getDemoFeed. Mọi mock mới chỉ ở __tests__.

## Mapping thao tác → API

| Thao tác | Endpoint / DTO |
|---|---|
| Bảng tin cá nhân hóa | GET /activity-feeds → CursorResponseActivityFeedItemDto |
| Đọc bài viết | GET /posts/{id} → PostResponseDto |
| Đăng bài | POST /posts, CreatePostRequest → PostResponseDto |
| Sửa bài | PUT /posts/{id}, UpdatePostRequest → UpdatePostResponseDto |
| Xóa bài | DELETE /posts/{id} → DeletePostResponseDto |
| Bình luận gốc | GET /comments?target_type=POST&target_id=…&sort=oldest&limit=20 |
| Danh sách reply | GET /comments?parent_comment_id=…&sort=oldest&limit=20 |
| Bình luận/reply | POST /comments, CreateCommentRequest → CommentResponseDto |
| Sửa bình luận | PUT /comments/{commentId}, UpdateCommentRequest → CommentResponseDto |
| Xóa bình luận | DELETE /comments/{commentId} → GlobalResponseVoid |
| Reaction | POST /react, ReactRequest → ReactResponseDto |
| Upload ảnh | POST /medias/presign, PUT upload_url, POST /medias/verify |

Đã kiểm tra thêm GET /posts/me, GET /activity-feeds/new-count và
PUT /posts/{id}/lecturer-notes trong Swagger; không dùng chúng để tự ghép Feed.
Chưa thêm danh sách bài riêng, badge tin mới hay form ghi chú giảng viên vì
không cần cho luồng Social được yêu cầu. Không gọi admin/review APIs.

## Feed và bài viết

Feed lấy Activity Feed cá nhân hóa của backend (mạng lưới theo dõi, loại trừ
block), không gọi một endpoint danh sách bài công khai tự suy đoán.
ActivityFeedItemDto.content là object không có schema nội dung: không đoán
field content.text/media_urls. Với target_type=POST, hydrate qua GET /posts/{id}
để lấy tác giả/nội dung/media/counts và áp dụng kiểm tra quyền thực của endpoint.
Query dùng chung theo postId nên sự kiện trùng bài chia sẻ cache. Có thêm request
cho bài viết đang hiển thị; đây là lựa chọn tránh đoán hợp đồng content.
Hoạt động khác chỉ hiện metadata có trong DTO; SESSION có lối mở Practice cũ
với ID thật và backend kiểm tra quyền. Không dựng nghiệp vụ Gamification.

Feed after/limit20, infinite scroll, nút tải thêm/retry và pull-to-refresh.
Chặn cursor lặp và dedupe theo feed_id. PostResponseDto cung cấp author,
content, media_urls, created_at, react_count/comment_count nếu có. Hiển thị cả0,
không gán số liệu mặc định. Backend lỗi không thay bằng bài mẫu.

Form mới tạo SOCIAL_POST, visibility PUBLIC/FRIENDS/ONLY_ME. CreatePostRequest
chỉ required visibility; UI thêm kiểm tra tính đầy đủ cần chữ hoặc media, không
khẳng định đây là ràng buộc required của schema backend. Không áp giới hạn độ
dài nội dung không có trong spec. Không cho người dùng tạo các loại thông báo
hệ thống QUESTION_APPROVED_NOTIFICATION/LEADERBOARD_HONOR.

Update chỉ gửi content/media_urls/visibility; không gửi post_type/subject_id.
Giữ đầy đủ metadata MediaItem hiện có trừ tệp người dùng gỡ. Thiếu visibility
hoặc không xác định tác giả thì chặn prefill để không đổi quyền riêng tư nhầm.
Tạo video bài giảng không nằm trong form này. Video/document có sẵn giữ nguyên
khi sửa và hiện nhãn/thumbnail, chưa có player/downloader riêng.

## Phân quyền, bình luận và reaction

Post GET kiểm tra riêng tư/block ở backend. UI chỉ hiện sửa/xóa khi
author.user_id bằng userId phiên; service tải lại post và kiểm tra tác giả trước
PUT/DELETE. Mobile không dùng quyền Admin. can_edit_lecturer_note chỉ dành riêng
ghi chú, không cấp quyền sửa/xóa nội dung bài. Ghi chú hiện có được hiển thị.

CommentResponseDto có parent_comment_id/reply_count/replies: backend hỗ trợ reply,
không tự dựng cây giả. Mỗi cấp mở màn danh sách GET theo parent_comment_id; có
phân trang cursor, gửi reply với target POST + target_id + parent_comment_id.
Backend kiểm tra parent cùng đối tượng theo Swagger mới. Không coi embedded
replies là toàn bộ danh sách khi chưa biết pagination.

Chỉ tác giả bình luận chưa deleted được sửa/xóa; service kiểm tra author và
target nếu response có, backend xác nhận quyền cuối cùng. Update giữ media_url
cũ hoặc gửi chuỗi rỗng khi người dùng gỡ ảnh. Comment cần chữ hoặc ảnh theo
description400; UI mới soạn chữ, chưa thêm picker ảnh bình luận mới. Bình luận
deleted hiện placeholder, không hiện lại nội dung cũ.

Reaction thực tế chỉ POST /react, enum LIKE/LOVE/WOW. Bấm cùng loại là toggle
gỡ; bấm loại khác gửi loại mới. Không gọi /reactions hay DELETE tự suy đoán.
Chỉ áp dữ liệu my_reaction/total_count/reaction_counts từ server; không tự cộng
trừ counts. Không optimistic update nên không có rollback giả lập.
Description ReactRequest nhắc COMMENT nhưng enum target_type không có COMMENT;
Core06 chỉ reaction POST theo enum, không thêm reaction bình luận sai hợp đồng.

## Media

Tái sử dụng uploadMedia hiện có: PresignFileItem purpose POST → binary PUT
Content-Type, không Bearer → MediaVerifyRequest urls. Chỉ đưa URL verified vào
MediaItem của bài viết. Giới hạn từ Media service/quy ước repo: tối đa4 ảnh/bài,
4MB/ảnh, không GIF; Swagger PresignFileItem có trần chung15MB cho mọi loại file.
Không nhầm trần chung với giới hạn ảnh đang dùng trong dự án.

System image picker chỉ chọn ảnh; validate MIME/size trước presign. Ảnh mới có
preview sau upload/verify trước khi đăng; hiện ảnh theo aspect ratio metadata
hoặc kích thước tải thực tế, ảnh lỗi có thông báo. Không tự giả upload thành công.
Upload đang chạy khóa nút đăng, thất bại giữ nội dung soạn, cho thử chọn ảnh lại.
Hủy/abort khi unmount hoặc đổi owner; response phiên cũ không gắn vào bài mới.
Ảnh tải rồi nhưng bỏ bản soạn có thể thành file tạm chưa gắn bài; vòng đời dọn
media thuộc backend, không tự tạo API xóa file ngoài spec.

## State, cache và mutation

Query keys social + scope demo/live:authVersion:userId, tách feed/post/comments
và từng parent. Kiểm tra owner trước/sau request; auth cũ không ghi cache mới.
Form bài/bình luận remount theo owner/ID; logout không giữ dữ liệu tài khoản cũ.
HTTP client hiện có xử lý envelope, timeout và refresh cho GET.

POST/PUT/DELETE đều skipRefresh=true và TanStack retry=false để không phát lại
side effect. Khóa đồng bộ service, thêm ref chống bấm nhanh ở form tạo bài và
bình luận trước khi React kịp render. Không thông báo thành công trước ack;
mutation lỗi giữ form. Timeout/network/ack hỏng báo kết quả có thể chưa xác
định, yêu cầu tải lại trước khi gửi tiếp (đặc biệt toggle reaction không idempotent).

Create/update/delete/comment/react success làm mới Feed, post detail và toàn bộ
parent comment queries đúng post. Reaction có thể cập nhật cache ngay từ ack
server trước refetch; không phải optimistic update. Delete không remove detail
cache/điều hướng trước success. 403/404/409 invalidate để phản ánh quyền/trạng
thái mới. Không tạo session/reward/notification/client mock khi mutation xong.

## File tạo/sửa

Thêm src/features/social/: model.ts, service.ts, queries.ts, media.ts,
components.tsx, FeedScreen.tsx, PostScreen.tsx, PostComposer.tsx, CommentsScreen.tsx.
Thêm app/social/_layout.tsx, post.tsx, compose.tsx, comments.tsx;
__tests__/social.test.ts, social-ui.test.tsx và CORE06.md.
Sửa app/(tabs)/index.tsx thành route Feed mới, app/_layout.tsx thêm Social Stack,
app.config.ts/.env.example đổi Live default và README.md.
Không thêm dependency, không sửa Question Bank/Practice/Exams, backend/web-admin,
spec nguồn/generated types/contracts. Không commit/push.

## Kiểm tra

- Typecheck cả4 workspaces PASS.
- 243 mobile tests /18 suites +3 Node spec/codegen tests PASS
  (Core05:196 mobile /16 suites +3 Node).
- check:spec PASS,0 lỗi,5 warning enum upstream giữ nguyên.
- check:generated PASS.
- Expo Doctor20/20.
- Android/iOS Hermes export PASS, output ignored tmp/mobile-core06-export.

Tests mock mapping, cursor, nullable/empty, create/update/delete post, comments/
reply/update/delete, author/parent context, three reactions, server count0/removal,
media GIF/size/cancel/upload+verify failure, duplicate writes,401/403/404/409/mạng/
timeout, cache invalidation, auth version/logout/account switch/late response,
Live không dùng mock fallback và default demo=false. UI tree tests loading/empty/
error/retry/pagination, permission buttons, toggle label, delete confirmation và
điều hướng sau ack. Không phải native renderer hoặc backend E2E.

## Chạy Live Mode và checklist

Từ apps/mobile, PowerShell (máy mới npm ci ở gốc trước nếu thiếu dependency):

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Quét QR Expo Go cùng LAN, đăng nhập tài khoản STUDENT/LECTURER được cấp.
Không cần backend local/web-admin, không ghi credentials vào env/git.

1. Trang chủ: Feed thật, empty, nhiều trang, refresh, mất mạng/retry; không có
   dữ liệu mẫu khi server lỗi. Activity POST phải mở đúng ID và quyền.
2. Chia sẻ bài viết: chữ/ảnh, PUBLIC/FRIENDS/ONLY_ME, ảnh GIF/>4MB/5ảnh, hủy picker,
   upload/verify lỗi, bấm nhanh; chỉ đăng khi upload xong. Kiểm tra Feed sau success.
3. Sửa/xóa bài mình; dùng tài khoản thứ hai để kiểm tra không có quyền, riêng tư,
   block do backend. Không coi hide button là bảo mật thay cho server.
4. Bình luận, reply nhiều cấp, pagination, sửa/xóa của mình; giữ/gỡ ảnh bình luận
   có sẵn. Bình luận soft-deleted không còn nội dung cũ; parent sai trả lỗi thật.
5. LIKE→LOVE→WOW, bấm lại để gỡ, đối chiếu counts giữa hai tài khoản; mạng lỗi
   không tự toggle lần nữa. Không tự giảm/tăng count trước ack.
6. Logout/đổi tài khoản khi Feed/upload/POST đang chạy, không hiện dữ liệu cũ.
7. Android/iOS, ảnh dọc/ngang, chữ dài/font lớn, bàn phím, Light/Dark/System.

Chưa có tài khoản hoặc điện thoại để chứng minh end-to-end: Feed cá nhân hóa,
R2 upload/verify, quyền riêng tư/block, parent ownership, lifecycle soft delete,
reaction toggle/count thực tế. Swagger đã đọc thành công nhưng không thay cho
kiểm thử những nghiệp vụ này. Không có offline write queue hay thông báo/chat
mới trong Core06. Không tự triển khai Core07.
