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
R2_ACCESS_KEY=sqbminio
R2_SECRET_KEY=sqbminio123
R2_PUBLIC_BASE_URL=http://localhost:9000/sqb
```

Tạo bucket lần đầu (dùng `mc` hoặc AWS CLI trỏ vào endpoint trên).

## Giới hạn nghiệp vụ

- Ảnh tối đa **4 MB**; tối đa **4 ảnh**/bài.
- Không chấp nhận GIF động.
- Quét mã độc (ClamAV) cho tệp zip/media trước khi công khai.
