# Cloudflare R2 — ghi chú tích hợp

Backend dùng R2 làm kho media (tương thích S3 API). Spec dùng 3 endpoint:

| Endpoint | Vai trò |
|---|---|
| `POST /medias/presign` | Cấp presigned PUT URL để client upload trực tiếp |
| `POST /medias/upload` | Upload qua backend (`multipart/form-data`, field `file`) |
| `POST /medias/verify` | Kiểm tra tệp đã tồn tại trên R2 |

## Luồng presign (khuyến nghị cho mobile)

1. Client gửi `{ files: [{ file_name, file_size, content_type, purpose }] }` — tối đa 10 tệp.
2. Backend trả `presigned_urls[]` gồm `object_key`, `upload_url`, `public_url`, `expires_in_seconds` (900s).
3. Client `PUT` file lên `upload_url` với header `Content-Type` **khớp** `content_type`.
4. Client dùng `public_url` trong payload nghiệp vụ (post, comment, avatar…).
5. Tuỳ chọn: gọi `/medias/verify` với danh sách URL, xử lý `missing_urls`.

## Dev local với MinIO

MinIO trong `infra/docker-compose.yml` giả lập R2:

```
endpoint         http://localhost:9000
console          http://localhost:9001  (sqbminio / sqbminio123)
bucket           sqb
```

Đặt biến môi trường cho backend:

```
R2_ENDPOINT=http://localhost:9000
R2_BUCKET=sqb
R2_EXPORT_BUCKET=sqb-exports
R2_ACCESS_KEY=sqbminio
R2_SECRET_KEY=sqbminio123
R2_PUBLIC_BASE_URL=http://localhost:9000/sqb
```

Tạo hai bucket bằng `mc` hoặc AWS CLI trỏ vào endpoint trên. Cho phép đọc công khai ảnh trong `sqb` và giữ `sqb-exports` ở chế độ riêng tư. Khi kiểm thử bằng điện thoại, đặt `R2_ENDPOINT` thành địa chỉ MinIO mà cả backend và điện thoại đều truy cập được. Với HTTP trong mạng phát triển, mobile chấp nhận kho tệp trên cùng hostname với API.

Để chuẩn bị bucket xuất trên MinIO local, chạy các lệnh sau với thông tin đăng nhập của Compose.

```sh
mc alias set sqb-local http://localhost:9000 sqbminio sqbminio123
mc mb --ignore-existing sqb-local/sqb-exports
mc anonymous set none sqb-local/sqb-exports
```

## Ảnh của phiên đề xuất

Module 17 đọc ảnh đề bài và phương án từ `R2_PUBLIC_BASE_URL` và ghi bản sao riêng dưới tiền tố `submission-sessions/`. Cần cho phép đọc công khai các URL ảnh và cấp cho backend quyền ghi, xóa các object dưới tiền tố này. Các ảnh dùng lại trong cùng phiên chia sẻ một bản sao. URL ngoài kho được lưu theo tham chiếu.

Khi đổi danh sách câu hỏi hoặc xóa phiên, backend gỡ liên kết trong cùng giao dịch. Tác vụ chạy mỗi 30 giây khi đã cấu hình `R2_ENDPOINT` để xóa bản sao hết liên kết và thử lại nếu kho tạm thời gặp lỗi. Một lần nộp thất bại cũng để lại bản ghi dọn dẹp cho các bản sao đã ghi. Ảnh tải lên ban đầu tuân theo vòng đời của dịch vụ cấp URL tải lên.

## Tệp xuất đề thi và ôn tập

Module 20 ghi PDF và XLSX vào bucket riêng `R2_EXPORT_BUCKET`, mặc định `sqb-exports`, dưới khóa `exports/<uuid>/<tên-tệp>`. Cấp cho tài khoản backend quyền ghi và đọc object để tải tệp lên và ký GET. Giữ quyền truy cập ẩn danh của bucket này ở chế độ riêng tư vì tệp có thể chứa đáp án.

Mỗi lần xuất tạo một object mới và trả `download_url` cùng `expires_at`. Thời hạn GET mặc định là 900 giây qua `app.r2.presign-ttl-seconds`. Mobile tải bằng URL đã ký, không gửi token đăng nhập đến kho tệp. PNG và JPEG đọc được từ `R2_PUBLIC_BASE_URL` có thể được nhúng trong tài liệu. Các ảnh khác được ghi bằng URL.

Tệp vẫn chiếm dung lượng sau khi URL hết hạn. Đặt quy tắc vòng đời cho tiền tố `exports/` để kho tự xóa object theo thời gian lưu giữ mong muốn, ví dụ sau một ngày. Có thể xuất lại đề từ bản chụp trong cơ sở dữ liệu. [Hợp đồng xuất tài liệu](../../docs/API_CONTRACT.md#module-20--đề-thi-và-xuất-tài-liệu)

## Giới hạn nghiệp vụ

- Ảnh tối đa **4 MB**; tối đa **4 ảnh**/bài.
- Không chấp nhận GIF động.
- Quét mã độc (ClamAV) cho tệp zip/media trước khi công khai.
