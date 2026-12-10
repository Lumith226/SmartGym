# ADR 0029 — Passport, refresh token, Internal JWT và rate limit hai lớp

**ACCEPTED, 2026-12-03.** Căn cứ: người dùng chốt stack bảo mật theo [kế hoạch refactor](../planning/THESIS_REFACTOR_PLAN.md). Thay [ADR 0025](0025-authjs-google-account-linking.md) (Auth.js), thay phần phiên opaque của [ADR 0003](0003-identity-implementation.md) và phần mTLS fingerprint giữa service. Identity vẫn sở hữu tài khoản, vai trò, mật khẩu và khóa ký.

**Thay một phần bởi [ADR 0031](0031-thin-gateway-without-bff.md) (2026-12-04):** không dùng `@nestjs/passport`. Gateway kiểm access token bằng `jose` và guard tự viết, đăng nhập Google bằng `openid-client` 6.9.0. Mô hình token, Internal JWT và rate limit giữ nguyên.

## Quyết định

### Auth người dùng

- Gateway dùng `@nestjs/passport` với strategy `local` (email + mật khẩu, gọi Identity), `jwt` (đọc access token từ cookie) và `google-oauth20`. Bỏ `next-auth` và `@auth/core`.
- **Access token:** JWT RS256 do Identity ký, hạn 15 phút, cookie `__Host-sg_at` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`).
- **Refresh token:** chuỗi ngẫu nhiên 32 byte, cookie `__Host-sg_rt` (`Path=/`, hạn 7 ngày). Identity lưu `refresh_tokens(id, user_id, family_id, token_hash, expires_at, revoked_at, replaced_by, created_at)`. Mỗi lần làm mới phát token mới và thu hồi token cũ. Token đã thu hồi bị dùng lại thì thu hồi cả `family_id`.
- Đăng xuất, đổi mật khẩu và khóa tài khoản thu hồi mọi family của user.
- Argon2id, xác minh email, đặt lại mật khẩu và liên kết Google theo email đã xác minh giữ nguyên.
- Chuyển tiếp: cookie `__Host-sg_session` cũ vẫn được chấp nhận đến khi migration thu hồi toàn bộ phiên cũ.

### Auth giữa service

- Gateway và worker ký **Internal JWT** hạn 5 phút với `iss=smartgym-internal`, `sub=<service gọi>`, `aud=<service đích>`, `scope=[...]`, và `act.sub=<userId>` khi gọi thay người dùng.
- Mỗi service dùng chung `InternalJwtGuard` và decorator `@Scopes('workout:write')` từ `backend/libs/common`. JWKS được cache trong bộ nhớ có TTL và làm mới khi gặp `kid` lạ.
- Danh sách `bffOperations` và allowlist fingerprint bị bỏ. Kênh truyền giữ TLS. mTLS là tùy chọn bật thêm, không còn dùng để phân quyền.

### Rate limit

- Lớp ngoài: Nginx `limit_req` theo IP cho `/api/v1/auth/*` và toàn bộ `/api`.
- Lớp trong: `@nestjs/throttler` lưu trên Redis tại Gateway. Khóa theo IP cho đăng nhập/đăng ký/quên mật khẩu, theo email đã chuẩn hóa (HMAC) cho gửi email, theo `userId` cho API đã đăng nhập.
- Bảng `identity_rate_limits` bị xóa bằng migration mới. Không sửa migration cũ.

## Triển khai bước 1 (T66, 2026-12-04)

- Identity migration `007_refresh_tokens.sql` tạo `refresh_tokens` (thêm `credential_version`) và thu hồi mọi phiên opaque cũ trong `sessions`; người dùng phải đăng nhập lại một lần. Bảng `sessions` giữ lại cho dữ liệu cũ, không còn được ghi.
- Access token mang `sub`, `roles`, `cv` (credential version) và `sid` (family). Identity vẫn kiểm `cv`, role, trạng thái user và family còn sống ở mỗi lần dùng nên đăng xuất, đổi mật khẩu, đổi role và khóa tài khoản có hiệu lực ngay, không đợi token hết 15 phút.
- `POST /api/v1/auth/refresh` xoay vòng refresh token. Token đã xoay bị dùng lại sau 10 giây thì thu hồi cả family và ghi audit `REFRESH_REUSED`; trong 10 giây coi là hai request song song và chỉ trả 401. Token bị thu hồi do đăng xuất chỉ trả 401.
- Gateway tự làm mới trước khi định tuyến khi access token thiếu hoặc còn dưới 30 giây mà có refresh token. Các request song song cùng refresh token dùng chung một lần xoay. Proxy gộp `Set-Cookie` của bước này với `Set-Cookie` từ Web.
- Service vẫn nhận assertion 5 phút qua endpoint introspect, nay nhận `{accessToken}`. T68 thay bằng Internal JWT.
- **Lệch so với quyết định:** chưa dùng `@nestjs/passport`. Đăng nhập local/Google vẫn qua handler BFF trong Gateway (Google dùng `@auth/core` tại Gateway). Lý do: giữ hành vi và contract đã kiểm thử, tập trung vào mô hình token. Chuyển sang Passport strategy được ghi lại làm việc còn lại của R4, xử lý cùng T67 khi bỏ `@auth/core`.

## Triển khai bước 2: Internal JWT (T68, 2026-12-04)

- **Khóa theo service gọi.** Mỗi service có gọi đi (Gateway, Workout, Progress, Notification) có một khóa RSA 2048 riêng, `kid` là tên service. File `internal-jwks.json` chứa khóa công khai của các service này và được mọi service tin cậy (`SMARTGYM_INTERNAL_JWKS_FILE`). Khóa riêng nằm ở `SMARTGYM_INTERNAL_KEY_FILE`. `scripts/prepare-compose-local.mjs` sinh khóa và ghi lại JWKS mỗi lần chạy.
- **Token:** RS256, `iss=smartgym-internal`, `aud` là service đích, `sub` là service gọi và phải trùng `kid`, hạn tối đa 300 giây (bên ký dùng 120 giây và dùng lại đến 30 giây trước khi hết hạn). `scope` là chuỗi cách nhau bằng dấu cách. `act.sub` là userId khi gọi thay người dùng.
- **Scope:** `user` (gọi thay người dùng, bắt buộc có `act.sub`), `admin` (người dùng đó là ADMIN), và scope theo thao tác: `refs.read` (Catalog), `occurrences.read` (Workout), `results.read` (Pose), `auth` (Identity, Gateway chuyển tiếp đăng nhập và phiên), `contacts.read`, `deliveries.read` (Identity, cho Notification).
- **Chính sách trong mã:** mỗi service khai báo bảng service gọi → scope được phép (`CATALOG_CALLERS`, `WORKOUT_CALLERS`, `PROGRESS_CALLERS`, `POSE_CALLERS`, `NOTIFICATION_CALLERS`, `IDENTITY_CALLERS`). `InternalVerifier` trong `@smartgym/common` trả 401 khi token sai chữ ký, `iss`, `aud`, hết hạn hoặc `kid` khác `sub`; 403 `SERVICE_FORBIDDEN` khi service gọi không có trong bảng hoặc xin scope ngoài bảng; 403 `INSUFFICIENT_SCOPE` khi thiếu scope của thao tác.
- **Gateway** ký token cho mỗi lời gọi từ handler BFF: `forUser(service, userId, roles)` cho service nghiệp vụ, `auth` cho Identity. Identity đọc access token của người dùng từ cookie được chuyển tiếp; `Authorization` chỉ mang Internal JWT.
- **Gọi giữa service:** Workout và Progress gọi Catalog với `refs.read`; Progress gọi Workout với `user occurrences.read` và Pose với `user results.read`, tự ký thay vì chuyển tiếp token người dùng; Notification gọi Identity với `contacts.read`/`deliveries.read`.
- **Web** không còn gọi Identity: Server Component lấy hồ sơ qua `GET /api/v1/me` của Gateway (ADR 0031 mục 4). Biến `WEB_GATEWAY_ORIGIN` và `WEB_GATEWAY_CA_FILE`.
- Bỏ các biến `*_BFF_FINGERPRINTS`, `*_PROGRESS_FINGERPRINTS`, `CATALOG_REF_FINGERPRINTS`, `NOTIFICATION_PROBE_FINGERPRINTS`, `IDENTITY_CALLER_FINGERPRINTS` và việc service tải JWKS của Identity. TLS và chứng chỉ client giữ cho kênh truyền, không dùng để phân quyền. Health check nhận Internal JWT hợp lệ hoặc self-probe nội bộ của container.
- **Ngoại lệ:** feed Catalog cho RAG (`CATALOG_RAG_FINGERPRINTS`) giữ fingerprint vì RAG là repo riêng chỉ đọc, chưa ký được Internal JWT.
- **Lệch so với quyết định:** dùng JWKS tĩnh thay vì JWKS lấy qua mạng có TTL, vì các khóa do cùng script triển khai sinh ra và không có endpoint phát khóa riêng; đổi khóa bằng cách chạy lại script và khởi động lại service. Không có decorator `@Scopes`: guard của từng service gọi `InternalVerifier.verify(header, scopes)`, phù hợp các guard hiện có. T80 chuyển phần ký ở Gateway sang guard NestJS.

## Phương án đã xét

| Phương án | Lý do không chọn |
|---|---|
| Keycloak / Authentik | Thêm hệ thống nặng, phải đồng bộ user và giao diện |
| Better Auth | Gắn schema DB riêng, ít mẫu dùng với NestJS |
| Giữ session opaque | Chuẩn nhưng mỗi request phải introspect Identity; không đúng mẫu access/refresh đã chốt |
| Giữ mTLS fingerprint | Khó xoay chứng chỉ, quyền nằm trong cấu hình hạ tầng thay vì mã |
| Lưu token ở `localStorage` | Lộ khi có XSS |

## Hệ quả

- Identity thêm endpoint `/token`, `/token/refresh`, `/token/revoke` và endpoint phát service token.
- Mọi service đổi guard; test phải có ca token sai `aud`, thiếu `scope`, hết hạn.
- Script `prepare-compose-local.mjs` chỉ còn tạo chứng chỉ server và khóa ký.
- Xem lại khi cần SSO cho nhiều ứng dụng khác nhau.
