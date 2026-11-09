# Core 02 — Tạo và gửi phiên đề xuất

## Hợp đồng đã đọc

Ngày 10/11/2026 đọc JSON công khai tại
https://snsqb.duckdns.org/api/v1/docs/openapi.json (132 paths).
Không gọi API admin hoặc thử gửi dữ liệu lên backend thật.

`POST /sessions/propose` nhận `ProposeSessionRequest`:

| Trường | Quy tắc OpenAPI |
|---|---|
| title | Bắt buộc, chuỗi minLength 1 |
| course_class_id | Bắt buộc, integer int64 |
| questions | Bắt buộc, 3–2147483647 phần tử QuestionProposeDto |
| content, source_url | Chuỗi tùy chọn; spec không khai báo maxLength/format URL |

`QuestionProposeDto`: content bắt buộc minLength 1; options bắt buộc ít nhất
1 QuestionOption; llm_generated boolean bắt buộc; confidence number bắt buộc
trong [0,4]. explanation và media_urls là tùy chọn.

`QuestionOption` có key, text, is_correct, media_url, media_id; Swagger không
đánh dấu trường nào required. Form văn bản yêu cầu ký hiệu không trùng, nội dung
và ít nhất một đáp án đúng để thực hiện yêu cầu nhập câu trắc nghiệm đầy đủ.
Đây là kiểm tra tính đầy đủ phía UI, không khẳng định là ràng buộc backend.
Không ép 4 phương án, một đáp án đúng hoặc giới hạn độ dài không có trong spec.
Mặc định 4 phương án chỉ là tiện ích nhập liệu; có thể thêm/xóa.
Không có field question_type trong DTO. Cờ nguồn AI chỉ là khai báo nguồn,
không tích hợp AI sinh câu hỏi. UI hiện nhập văn bản, chưa có picker/upload ảnh
cho các trường media tùy chọn.

Response `GlobalResponseProposeSessionResponse` được HTTP client unwrap thành
`ProposeSessionResponse`: session_id, session_code, subject_id, course_class_id,
semester_name, question_count, status, created_at (đều optional trong spec).
Status enum thực tế là PENDING/REVIEWING/RESOLVED; description lại nhắc
APPROVED/REJECTED. Validator theo enum, không theo description mâu thuẫn.
Nếu response không hợp lệ thì giữ nháp và báo kết quả chưa xác định.

Swagger mô tả 201, 400 (dữ liệu/học kỳ), 403 (quyền lớp), 404 (người dùng/ảnh
tạm hết hạn). Client cũng xử lý 401, 409, 5xx, timeout và lỗi mạng.
Repo có description.md nhắc Session, nguồn Human/LLM; không thấy slide PDF/PPT
hay tài liệu gốc IT4788 để tuyên bố đã đối chiếu trực tiếp.

## Luồng và an toàn phiên

Khám phá → Lớp của tôi → chọn lớp có can_propose=true → Đề xuất câu hỏi.
Nhập tiêu đề, tối thiểu 3 câu hỏi, phương án/đáp án đúng, độ tự tin và nguồn AI.
Kiểm tra bản nháp rồi mới bật gửi. Demo mặc định chỉ nhập/kiểm tra, không gửi.

Bản nháp Zustand chỉ trong RAM, theo owner phiên và lớp; giữ khi rời màn hình,
mất khi đóng/reload app, logout hoặc đổi tài khoản. Có cảnh báo rời form và xác
nhận xóa câu. Không chuyển nháp sang lớp khác; phải xóa nháp cũ hoặc chọn lại
lớp cũ. Không lưu nháp hay token vào file hoặc persistent storage.

Trước POST, tải lại danh sách lớp bằng endpoint Core 01 để kiểm tra can_propose
đúng true. Không suy quyền từ active_semester. Backend vẫn quyết định cuối cùng.
Khóa submit đồng bộ theo owner kể cả trước khi React render lại; mutation retry
false, POST skipRefresh=true để không phát lại request sau 401. Các GET vẫn dùng
refresh hiện có. Không đổi logic Authentication Giai đoạn 1.

Chỉ response hợp lệ sau success envelope code 0000 mới hiện thành công và xóa
đúng revision đã gửi. Response phiên cũ không trả về UI hoặc xóa nháp phiên mới.
Lỗi giữ nháp. Timeout/network/response hỏng báo kết quả chưa xác định, không tự
retry. API không cung cấp idempotency key trong DTO; chưa có luồng tra cứu phiên
ở phạm vi này, nên cần xác minh với người quản lý trước khi gửi lại thủ công.

## File

Thêm trong src/features/questionbank/: ProposalScreen.tsx, proposal.model.ts,
proposal.store.ts, proposal.service.ts, proposal.hooks.ts, proposal.components.tsx.
Thêm app/question/propose.tsx, __tests__/proposal.test.ts và CORE02.md.
Sửa SelectedClassScreen.tsx, app/question/_layout.tsx và README.md.
Không thêm dependency; không sửa backend/web-admin/spec/generated types.
Không commit/push.

## Kiểm tra

- Typecheck cả 4 workspaces: PASS.
- Tests: 75 mobile tests / 10 suites + 3 Node spec/codegen tests PASS
  (Core 01: 54 mobile / 9 suites + 3 Node).
- check:spec: PASS, 0 lỗi và 5 warning enum upstream giữ nguyên.
- check:generated: PASS.
- Expo export Android/iOS Hermes: PASS, output ignored tmp/mobile-core02-export.
- Tests dùng mock: mapping, required fields, giới hạn, draft CRUD, quyền lớp,
  missing class, success/failure, double submit, timeout/network, demo, logout,
  đổi tài khoản và response cũ đến muộn. Chưa phải test end-to-end backend.

## Chạy thử PowerShell (đứng tại apps/mobile)

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='true'
npm.cmd run start -- --clear
```

Quét QR bằng Expo Go, máy tính/điện thoại cùng LAN. Vào Khám phá → Lớp của tôi
→ lớp demo được phép đề xuất → mở form. Thử thiếu tiêu đề, dưới 3 câu, thiếu
đáp án đúng, độ tự tin ngoài 0–4; thêm/sửa/xóa câu; Back và mở lại nháp;
Light/Dark/System, bàn phím, chữ lớn, màn hình nhỏ trên Android/iOS.

Để gửi thật, dừng Metro rồi chạy:

```powershell
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Cần tài khoản sinh viên được cấp và lớp can_propose=true. Gửi sẽ tạo dữ liệu
thật; chỉ kiểm thử với nội dung/tài khoản được phép. Chưa có credentials hoặc
điện thoại nối trong phiên triển khai để chứng minh submit, quyền backend,
khôi phục sau 401, thao tác bàn phím hay cảnh báo Back thực tế trên thiết bị.
