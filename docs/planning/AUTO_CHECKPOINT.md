## Goal audit tập luyện — 2026-12-04 — IN_PROGRESS

### Cập nhật lượt tiếp tục T87 (ưu tiên hơn các gạch đầu dòng cũ bên dưới)

- Người dùng giao lại audit + tự refactor đến hoàn thành. Goal tool vẫn báo paused do trạng thái app cũ; create_goal từ chối vì goal cũ chưa xong. Không coi đó là lý do ngừng việc đã được giao; chưa đánh dấu complete.
- Browser + DB đã lưu đúng 1 log OCCURRENCE: `2db10e18-ec9f-46ac-9ed4-30772c65c1dd`, occurrence `a4c29fd9-841e-4ac0-9537-f6cd9e287ed8`, một Plank 37s/0kg/RPE7; session `c94cd741-2718-4321-abbe-001cba4e48d1` PARTIALLY_COMPLETED v6. Không tick hiệp còn lại. Đóng/mở lại giữ bản nháp và paused. UI lịch mới đã hiện đúng trạng thái/tên buổi.
- Web/Workout/Progress đã deploy phần read model trạng thái phiên, validation, resume sessionStorage theo owner/buổi, manual diary blank measurements, nhãn AI và chuyển Video/consent/account draft. Workout32/32 và Gateway10/10 PASS; measurement/local result4/4 PASS; contracts/boundaries PASS. Progress17PASS/2FAIL (gồm suite cha) do ca T89 nutrition ngày lệch bên ngoài T87; giữ nguyên mã nutrition. Pose fixture ban đầu thiếu client TLS progress, đã bổ sung fixture client thật; đang chạy lại.
- Browser đã áp dụng custom2buổi 06:30 từ05/12 đến15/01; FullBody07:30 cùng khoảng3buổi. Thử FullBody06:30 bịoverlap, DB chứng minh zero partial schedules trước retry. Sửa rule Monday07:30→08:30→07:30 giữ occurrence ID; hủy riêng Monday07/12 `f068aab6-3ac5-42de-bcf0-735d8c4f1c94` thành CANCELED, CTA start/AI biến mất.
- MỚI CHƯA DEPLOY: migration008_program_schedule_origin.sql + applicationId marker phân biệt apply cảprogram với lịch lẻ. running/unapply chỉ xử lý marker; archive vẫn chặn mọi lịch active. Program edit snapshot giữ session đã bắt đầu, bumpversion và event. UI progress đổi thành số bài cólog7ngày (không suy ra buổi hoàn thành từ tập hợp bài).
- Jobs đang chạy: Workout session67932 log `.local/training-audit-workout-current.log`; Pose20731 log `.local/training-audit-pose-tests.log`; Docker build91342 log `.local/training-audit-origin-build.log`. Kiểm kết quả trước chạy lại. Nếu PASS build, recreate workout/materializer/relay/web bằng compose --env-file .env -f infra/compose.yaml --no-deps, restartgateway/edge. Không down-v/remove-orphans.
- Tiếp theo: xác minh migration008/tagged backfill, UI lịch lẻ không đánh dấu applied/gỡprogram không hủy lịchlẻ; hoàn tất cancelrule/unapply và browser khác điểmvào/tậpmanual/reps; kiểmAI tới giới hạn thật, tổnghợpma trận trong TRAINING_FLOWS_AUDIT.md. Không tuyên bố AI inference hoặc toàngoal đạt khi còn thiếubằngchứng.
- Không commit/không sửa Chương2. Workspace có thay đổi song song T89 nutrition; không ghi đè. Browser activity đã đóng bằng completion; handle planTab trong CUA hiện tại còn dùng được nếu chưa reset, tab1/iab2.

- Mục tiêu nguyên vẹn: audit + refactor Lập lịch tập, Chuẩn bị tập, Tập thông thường và Tập với AI. Cho phép ghi rõ giới hạn engine/video Pose, không bỏ qua các phần độc lập. Chatbot ngoài phạm vi.
- Đã đọc bàn giao T86 và xác minh nhiều thay đổi chưa commit; giữ nguyên chúng, không sửa Chương 2, không commit.
- Ma trận: `docs/reviews/TRAINING_FLOWS_AUDIT.md`, task T87.
- Đợt sửa đầu: Gateway nhận `workout-sessions`; POST phiên có CSRF/key ổn định; nhật ký chỉ lấy hiệp đã làm, gửi occurrenceId, key/thời điểm ổn định; chặn gửi lặp; lỗi đồng bộ session không phủ nhận log đã lưu; cảnh báo đóng ở màn hình tổng kết.
- Frontend `pnpm --filter @smartgym/web exec tsc --noEmit` PASS, log `.local/training-audit-typecheck.log`. Chưa triển khai đợt sửa T87 hoặc xác minh browser/DB. Test route phiên được thêm vào member-access suite, cần build Gateway rồi chạy.
- Tiếp theo: kiểm payload log/validation và retry body, vòng đời pause/resume/rest, hợp nhất hai điểm bắt đầu buổi; audit lịch theo ma trận; test service, build/deploy, browser/DB; sau đó Pose. Không coi goal đã đạt.

## Refactor completion pass — 2026-12-04

- Người dùng yêu cầu hoàn tất phần còn lại. Giữ nguyên mọi thay đổi sẵn có trong `docs/chuong-2/`; không sửa khu vực này.
- Phạm vi hiện tại: T71 (nền tảng 5 service), T79 (Playwright/audit), T78 (tài liệu ngoài Chương 2). T62 RustFS và T26/T27/T36/T28–T30 vẫn giữ blocker nếu thiếu điều kiện bên ngoài.
- Kiểm tra đầu tiên: build Progress/Notification/Catalog/Identity/Pose PASS trên Node 24.22.3 qua pnpm (có cảnh báo engine do shell ngoài đang Node 26.13.1); `check:boundaries` PASS; `check:contracts` PASS với 112 operation IDs và 5 AI handoff tests.
- T71 build nền tảng hiện PASS; integration: Progress 17/17 PASS, Notification 11/11 PASS, Gateway 10/10 PASS, Catalog pose-link targeted PASS. Identity suite còn lỗi thật ở limiter fallback (hai Identity instance dùng MemoryRateLimiter riêng nên 12/12 được phép thay vì 10/12) và các test sau đó bị nhiễm trạng thái; Pose lifecycle đã vượt lỗi thiếu `ws`/verifier fixture nhưng còn fail ở Nest LoggerModule của in-process Identity fixture.
- Root cause Catalog: public pose-link query không lọc link đã unassign; đã thêm lọc `exercise_id`, lifecycle PUBLISHED và enabled khi `publicOnly=true`.
- Đã thêm `ws@8.23.0` vào frontend devDependencies/lockfile và cập nhật Pose integration fixture dùng InternalVerifier T68.

## ADR 0031 — 2026-12-04

- Người dùng chốt: Gateway mỏng, bỏ lớp BFF và bỏ Passport. ADR 0031 ACCEPTED; ADR 0028/0029 ghi thay một phần; plan và TASKS thêm T80–T83 (R5b), T67 phụ thuộc T80 T83.
- T68 DONE (2026-12-04): Internal JWT cho 6 service và Gateway; bằng chứng ở TASKS mục T68. Test legacy chưa sửa và lỗi `Pose links` có sẵn chuyển T79.
- Thứ tự kế tiếp: T80 auth guard + Google `openid-client` 6.9.0 → T81 bảng định tuyến → T82 service Chat → T83 Pose WS/thống kê admin/xóa `bff/` → T67.

## T66 DONE — 2026-12-04

- Identity: access JWT 15 phút (`__Host-sg_at`) + refresh xoay vòng 7 ngày (`__Host-sg_rt`, bảng `refresh_tokens`, migration 007), `POST /api/v1/auth/refresh`, phát hiện dùng lại (audit `REFRESH_REUSED`), introspect nhận `{accessToken}`. Xóa `session-index.ts`.
- Gateway: BFF đọc hai cookie, tự refresh trước khi định tuyến (dedupe theo refresh token), proxy gộp `Set-Cookie`. Web giữ bản sao identity-client/resilience cho SSR.
- Kiểm nhẹ: Identity 18/18, BFF + Gateway 66/66, `bff-refresh` 1/1, contracts/boundaries, lint/typecheck chat-bff. NOT RUN: Playwright auth và `pose.test.mjs` (T79), Docker build, CI.
- Lệch ADR 0029: chưa dùng `@nestjs/passport`; Google vẫn qua `@auth/core` tại Gateway (xử lý cùng T67).
- Tiếp theo: T67 bỏ custom server Next.js.

## T65 DONE — 2026-12-04

- BFF chuyển vào Gateway (`backend/apps/gateway/src/bff`, `data/`); Web chỉ render UI + health, giữ bản sao identity-client cho SSR đến T66. Compose: Gateway nhận env BFF, mount secret Web tại /run/secrets và của mình tại /run/gateway; `scripts/prepare-compose-local.mjs` ghi lại gateway.env.
- Kiểm nhẹ: Gateway integration 10/10, BFF 60/60, contracts/boundaries, Playwright Workout 5/5 qua Gateway. NOT RUN: Playwright toàn bộ (T79), Docker build, CI.
- Tiếp theo: T66 Passport + access/refresh token xoay vòng.

## T64 DONE — 2026-12-04

- Người dùng chốt: mỗi task chỉ kiểm nhẹ (tối đa khoảng 5 phút), sửa toàn bộ Playwright một lượt ở T79.
- T64 DONE: `pnpm run test:gateway` 9/9 PASS, `check:boundaries` PASS; Playwright toàn bộ 50/55 qua Gateway, 5 ca UI chuyển T79. Commit cục bộ, chưa push. Chương 2 docx/vpp chưa commit (tách riêng).
- Tiếp theo: T65 chuyển route BFF sang module Gateway.

## T64 — hồi quy đầy đủ, lượt tiếp tục 2026-12-03 → 2026-12-04

- Đối chiếu lại workspace và thay đổi sẵn có; tiếp tục T64, chưa mở T65. Lượt thăm dò 54 ca (`.local/t64-round2-baseline.log`) dừng ở 4 FAIL/8 PASS/42 chưa chạy: CMS kiểm HTTP status của SSR streaming và locator thông báo trùng toast.
- CMS: kiểm trang bài chưa công bố bằng UI not-found + noindex (Next streaming có thể trả 200), vẫn giữ nguyên status/error assertions của API. Alias slug được kiểm cả destination bằng trình duyệt. Locator lưu bản nháp dựa vào vùng status trong form.
- Chat: khôi phục transcript trong bộ nhớ tab theo ADR 0023; giữ sidebar hội thoại, không đọc/ghi transcript vào localStorage và không xóa dữ liệu legacy của người dùng. Khôi phục chọn task, thông báo readiness/thiếu căn cứ/scoring policy/notices, references/trang/trích đoạn, lỗi owner và hủy/giữ input/401. Nút dừng và gửi có DOM key riêng để tránh bấm dừng vô tình submit lại. Thêm test legacy transcript không bị nạp sang phiên khác và không bị ghi đè. Đây là kiểm protocol bằng fixture, không nghiệm thu LLM/corpus T27.
- Public/Map: cập nhật test theo thư viện `/bai-tap`, phân trang 24 bài và bản đồ riêng có đăng nhập. Khôi phục danh sách nhóm cơ bằng HTML để dùng khi tắt JS/thiếu SVG mapping; sửa bàn phím mặt sau tra đúng node theo side. Đường dẫn quay về thư viện từ not-found sửa thành `/bai-tap`; Enter tìm kiếm hủy timer debounce còn treo.
- Đang chạy nhóm Auth/CMS + Chat + Public/Map trong `.local/t64-round2-current.log` (31 ca, có 2 ca media tùy chọn). Công cụ FFmpeg/Seaweed/ClamAV đã có sẵn; dự kiến chạy các ca media với `CMS_TEST_TOOLS=true` sau khi core đạt.
- Chưa commit/push; không thay đổi pipeline/model/corpus AI hoặc dữ liệu Compose.
- **Quyết định người dùng:** giữ sitemap hiện tại (trang chủ/đăng nhập/đăng ký), không mở rộng phạm vi công khai. Test sitemap đã đồng bộ quyết định này; không thay đổi source sitemap.
- **Bổ sung:** bỏ loading boundary của Map/Library để HTML SSR dùng được khi tắt JavaScript, sửa độ tương phản chữ; kiểm private page chuyển về đăng nhập khi không có phiên. Nhóm Notification/Progress hoàn tất thao tác bỏ qua onboarding trước khi điều hướng để tránh race; dashboard có tên vùng dữ liệu rõ cho trợ năng.
- **Đang xác minh cuối:** build Web PASS, Gateway integration 9/9 PASS (`.local/t64-round2-gateway.log`), contracts/boundaries PASS. Chạy **55 ca** với `CMS_TEST_TOOLS=true` trong `.local/t64-round2-full.log`. Auth/CMS core và 7/7 Chat đã PASS. Ca media đã chạy qua upload/scan/presigned private URL nhưng test cũ kỳ vọng auto-approve; đã sửa test để kiểm `PENDING` bị từ chối công bố 422 `MEDIA_NOT_APPROVED`, duyệt rõ ràng rồi công bố. Chờ lượt chạy lại ca này và kết quả các suite còn lại; chưa đóng T64.

## Refactor đồ án — tiếp tục T64, 2026-12-03

- **Phạm vi:** tiếp tục Gateway trung chuyển theo yêu cầu người dùng; T64 `IN_PROGRESS`. T62 đủ phần PostgreSQL; RustFS vẫn chờ chuyển media/version và IAM, không chặn đường trung chuyển này.
- **Đã kiểm:** build toàn workspace PASS; Gateway integration 9/9 PASS, có preload `infra/ops/runtime.cjs`; BFF Workout/Progress/Notification/Chat và client-IP 45/45 PASS; Auth/Google/client-IP 15/15 PASS; contracts và boundaries PASS. Máy host Node 26.13.1/pnpm 11.25.0 khác engine khai báo Node 24; Docker build Gateway/Web bằng Node 24.22.1 PASS.
- **Runtime local:** Web và Gateway healthy; chỉ Gateway publish `127.0.0.1:3100`. `/health/live`, `/health/ready`, `/dang-nhap` trả 200; `x-request-id=t64-compose-smoke` giữ nguyên qua Gateway/Web. Không xóa container/volume cũ.
- **Hoàn thiện:** bỏ nhánh `SMARTGYM_TEST_NO_GATEWAY` tạm trong fixture; thống nhất request id giữa runtime/pino/proxy, ghi đè header nội bộ do client gửi; đóng agent khi shutdown; thêm cấu hình mẫu và runbook Gateway.
- **Hồi quy UI:** đăng ký trả 202 phải giữ phản hồi yêu cầu xác minh email; đã sửa việc chuyển thẳng vào `/app`. Cập nhật thao tác test theo onboarding/menu/nhãn admin hiện có, giữ kiểm tra session/CSRF/role/owner và không lưu credential vào Web Storage. Đã sửa tooltip theme và khoảng cách navbar gây tràn ngang 320px theo đo DOM. Cả 5 ca Auth chính PASS trong lượt `.local/t64-resume-flows.log`.
- **C2 lịch/phiên tập:** bỏ `role=listitem` khỏi link buổi tập để giữ semantics link; thẻ buổi tập hiển thị múi giờ. Test tuần đếm link buổi tập thật thay vì đếm 7 ô ngày rỗng. Đồng bộ nhãn hủy/xung đột/trạng thái rỗng theo UI hiện có, giữ kiểm tra chồng lịch, version và ownership. Khôi phục bộ lọc ngày/múi giờ hiển thị và danh sách chương trình `?status=ARCHIVED` bị mất do redirect; thêm link mở danh sách sau lưu trữ. Hủy fetch mục tiêu khi dashboard unmount. Sửa wrap thẻ lịch và logo navbar khi zoom, tăng tương phản chữ/link trên nền sáng. Bộ Workout **5/5 PASS**, gồm tạo/sửa/lưu trữ, lịch tuần/đổi zone/dời/hủy, stale draft, owner/CSRF, 320–1440px/zoom 200%, axe và cô lập lỗi Workout. Đã xem ảnh `.local/browser-results/workout-calendar-mobile.png`.
- **Playwright cuối:** hồi quy chọn lọc **19/19 PASS** (`.local/t64-resume-flows.log`); toàn bộ nhóm Workout **5/5 PASS** (`.local/t64-c2-acceptance.log`, có 1 ca trùng lượt chọn lọc). Build Web cuối PASS (`.local/t64-c2-acceptance-build.log`). Lượt thăm dò 44 ca trước đó đã dừng sau 2 PASS/2 FAIL khi đang sửa UI; không coi phần chưa chạy là đạt. C2 còn audit UI/UX tổng thể; chưa đóng T64 và chưa chuyển T65.
- **Docker cuối:** image Web/Gateway đã build và khởi động healthy (`.local/t64-acceptance-image.log`, `.local/t64-acceptance-stack.log`). Smoke trang chủ/đăng nhập 320/640/1024/1440px không tràn ngang; HTTPS health/readiness/login trả 200 và giữ request-id. Gateway integration cuối 9/9 PASS (`.local/t64-resume-gateway-final.log`).
- **CI:** sửa job backend/BFF từ Ubuntu sang Windows vì `tests/helpers/postgres.mjs` chỉ hỗ trợ Windows x64; giữ các job build/lint/Docker trên Ubuntu. Parse YAML và kiểm runner/matrix Gateway PASS. CI GitHub NOT RUN; không coi cấu hình hợp lệ là CI xanh.
- **Tiếp theo:** kiểm đầy đủ các nhóm Playwright còn lại (CMS, Chat, Public và các ca UI ngoài lượt chọn lọc), hoàn tất audit UI/UX, rồi mới nghiệm thu T64/chuyển T65. T60 còn cổng CI, T61 còn review, T62 RustFS còn blocker riêng. Chưa commit/push.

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

### T87 — xác minh mới nhất
Gateway build PASS; member-access 7/7 PASS tại .local/training-audit-access-test.log; git diff --check theo các file T87 PASS. Cần tiếp tục audit và deploy theo ma trận, goal vẫn active.

### T87 — đợt vòng đời phiên
Đã sửa occurrence StartSession mở ActiveWorkoutSession thật, đóng băng payload retry, queue ETag session, pause dừng nghỉ, tiếp tục trước hoàn thành. Typecheck PASS; Docker Web/Gateway build PASS. test:workout đang chạy handle 48696. Deploy đang chạy; xem .local/training-audit-deploy.log và handle tool gần nhất. Tiếp theo xác nhận deploy/test rồi browser+DB; số liệu hiệp clamp/resume/timer còn phải audit. Goal chưa hoàn tất.
