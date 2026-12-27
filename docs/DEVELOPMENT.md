# Chạy và kiểm tra skeleton

## Chuẩn bị

Node.js 20, npm và JDK 21; Docker/Compose chỉ cần khi chạy hạ tầng local. Maven 3.9.9 được wrapper tải ở lần chạy đầu, không cần cài `mvn` toàn cục. Android dev client cần Android SDK/JDK và thiết bị; iOS local cần macOS/Xcode.

Chạy từ gốc repo:

```sh
npm ci
npm run check:spec
npm run check:generated
npm run typecheck
npm test
npm run build:web
```

PowerShell nếu `npm.ps1`/`npx.ps1` bị execution policy chặn, dùng `npm.cmd`/`npx.cmd`. Cài dependency một lần ở gốc cho toàn bộ npm workspaces.

## Mobile

Sao chép `apps/mobile/.env.example` thành `apps/mobile/.env`. Mặc định ứng dụng kết nối server HTTPS/WSS được cung cấp. Mobile không gọi API admin. Các route `chat`, `question`, `game`, `settings` có placeholder. Các route riêng tư yêu cầu đăng nhập. Giảng viên mở tab **Đề thi** để tạo đề và xuất tệp PDF/XLSX. [Hướng dẫn Module 20](../apps/mobile/README.md#module-20--đề-thi-và-xuất-tài-liệu)

```sh
npm --workspace sqb-mobile run android
npm run mobile
```

Lệnh đầu build và cài Android dev client lên emulator/máy kết nối; lệnh sau mở Metro với `--dev-client`. Với iOS trên macOS dùng `npm --workspace sqb-mobile run ios`. Expo Go không đáp ứng các native module của repo.

Firebase client config đặt tại `apps/mobile/google-services.json` và `apps/mobile/GoogleService-Info.plist` (`GoogleService-Info_3910.plist` cũng được tự nhận), hoặc đặt biến đường dẫn tương ứng trong `.env`. Đặt `ENABLE_FIREBASE=true` trong `.env` cho native build local; `eas.json` đã bật cho cả ba profile. Plugin Firebase chỉ bật khi config tồn tại; FID/push cần config đúng và native build mới. FID thuộc Installations, FCM token thuộc Messaging. Backend gửi FCM bằng service account JSON riêng (`PUSH_ENABLED=true`, `FIREBASE_SERVICE_ACCOUNT_PATH`), không dùng 2 file client để gửi.

`apps/mobile/eas.json` có profile `development`, `preview`, `production`. Sau khi có tài khoản EAS và liên kết project, có thể build cloud từ `apps/mobile` bằng `npx eas-cli build --profile development --platform android`. Cấu hình native và tài khoản build không nằm trong skeleton công khai.

Workflow `.github/workflows/ios-ipa.yml` build Ad Hoc IPA có ký với Firebase/push (`ENABLE_FIREBASE=true`, `APNS_ENVIRONMENT=production`, `EXPO_PUBLIC_PUSH_DEBUG=true`). Cần GitHub secrets `GOOGLE_SERVICE_INFO_PLIST_BASE64`, `IOS_CERT_P12_BASE64`, `IOS_CERT_PASSWORD`, `IOS_PROVISIONING_PROFILE_BASE64`, `APPLE_TEAM_ID`; provisioning profile phải là Ad Hoc cho App ID `vn.hust.sqb`, có Push Notifications và UDID máy thử, APNs key đã upload Firebase Console.

Workflow `.github/workflows/android-apk.yml` build APK release có Firebase/push (`ENABLE_FIREBASE=true`, `EXPO_PUBLIC_PUSH_DEBUG=true`) bằng debug keystore của Expo để cài lên máy Android thật. Cần GitHub secret `GOOGLE_SERVICES_JSON_BASE64` (base64 của `google-services.json` có client `vn.hust.sqb`); workflow chạy khi push lên nhánh `build-android` hoặc chạy thủ công từ tab Actions.

Kiểm tra cấu hình/bundle mà chưa build native:

```sh
cd apps/mobile
npx expo config --type public
npx expo export --platform android --output-dir ../../tmp/mobile-export
```

Cũng có thể chạy từ gốc: `npm --workspace sqb-mobile run bundle:android`.

Bundle thành công chỉ xác nhận JS/assets, chưa xác nhận native module, đăng nhập, push hay chạy máy thật. Khi trỏ về backend local trên thiết bị dùng địa chỉ máy trên LAN; Android đang chặn cleartext nên dùng HTTPS/WSS phù hợp hoặc cấu hình dev native riêng.

## Web shell

```sh
npm run web
```

Vite tại `http://localhost:5173`. `apps/web-admin` giữ tên và menu đã có nhưng hiện chỉ là shell tĩnh, không gọi API; chức năng quản trị server được cung cấp nằm ngoài phạm vi client.

## Backend và Compose local

```sh
docker compose -f infra/docker-compose.yml config --quiet
docker compose -f infra/docker-compose.yml up -d
npm run backend
```

Compose dựng PostgreSQL, Redis, Elasticsearch, MinIO; không tự khởi động backend. Backend đọc **biến môi trường của process**, không tự nạp file `.env`. `backend/.env.example` là mẫu: export/set các biến cần thiết trong shell hoặc cấu hình IDE. Ví dụ PowerShell: `$env:SERVER_PORT='8080'`.

Kiểm tra backend độc lập với DB:

```sh
cd backend
sh ./mvnw -B verify
```

Windows dùng `.\mvnw.cmd -B verify`. Java target là 21; `JAVA_HOME` nên trỏ về JDK 21. Wrapper/các dependency cần mạng ở lần đầu. CI gọi wrapper trên Temurin 21 và chạy kiểm tra envelope, JWT, CORS, STOMP mà không mở DB.

Backend dự kiến dùng base `http://localhost:8080/api/v1`, health `/actuator/health`, Swagger `/swagger-ui/index.html`, spec local `/docs/openapi.json` dưới cùng base. Khởi động còn phụ thuộc DB/mapping draft và Redis. Xem [DATABASE.md](DATABASE.md).

AuthService hiện có mới là phần mẫu: refresh token chưa được lưu/xoay vòng, refresh chưa hoàn chỉnh, logout/device chưa đầy đủ. Chưa có handler nghiệp vụ khác. Spec local chỉ phản ánh scaffold controller hiện có, không thay thế spec nguồn của server.

## Giới hạn kiểm chứng

Typecheck/build/test unit không thay thế chạy thiết bị hay kiểm tra tích hợp. Đăng nhập server thật, FID/push, upload, STOMP end-to-end, Flyway/JPA với PostgreSQL và health khi các dịch vụ chạy sẽ được kiểm tra ở giai đoạn module. Trạng thái cụ thể của phiên gần nhất ghi trong [`agent.md`](../agent.md).
