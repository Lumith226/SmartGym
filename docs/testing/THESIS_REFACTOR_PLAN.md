# Kế hoạch refactor SmartGym cho đồ án tốt nghiệp

**Trạng thái:** `CONFIRMED` hướng đi theo yêu cầu người dùng ngày 2026-12-03. Phiên bản thư viện chỉ được pin sau khi kiểm tương thích với NestJS 12 và ghi ở [bảng phiên bản](../guides/TECHNOLOGY_VERSIONS.md).

Mục tiêu: giữ microservices nhưng đưa stack về các lựa chọn phổ biến năm 2026, để framework gánh phần hạ tầng và nhóm chỉ viết nghiệp vụ. Kết quả cần dễ trình bày trong báo cáo, dễ demo và có bằng chứng kiểm thử.

Căn cứ: [audit production](../reviews/PRODUCTION_READINESS_AUDIT.md), [ADR 0028](../adr/0028-api-gateway-and-edge.md), [ADR 0029](../adr/0029-auth-tokens-and-rate-limit.md), [ADR 0030](../adr/0030-backend-platform-libraries.md), [ADR 0031](../adr/0031-thin-gateway-without-bff.md) (2026-12-04: bỏ BFF và Passport).

## 1. Stack đã chốt

### Cổng vào và giao tiếp

| Hạng mục | Chốt | Thay đổi |
|---|---|---|
| Edge | Nginx | Thêm. TLS, `limit_req` theo IP, giới hạn body, CSP/HSTS |
| API Gateway | NestJS `backend/apps/gateway`, chỉ auth, định tuyến, refresh, SSE/WS | Thay `frontend/server.mjs` và `frontend/server/*.mjs`. Không có lớp BFF (ADR 0031) |
| Frontend | Next.js 16, `next start`, chỉ UI | Bỏ custom server. SSR gọi Gateway |
| Đồng bộ | REST/JSON + OpenAPI (`@nestjs/swagger`), `fetch`/undici | Chuẩn hóa client có timeout/retry |
| Bất đồng bộ | RabbitMQ | Giữ. Thêm DLX và retry queue |
| Realtime | SSE cho chat AI, WebSocket cho Pose live | Gateway chỉ chuyển tiếp và kiểm phiên; nghiệp vụ ở service Chat và Pose |

### Dữ liệu, cache và lưu trữ

| Hạng mục | Chốt | Thay đổi |
|---|---|---|
| Database | PostgreSQL 18, database-per-service | Gộp còn 1 container, 6 database, 6 role |
| Truy vấn | Drizzle ORM | Thêm dần theo service, bắt đầu Workout |
| Migration | Runner SQL hiện có (checksum + advisory lock) | Giữ |
| Cache | Redis 8 + `redis` (node-redis) 6.3.1, `RedisModule` dùng chung | Gộp client, cache JWKS |
| Lock | Redis `SET NX PX` cho cron và lease. PG advisory/`SKIP LOCKED` cho transaction và hàng đợi | Thêm `RedisLockService` |
| Chống trùng | Cột `UNIQUE` Idempotency-Key + Inbox | Giữ |
| Giao dịch phân tán | Transactional Outbox + Saga điều phối xóa tài khoản | Thêm Saga |
| Lưu file | RustFS 1.0.x, presigned URL, DB lưu key | Pin tag, gộp 1 instance 2 bucket, lifecycle |
| Tìm kiếm | PostgreSQL full-text + `unaccent` + `pg_trgm` | Thêm cho Catalog |

### Bảo mật và chịu lỗi

| Hạng mục | Chốt | Thay đổi |
|---|---|---|
| Auth người dùng | Guard tự viết + `jose` (JWKS) tại Gateway, Google bằng `openid-client` 6.9.0 | Bỏ `next-auth` beta, `@auth/core` và không dùng Passport (ADR 0031) |
| Token | Access JWT RS256 15 phút + refresh token xoay vòng, cookie HttpOnly | Thay session opaque |
| Mật khẩu | Argon2id (`node:crypto`) | Giữ |
| Auth giữa service | Internal JWT ngắn hạn có `aud` và `scope` | Thay allowlist fingerprint. TLS giữ cho kênh truyền |
| Rate limit | Nginx theo IP + `@nestjs/throttler` lưu Redis theo user | Bỏ bảng `identity_rate_limits` |
| Validate | Zod + `ZodValidationPipe` trong `libs/common` (`nestjs-zod` chưa hỗ trợ NestJS 12), Python dùng Pydantic | Chuyển dần từ Ajv |
| Chịu lỗi | cockatiel (timeout, retry backoff, circuit breaker), Python dùng tenacity | Thay breaker tự viết |

### Quan sát, kiểm thử và vận hành

| Hạng mục | Chốt | Thay đổi |
|---|---|---|
| Trace/metrics | OpenTelemetry + Grafana LGTM | Bật mặc định trong profile demo |
| Log | `nestjs-pino`, JSON có `traceId` | Thay `logger: false` |
| Bắt lỗi | Sentry SDK, tắt mặc định, bật bằng DSN | Thêm. Alertmanager gửi Telegram |
| Cron | `@nestjs/schedule` + Redis lock | Thêm |
| Test | Vitest + `@nestjs/testing` + Testcontainers, Playwright, k6 | Chuyển dần từ `node:test` |
| Health | `@nestjs/terminus`, `enableShutdownHooks` | Thêm |
| Config | `@nestjs/config` + Zod | Thêm |
| Container | Docker Compose profile `core`/`full`, Dockerfile multi-stage | Sửa |
| CI | GitHub Actions trên đúng nhánh, test mọi service | Sửa |

### Đã cân nhắc và không chọn

gRPC, Kafka, Keycloak, Prisma, Kubernetes, Meilisearch, Debezium, MinIO bản cộng đồng. Lý do ghi trong ADR 0028–0030.

## 2. Lộ trình

Mỗi giai đoạn kết thúc bằng build, test service bị ảnh hưởng và Playwright hiện có. Playwright phải đạt mà không sửa kỳ vọng nghiệp vụ.

| Giai đoạn | Task | Đầu ra | Cổng ra |
|---|---|---|---|
| R0 Ổn định | T60 | Test Catalog xanh, CI đúng nhánh và đủ service, bỏ handler nuốt lỗi, pin RustFS | Mọi test service đạt trên máy và CI |
| R1 Quyết định | T61 | ADR 0028–0030, kế hoạch này, task T60–T78 | Review tài liệu |
| R2 Hạ tầng | T62 | 1 PostgreSQL 6 database (xong), 1 RustFS 2 bucket (chờ phương án giữ `VersionId`), OTel bật | Compose healthy, smoke Web |
| R3 Nền chung | T63 | `backend/libs/common`: config, logger, Redis, lock, ZodPipe, resilience, health, InternalJwtGuard | Unit test thư viện |
| R4 Gateway | T64–T66 | Nginx edge + Gateway trung chuyển, dời route vào Gateway, access/refresh token | Playwright đạt qua Gateway |
| R5 Bảo mật service | T68–T69 | Internal JWT ở 6 service, Throttler Redis | Test từ chối token sai `aud`/`scope` |
| R5b Gateway mỏng | T80–T83, T67 | Auth guard + Google `openid-client`, bảng định tuyến, service Chat, Pose WS và thống kê admin, xóa `bff/`, rồi xóa custom server | Playwright đạt qua Gateway, không còn thư mục `bff/` |
| R6 Áp dụng nền tảng | T70–T71 | Workout thí điểm (Drizzle, Zod, pino, terminus), rồi 5 service còn lại | Test hồi quy từng service |
| R7 Pattern | T72–T73 | Saga xóa tài khoản, DLQ | Test bù trừ và message lỗi |
| R8 Kiểm thử và quan sát | T74–T77 | Testcontainers, k6, Sentry/Telegram, tìm kiếm FTS | Số liệu cho báo cáo |
| R9 Tài liệu | T78 | ARCHITECTURE, SECURITY, DATABASE, TRACEABILITY, chương 2 | Review tài liệu |

## 3. Chiến lược chuyển đổi Gateway

Áp dụng strangler pattern để luôn có hệ thống chạy được:

1. Gateway nhận mọi request và chuyển nguyên vẹn sang Web hiện tại.
2. Dời toàn bộ route BFF từ Web sang Gateway, giữ nguyên hành vi (T65, xong).
3. Theo [ADR 0031](../adr/0031-thin-gateway-without-bff.md): sau Internal JWT (T68), thay auth bằng guard và controller (T80), thay handler chuyển tiếp bằng bảng định tuyến theo nhóm Workout → Progress → Notification → Catalog admin/media → Pose Studio (T81), tách Chat thành service (T82), chuyển Pose live WS và thống kê admin rồi xóa `bff/` (T83).
4. Web lấy phiên qua Gateway, xóa custom server và chạy `next start` (T67).

Mỗi bước giữ nguyên path `/api/v1/*`, cookie và CSRF để frontend không phải sửa.

## 4. Rủi ro

| Rủi ro | Biện pháp |
|---|---|
| Đổi auth làm mất phiên đang có | Giai đoạn chuyển tiếp chấp nhận cả session cũ và refresh token mới, sau đó migration thu hồi session cũ |
| Thư viện chưa hỗ trợ NestJS 12 | Kiểm peerDependencies và chạy thử trước khi pin. Nếu không tương thích, ghi `BLOCKED` và dùng phương án thay thế trong ADR 0030 |
| RustFS versioning cần erasure coding | Container dùng 4 thư mục dữ liệu, test xác nhận versioning trước khi gộp |
| Gộp PostgreSQL làm mất dữ liệu cục bộ | Script dump/restore từng database, chạy trên bản sao trước |
| Khối lượng lớn | Làm tuần tự theo giai đoạn, không mở giai đoạn mới khi giai đoạn trước chưa xanh |

## 5. Cách ghi bằng chứng

Ghi lệnh, môi trường và kết quả `PASS`/`FAIL`/`NOT RUN` vào [TASKS](TASKS.md) và [checkpoint](AUTO_CHECKPOINT.md). Không đánh dấu `DONE` khi còn tiêu chí chưa đạt.
