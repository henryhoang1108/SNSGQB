# SQB API endpoint index

Hệ Thống Mạng Xã Hội Học Tập & Ngân Hàng Đề Thi - SQB

Source: [published OpenAPI JSON](https://hieudv.id.vn/api/v1/docs/openapi.json) · [Swagger UI](https://hieudv.id.vn/api/v1/swagger-ui/index.html)

Snapshot: [full OpenAPI document](./openapi.live.json). It includes request and response schemas, parameters, and security declarations.

OpenAPI 3.1.0 · API version 1.0.0 · 183 operations on 160 paths · 365 component schemas.

Paths are relative to `/api/v1`. Each row is one documented HTTP method and path; inclusion does not imply live testing.

## 01. Xác thực (Auth)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/auth/change-password` | Đổi mật khẩu người dùng |
| POST | `/auth/email-verification/confirm` | Xác nhận email |
| POST | `/auth/email-verification/request` | Gửi mã xác thực email |
| POST | `/auth/login` | Web: đăng nhập; có chế độ JSON tương thích tạm thời |
| POST | `/auth/logout` | Web: đăng xuất và xóa cookie |
| POST | `/auth/refresh` | Web: refresh cookie; có chế độ JSON tương thích tạm thời |

## 01b. Xác thực Native / Flutter

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/auth/native/login` | Native: đăng nhập nhận AT/RT JSON |
| POST | `/auth/native/logout` | Native: đăng xuất phiên hiện tại |
| POST | `/auth/native/refresh` | Native: xoay refresh token qua JSON |

## 02. Quản trị Tài khoản (Admin Auth)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/auth/admin/bulk-import` | Tạo hàng loạt tài khoản người dùng (Bulk Import) |
| POST | `/auth/admin/register` | Đăng ký tài khoản (Admin) |
| POST | `/auth/admin/resend-verify` | Gửi lại mã xác thực OTP |
| POST | `/auth/admin/reset-password` | Đặt lại mật khẩu cho người dùng (Reset Password) |
| POST | `/auth/admin/verify` | Xác thực kích hoạt tài khoản bằng mã OTP |

## 03. Hồ sơ người dùng (User Profile)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/users/{userId}` | Xem hồ sơ công khai của người dùng khác |
| DELETE | `/users/me` | Yêu cầu xóa tài khoản sau 30 ngày |
| GET | `/users/me` | Lấy hồ sơ cá nhân của tôi |
| PUT | `/users/me` | Cập nhật hồ sơ cá nhân |
| DELETE | `/users/me/deletion` | Hủy yêu cầu xóa tài khoản |
| GET | `/users/me/deletion` | Xem lịch xóa tài khoản |

## 04. Mạng xã hội - Bài viết (Posts)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/posts` | Đăng bài viết mới |
| DELETE | `/posts/{id}` | Xóa bài viết |
| GET | `/posts/{id}` | Lấy chi tiết một bài viết |
| PUT | `/posts/{id}` | Chỉnh sửa bài viết |
| PUT | `/posts/{id}/lecturer-notes` | Thêm hoặc sửa ghi chú trên bài vinh danh |
| GET | `/posts/me` | Lấy danh sách bài viết của bản thân |
| GET | `/users/{userId}/posts` | Lấy danh sách bài viết của người dùng khác |
| GET | `/video-posts` | Lấy danh sách video bài giảng |

## 05. Tương tác - Bình luận (Comments)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/comments` | Lấy danh sách bình luận |
| POST | `/comments` | Tạo bình luận mới hoặc trả lời bình luận |
| DELETE | `/comments/{commentId}` | Xóa bình luận |
| PUT | `/comments/{commentId}` | Chỉnh sửa bình luận |

## 06. Tương tác - Cảm xúc (Reactions)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/react` | Thả hoặc gỡ cảm xúc (Toggle Reaction) |

## 07. Quan hệ - Kết bạn (Friendships)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/friendships` | Lấy danh sách bạn bè của tôi |
| DELETE | `/friendships/{friendId}` | Hủy kết bạn (Unfriend) |
| POST | `/friendships/accept` | Chấp nhận lời mời kết bạn |
| POST | `/friendships/decline` | Từ chối lời mời kết bạn |
| POST | `/friendships/request` | Gửi lời mời kết bạn |
| GET | `/friendships/requests/received` | Lấy danh sách lời mời kết bạn đã nhận |
| GET | `/friendships/requests/sent` | Lấy danh sách lời mời kết bạn đã gửi |
| DELETE | `/friendships/requests/sent/{receiverId}` | Rút lời mời kết bạn đã gửi |

## 08. Quan hệ - Theo dõi (Follows)

| Method | Path | Swagger summary |
| --- | --- | --- |
| DELETE | `/follows/{targetUserId}` | Hủy theo dõi một người dùng |
| POST | `/follows/{targetUserId}` | Theo dõi một người dùng |
| GET | `/follows/followers` | Lấy danh sách người đang theo dõi tôi (Followers) |
| GET | `/follows/following` | Lấy danh sách người tôi đang theo dõi (Following) |
| GET | `/users/{userId}/relationship-stats` | Xem thống kê quan hệ của một người dùng |

## 09. Quan hệ - Chặn (Blocks)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/blocks` | Lấy danh sách người dùng đang bị chặn |
| DELETE | `/blocks/{targetUserId}` | Bỏ chặn người dùng |
| POST | `/blocks/{targetUserId}` | Chặn một người dùng |

## 10. Trò chuyện - Cuộc hội thoại (Conversations)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/conversations` | Lấy danh sách cuộc hội thoại |
| PUT | `/conversations/{id}` | Cập nhật thông tin nhóm chat |
| PATCH | `/conversations/{id}/hide` | Ẩn cuộc hội thoại vào kho bí mật |
| POST | `/conversations/{id}/leave` | Rời khỏi nhóm chat |
| GET | `/conversations/{id}/members` | Lấy danh sách thành viên trong nhóm |
| POST | `/conversations/{id}/members` | Thêm hoặc mời vào nhóm chat |
| DELETE | `/conversations/{id}/members/{userId}` | Xóa thành viên khỏi nhóm chat |
| PUT | `/conversations/{id}/members/{userId}/role` | Cập nhật vai trò thành viên nhóm |
| PATCH | `/conversations/{id}/unhide` | Bỏ ẩn cuộc hội thoại |
| POST | `/conversations/direct` | Tạo cuộc trò chuyện trực tiếp 1-1 |
| POST | `/conversations/group` | Tạo nhóm chat mới |
| GET | `/conversations/group/candidates` | Tìm người có thể thêm hoặc mời vào nhóm |
| GET | `/conversations/group/invitations` | Xem lời mời vào nhóm gửi tới tài khoản hiện tại |
| DELETE | `/conversations/group/invitations/{id}` | Từ chối lời mời gửi tới tài khoản hiện tại |
| POST | `/conversations/group/invitations/{id}/accept` | Chấp nhận lời mời và nhận ID hội thoại |
| GET | `/conversations/hidden` | Lấy danh sách cuộc hội thoại ẩn |
| POST | `/conversations/hidden/lock` | Khóa kho trò chuyện ẩn của phiên hiện tại |
| POST | `/conversations/hidden/unlock` | Mở khóa kho trò chuyện ẩn |
| GET | `/conversations/presence` | Lấy trạng thái hoạt động trong chat trực tiếp |
| POST | `/users/me/hidden-chat-pin` | Cài đặt hoặc đổi mã PIN kho trò chuyện ẩn |

## 11. Trò chuyện - Tin nhắn (Messages)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/conversations/{id}/messages` | Lấy lịch sử tin nhắn trong cuộc hội thoại |
| DELETE | `/messages/{id}` | Xóa hoặc thu hồi tin nhắn |

## 12. Thông báo (Notifications)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/notifications` | Lấy danh sách thông báo của tôi |
| POST | `/notifications/{id}/read` | Đánh dấu một thông báo đã đọc |
| POST | `/notifications/read-all` | Đánh dấu tất cả thông báo đã đọc |
| GET | `/settings/push` | Lấy cấu hình nhận thông báo đẩy |
| PUT | `/settings/push` | Cập nhật cấu hình nhận thông báo đẩy |

Local API behavior, pagination and a partial settings update are documented in the [API contract](../../docs/API_CONTRACT.md#module-12--thông-báo).

## 13. Dòng hoạt động (Activity Feed)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/activity-feeds` | Lấy dòng hoạt động cá nhân hóa |
| GET | `/activity-feeds/new-count` | Đếm số lượng hoạt động mới |

The current feed author includes an optional `role`. The repository contract includes this addition from the published API. [OpenAPI contract](../../api/v1/docs/openapi.json)

## 14. Quản trị Học kỳ (Semesters)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/admin/semesters` | Lấy danh sách tất cả học kỳ |
| POST | `/admin/semesters` | Tạo học kỳ mới |
| DELETE | `/admin/semesters/{semesterId}` | Xóa học kỳ |
| PUT | `/admin/semesters/{semesterId}/activate` | Kích hoạt học kỳ |
| PUT | `/admin/semesters/{semesterId}/start-date` | Cập nhật ngày khai giảng |
| PUT | `/admin/semesters/deactive-all` | Đóng toàn bộ học kỳ đang kích hoạt |

## 15a. Quản trị Môn học (Subjects)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/admin/subjects` | Tạo môn học mới |

## 15b. Danh mục Môn học (Subjects Catalog)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/subjects` | Lấy danh sách tất cả môn học |
| GET | `/subjects/{subjectId}/topics` | Liệt kê chủ đề của môn học |

## 15c. Quản lý chủ đề môn học

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/lecturer/subjects/{subjectId}/topics` | Liệt kê chủ đề để quản lý |
| POST | `/lecturer/subjects/{subjectId}/topics` | Tạo chủ đề cho môn học |
| PUT | `/lecturer/subjects/{subjectId}/topics/{topicId}` | Cập nhật chủ đề của môn học |

Trên mobile, chọn **Ngân hàng câu hỏi → Môn học → chọn môn** để xem chủ đề đang dùng. Giảng viên mở **Quản lý chủ đề** để tạo, đổi tên, ngừng sử dụng hoặc kích hoạt lại chủ đề. Khi có xung đột phiên bản, màn hình giữ bản đang sửa cho đến khi người dùng chọn tải bản mới nhất. [Hợp đồng API](../../docs/API_CONTRACT.md#module-15b-và-15c--danh-mục-môn-học-và-chủ-đề)

## 16a. Quản lý Lớp học phần (Course Classes)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/lecturer/course-classes` | Lấy danh sách lớp học phần theo học kỳ |
| POST | `/lecturer/course-classes` | Tạo lớp học phần mới |
| GET | `/lecturer/course-classes/{courseClassId}` | Lấy chi tiết lớp học phần |
| GET | `/lecturer/course-classes/{courseClassId}/students` | Lấy danh sách sinh viên trong lớp học phần |
| POST | `/lecturer/course-classes/{courseClassId}/students` | Gán sinh viên vào lớp học phần |
| GET | `/lecturer/course-classes/lecturers` | Lấy danh sách tất cả giảng viên đang hoạt động |
| GET | `/lecturer/course-classes/my-classes` | Lấy danh sách lớp học phần do tôi phụ trách |

Giảng viên mở **Ngân hàng câu hỏi → Quản lý lớp học phần**. Chọn **Lớp phụ trách → Mọi học kỳ** để xem lịch sử và lọc một kỳ. Trong lớp mình phụ trách, **Ghi danh sinh viên** nhận MSSV và ID tài khoản theo danh sách. [Hợp đồng lớp học phần](../../docs/API_CONTRACT.md#module-16a--quản-lý-lớp-học-phần)

## 16b. Quản trị Lớp học phần (Admin Course Classes)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/admin/course-classes/import-excel` | Import lớp học phần và sinh viên từ file Excel (Admin) |

## 17. Phiên Đề xuất Câu hỏi (Sessions)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/sessions/my-enrolled-course-classes` | Lấy danh sách lớp học phần người dùng đang tham gia |
| GET | `/sessions/my-submissions` | Lấy danh sách phiên đề xuất của chính mình |
| DELETE | `/sessions/my-submissions/{sessionId}` | Xóa phiên đề xuất của chính mình |
| GET | `/sessions/my-submissions/{sessionId}` | Xem chi tiết phiên đề xuất của chính mình |
| PUT | `/sessions/my-submissions/{sessionId}` | Cập nhật phiên đề xuất của chính mình |
| GET | `/sessions/practice-catalog` | Tìm bộ câu hỏi trong kho luyện tập |
| POST | `/sessions/propose` | Đề xuất phiên câu hỏi mới |

Trong **Ngân hàng câu hỏi → Đề xuất**, tác giả tìm phiên theo từ khóa, trạng thái hoặc môn học. **Luyện tập** mở danh mục các bộ đã chốt, hỗ trợ tìm theo tiêu đề hoặc mã phiên và lọc theo môn. [Hợp đồng phiên đề xuất](../../docs/API_CONTRACT.md#module-17--phiên-đề-xuất-câu-hỏi)

## 18. Giảng viên Duyệt Câu hỏi (Question Review)

| Method | Path | Swagger summary |
| --- | --- | --- |
| PUT | `/lecturer/questions/{questionId}` | Giảng viên chỉnh sửa câu hỏi |
| POST | `/lecturer/questions/{questionId}/retry-duplicate-check` | Yêu cầu dò trùng câu hỏi lại |
| GET | `/lecturer/sessions/{sessionId}` | Xem chi tiết phiên đề xuất để duyệt |
| POST | `/lecturer/sessions/{sessionId}/complete-review` | Chốt hoàn tất duyệt phiên đề xuất |
| GET | `/lecturer/sessions/{sessionId}/questions/{questionId}/duplicate-matches` | Xem chi tiết các câu đối sánh khi duyệt |
| POST | `/lecturer/sessions/approve` | Ghi quyết định phê duyệt danh sách câu hỏi |
| POST | `/lecturer/sessions/reject` | Từ chối danh sách câu hỏi |
| GET | `/lecturer/sessions/reviewable` | Lấy danh sách phiên có thể kiểm duyệt |

**Ngân hàng câu hỏi → Xét duyệt câu hỏi** dùng cả tám thao tác. Giảng viên tìm phiên theo từ khóa hoặc lớp phụ trách, chuyển trang bằng `before` và `after`, xem cảnh báo theo `question_id` và mở các câu đối sánh có đáp án. Chỉ câu có `can_retry_duplicate_check` và đang chờ duyệt mới có nút dò lại. Có thể sửa từng câu, đổi quyết định và ghi phản hồi đến khi chốt phiên. [Hợp đồng xét duyệt](../../docs/API_CONTRACT.md#module-18--giảng-viên-duyệt-câu-hỏi)

## 19. Luyện tập & Đánh giá Câu hỏi (Question Interaction)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/questions/{questionId}/answer` | Nộp câu trả lời cho câu hỏi |
| POST | `/questions/{questionId}/rate` | Đánh giá chất lượng câu hỏi |
| GET | `/questions/{questionId}/ratings` | Lấy danh sách đánh giá của câu hỏi |
| PUT | `/questions/{questionId}/report` | Gửi hoặc cập nhật báo lỗi câu hỏi |
| GET | `/questions/{questionId}/statistics` | Xem thống kê tương tác của câu hỏi |
| GET | `/sessions/{sessionId}/questions` | Lấy danh sách câu hỏi trong phiên để luyện tập |
| GET | `/users/{userId}/sessions` | Lấy danh sách phiên đề xuất của chính mình theo ID người dùng |

**Ngân hàng câu hỏi → Luyện tập** dùng sáu API để mở phiên, nộp đáp án, đánh giá, báo lỗi và xem tương tác. API thứ bảy phục vụ client cũ. Ứng dụng hiện mở danh sách đề xuất của tác giả qua `/sessions/my-submissions`. [Hợp đồng luyện tập](../../docs/API_CONTRACT.md#module-19--luyện-tập-và-đánh-giá-câu-hỏi)

## 20. Đề thi & Xuất Đề (Exams)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/lecturer/exams/{examId}` | Xem chi tiết đề thi |
| GET | `/lecturer/exams/{examId}/export` | Xuất file đề thi (PDF / Excel) |
| POST | `/lecturer/exams/generate` | Tự động sinh đề thi từ ngân hàng câu hỏi |
| GET | `/lecturer/exams/my-exams` | Lấy danh sách đề thi của giảng viên |
| GET | `/lecturer/exams/question-bank/{subjectId}/summary` | Thống kê ngân hàng câu hỏi có thể dùng để tạo đề |
| GET | `/lecturer/questions/export` | Xuất tài liệu ôn tập theo môn |

Tab **Đề thi** dùng cả sáu API. Chọn môn để xem ngân hàng hoặc xuất tài liệu ôn tập. Chọn một đề đã tạo để xem ma trận và xuất đúng bản chụp của đề đó. Cả hai luồng hỗ trợ PDF và XLSX. [Hợp đồng đề thi và xuất tài liệu](../../docs/API_CONTRACT.md#module-20--đề-thi-và-xuất-tài-liệu)
 (đã xong module 20)
## 21. Gamification & Minigames

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/admin/leaderboards/rebuild` | Tái tạo Bảng xếp hạng trong Redis (Admin) |
| POST | `/admin/semesters/finalize-semester` | Chốt sổ tổng kết học kỳ (Admin) |
| GET | `/games/check-in` | Lấy trạng thái điểm danh hôm nay của người dùng |
| POST | `/games/check-in` | Điểm danh chuyên cần hàng ngày |
| GET | `/games/leaderboard` | Xem Bảng xếp hạng vinh danh sinh viên |
| GET | `/games/my-predictions` | Lấy lịch sử các lượt dự đoán của tôi |
| GET | `/games/prediction/active-session` | Lấy phiên Game 6 đang mở (Thứ 7 hàng tuần) |
| POST | `/games/prediction/approved-questions` | Đặt dự đoán Game 2: Số câu hỏi LLM và Con người được duyệt |
| POST | `/games/prediction/bank-size` | Đặt dự đoán Game 4: Tổng quy mô ngân hàng câu hỏi cuối kỳ |
| GET | `/games/prediction/game-1/classes` | Lấy danh sách lớp học phần để dự đoán Game 1 |
| POST | `/games/prediction/participants` | Đặt dự đoán Game 1: Số sinh viên nộp bài ngày mai |
| POST | `/games/prediction/submit` | Nộp dự đoán Game 6: Phán đoán câu hỏi do AI tạo |
| POST | `/questions/{questionId}/ratings/{ratingUserId}/review-error` | Giảng viên thẩm định báo lỗi câu hỏi (Game 5) |

## 22. Huy hiệu & Danh hiệu (Badges)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/admin/badges` | Lấy toàn bộ danh sách huy hiệu (Quản trị viên) |
| POST | `/admin/badges` | Tạo mới huy hiệu danh hiệu |
| DELETE | `/admin/badges/{badgeId}` | Vô hiệu hóa (Soft Delete) huy hiệu |
| PUT | `/admin/badges/{badgeId}` | Cập nhật thông tin huy hiệu |
| GET | `/admin/badges/{badgeId}/accounts` | Tìm tài khoản để trao hoặc thu hồi huy hiệu |
| POST | `/admin/badges/{badgeId}/grant` | Cấp phát huy hiệu thủ công cho người dùng |
| POST | `/admin/badges/{badgeId}/revoke` | Thu hồi huy hiệu của các tài khoản đã chọn |
| GET | `/badges` | Lấy danh mục huy hiệu |
| GET | `/badges/{badgeId}` | Xem chi tiết một huy hiệu |
| GET | `/badges/me` | Lấy danh sách huy hiệu của chính người dùng hiện tại |
| GET | `/badges/users/{userId}` | Lấy danh sách huy hiệu của người dùng khác |

## 23. Cửa hàng & Vật phẩm Trang trí (Cosmetics)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/cosmetics/{id}/buy` | Mua vật phẩm từ cửa hàng bằng SQB Coins |
| PUT | `/cosmetics/equip` | Trang bị vật phẩm trang trí |
| GET | `/cosmetics/my-inventory` | Xem túi đồ và bộ sưu tập vật phẩm của tôi |
| GET | `/cosmetics/shop` | Xem danh sách vật phẩm trong cửa hàng (Shop) |
| PUT | `/cosmetics/unequip` | Tháo gỡ vật phẩm trang trí đang dùng |

## 24. Tích hợp Trí tuệ Nhân tạo (AI Integration)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/questions/{questionId}/ai-apply` | Phê duyệt hoặc loại bỏ kết quả chỉnh sửa của AI |
| POST | `/questions/{questionId}/ai-refine` | AI tinh chỉnh câu hỏi trắc nghiệm |
| POST | `/questions/{questionId}/ai-refine/stream` | Nhận bản tinh chỉnh AI qua SSE |

## 25. Tìm kiếm Toàn văn (Search)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/search` | Tìm kiếm toàn cục đa thực thể |
| GET | `/search/saved` | Lấy lịch sử tìm kiếm cá nhân & Top từ khóa thịnh hành |
| POST | `/search/saved` | Ghi nhận một lượt tìm kiếm đã xác nhận |
| DELETE | `/search/saved/{id}` | Xóa một từ khóa khỏi lịch sử tìm kiếm cá nhân |

## 26. Báo cáo & Khiếu nại (Reports)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/report` | Gửi báo cáo vi phạm nội dung hoặc người dùng |
| POST | `/report/evidence` | Tải một ảnh bằng chứng vào kho riêng tư |

## 27. Tải lên Media (Cloudflare R2)

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/medias/presign` | Lấy URL ký trước (Presigned URLs) |
| POST | `/medias/upload` | Tải lên media trực tiếp qua Backend |
| POST | `/medias/verify` | Xác minh các tệp tin đã upload lên R2 |

## 28. Quản lý Thiết bị (Devices)

| Method | Path | Swagger summary |
| --- | --- | --- |
| GET | `/devices` | Lấy danh sách thiết bị đang đăng nhập |
| DELETE | `/devices/{deviceId}` | Xóa thông tin thiết bị khỏi tài khoản |
| POST | `/devices/{deviceId}/logout` | Đăng xuất thiết bị chỉ định |
| POST | `/devices/fid` | Đồng bộ Firebase Installation ID (FID) |
| POST | `/devices/fid/unregister` | Hủy đăng ký Firebase Installation ID (FID) |

## Báo cáo vi phạm · Quản trị

| Method | Path | Swagger summary |
| --- | --- | --- |
| POST | `/admin/moderation-actions/{id}/reverse` | Hoàn tác biện pháp ẩn nội dung hoặc đình chỉ |
| GET | `/admin/reports` | Lọc hàng đợi báo cáo vi phạm |
| GET | `/admin/reports/{id}` | Xem chi tiết báo cáo và các quyết định hợp lệ |
| GET | `/admin/reports/{id}/evidence` | Cấp URL ngắn hạn xem bằng chứng riêng tư |
| GET | `/admin/reports/{id}/related` | Xem các báo cáo khác cùng đối tượng |
| POST | `/admin/reports/{id}/resolve` | Đóng báo cáo và áp dụng quyết định kiểm duyệt |

## Tải video bài giảng

| Method | Path | Swagger summary |
| --- | --- | --- |
| DELETE | `/lecturer/medias/lecture-uploads/{id}` | Hủy phiên tải video |
| GET | `/lecturer/medias/lecture-uploads/{id}` | Xem tiến độ tải video để tiếp tục |
| PUT | `/lecturer/medias/lecture-uploads/{id}` | Khởi tạo hoặc khôi phục phiên tải video |
| POST | `/lecturer/medias/lecture-uploads/{id}/complete` | Ghép và xác minh video đã tải đủ |
| POST | `/lecturer/medias/lecture-uploads/{id}/parts/{number}` | Xin URL PUT cho một phần video |
