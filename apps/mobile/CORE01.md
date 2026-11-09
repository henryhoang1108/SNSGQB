# Core Function 01 — Subjects & Enrolled Course Classes

## Implementation

- Tab Khám phá / Question Bank thay placeholder bằng danh mục môn học và tab Lớp của tôi.
- Chọn môn → thông tin từ danh mục → danh sách lớp tham gia được lọc theo subject_id.
- Chọn lớp → hiển thị thông tin lớp đã chọn. Nút Đề xuất câu hỏi bị vô hiệu hóa,
  giải thích bước tiếp theo chưa triển khai; không có POST hay giả lập gửi thành công.
- Tìm kiếm local theo tên/mã môn, mã lớp, học kỳ; không phân biệt hoa thường,
  dấu tiếng Việt hoặc đ/d. Không gửi query tìm kiếm không có trong spec.
- FlatList, pull-to-refresh, loading/empty/error/retry; giữ Light/Dark/System và Safe Area.
- Chỉ hiển thị các trường có dữ liệu, không tự tạo tên giảng viên hoặc suy ra quyền đề xuất.
- Lớp lịch sử vẫn có thể được xem/chọn; can_propose giữ đúng giá trị backend.
- Stack con riêng cho các trang chi tiết để Back trở về đúng luồng danh mục/lớp.

## Hợp đồng đã đọc từ Swagger live

Nguồn: https://snsqb.duckdns.org/api/v1/docs/openapi.json

Base URL: https://snsqb.duckdns.org/api/v1

| Request | Response data sau khi HTTP client unwrap envelope |
|---|---|
| GET /subjects | SubjectResponse[] |
| GET /sessions/my-enrolled-course-classes | CourseClassOptionResponse[] |

Cả hai endpoint không khai báo query parameters hoặc pagination. GET /subjects
trả danh mục A–Z; client giữ thứ tự server. Không gọi endpoint chi tiết lớp hoặc admin.

SubjectResponse: subject_id, code, name.

CourseClassOptionResponse: course_class_id, class_code, subject_id, subject_code,
subject_name, semester_id, semester_name, active_semester, can_propose.

Các property không được đánh dấu required trong spec; runtime schema cho phép
thiếu property nhưng không biến sai kiểu/null list thành danh sách rỗng thành công.
ID phải là số nguyên dương an toàn cho JS; dòng thiếu ID vẫn hiển thị nhưng không
cho chọn. DTO không có thông tin giảng viên. Không suy ra can_propose từ active_semester.

Schema được khai báo local với Zod theo Swagger đã xác minh vì bản types nguồn
trong repo chưa có DTO/endpoint enrolled-course-classes mới. Không sửa spec nguồn
hay generated types. Response có kiểu sai được báo lỗi dễ hiểu.

## Phiên, cache và trạng thái chọn lớp

- Dùng HTTP client cũ: Bearer, refresh 401, timeout, lỗi envelope/network.
- TanStack Query keys: question-bank + demo/live + session version + user ID + loại danh sách.
- Subjects staleTime 5 phút; classes 1 phút. Không persist dữ liệu cá nhân xuống storage.
- Network mode always để báo mất mạng ngay qua assertOnline; refetch khi kết nối lại.
  Không retry lặp cho offline, 401/403, invalid response hay session changed.
- Lựa chọn lưu trong Zustand memory, kèm owner scope và courseClassId trên route.
  Không lưu token/dữ liệu lớp vào URL; URL chỉ giữ ID để khôi phục thông tin từ
  danh sách hiện tại. Chi tiết luôn đối chiếu với danh sách lớp tham gia của người dùng.
- Logout/đổi tài khoản xóa lựa chọn đồng bộ; query cache riêng tư được auth hiện có xóa.
- Kết quả trả về sau đổi phiên bị loại bỏ trước khi query ghi dữ liệu. Cùng user
  đăng nhập lại vẫn có key phiên mới. Refresh danh sách xóa lớp chọn đã biến mất,
  hoặc cập nhật snapshot nếu trạng thái lớp đổi.
- Lựa chọn không được lưu vĩnh viễn qua đóng app. Chức năng đề xuất tương lai
  có thể đọc useCourseClassSelection, nhưng phải kiểm tra lại quyền/điều kiện server.

## Demo

EXPO_PUBLIC_DEMO_MODE=true dùng danh mục/lớp mẫu có mã DEMO-, ghi nhãn rõ trên UI.
Service không gọi api.get hoặc fetch. Lỗi hoặc danh sách rỗng trong live mode không
bao giờ được thay bằng mẫu. Demo hoạt động cả khi offline.

## File mới (tính từ apps/mobile)

```text
src/features/questionbank/model.ts
src/features/questionbank/demo.ts
src/features/questionbank/service.ts
src/features/questionbank/queries.ts
src/features/questionbank/selection.store.ts
src/features/questionbank/components.tsx
src/features/questionbank/CatalogScreen.tsx
src/features/questionbank/SubjectScreen.tsx
src/features/questionbank/ClassListScreen.tsx
src/features/questionbank/SelectedClassScreen.tsx
app/question/subject.tsx
app/question/classes.tsx
app/question/selected.tsx
__tests__/questionbank-model.test.ts
__tests__/questionbank-service.test.ts
__tests__/questionbank-selection.test.ts
CORE01.md
```

File sửa: app/(tabs)/questions.tsx, app/question/index.tsx, app/question/_layout.tsx,
app/_layout.tsx (chỉ ẩn header cha cho stack Question Bank), README.md (liên kết hướng dẫn).
Không sửa Login/Profile/Settings, backend, web-admin, dependency, spec hoặc generated types
trong chức năng này. Giữ nguyên các thay đổi đang có từ nhiệm vụ trước. Không commit/push.

## Kiểm chứng

- Typecheck: PASS cả 4 workspaces.
- Tests: PASS 54 mobile tests trong 9 suites + 3 Node spec/codegen tests.
- Trong đó 25 test mới kiểm tra DTO/array mapping, empty, wrong payload, search,
  lọc subject, route ID, network/timeout/401/403, selection, logout/account switch,
  late response/session scope và Demo Mode không gọi API.
- check:spec và check:generated: PASS, giữ 5 warning enum upstream đã biết.
- Android/iOS JS/Hermes export: PASS; không phải kiểm thử native hoặc E2E.
- Không thêm dependency; không có cấu hình lint riêng để chạy.

## Chạy thử

Tại apps/mobile (dừng Metro cũ trước):

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='true'
npm.cmd run start -- --clear
```

Trong Expo Go: Khám phá → Môn học → chọn môn → Xem lớp học phần của tôi → chọn lớp.
Hoặc vào tab Lớp của tôi để xem cả lớp hiện tại/lịch sử. Thử DEMO-NW01 để thấy
trạng thái chưa có lớp tương ứng, tìm không dấu, refresh, chọn lớp khác rồi quay lại.

Để chạy live, dùng EXPO_PUBLIC_DEMO_MODE=false, Base URL nêu trên và tài khoản
được cấp. Backend quyết định quyền của endpoint; 403 có thông báo rõ, không gọi
API lecturer/admin khác để vượt quyền.

## Giới hạn và kiểm thử thủ công

Chưa có tài khoản hoặc điện thoại kết nối để xác nhận API thật/điều hướng bằng
thao tác trên thiết bị. Đọc Swagger chỉ xác minh hợp đồng; test API dùng mocks.
Cần thử trên Android/iOS:

1. Loading, empty, lỗi 401/403, timeout, mất mạng và kết nối lại trong live mode.
2. Pull-to-refresh, tìm kiếm, bàn phím, tên môn/lớp dài và cỡ chữ lớn.
3. Đường đi chọn môn/lớp, nút Back, chọn lớp lịch sử, flags thiếu/can_propose=false.
4. Logout/đăng nhập tài khoản khác: không còn snapshot/lớp của tài khoản cũ.
5. Dark/Light/System; demo vẫn hoạt động khi offline và không tạo request backend.

Không tạo/sửa/xóa môn học, không tạo phiên/nhập câu hỏi, không làm Exams, Feed,
Chat, Gamification hoặc AI. Chức năng tiếp theo chưa được triển khai.
