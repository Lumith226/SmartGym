# ADR 0028 — API Gateway NestJS và Nginx edge

**ACCEPTED, 2026-12-03.** Căn cứ: người dùng yêu cầu chuyển hẳn sang API Gateway riêng và chốt stack theo [kế hoạch refactor](../planning/THESIS_REFACTOR_PLAN.md). Thay một phần [ADR 0005](0005-web-auth-bff.md), [ADR 0016](0016-workout-planner-bff.md), [ADR 0020](0020-notification-inbox-web.md) và [ADR 0023](0023-rag-web-adapter.md) ở phần vị trí BFF. Quy tắc nghiệp vụ của các ADR đó giữ nguyên.

**Thay một phần bởi [ADR 0031](0031-thin-gateway-without-bff.md) (2026-12-04):** Gateway không gom dữ liệu và không chứa nghiệp vụ chat; bỏ lớp BFF, chuyển Chat thành service riêng. Các mục Nginx, điểm vào duy nhất và strangler pattern giữ nguyên.

## Bối cảnh

BFF hiện nằm trong custom server Next.js (`frontend/server.mjs` và `frontend/server/*.mjs`), khoảng 2.600 dòng JavaScript không có kiểu. Router là chuỗi `if` theo path. Logic auth, cache, circuit breaker và contract bị trộn với UI. Không thể dùng `next start` hay output standalone, và khó trình bày như một API Gateway trong báo cáo.

## Quyết định

1. Thêm ứng dụng `backend/apps/gateway` (NestJS) là điểm vào duy nhất cho `/api/*`, `/api/v1/*`, `/media/*` và WebSocket Pose. Gateway lo xác thực người dùng, CSRF, rate limit theo user, định tuyến, gom dữ liệu, SSE cho chat và gọi service bằng Internal JWT ([ADR 0029](0029-auth-tokens-and-rate-limit.md)).
2. Thêm Nginx làm edge: kết thúc TLS, `limit_req` theo IP, giới hạn kích thước body, header CSP/HSTS, chuyển `/api`, `/media`, WebSocket tới Gateway và phần còn lại tới Next.js. Nginx ghi IP thật vào `X-Forwarded-For`; Gateway chỉ tin header này khi đến từ địa chỉ Nginx (`trust proxy` có giới hạn).
3. Next.js chỉ phục vụ UI bằng `next start`. Server Component gọi Gateway qua mạng nội bộ, không gọi thẳng Catalog hay service khác.
4. Chuyển đổi theo strangler pattern: Gateway trung chuyển toàn bộ, chuyển từng nhóm route, rồi xóa custom server. Giữ nguyên path, cookie và hành vi CSRF để frontend và Playwright không đổi.

## Triển khai bước 1 (T64, 2026-12-03)

- `backend/apps/gateway` chiếm cổng công khai 3100 (HTTPS, cùng chứng chỉ server như Web trước đây) và chuyển **mọi** request HTTP lẫn WebSocket tới Web qua mTLS. Gateway không đọc hay parse body, nên upload, SSE chat và WebSocket Pose giữ nguyên hành vi. Path, cookie và CSRF không đổi.
- Web không còn publish cổng ra máy chủ, chỉ lắng nghe trong mạng Compose.
- Địa chỉ client: Gateway xóa `x-forwarded-for`, `x-real-ip`, `forwarded`, `x-smartgym-client-ip`, `x-request-id` do client gửi, rồi ghi địa chỉ socket thật vào `x-smartgym-client-ip`. Web chỉ tin header này khi peer trình chứng chỉ client có fingerprint nằm trong `BFF_TRUSTED_PROXY_FINGERPRINTS` (cùng cơ chế allowlist fingerprint của các service). Nhờ vậy rate limit theo IP của Identity vẫn thấy IP trình duyệt, không phải IP Gateway. Khi thêm Nginx (T69), Gateway sẽ nhận `X-Forwarded-For` từ địa chỉ Nginx đã cấu hình thay vì dùng địa chỉ socket.
- `/health/live` và `/health/ready` thuộc Gateway; `ready` kiểm tra Web qua mTLS.
- Cấu hình bằng Zod (`@smartgym/common`), log JSON có `x-request-id`; Gateway là service đầu tiên dùng thư viện này.
- Chưa làm: Nginx, chuyển route sang Gateway, Passport và refresh token, xóa custom server (T65–T67, T69).

## Triển khai bước 2 (T65, 2026-12-04)

- Các handler BFF (auth, Google, Workout, Progress, Notification, Chat SSE, Admin, Catalog admin, media, Pose live WebSocket, Pose Studio) chuyển từ `frontend/server` sang `backend/apps/gateway/src/bff`, hợp đồng JSON sang `backend/apps/gateway/data`. `bff/router.mjs` giữ nguyên thứ tự định tuyến cũ; Gateway trả lời các route này, phần còn lại chuyển tiếp tới Web. Chặn trang `/admin` theo vai trò cũng nằm ở Gateway.
- Handler giữ dạng Node `req/res` thuần để không đổi hành vi; chuyển sang controller NestJS cùng Passport ở T66. Khi `BFF_AUTH_ENABLED` không bật, các route BFF trả 503 ngay tại Gateway (fail closed), không rơi xuống Web.
- Gateway tạm dùng chứng chỉ client BFF của Web để gọi service (mount `.local/compose/web` vào `/run/secrets`, chứng chỉ riêng ở `/run/gateway`), đến khi Internal JWT thay thế ở T68.
- Web chỉ còn render giao diện và health. Để SSR biết phiên đăng nhập, Web giữ bản sao `identity-client`, `resilience`, `contracts` và `auth-contracts.json` (script sync ghi cả hai nơi) cho tới T66; custom server bị xóa ở T67.

## Phương án đã xét

| Phương án | Lý do không chọn |
|---|---|
| Giữ custom server Next.js | Không có kiểu, khó kiểm thử, lẫn UI và hạ tầng |
| Next.js Route Handlers | Vẫn nằm trong artifact UI, không có DI và guard như Nest |
| Kong / Traefik làm gateway duy nhất | Không xử lý được logic BFF (gom dữ liệu, chat lease, đổi cookie). Nginx đủ cho phần edge |
| Mỗi service tự mở ra Internet | Lộ bề mặt tấn công, phải lặp auth/CSRF ở 6 nơi |

## Hệ quả

- Thêm một service và một container Nginx. Độ trễ tăng thêm một hop trong mạng nội bộ.
- ADR 0005 về việc lấy IP từ socket được thay bằng trust proxy giới hạn ở Nginx.
- Các script `sync-web-*-contract`, test `*-bff`, CI, `check:boundaries`, Compose và tài liệu kiến trúc phải cập nhật theo.
- Xem lại khi cần nhiều replica Gateway (lúc đó chuyển state chat và breaker hoàn toàn sang Redis).
