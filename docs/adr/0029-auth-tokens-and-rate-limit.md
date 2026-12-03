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
