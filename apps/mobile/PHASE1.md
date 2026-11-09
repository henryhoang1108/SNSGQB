# Giai đoạn 1 — Calm Study, Authentication & Profile

## Phạm vi

Triển khai Login, Profile, Edit Profile và Settings/Appearance. Các màn hình
ngoài phạm vi chỉ nhận màu theme; không thêm nghiệp vụ Feed/Chat/Questions/Game.
Không sửa backend, web-admin, spec nguồn hoặc generated API types. Không commit/push.

Sau giai đoạn triển khai, theo yêu cầu dùng thử của người dùng, demo được bật
lại mặc định. Đặt EXPO_PUBLIC_DEMO_MODE=true để vào thẳng app; đặt false để
kiểm thử live theo hướng dẫn bên dưới. Demo không giả lập lưu/upload thành công.

## Swagger đã xác minh

Ngày 09/11/2026, đọc trực tiếp tài liệu công khai (không dùng tài khoản):

- https://snsqb.duckdns.org/api/v1/docs chuyển hướng đến Swagger UI.
- Spec JSON: https://snsqb.duckdns.org/api/v1/docs/openapi.json.
- OpenAPI 3.1.0, 132 paths, server URL `/api/v1`.
- Base REST: `https://snsqb.duckdns.org/api/v1`.
- Repo vẫn giữ bản 128 paths. ProfileResponse, UpdateProfileRequest,
  PresignFileItem, PresignMediaResponse, MediaVerifyRequest/Response và
  RefreshTokenResponse khớp bản live đã đọc.
- AuthResponse live thêm token_type/account_state và thông tin onboarding.
  Client kiểm tra các trường này bằng runtime schema bổ sung, không sửa tay types.
  Token ONBOARDING/REFRESH không được dùng như access session. Trạng thái cần
  xác minh email/đổi mật khẩu khởi tạo được thông báo rõ; luồng onboarding mới
  nằm ngoài giai đoạn 1 và cần hoàn tất với người cấp tài khoản.

Không gọi API admin. Đọc được Swagger chỉ xác minh hợp đồng; không chứng minh
login, PUT hồ sơ, R2 hay verify chạy được với tài khoản thực.

## Endpoint sử dụng

| Endpoint | Mục đích |
|---|---|
| POST /auth/login | Đăng nhập với device metadata |
| POST /auth/refresh | Khôi phục/gia hạn phiên, gộp refresh đồng thời |
| POST /auth/logout | Thử revoke server; logout local vẫn thực hiện khi offline |
| GET /users/me | Profile thật, validate runtime, prime/query cache |
| PUT /users/me | full_name, bio, gender, date_of_birth, timezone, avatar_url, cover_url |
| POST /medias/presign | URL PUT cho AVATAR/COVER |
| PUT upload_url | Binary, Content-Type, không Bearer |
| POST /medias/verify | Gửi urls; chỉ cập nhật profile khi missing_urls rỗng |
| POST /devices/fid | Luồng sẵn có, chỉ khi native Firebase được bật; Expo Go bỏ qua |

Không gửi email/role/khoa/lớp/mã sinh viên trong update vì UpdateProfileRequest
không cho phép các trường này. Để trống date/gender/timezone được hiểu là giữ
nguyên; chưa có hợp đồng xóa các trường này. Bio rỗng được gửi để xóa giới thiệu.

## Thiết kế và phiên

- Light là mặc định khi chưa lưu lựa chọn; Dark/System cập nhật ngay.
- Theme preference lưu SecureStore bằng key riêng, không chứa token. Ghi tuần tự,
  chống hydrate cũ ghi đè lựa chọn mới; báo lỗi nếu không lưu được.
- Semantic palette theo Calm Study. Chữ trên nút sage dùng màu đậm đạt 4.93:1.
  Body/caption dùng token tương phản cao hơn màu secondary gốc khi cần.
- Đồng bộ theme Expo Router, Stack/Tabs, StatusBar, bàn phím và tất cả route hiện có.
- Token access chỉ trong RAM; refresh trong SecureStore. Không dùng AsyncStorage.
- Chặn login trùng; bảo vệ session version, xóa query cache khi logout/expired.
- Profile query/mutation theo session version để response cũ không phục hồi dữ liệu
  sau logout. Logout dismiss lịch sử route rồi replace Login; guard vẫn bảo vệ deep link.
- Timeout HTTP 30 giây bao phủ cả đọc body; hiển thị lỗi mạng/timeout dễ hiểu.
- Picker chỉ chọn ảnh qua UI hệ thống; không request quyền photo-library rộng,
  camera hoặc microphone. Config plugin chặn camera/microphone cho native build.
- Kiểm tra GIF, MIME, byte size <= 4 MB; fallback avatar chữ cái/cover trung tính.
- Demo là tùy chọn riêng: không gọi API, không giả lập PUT/upload thành công.

## File mới

```text
app/profile/_layout.tsx
app/profile/edit.tsx
src/theme/tokens.ts
src/theme/theme.store.ts
src/theme/useAppTheme.ts
src/components/ui.tsx
src/features/auth/LoginScreen.tsx
src/features/profile/model.ts
src/features/profile/service.ts
src/features/profile/hooks.ts
src/features/profile/image.ts
src/features/profile/ProfileScreen.tsx
src/features/profile/EditProfileScreen.tsx
src/features/settings/AppearanceScreen.tsx
src/utils/errors.ts
__tests__/auth-session.test.ts
__tests__/theme.test.ts
__tests__/profile-validation.test.ts
__tests__/media-upload.test.ts
PHASE1.md
```

## File sửa

```text
.env.example
README.md
app.config.ts
app.json
package.json
app/_layout.tsx
app/index.tsx
app/(auth)/_layout.tsx
app/(auth)/login.tsx
app/(tabs)/_layout.tsx
app/(tabs)/profile.tsx
app/(tabs)/index.tsx          # chỉ theme
app/(tabs)/questions.tsx      # chỉ theme
app/(tabs)/exams.tsx          # chỉ theme
app/+not-found.tsx           # chỉ theme
app/settings/index.tsx
src/api/client.ts
src/api/media.ts
src/store/auth.store.ts
src/theme/colors.ts
src/components/Access.tsx
src/components/ExitApp.tsx
src/components/PlaceholderScreen.tsx
../../package-lock.json
```

Đường dẫn trên tính từ apps/mobile. expo-env.d.ts và .gitignore phát sinh đã tồn tại
trước nhiệm vụ, không bị ghi đè. Thêm duy nhất expo-image-picker đúng SDK qua
expo install; không nâng framework hoặc thay state manager.

## Kiểm tra tự động

- Typecheck: PASS cả 4 workspaces.
- npm test: PASS 3 Node spec/codegen tests + 29 mobile tests (6 suites).
- Auth tests: duplicate login, hydrate, concurrent 401/refresh, offline logout,
  late refresh after logout, refresh 401/403/malformed, lỗi mạng, onboarding, timeout body.
- Theme tests: light default, persistence, system, hydration race, ordered writes,
  storage error và contrast >= 4.5:1 cho body/button.
- Profile tests: email/password, name/bio limits, ngày thực, future date, timezone,
  chỉ gửi field được phép, nullable profile và role.
- Media tests: presign → binary PUT không bearer → verify, missing object, PUT fail,
  chặn GIF và ảnh quá lớn trước presign.
- check:spec: PASS, giữ 5 warning enum upstream; check:generated: PASS.
- Expo Doctor: 20/20. Bundle Android/iOS: PASS.
- Lint: chưa có script/config lint của project; không tự thêm bộ lint.

## Chạy live (PowerShell)

Sau khi cài dependency tại gốc bằng npm ci nếu cần:

```powershell
cd apps/mobile
$env:EXPO_PUBLIC_DEMO_MODE='false'
$env:EXPO_PUBLIC_API_BASE_URL='https://snsqb.duckdns.org/api/v1'
$env:EXPO_PUBLIC_WS_BASE_URL='wss://snsqb.duckdns.org/api/v1/ws'
npm.cmd run start -- --clear
```

Nếu đang ở apps/mobile thì không chạy cd lần nữa. Có thể đặt các biến công khai
trong .env riêng thay vì process env. Không ghi credentials/token vào env/git.
Firebase giữ mặc định tắt. Quét QR trong Expo Go hỗ trợ SDK 58 trên cùng LAN.

## Kiểm thử thủ công còn cần

Chưa có credentials hoặc điện thoại được nối để kiểm thử end-to-end. Cần kiểm tra
trên cả Android/iOS:

1. Login: email/password sai, sai tài khoản, offline, timeout, server lỗi, bấm nhanh,
   hiện/ẩn mật khẩu và bàn phím; role phải từ API.
2. Restart app để restore; mô phỏng access hết hạn/refresh hết hạn, không quay lại
   dữ liệu riêng tư sau logout bằng Back/deep link; thử logout offline.
3. Profile: dữ liệu thật, field null, avatar/cover thiếu hoặc URL ảnh hỏng.
4. Edit: prefill, tên/bio dài, ngày sai, múi giờ sai, PUT lỗi, lưu thành công và quay lại.
5. Ảnh: cancel picker, ảnh GIF/>4 MB, từ chối quyền, mất mạng khi upload, verify fail,
   thay avatar/cover và kiểm tra dữ liệu vẫn đúng sau restart.
6. Theme: Light/Dark/System, đổi system theme, restart, tăng font, màn hình nhỏ,
   bàn phím, StatusBar/header/tab bar/placeholder ngoài giai đoạn 1.

Native Firebase, signed APK/IPA, server revoke thực tế và R2 integration chưa được
chứng minh bằng các unit test hoặc JS bundle. Không coi dữ liệu demo là kết quả API.
