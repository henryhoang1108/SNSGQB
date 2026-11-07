# Quy ước phát triển

## Nguồn và phạm vi

`api/v1/docs/openapi.json` là nguồn chân lý; `description.md` bổ sung nghiệp vụ. Không sửa spec bằng tay hoặc thay bằng spec chưa hoàn chỉnh của backend local. Cả mobile và web không gọi API admin của server được cung cấp. Xem [API_CONTRACT.md](API_CONTRACT.md).

Giai đoạn hiện tại hoàn thiện skeleton: thư mục, route placeholder, cấu hình, shared infrastructure, build, CI và tài liệu. Các thư mục module/feature trống là chủ ý; không thêm controller/service/UI nghiệp vụ cho đủ số file. Backend và web được giữ dưới dạng scaffold để phát triển sau.

## Tổ chức code

- Backend: `vn.hust.sqb.common` cho response, exception, security, pagination, config; `modules/<feature>` cho nghiệp vụ khi được triển khai.
- Mobile: file route trong `app/` giữ mỏng, code feature ở `src/features/<feature>`, UI dùng chung ở `src/components/`.
- Không import chéo feature để tạo phụ thuộc vòng. Chia sẻ contract qua `packages/contracts`, type API qua `packages/api-types`.
- TypeScript strict; không dùng `any` để né lỗi API. Field chưa được upstream đánh dấu required phải được xử lý như optional.
- Java dùng camelCase, type/component PascalCase; JSON và cột DB theo snake_case. Màu HEX tập trung tại `src/theme/colors.ts`.

## Client và giao diện

- Validate input bằng zod trước request có input. Offline báo ngay; dùng API client dùng chung để unwrap envelope và xử lý refresh.
- Giữ access token trong memory; refresh token qua SecureStore trên mobile. Không log token, mật khẩu hoặc private Firebase config.
- Route riêng tư chờ hydrate rồi kiểm tra phiên. UI và deep link chức năng giảng viên dùng guard `LECTURER`; backend vẫn cần phân quyền thực tế khi triển khai module.
- Trường câu hỏi `source` (`HUMAN`/`LLM`) ẩn khỏi UI giảng viên theo yêu cầu đề tài. Không triển khai xóa tài khoản vĩnh viễn.
- Placeholder dùng thông điệp người dùng như “Chức năng đang được chuẩn bị”; không hiển thị TODO kỹ thuật.
- STOMP phải xác thực lại khi reconnect; không tự retry thao tác có nguy cơ gửi trùng khi chưa có quy tắc idempotency.

## Dependency, kiểm tra và review

- Cài dependency ở gốc bằng `npm ci`; commit `package-lock.json` cùng thay đổi dependency.
- Type sinh từ spec được quản lý phiên bản, không sửa `schema.d.ts` trực tiếp. `npm run check:generated` phát hiện lệch mà không ghi file.
- Các lệnh kiểm tra chung nằm trong [DEVELOPMENT.md](DEVELOPMENT.md). Test hành vi có ý nghĩa, ưu tiên contract/security; không thêm `assertTrue(true)` hoặc test chỉ lặp lại implementation.
- Mobile chưa có test feature; `--passWithNoTests` cho phép bootstrap skeleton, không chứng minh đã kiểm tra tính năng.
- Commit theo Conventional Commits. PR ghi vấn đề, thay đổi, kiểm tra thực tế và giới hạn; nêu endpoint/tag bị ảnh hưởng nếu có.
- `.gitattributes` chuẩn hóa LF cho shell và CRLF cho CMD. Không commit `.env`, private Firebase config, build output, cache hoặc file tải tạm.
