# ADR 0029 — Passport, refresh token, Internal JWT và rate limit hai lớp

**ACCEPTED, 2026-12-03.** Căn cứ: người dùng chốt stack bảo mật theo [kế hoạch refactor](../planning/THESIS_REFACTOR_PLAN.md). Thay [ADR 0025](0025-authjs-google-account-linking.md) (Auth.js), thay phần phiên opaque của [ADR 0003](0003-identity-implementation.md) và phần mTLS fingerprint giữa service. Identity vẫn sở hữu tài khoản, vai trò, mật khẩu và khóa ký.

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
