# Core 04 — Practice & Question Rating

## Hợp đồng đã xác minh

Đọc Swagger công khai ngày 10/11/2026 tại
https://snsqb.duckdns.org/api/v1/docs/openapi.json (132 paths).
Chưa có tài khoản để xác minh quyền hoặc thao tác backend thật.

| Endpoint | DTO thực tế |
|---|---|
| GET /sessions/{sessionId}/questions | SessionQuestionsResponse, questions[] PracticeQuestionDto |
| POST /questions/{questionId}/answer | AnswerQuestionRequest → AnswerQuestionResponse |
| GET /questions/{questionId}/statistics | QuestionStatisticsResponse, RatingSummaryDto |
| POST /questions/{questionId}/rate | RateQuestionRequest → RateQuestionResponse |
| GET /questions/{questionId}/ratings | QuestionRatingsResponse, items[] RatingItemDto, CursorPaginationDto |
| PUT /questions/{questionId}/report | ReportQuestionRequest → GlobalResponseVoid |

HTTP client hiện có xử lý envelope code 0000 và auth; schema Zod local validate
data sau unwrap, không sửa spec hay generated types. Response optional/null
được xử lý an toàn; enum lạ hoặc sai kiểu báo phản hồi không hợp lệ.

## Quy tắc trả lời và kết quả

- AnswerQuestionRequest gồm selected_options (ít nhất 1 khóa), tùy chọn
  question_updated_at. Gửi nguyên timestamp updated_at của câu đã tải nếu có.
- Không có field loại single/multiple choice trong DTO. UI dùng checkbox cho
  phép một hoặc nhiều lựa chọn; không đếm is_correct để suy ra số đáp án đúng.
- Chỉ cho nộp khi my_interaction.answered đúng false. True khóa nộp lại;
  missing/null yêu cầu tải lại vì chưa xác định trạng thái.
- Kết quả lấy từ AnswerQuestionResponse.is_correct/correct_answer/explanation.
  Không so sánh đáp án để tự chấm, không tạo điểm thưởng/thành tích.
- HiddenFieldsDto chỉ hiển thị khi my_interaction.answered=true. Không render
  is_correct của options trước trả lời, kể cả payload có trường này. Khi đã
  trả lời, có thể hiển thị selected_options, was_correct và cảnh báo
  question_updated_since_answer từ backend.
- 409 là đã trả lời, khóa nộp lại và làm mới dữ liệu. 412 là câu đã đổi: xóa
  lựa chọn, tải lại, mở khóa khi thấy updated_at mới; không tự gửi lại.
- Timeout/network/phản hồi không hợp lệ sau request báo kết quả chưa xác định;
  giữ lựa chọn và khóa nộp lại trong phiên. Chỉ khi backend xác nhận answered=true
  mới chuyển sang trạng thái đã trả lời. Nếu server vẫn false thì không tự mở
  khóa trường hợp chưa xác định; cần xác minh với người quản lý trước khi thử lại.
- Khóa đồng bộ request theo owner+questionId+action; mutation retry=false,
  request skipRefresh=true để POST/PUT không bị phát lại sau 401.
- Kết quả được ghi ở callback mutation chung, vẫn giữ khi chuyển câu trước khi
  request hoàn tất. Store chỉ trong RAM, xóa đồng bộ khi logout/đổi tài khoản.

## Đánh giá, báo lỗi và thống kê

RateQuestionRequest.rating là integer 0–4 (theo description tương ứng 1–5 sao),
comment tùy chọn tối đa 500 ký tự. UI hiển thị điểm API 0–4 rõ ràng, prefill
my_rating/rating_comment nếu có. API lưu hoặc cập nhật; rated=true không bị
chặn mà đổi nhãn thành cập nhật. Response có new_avg_rating/new_rating_count
nếu backend trả về. Không giả lập kết quả.

ReportQuestionRequest chỉ có description bắt buộc, tối đa 500 ký tự. Schema
ghi minLength=0 nhưng description lỗi400 nói mô tả không được bỏ trống; form
chặn chuỗi trắng theo mô tả nghiệp vụ. PUT cập nhật theo cặp user/question.
reported=true được hiển thị; API không trả mô tả cũ nên yêu cầu nhập đầy đủ
nội dung thay thế. Không tạo quy trình kiểm duyệt riêng.

Rate/report có thể bị403 khi câu thuộc phiên chưa xét duyệt hoặc không đủ quyền;
backend quyết định cuối cùng, không suy quyền từ answered hay trạng thái phiên.
Không tuyên bố GET xem được đồng nghĩa được phép rate/report.

Statistics chỉ hiện field có thật: total_answer, correct_rate (raw thang0–1),
option_distribution; rating_summary.avg_rating/total_ratings/distribution.
Giữ cả giá trị0; không tính tỷ lệ/điểm trung bình từ dữ liệu khác.
Ratings dùng items và cursor after/limit10; tải thêm, retry, chặn cursor lặp.
Sau answer/rate/report success invalidate đúng session/statistics/ratings.
403/404/409/412 cũng làm mới dữ liệu liên quan; không tự retry mutation.

## Điểm vào và giới hạn khám phá phiên

Không có endpoint danh mục toàn bộ phiên được phép luyện tập trong Swagger.
Có GET /users/{userId}/sessions (SubmissionsResponse): khi xem người khác chỉ
trả phiên RESOLVED theo description; vẫn cần biết userId, chưa phải discovery
toàn cục. Core04 không xây thêm màn hồ sơ người khác hoặc Feed để khám phá.

Hai lối vào Live:

1. Khám phá → Luyện tập theo ID phiên → nhập ID do giảng viên/người quản lý cung cấp.
2. Đề xuất của tôi → detail RESOLVED → Mở câu hỏi luyện tập. Có cảnh báo trạng thái
   RESOLVED không bảo đảm tất cả câu đủ quyền; không gắn link lên mọi phiên.

Cả hai đều GET /sessions/{sessionId}/questions trước khi hiện câu hỏi. 403/404
hiển thị lỗi và retry; không thay bằng dữ liệu giả. Swagger cho tác giả xem
phiên chưa phê duyệt, nhưng quyền answer/rate/report cần backend kiểm tra riêng.
Không gọi endpoint lecturer/admin. Demo mở duy nhất phiên minh họa8401; nhãn rõ,
không gọi API, không chấm hoặc giả lập server ghi nhận đáp án/đánh giá/báo lỗi.
Demo không dựng thống kê tương tác hoặc đánh giá của người học giả.

## File

Thêm src/features/practice/:

- model.ts, service.ts, queries.ts, practice.store.ts, demo.ts.
- PracticeEntryScreen.tsx, PracticeSessionScreen.tsx, PracticeQuestionCard.tsx.
- QuestionActions.tsx, QuestionInsights.tsx, components.tsx.

Thêm app/question/practice.tsx, practice-session.tsx;
__tests__/practice.test.ts, practice-ui.test.tsx và CORE04.md.
Sửa app/question/_layout.tsx, questionbank/CatalogScreen.tsx,
questionbank/SubmissionDetailScreen.tsx và README.md để thêm điều hướng.
Không thêm dependency; không sửa Core01–03 ngoài các liên kết cần thiết,
không sửa backend/web-admin/spec/generated types; không commit/push.

## Kiểm thử

- Typecheck PASS cả4 workspaces.
- 160 mobile tests /14 suites +3 Node spec/codegen tests PASS
  (Core03:121 mobile /12 suites +3 Node).
- check:spec PASS:0 lỗi,5 warning enum upstream giữ nguyên.
- check:generated PASS.
- Android/iOS Hermes bundle PASS, output ignored tmp/mobile-core04-export.

Tests mock mapping/nullable/empty, multi-select, payload/timestamp, kết quả
không tự chấm, rating/report validation và request; double submit;401/403/404/
409/412/network/timeout; invalidation; logout/account/authVersion và response
muộn; demo không API. Tests cây React element kiểm tra checkbox, nút nộp,
ẩn hidden fields trước answered, result false/unknown, disabled states và metric0.
Chưa phải kiểm thử native renderer, thiết bị hoặc backend end-to-end.

## Chạy thử thủ công

PowerShell tại apps/mobile:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='true'
npm.cmd run start -- --clear
```

Expo Go cùng LAN → Khám phá → Luyện tập theo ID phiên → Mở câu hỏi minh họa.
Thử checkbox nhiều lựa chọn, bỏ chọn, danh sách câu, trước/tiếp, rating0–4,
nhập nhận xét/mô tả, Light/Dark/System và chữ lớn. Nút cần server bị khóa;
không coi thao tác demo là đã ghi nhận trên backend.

Live: dừng Metro, dùng tài khoản được cấp và ID phiên hợp lệ:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Checklist:

1. ID sai/không tồn tại/không đủ quyền, empty list, offline và retry.
2. Trước trả lời không lộ correct_answer/explanation/is_correct; nhiều lựa chọn,
   bấm nộp nhanh, chuyển câu trong lúc gửi, quay lại, restart để đọc trạng thái thật.
3. Kết quả true/false/thiếu trường, ảnh câu/phương án; không có điểm tự tính.
4. Câu đã trả lời409, nội dung đổi412; không tự nộp lại.
5. Rating0/4, nhận xét501 ký tự, cập nhật đánh giá; thống kê và ratings nhiều trang.
6. Report trắng/quá500, báo lần đầu/cập nhật,403; không giả lập mô tả cũ.
7. Timeout/network sau gửi: giữ lựa chọn và báo chưa xác định, không tự retry.
8. Logout/đổi tài khoản khi request đang chạy; không thấy lựa chọn/kết quả cũ.
9. Màn hình nhỏ, font lớn, bàn phím trên cả Android/iOS.

Chưa kiểm chứng quyền/ẩn đáp án/thang điểm/số lần trả lời trên backend thật;
các quy tắc hiện dựa Swagger và mock tests. Chưa thử ảnh lỗi/thiết bị thực tế.
Markdown/LaTeX hiện dạng văn bản, chưa có renderer công thức. Không hỗ trợ luyện
tập offline; lựa chọn và kết quả trong RAM mất khi reload/đóng app. Backend là
nguồn phục hồi trạng thái sau restart; không lưu dữ liệu luyện tập vào file/.env.
