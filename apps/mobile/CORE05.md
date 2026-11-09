# Core 05 — Exam Generation & Management

## Hợp đồng và quyền

Đã đọc Swagger công khai ngày 10/11/2026:
https://snsqb.duckdns.org/api/v1/docs/openapi.json (132 paths).
Chưa gọi API nghiệp vụ bằng tài khoản thật, chưa tải file export thực từ backend.

| Endpoint | Request / response |
|---|---|
| POST /exams/generate | GenerateExamRequest → ExamDetailResponse |
| GET /exams/my-exams | ExamListResponse: items[] ExamItem, CursorPaginationDto |
| GET /exams/{examId} | ExamDetailResponse: questions[] ExamQuestionDto, options[] OptionDto, Statistic |
| GET /exams/{examId}/export | GlobalResponseExportResponse → ExportResponse (URL tải, không phải binary) |

Generate và my-exams được Swagger mô tả dành cho giảng viên. Live Mode chặn
STUDENT ở cả UI và service trước khi gọi các API này. Không đổi role trong auth
để demo; Demo cho xem form/danh sách minh họa, không thực hiện thao tác server.
Detail/export không có mô tả role cụ thể trong Swagger ngoài bearerAuth; backend
quyết định quyền theo ID. Không mặc định sinh viên được xem/xuất mọi đề thi.

Hỗ trợ chọn môn qua GET /subjects sẵn có và lớp qua
GET /lecturer/course-classes/my-classes (CourseClassResponse[]), mặc định lớp
được phân công trong học kỳ hiện tại. Chỉ GET danh mục lớp của chính giảng viên,
không gọi tạo/sửa lớp, API review hoặc admin. Không dùng danh sách lớp sinh viên
đang tham gia để suy ra quyền tạo đề của giảng viên.

## Form và quy tắc tạo

GenerateExamRequest:

- Bắt buộc subject_id và class_ids (ít nhất một ID).
- title tùy chọn; bỏ trống để backend tự sinh theo mô tả.
- question_count tùy chọn integer int32; UI chặn số không nguyên/không dương và
  vượt khả năng int32, không tự thêm giới hạn nghiệp vụ như 50/100 câu. Không
  tự gán số câu mặc định khi DTO không nêu default.
- difficulty_distribution: easy, medium, hard, unclassified; UI khi bật gửi đủ
  bốn tỷ lệ trong [0,1], tổng bằng1 theo description. Khi tắt bỏ toàn bộ object.
- topic_weights: map tên chủ đề → number double. Tùy chọn nhập các cặp tên/trọng
  số; chặn tên trống/trùng và số không hữu hạn. Spec không quy định tổng hoặc
  khoảng trọng số, không tự ép tổng1 hay thêm enum chủ đề không có trong DTO.
- shuffle_options và include_answer_key là boolean tùy chọn, form cho bật/tắt.

Chỉ chọn lớp cùng môn từ danh mục lớp phụ trách. Trước POST tải lại lớp để kiểm
tra ID/môn còn hợp lệ. Backend quyết định quyền cuối cùng và ngân hàng câu hỏi
có đủ hay không. Thuật toán chọn/ngẫu nhiên/độ khó do backend thực hiện; client
không tự bốc câu, không dựng câu thay thế khi400 hoặc không đủ dữ liệu.

TanStack Query mutation retry=false, khóa đồng bộ theo owner, POST skipRefresh
để không phát lại sau401. Lỗi giữ form; timeout/network không báo thất bại chắc
chắn và không tự tạo lại. Sau success, invalidate danh sách và prime detail bằng
ID thật. Có exam_id mới điều hướng detail; thiếu ID thì báo server xác nhận,
cho mở danh sách và khóa nút tạo lại. Form được remount theo scope tài khoản.

## Danh sách và chi tiết

My-exams dùng after, limit10 (spec mặc định10, tối đa20); subject_id là filter
được hỗ trợ nhưng UI hiện chưa thêm bộ lọc. Chặn cursor lặp. Có loading/empty/
error/retry/pull-to-refresh/tải thêm. Không có status trong ExamItem nên không
tự dựng trạng thái đề thi. Không dùng download_url cũ trong danh sách để tải;
mỗi lần xuất yêu cầu URL mới.

Detail hiện title/subject_name/question_count/created_at/statistic nếu có, câu
theo thứ tự response và nhãn order nếu có, ảnh/phương án, difficulty/topic.
Chỉ hiện đáp án khi OptionDto.is_correct===true được backend trả về; không
suy đáp án từ nội dung. ExamQuestionDto không có explanation nên không dựng lời
giải. Tái sử dụng PracticeImage từ Core04. Không có đếm giờ/nộp bài thi hoặc
điểm thi. Markdown/LaTeX hiện dạng văn bản.

## Export và chia sẻ file

GET export có query format (description hỗ trợ pdf, excel/xlsx),
include_answer_key (default false), paper_size (default A4).
UI cung cấp PDF/XLSX, kèm/không kèm đáp án; giữ A4 vì spec không liệt kê khổ khác.

Swagger khai báo content */* với GlobalResponseExportResponse, không định nghĩa
Content-Type/Content-Disposition binary ở endpoint REST. ExportResponse có
download_url (presigned URL), file_size_mb, questions_count, expires_at.
Vì chưa có tài khoản, chưa xác minh header HTTP thật hoặc một file thật.

Luồng đã triển khai:

1. GET export qua HTTP client với access token, unwrap envelope và validate URL
   HTTPS không chứa username/password; từ chối expires_at đã hết hạn nếu có.
2. Tải binary từ URL storage bằng Expo FileSystem, không gửi Bearer hay cookie
   cấu hình của HTTP client. Không log/persist/render signed URL.
3. Theo dõi byte progress nếu server có kích thước; nếu thiếu chỉ hiện đang tải.
   Có timeout120 giây, kiểm tra HTTP status, file tồn tại và size>0.
4. Xác định định dạng bằng Content-Type/mimeType thực tế hoặc tên file từ
   Content-Disposition (kể cả filename*=UTF-8) / đường dẫn URL khi MIME là generic.
   Hỗ trợ MIME PDF, XLSX và XLS thực trả về. Không đổi định dạng theo lựa chọn UI
   nếu header thực tế khác. Từ chối HTML/JSON/MIME lạ hoặc không đủ thông tin.
   Không đọc/chứng minh chữ ký định dạng bên trong binary ở phiên triển khai.
5. Chuẩn hóa tên file, bỏ path traversal/ký tự điều khiển, giới hạn tên để phù hợp
   filesystem. Mở share sheet với MIME đã nhận diện để người dùng chọn lưu/chia sẻ.
6. Không khẳng định người dùng đã lưu: shareAsync không trả kết quả lưu thành công
   hay hủy riêng biệt. Thông báo chỉ nói đã tải và mở bảng chia sẻ.
7. Xóa file cache sau khi kết thúc; hủy download/cleanup khi auth scope đổi và
   kiểm tra scope trước share. Cache cleanup best-effort; ứng dụng bị kill đột
   ngột có thể để file tạm cho hệ điều hành dọn. Không persist link/kết quả export.

Dependency thêm trực tiếp đúng bundledNativeModules SDK58:

- expo-file-system ~58.0.13: tải file, đọc header/progress, hủy và dọn file tạm.
  Dùng namespace expo-file-system/legacy vì cần DownloadResumable với header và
  callback progress; không gọi các hàm legacy đã deprecated ở root namespace.
- expo-sharing ~58.0.22: share sheet native Android/iOS, tương thích Expo Go.

FileSystem đã có transitively, nay khai báo dependency trực tiếp để không phụ
thuộc hoisting. Expo install đã cập nhật mobile package.json và root lockfile.
CLI đề nghị plugin sharing cho dynamic config; luồng chỉ share file ra ngoài,
không bật incoming share extension và không đổi app.config.ts/app.json vì tính
năng đó ngoài phạm vi. Expo Doctor20/20 và bundle hai nền tảng đạt.

Tham khảo chính thức đã đọc:
https://docs.expo.dev/versions/latest/sdk/filesystem/
https://docs.expo.dev/versions/latest/sdk/sharing/

## Phiên, demo và file thay đổi

Query keys exams + scope demo/live:authVersion:userId; list/detail/classes riêng.
GET/mutation kiểm tra owner trước/sau response. Callback tạo cũ không prime cache
hoặc điều hướng tài khoản mới. Không đổi logic auth Core01–04.

Demo mặc định có đề8501 và lớp9501, nội dung ghi rõ minh họa; không gọi backend,
không giả lập tạo đề, xuất file hoặc share thành công. Sinh viên live nhận thông
báo phân quyền; demo vẫn xem được luồng qua Khám phá.

Thêm src/features/exams/: model.ts, service.ts, queries.ts, export.ts, demo.ts,
components.tsx, ExamsScreen.tsx, GenerateExamScreen.tsx, ExamDetailScreen.tsx.
Thêm app/question/exams.tsx, exam-generate.tsx, exam-detail.tsx;
__tests__/exams.test.ts, exams-ui.test.tsx và CORE05.md.
Sửa app/question/_layout.tsx, app/(tabs)/exams.tsx, questionbank/CatalogScreen.tsx,
README.md, mobile package.json và root package-lock.json.
Không sửa backend/web-admin/spec/generated types; không commit/push.

## Kiểm tra

- Typecheck cả4 workspaces: PASS.
- 196 mobile tests /16 suites +3 Node spec/codegen tests: PASS
  (Core04:160 mobile /14 suites +3 Node).
- check:spec PASS,0 lỗi,5 warning enum upstream giữ nguyên.
- check:generated PASS.
- Expo Doctor20/20.
- Android/iOS Hermes export PASS, output ignored tmp/mobile-core05-export.

Tests mock: request/response/validation, role/môn/lớp, generate success/failure/
duplicate, list cursor/empty/retry, detail thiếu metadata/đáp án, cache invalidation,
response cũ/logout/account switch, export query/expiry/HTTPS, MIME/disposition,
download không Bearer, progress, file rỗng/lỗi/timeout, share unavailable,
duplicate share, cleanup/cancel khi đổi tài khoản và demo không API.
UI tests kiểm tra cây React element, chưa phải native renderer hoặc E2E.

## Chạy thử

Tại apps/mobile, PowerShell:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='true'
npm.cmd run start -- --clear
```

Expo Go cùng LAN → Khám phá → Đề thi của tôi / Tạo đề → xem đề minh họa hoặc
form tạo. Demo không gửi server, nút tạo/export bị khóa. Tab Đề thi vẫn theo
vai trò giảng viên trong layout cũ; demo sinh viên dùng liên kết từ Khám phá.

Live cần tài khoản LECTURER được cấp, lớp đang phụ trách và ngân hàng câu APPROVED:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Máy mới cần npm ci tại gốc để cài đúng lockfile trước khi chạy. Không đưa tài
khoản/token vào .env hoặc git. Giữ Firebase tắt theo hướng dẫn Expo Go hiện có.

Checklist còn cần trên Android/iOS và backend thật:

1. Sinh viên không gọi được create/list; tài khoản giảng viên tải đúng môn/lớp.
2. Chọn nhiều lớp cùng môn, đổi môn bỏ lựa chọn cũ; count trống/sai/phân bổ tổng
   khác1, trọng số sai; backend ngân hàng trống/thiếu câu phải hiển thị lỗi thật.
3. Tạo hợp lệ, bấm nhanh, mất mạng/timeout; không tự tạo lại, danh sách cập nhật
   và điều hướng đúng ID. Kiểm tra server default khi bỏ optional fields.
4. Danh sách nhiều trang, refresh, empty/error; detail ảnh/null, dài, font lớn,
   Light/Dark/System, không lộ đáp án khi response không chứa is_correct.
5. PDF và XLSX, đáp án bật/tắt, header/file thực tế, URL hết hạn; share sheet,
   Save to Files/ứng dụng Android tương thích và hủy share; file cache được dọn.
6. Storage403/404, mạng đứt, file rỗng, MIME không hỗ trợ; không báo tải thành công.
7. Logout/đổi tài khoản khi tạo/tải, không hiện đề cũ hoặc share response phiên cũ.

Chưa có credentials/điện thoại để chứng minh tạo đề, thuật toán chọn câu, quyền
detail/export, định dạng/header thật, quyền chọn include_answer_key hoặc thao tác
lưu/chia sẻ thực tế. Không coi Swagger, unit tests hay bundle là kiểm thử backend.
