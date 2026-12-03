## Refactor đồ án — checkpoint 2026-12-03 (T63)

- **T63 DONE:** gói `@smartgym/common` ở [backend/libs/common](../../backend/libs/common) (`pnpm-workspace.yaml` thêm `backend/libs/*`). Module: `configModule`/`parseEnv` (Zod), `loggerModule` (nestjs-pino, redact, request id, trace id), `ZodValidationPipe` + `toJsonSchema`, `RedisModule` + `RedisLockService` (node-redis, `SET NX PX`, nhả/gia hạn bằng Lua so token), `callPolicy` (cockatiel timeout/retry/breaker), `HealthModule` (`/health/live`, `/health/ready`), `signJwt`/`verifyJwt`/`JwksCache`/`InternalJwtGuard`/`@Scopes`.
- **File khác:** `scripts/check-boundaries.mjs` + test, 7 Dockerfile service chép `backend/libs/common/package.json`, `package.json` script `test:common`, CI chạy typecheck/test/build gói, ADR 0030 (node-redis, pipe tự viết), kế hoạch, bảng phiên bản, TASKS.
- **Kiểm tra:** `pnpm run test:common` 34 PASS/1 bỏ qua, Lua trên Redis Compose PASS, `check:boundaries` + `tests/system/boundaries.test.mjs` PASS, `docker compose build workout` PASS (log `.local/build-workout-t63.log`).
- **Task kế tiếp:** T64 Gateway NestJS (cần T62 đã đủ phần PostgreSQL; Nginx đi cùng T64/T69). T60/T61 chờ CI GitHub và review.

## Refactor đồ án — checkpoint 2026-12-03 (T62)

- **Commit local:** `b02b3eb` (migration), `3db116e` (backend/test), `42ab44c` (frontend), `815e677` (infra/CI), `846adb6` (tài liệu). Chưa push.
- **T62 PostgreSQL PASS:** một container `postgres`, sáu database/role, alias tên cũ, [init script](../../infra/postgres/init/01-service-databases.sh), [script chuyển dữ liệu](../../scripts/consolidate-postgres.mjs). Dữ liệu cục bộ đã chuyển; backup ở `.local/backups/postgres-2026-12-03T12-43-42-690Z`. Container `*-db-1` cũ đã dừng, volume cũ giữ nguyên.
- **T62 RustFS BLOCKED:** `VersionId` lưu trong DB; cần phương án chuyển media giữ tham chiếu và IAM theo bucket.
- **Nginx:** chuyển sang T64/T69 cùng trust proxy.
- **Kiểm tra:** compose config (cả `compose.integrated.yaml`) PASS, stack 19 service healthy, Web 200, Catalog trả dữ liệu, `check:contracts`, `check:boundaries` PASS.
- **Task kế tiếp:** T63 `backend/libs/common` (kiểm peerDependencies NestJS 12 trước khi pin).

## Refactor đồ án — checkpoint 2026-12-03

- **Mốc đích:** R0–R1 của [kế hoạch refactor](THESIS_REFACTOR_PLAN.md). Task hiện tại: T60 (ổn định), T61 (ADR). Cả hai `IN_PROGRESS`.
- **Đã làm:** kế hoạch, ADR 0028–0030, task T60–T78 trong TASKS.md, mục lục ADR. Sửa test Catalog (bổ sung migration 018 vào danh sách hạ cấp, so số bài với giá trị trước vòng lặp). Helper TLS test bỏ qua `OPENSSL_CONF` trỏ tới file không tồn tại. `frontend/server.mjs`: lỗi không bắt được thì ghi log và thoát, bỏ log debug, dừng có hạn 10 giây. Compose: RustFS pin 1.0.5, `restart: unless-stopped` cho 6 API và Web. `ws` 8.23.0. CI chạy trên `SmartGym_Web`/`SmartGym_Integrated` và thêm test Workout/Progress.
- **Kiểm tra (Windows, Node 26.13.1 qua pnpm 11.25, PostgreSQL nhúng của test):** Catalog 10/10 PASS. Identity 18 PASS, 2 bỏ qua theo môi trường. `test:bff` 11/11 PASS. `check:boundaries` PASS. `check:contracts` PASS. `docker compose --env-file .env config` PASS. `test:workout` 31/31 PASS. `test:progress` 17/17 PASS.
- **Chưa làm:** commit (chờ người dùng đồng ý), CI trên GitHub NOT RUN.
- **Task kế tiếp:** T62 (gộp PostgreSQL/RustFS, Nginx), T63 (`backend/libs/common`).


## C2 update — calendar semantics

- Fixed build regression from duplicate `role` attribute; frontend build PASS.
- Calendar rule form now has real checkbox inputs for weekdays, accessible labels, persistent success feedback, and expected action labels.
- Browser weekly flow now passes form interaction and success feedback but still fails because the test expects direct `<li>` children while the current calendar layout uses nested card/grid markup. This requires aligning test semantics with the intended responsive UI, not masking it with invalid markup.
- C2 remains incomplete; session browser E2E and final UI/UX audit are still pending.
