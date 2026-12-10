# ADR 0030 — Thư viện nền tảng backend và hạ tầng gọn

**ACCEPTED, 2026-12-03** cho lựa chọn công nghệ. Căn cứ: người dùng chốt stack theo [kế hoạch refactor](../planning/THESIS_REFACTOR_PLAN.md). Mỗi thư viện chỉ chuyển sang `PINNED` sau khi kiểm peerDependencies với NestJS 12.4.0 và build thử, ghi ở [bảng phiên bản](../guides/TECHNOLOGY_VERSIONS.md). Bổ sung [ADR 0026](0026-compose-observability-and-redis.md) và [ADR 0027](0027-nest-cli-monorepo.md).

## Quyết định

### Thư viện chung `backend/libs/common`

| Nhu cầu | Thư viện | Ghi chú |
|---|---|---|
| Cấu hình | `@nestjs/config` + Zod | Dừng khởi động nếu thiếu biến |
| Log | `nestjs-pino` | JSON, gắn `traceId`, ẩn cookie và authorization |
| Validate | Zod + `ZodValidationPipe` tự viết | Một schema sinh kiểu và validate; JSON Schema hợp đồng xuất bằng `z.toJSONSchema`. Không dùng `nestjs-zod` vì 5.6.0 chỉ khai báo peer `@nestjs/common ^10 \|\| ^11` (sửa 2026-12-03, T63) |
| Truy vấn | Drizzle ORM | Áp dụng từng service. Migration vẫn dùng runner SQL hiện có |
| Redis | `redis` (node-redis) 6.3.1 | Client các service đang dùng; không thêm `ioredis`. Một `RedisModule`, `RedisLockService` dùng `SET NX PX` và nhả/gia hạn bằng Lua có so token (sửa 2026-12-03, T63) |
| Chịu lỗi | cockatiel | Timeout, retry backoff có jitter, circuit breaker cho mọi lời gọi HTTP |
| Health | `@nestjs/terminus` | `/health/live`, `/health/ready` |
| Cron | `@nestjs/schedule` + `RedisLockService` | Mỗi job chỉ một instance chạy |
| OpenAPI | `@nestjs/swagger` | Sinh tài liệu từ controller |
| Bắt lỗi | `@sentry/nestjs` | Tắt khi không có DSN |

Python giữ FastAPI + Pydantic và dùng tenacity cho retry.

### Lock

Redis lock dùng cho phối hợp giữa instance (cron, lease chat). Nghiệp vụ ghi DB tiếp tục dùng PostgreSQL advisory lock và `SELECT ... FOR UPDATE SKIP LOCKED`, vì lock gắn với transaction. Không dùng Redlock khi chỉ có một node Redis.

### Hạ tầng

- PostgreSQL 18: một container, sáu database, sáu role; role của service chỉ có quyền trên database của mình.
- RustFS: pin tag 1.0.x thay `latest`, một container có 4 thư mục dữ liệu để bật versioning, hai bucket `catalog-media` và `pose-videos`, access key riêng theo bucket, lifecycle xóa video Pose cũ và upload dở dang. Mã chỉ dùng API S3 qua biến môi trường nên có thể chuyển sang AWS S3 hoặc Cloudflare R2.
- RabbitMQ: thêm dead-letter exchange `smartgym.dlx.v1` và retry queue có TTL.
- Tìm kiếm Catalog: PostgreSQL full-text với `unaccent` và `pg_trgm`.
- Test: Vitest + `@nestjs/testing` + Testcontainers (PostgreSQL, Redis, RabbitMQ). Tải: k6.

## Phương án đã xét

| Phương án | Lý do không chọn |
|---|---|
| Prisma | Đổi cách migration, khó biểu diễn ràng buộc PG đặc thù (exclusion, partial index) |
| TypeORM | Ít an toàn kiểu, decorator entity trùng lặp với SQL hiện có |
| class-validator | Không sinh được JSON Schema cho contract test |
| opossum | Chỉ có circuit breaker, phải ghép thêm retry và timeout |
| BullMQ | Trùng vai trò với RabbitMQ và hàng đợi trên PostgreSQL |
| MinIO bản cộng đồng | Chế độ chỉ bảo trì, không còn image chính thức |
| Meilisearch / Elasticsearch | Dữ liệu tìm kiếm nhỏ, thêm container không cần thiết |
| Kubernetes | Vượt quy mô; Compose đủ cho demo và một máy chủ |

## Hệ quả

- Code JWT/JWKS, Redis và breaker đang lặp ở nhiều service được gom về `libs/common`. `check:boundaries` cho phép service backend import `@smartgym/common` qua entry của gói (không import đường dẫn `src` hay đường dẫn tương đối), cấm frontend import nó và cấm thư viện import service.
- `libs/common` chỉ chứa tiện ích kỹ thuật: cấu hình, log, validate, Redis/lock, chịu lỗi, health, JWT nội bộ. Quy tắc nghiệp vụ ở lại service sở hữu.
- Chuyển Ajv sang Zod làm dần theo service; trong thời gian chuyển, `check:contracts` so JSON Schema xuất từ Zod với file hợp đồng.
- Xem lại khi cần nhiều node Redis, nhiều replica database hoặc tìm kiếm trên dữ liệu lớn.
