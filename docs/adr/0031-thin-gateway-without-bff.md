# ADR 0031 — Gateway mỏng, bỏ lớp BFF và bỏ Passport

**ACCEPTED, 2026-12-04.** Căn cứ: người dùng chốt bỏ lớp BFF trong Gateway và bỏ Passport (trao đổi ngày 2026-12-04). Thay phần "gom dữ liệu, SSE cho chat" trong quyết định 1 của [ADR 0028](0028-api-gateway-and-edge.md) và phần Passport trong [ADR 0029](0029-auth-tokens-and-rate-limit.md). Mô hình token của ADR 0029 (access JWT 15 phút, refresh token xoay vòng, Internal JWT, rate limit hai lớp) giữ nguyên.

## Bối cảnh

Sau T65, mọi route BFF đã chạy trong Gateway nhưng vẫn là khoảng 2.700 dòng JavaScript `req/res` không có kiểu trong `backend/apps/gateway/src/bff/`. Định tuyến là chuỗi `if` trong `router.mjs`. Đọc lại các handler cho thấy chúng thuộc ba loại:

| Loại | Handler | Bản chất |
|---|---|---|
| Việc chung của cổng vào | `auth.mjs`, `identity-client.mjs`, `auth-js.mjs`, bước refresh trong `router.mjs`, chặn `/admin` | Đổi cookie sang token, CSRF, refresh, đăng nhập Google |
| Chuyển tiếp có kiểm schema | `workout.mjs`, `progress.mjs`, `notifications.mjs`, `catalog-admin.mjs`, `media-gateway.mjs`, `pose-studio.mjs` | Kiểm request bằng Ajv, thêm token, gọi một service, lọc response |
| Nghiệp vụ | `chat.mjs` (730 dòng), thống kê trong `admin-users.mjs`, kiểm lại quyền định kỳ trong `pose-live.mjs` | Lease hội thoại, chọn provider AI, kiểm nguồn đã duyệt, gom số liệu nhiều service |

Loại thứ hai lặp lại kiểm tra mà service đã làm. Loại thứ ba đặt nghiệp vụ ở cổng vào, trái với ranh giới service của [ADR 0001](0001-service-boundaries.md).

Passport (`passport-jwt` 4.0.1 phát hành 01/2025, `passport-google-oauth20` 2.0.0 phát hành 2019) là CommonJS và ít được bảo trì. Gateway là ESM (`"type": "module"`) trên NestJS 12.4.0 và đã có `jose` 6.2.17 (ESM). Kiểm tra trên npm ngày 2026-12-04.

## Quyết định

### 1. Gateway chỉ làm việc của cổng vào

Gateway giữ đúng các việc sau, viết bằng controller, guard và middleware NestJS TypeScript:

- **Xác thực:** `AuthGuard` tự viết đọc cookie `__Host-sg_at`, kiểm chữ ký bằng `jose` (`createRemoteJWKSet` theo JWKS của Identity), `iss`, `aud=smartgym-web` và `exp`. Token sai bị chặn tại Gateway, không gọi Identity.
- **Thu hồi tức thì:** sau khi chữ ký hợp lệ, Gateway hỏi Identity trạng thái phiên (`cv`, family, role, user active) và cache kết quả tối đa 30 giây trong Redis. Đăng xuất, đổi mật khẩu, đổi role và khóa tài khoản có hiệu lực trong tối đa 30 giây.
- **Refresh:** bước tự làm mới đã có ở T66 chuyển thành middleware.
- **Cookie và CSRF:** controller `/api/v1/auth/*` gọi Identity, đặt và xóa cookie, kiểm Origin và `x-smartgym-csrf`.
- **Đăng nhập Google:** dùng `openid-client` 6.9.0 (ESM), thư viện này kiểm discovery, state, PKCE, nonce và chữ ký cùng `iss`, `aud`, `exp` của ID token. Bỏ `@auth/core` và đoạn tự kiểm ID token. 6.9.1 chưa đủ 2 tuần nên chưa dùng.
- **Ủy quyền đến service:** với mỗi request đã xác thực, Gateway ký Internal JWT theo [ADR 0029](0029-auth-tokens-and-rate-limit.md) (`aud` là service đích, `scope` theo role, `act.sub` là userId) và chuyển tiếp với `Authorization: Bearer`. Cookie không bao giờ đi tới service.
- **Định tuyến:** một bảng khai báo prefix → service, ví dụ `/api/v1/workout-*` → Workout, `/api/v1/progress/*` → Progress. Gateway không parse hay kiểm body.
- **Chịu lỗi:** timeout và circuit breaker theo từng upstream bằng cockatiel ([ADR 0030](0030-backend-platform-libraries.md)); upstream lỗi hoặc hết giờ trả 503 dạng Problem.
- **Realtime:** chuyển tiếp SSE và WebSocket. Với WebSocket Pose live, Gateway kiểm phiên khi bắt tay và kiểm lại định kỳ, đóng kết nối khi phiên bị thu hồi.
- **Trang `/admin`:** chặn theo role trước khi chuyển tới Web.
- Rate limit, request id và địa chỉ client giữ như ADR 0028 và 0029.

Gateway không dùng Passport và không thêm `@nestjs/jwt`, vì Gateway chỉ kiểm token RS256 do Identity ký và ký Internal JWT, việc mà `jose` đã làm.

### 2. Bỏ các handler chuyển tiếp

Các handler loại "chuyển tiếp có kiểm schema" bị xóa và thay bằng bảng định tuyến. Mỗi service tự kiểm request theo hợp đồng OpenAPI của mình và chịu trách nhiệm không trả trường bí mật. Contract test chuyển về từng service.

### 3. Nghiệp vụ về service sở hữu

- **Chat:** thêm service `backend/apps/chat` (NestJS). Service này sở hữu lease hội thoại, chọn provider, kiểm nguồn RAG đã duyệt, kiểm quyền sở hữu kết quả Pose và định dạng câu trả lời, gọi RAG theo [ADR 0008](0008-ai-provider-handoff.md). Gateway chỉ chuyển tiếp SSE.
- **Thống kê admin:** mỗi service có endpoint thống kê riêng cho số liệu nó sở hữu. Trang admin gọi từng endpoint qua Gateway; không còn endpoint gom.
- **Pose live:** Pose tự kiểm Internal JWT khi bắt tay. Việc đóng kết nối khi phiên bị thu hồi do Gateway làm (mục 1).

### 4. Web

Server Component lấy hồ sơ người dùng bằng `GET /api/v1/me` qua Gateway, chuyển tiếp cookie của request. Web không còn bản sao `identity-client`, `resilience`, `contracts` hay `auth-contracts.json`.

## Phương án đã xét

| Phương án | Lý do không chọn |
|---|---|
| Giữ BFF trong Gateway, viết lại thành controller TypeScript | Vẫn giữ nghiệp vụ ở cổng vào và lặp kiểm tra của service |
| Passport (`local`, `jwt`, `google-oauth20`) | CommonJS, ít bảo trì, dễ lỗi import với NestJS 12 ESM |
| `@nestjs/jwt` | Cần cho việc ký bằng khóa đối xứng hoặc khóa có sẵn; kiểm JWKS RS256 thì `jose` đã đủ |
| `arctic` cho Google | Gọn nhưng không kiểm ID token; vẫn phải giữ code tự kiểm |
| Gateway chỉ kiểm JWT cục bộ, không hỏi Identity | Token đã thu hồi còn dùng được tối đa 15 phút |
| Kong / Traefik thay Gateway NestJS | Không có sẵn bước đổi cookie sang Internal JWT và refresh theo mô hình ADR 0029 |

## Hệ quả

- Thư mục `backend/apps/gateway/src/bff/`, `backend/apps/gateway/data/*-contracts.json`, các script `sync-web-*-contract` và test `*-bff` bị xóa dần theo từng nhóm route; test chuyển sang service.
- Internal JWT ([ADR 0029](0029-auth-tokens-and-rate-limit.md), T68) phải xong trước khi bỏ handler chuyển tiếp, vì service phải nhận được danh tính người dùng mà không qua BFF.
- Thêm một service (Chat) và một database nếu Chat cần lưu trạng thái; quyết định lưu trữ ghi trong task tách Chat.
- Thứ tự task R4–R5 thay đổi: T68 làm trước các task chuyển route (xem [TASKS](../planning/TASKS.md)).
- Sơ đồ kiến trúc trong báo cáo: Nginx → Gateway (auth, định tuyến, refresh, SSE/WS) → service.
- Xem lại nếu cần nhiều client khác nhau (mobile) với nhu cầu gom dữ liệu riêng; khi đó có thể thêm BFF theo client.
