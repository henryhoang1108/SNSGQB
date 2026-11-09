# Core 03 — Quản lý phiên đề xuất

## Phạm vi và hợp đồng

Đã đọc Swagger công khai ngày 10/11/2026:
https://snsqb.duckdns.org/api/v1/docs/openapi.json (132 paths).
Không gọi API admin, không gửi/sửa/xóa dữ liệu backend thật khi triển khai.

| Endpoint | DTO và hành vi đã xác minh |
|---|---|
| GET /sessions/my-submissions | SubmissionsResponse: contents[] SubmissionSessionSummaryDto, pagination CursorPaginationDto |
| GET /sessions/my-submissions/{sessionId} | MySubmissionDetailResponse, questions[] MySubmissionQuestionDto |
| PUT /sessions/my-submissions/{sessionId} | UpdateSubmissionSessionRequest, questions[] QuestionUpdateDto; response GlobalResponseVoid |
| DELETE /sessions/my-submissions/{sessionId} | Không request body; response GlobalResponseVoid |

GET danh sách hỗ trợ after, limit (mặc định 10, tối đa 50), subject_id, status.
UI hiện dùng limit=10 và after từ pagination khi has_next=true; chưa thêm bộ lọc
môn/trạng thái. Dùng contents, không phải items. Chặn cursor lặp để tránh tải vô hạn.

Enum trạng thái phiên: PENDING / REVIEWING / RESOLVED. Chỉ PENDING được sửa/xóa,
theo description của PUT/DELETE. Không có can_edit/can_delete trong DTO.
GET chi tiết từ endpoint của chính mình và kiểm tra lại PENDING trước mutation;
backend xác nhận quyền sở hữu và trạng thái cuối cùng. Không suy quyền từ học kỳ.

Summary có question_counts (khác question_count của response tạo mới),
approved_question_count và thông tin môn/lớp/học kỳ/thời gian nếu server trả về.
Detail có người duyệt reviewed_by_lecturer, reviewed_at; câu hỏi có source,
confidence_score, image_urls, options, explanation, status, rejection_code,
rejection_reason. Chấp nhận null/missing trong response optional; không tự dựng
số câu được duyệt, phản hồi hoặc trạng thái khi thiếu dữ liệu.

## Mapping cập nhật

UpdateSubmissionSessionRequest cho phép title, content, source_url,
course_class_id, questions (nếu gửi: tối thiểu 3). QuestionUpdateDto cho phép
question_id, content, media_urls, options, explanation, source, confidence.
Các thuộc tính update không được Swagger đánh dấu required; form đầy đủ tái sử
dụng kiểm tra Core02 để tránh gửi câu trắc nghiệm thiếu nội dung/đáp án.

- Giữ question_id của từng câu qua sửa/xóa/sắp xếp; câu mới gửi question_id=null
  theo description QuestionUpdateDto (schema integer không đánh dấu nullable,
  đây là điểm chưa nhất quán trong Swagger cần xác minh bằng backend thật).
- image_urls → media_urls; source LLM/HOMO_SAPIENS ↔ cờ llm_generated của form;
  confidence_score → confidence. Không gửi llm_generated/confidence_score/image_urls
  trong PUT. Giữ media_url/media_id của phương án và ảnh câu hỏi hiện có.
- Không tự tạo nguồn AI, độ tự tin, ID hoặc đáp án đúng nếu detail thiếu các
  thông tin cần prefill an toàn; chặn mở bản chỉnh sửa và báo rõ.
- Detail không có source_url. Form sửa ẩn trường này và payload bỏ qua, tránh
  chủ động ghi đè URL nguồn chưa biết bằng chuỗi rỗng. Cần backend thật xác minh
  ngữ nghĩa giữ trường bị bỏ qua của PUT.
- Giữ lớp gốc, không cung cấp thao tác đổi lớp trong form sửa.
- Nội dung Markdown/LaTeX hiển thị dạng văn bản, chưa có renderer công thức.
- Chưa có picker/upload ảnh mới trong form; ảnh hiện có được bảo toàn trong payload.

## Cache, phiên và thao tác

Query keys bắt đầu bằng my-submissions + scope demo/live:authVersion:userId;
key list và detail riêng. Kiểm tra scope trước/sau GET và mutation; logout/đổi
tài khoản xóa edit store đồng bộ. Response cũ không được trả về cache/UI mới.

Bản chỉnh sửa Zustand riêng với nháp tạo mới Core02, chỉ lưu RAM. Có xác nhận
rời màn hình, bỏ thay đổi; không tự ghi đè bản sửa đang dirty khi query refetch.
Nếu có bản sửa dirty của phiên khác, cần hoàn tất/bỏ bản đó trước. Request lỗi
giữ nội dung sửa. Đóng/reload app làm mất bản sửa trong RAM.

Mutation TanStack Query retry=false, networkMode=always; khóa đồng bộ theo
owner+sessionId chống cả PUT/DELETE đồng thời. Trước mutation tải lại chi tiết
để kiểm tra PENDING. PUT/DELETE skipRefresh=true để tránh HTTP client phát lại
request sau 401. Không optimistic delete/success.

Tạo mới thành công làm invalid list. PUT success invalid list+detail, xóa đúng
bản sửa đã lưu và quay lại detail. DELETE success mới remove detail cache,
invalid list, bỏ bản sửa cùng phiên và điều hướng về danh sách. 403/404/409
invalid list+detail để phản ánh trạng thái/quyền mới; không xóa edit draft.
401/timeout/network/response lỗi có thông báo; kết quả không chắc chắn không
tự retry. Backend chưa cung cấp cơ chế idempotency trong hợp đồng này.

## File tạo/sửa

Thêm trong src/features/questionbank/:

- SubmissionsScreen.tsx, SubmissionDetailScreen.tsx, SubmissionEditScreen.tsx.
- submissions.model.ts, submissions.service.ts, submissions.queries.ts.
- submissions.cache.ts, submissions.edit.store.ts, submissions.demo.ts.
- submissions.components.tsx, ProposalEditor.tsx.

Thêm routes app/question/submissions.tsx, submission.tsx, submission-edit.tsx;
tests __tests__/submissions.test.ts, submissions-ui.test.tsx và CORE03.md.

Sửa app/question/_layout.tsx; CatalogScreen.tsx thêm liên kết; ProposalScreen.tsx
và proposal.components.tsx tách form dùng chung, thêm liên kết sau success;
proposal.service.ts invalid danh sách sau tạo; README.md.
Không thêm dependency, không sửa backend/web-admin/spec/generated types,
không commit/push, không triển khai chức năng ngoài Core03.

## Kiểm tra

- Typecheck: PASS cả 4 workspaces.
- Tests: 121 mobile tests / 12 suites + 3 Node spec/codegen tests PASS
  (Core02: 75 mobile / 10 suites + 3 Node).
- check:spec PASS: 0 lỗi, giữ 5 warning enum upstream.
- check:generated PASS.
- Android/iOS Hermes export PASS, output ignored tmp/mobile-core03-export.

Unit tests dùng mock cho mapping/payload/prefill giữ ID và ảnh; cursor/empty;
PENDING và trạng thái thay đổi; update/delete success/failure; double submit;
timeout/network; cache invalidation; auth version/logout/đổi tài khoản và response
muộn; demo không API. Test cây React element kiểm tra loading/empty/error/retry,
pagination/pull-to-refresh, nút theo trạng thái, xác nhận trước xóa và điều hướng
sau xác nhận server. Đây không phải kiểm thử native renderer hoặc E2E thiết bị.

## Chạy thử

Đứng tại apps/mobile, PowerShell:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='true'
npm.cmd run start -- --clear
```

Expo Go cùng LAN → Khám phá → Đề xuất của tôi → mở các phiên demo PENDING,
REVIEWING, RESOLVED. Kiểm tra câu hỏi, đáp án, nguồn, độ tự tin, phản hồi minh họa.
Demo không gọi API; sửa/xóa bị vô hiệu hóa và không giả lập thành công.

Live: dừng Metro rồi chạy:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Cần tài khoản được cấp và dữ liệu thử được phép sửa/xóa. Kiểm tra thủ công:

1. Danh sách rỗng/nhiều trang, pull-to-refresh, offline/retry và lỗi trang tiếp.
2. Chi tiết null/thiếu trường, ảnh lỗi, câu dài và font lớn, Light/Dark/System.
3. PENDING prefill, sửa nội dung/đáp án/nguồn/độ tự tin; thêm/xóa câu; kiểm tra ảnh
   cũ và ID không bị gán sai; nguồn URL gốc trên backend còn nguyên sau PUT.
4. Back khi dirty rồi mở lại; nháp tạo mới Core02 không đổi. PUT lỗi giữ bản sửa.
5. Đổi trạng thái bằng phiên giảng viên được phép ở môi trường thử, rồi thử lưu/xóa:
   phải nhận từ chối và tải lại, không báo thành công giả.
6. Xóa: hủy hộp thoại không gọi API; xác nhận phải đợi server mới rời detail.
7. Mất mạng/timeout khi mutation: không tự gửi lại; tải lại/tra cứu trước khi thử lại.
8. Logout/đổi tài khoản khi tải hoặc sửa; không thấy dữ liệu tài khoản cũ.
9. Tạo phiên Core02 thành công rồi mở danh sách, kiểm tra phiên mới xuất hiện.

Chưa có credentials/điện thoại nối để xác minh backend thật, quyền sở hữu,
ngữ nghĩa update danh sách câu hỏi/xóa câu, question_id=null, trường PUT bỏ qua,
upload/media lifecycle hoặc thao tác bàn phím/Back thực tế Android/iOS.
