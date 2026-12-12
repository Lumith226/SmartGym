# Audit sẵn sàng production — SmartGym Web

Ngày audit: 2026-12-03. Nhánh: `SmartGym_Web` (HEAD `a3141b9`) cộng toàn bộ thay đổi chưa commit trong working tree.
Phạm vi: `frontend/`, `backend/apps/*`, `infra/`, `scripts/`, `tests/`, `.github/workflows/`, tài liệu `docs/planning` và `docs/guides`.
Phương pháp: đọc mã và cấu hình, chạy các lệnh kiểm tra đã có trong repo. Không sửa mã, không chạy Compose, không thử tải.

## 1. Kết luận

**Chưa sẵn sàng production.** Mức hiện tại phù hợp demo đồ án chạy trên một máy (Compose cục bộ).

Nền tảng bảo mật trong mã tốt hơn mức thường gặp ở đồ án: mTLS giữa các service, JWT RS256 ngắn hạn, argon2id, CSRF theo Origin cộng header, giới hạn tần suất lưu trong DB, migration có checksum và advisory lock, outbox/relay cho sự kiện, giới hạn body và timeout. Phần thiếu nằm ở việc chuyển hệ thống thành sản phẩm vận hành được:

1. Mã nguồn chưa ổn định trong Git: 133 file sửa (+10.636/−3.513 dòng) và 13 migration mới chưa commit.
2. Test đang đỏ (Catalog 5/10 fail) và CI không chạy trên các nhánh đang dùng.
3. Mốc M6 (artifact, hardening, load test, observability, diễn tập restore, release candidate: T28–T30) đều `TODO`. Cổng release T07 đang `BLOCKED`.
4. Chưa có đích triển khai thật: chỉ có Compose một máy, không HA, không backup, không ingress công khai với TLS hợp lệ, mail dùng Mailpit (hộp thư giả lập).
5. Thiếu yêu cầu pháp lý cho dữ liệu sức khỏe/cá nhân: chính sách quyền riêng tư, điều khoản, xóa và xuất dữ liệu tự phục vụ.

### Bảng điểm (0 = chưa có, 5 = đạt chuẩn production)

| Hạng mục | Điểm | Nhận xét ngắn |
|---|---|---|
| Kiến trúc và ranh giới service | 4 | 6 service NestJS + BFF, DB riêng từng service, kiểm tra import-boundary, hợp đồng OpenAPI/event đồng bộ |
| Bảo mật ứng dụng | 3.5 | mTLS, JWT, argon2id, CSRF tốt. Thiếu CSP/HSTS, rate limit sai sau proxy, JWKS không cache, chat lưu localStorage không theo user |
| Quản lý mã nguồn và release | 1 | Khối lượng lớn chưa commit, migration chưa vào Git, không có version/tag/changelog |
| Kiểm thử | 2.5 | Nhiều test tích hợp thật, nhưng Catalog đỏ, Workout/Progress/Pose không có test riêng trong service, CI chỉ chạy một phần |
| CI/CD | 1.5 | Workflow tốt về cấu trúc nhưng trigger `main/develop` không khớp nhánh làm việc, không publish image, không có CD, không quét bảo mật |
| Container và hạ tầng | 2 | Có giới hạn tài nguyên, healthcheck, non-root. Image một tầng chứa devDependencies, tag `latest`, không restart policy cho service chính, phụ thuộc thư mục repo bên cạnh |
| Dữ liệu (backup, migration, retention) | 1.5 | Migration an toàn khi chạy tiến. Không backup/restore, không down migration, không kế hoạch retention cho dữ liệu cá nhân |
| Observability | 2.5 | Có OTel, log JSON, Grafana LGTM, 4 alert. Mặc định tắt, Alertmanager không có kênh nhận, lỗi bị nuốt ở nhiều nơi |
| Hiệu năng và mở rộng | 1.5 | Chưa có load test. JWKS gọi lại mỗi request với TLS handshake mới. Migration chạy lúc khởi động service |
| Frontend và UX production | 3 | Typecheck sạch, có error/loading boundary, sitemap. Component rất lớn, thiếu CSP, một số dependency beta |
| Tuân thủ và pháp lý | 0.5 | Chưa có privacy policy, terms, consent, DSAR (xóa/xuất dữ liệu) |
| Tài liệu và vận hành | 3.5 | ADR, runbook, ma trận truy vết rất đầy đủ. Thiếu runbook sự cố production, SLO, on-call |

## 2. Bằng chứng kiểm tra đã chạy

Môi trường: Windows 11, Git Bash, Node v26.13.1 (repo yêu cầu `>=24 <25`, service yêu cầu đúng `24.22.1`; pnpm tự dùng Node 24.22.3 khi chạy script service), pnpm 11.25.0.

| Lệnh | Kết quả | Ghi chú |
|---|---|---|
| `pnpm run check:boundaries` | PASS | |
| `pnpm run check:contracts` | PASS | |
| `pnpm run lint:chat-bff` | PASS | Lint chỉ áp dụng cho `frontend/server/chat.mjs` |
| `pnpm run typecheck:chat-bff` | PASS | |
| `pnpm --filter @smartgym/backend build` | PASS | |
| `pnpm --filter @smartgym/web exec tsc --noEmit` | PASS | |
| `pnpm --filter @smartgym/notification test` | PASS | |
| `pnpm --filter @smartgym/identity test` | FAIL rồi PASS 18/18 | Lần đầu lỗi do biến môi trường máy `OPENSSL_CONF` trỏ tới file psqlODBC không tồn tại. Chạy lại khi bỏ biến này thì đạt |
| `pnpm run test:bff` | FAIL rồi PASS 9/9 | Cùng nguyên nhân `OPENSSL_CONF` |
| `pnpm --filter @smartgym/catalog test` | **FAIL 5/10** | Lỗi mã: `Migration checksum or sequence mismatch`, `relation "outbox_events" does not exist`. Test hạ phiên bản xóa migration 9–17 nhưng repo đã có migration 018 (chưa commit). Test chưa cập nhật theo schema mới |
| `pnpm audit --prod` | 5 lỗ hổng | 1 critical (`cross-spawn` qua eslint, chỉ dev), 1 high (`ws@8.22.0`, runtime của Web và Pose: DoS do pong không giới hạn), 3 moderate (`minimatch`, `glob`) |
| Compose full stack, Playwright, load test, restore | NOT RUN | Cần Docker, tài sản AI và thời gian. Ngoài phạm vi audit tĩnh |

Quét bí mật: `.env` được `.gitignore` bỏ qua. Không thấy khóa API hoặc private key trong mã đang theo dõi hay trong lịch sử Git (`git log --all -p`).

## 3. Phát hiện chi tiết

Mức độ: **P0** chặn phát hành, **P1** cần xong trước khi có người dùng thật, **P2** nên làm sớm sau phát hành.

### 3.1 Quản lý mã nguồn, build và release

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| SRC-1 | P0 | 133 file sửa chưa commit, nhiều file và thư mục mới chưa theo dõi (`services/`, `infra/compose.integrated.yaml`, `frontend/server/admin-users.mjs`, nhiều trang `frontend/app/**`). Chỉ có 11 commit trong lịch sử | `git status` | Chia thành các commit có nghĩa, review, merge. Đóng băng tính năng trước release |
| SRC-2 | P0 | 13 migration chưa vào Git: Catalog 013–018, Identity 005–006, Notification 003, Pose 003, Progress 002, Workout 005–006. Bản clone sẽ thiếu schema mà mã đang đòi (ví dụ `workout/src/main.ts` kiểm `version=6`) | `backend/apps/*/migrations` | Commit ngay. Thêm CI kiểm migration chạy từ DB trống và từ bản phát hành trước |
| SRC-3 | P1 | CI trigger `push: [main, develop]`, `pull_request: [main]`, nhưng nhánh làm việc là `SmartGym_Web` và nhánh mặc định remote là `SmartGym_Integrated`. CI gần như không chạy | `.github/workflows/ci.yml:3-8` | Thêm các nhánh thật hoặc đổi mô hình nhánh. Bật branch protection yêu cầu CI xanh |
| SRC-4 | P1 | Không có version, tag, changelog. Image tag cố định `:local`, không gắn commit/digest | `infra/compose.yaml` | Semantic version, tag Git, image `registry/smartgym-<svc>:<version>-<sha>`, SBOM (tài liệu OPERATIONS đã yêu cầu) |
| SRC-5 | P2 | Gốc repo chứa nhiều file nặng hoặc tạm: `*.docx`, `CHAPTER2_*.md`, `screenshot/`, `design-audit/`, `.vpp.bak_*` | gốc repo, `docs/chuong-2` | Chuyển tài liệu báo cáo đồ án ra repo hoặc thư mục riêng, dùng Git LFS cho file nhị phân |
| SRC-6 | P2 | `sonner: ^2.0.8` không pin như các dependency khác. `next-auth@5.0.0-beta.32` là bản beta | `frontend/package.json` | Pin chính xác. Đánh giá rủi ro khi dùng beta cho luồng đăng nhập Google |

### 3.2 Kiểm thử và CI

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| TST-1 | P0 | Catalog test đỏ 5/10 vì test hạ phiên bản không biết migration 018 | `backend/apps/catalog/test/catalog.test.cjs:162,227` | Cập nhật test (xóa thêm version 18 và các bảng tương ứng) hoặc viết lại theo cách không phụ thuộc danh sách cứng |
| TST-2 | P1 | Workout, Progress, Pose không có thư mục `test/` riêng. Test của chúng ở `tests/integration` nhưng CI không chạy (`test:workout`, `test:progress`, `test:pose`, `test:reminders`, `test:email`, `test:postgres`, Playwright) | `.github/workflows/ci.yml:85-98` | Thêm job tích hợp với service container PostgreSQL/RabbitMQ. Chạy Playwright trên artifact đã build |
| TST-3 | P1 | ESLint chỉ chạy trên một file (`frontend/server/chat.mjs`). Không lint frontend React và backend TS | `package.json` scripts `lint:chat-bff` | Lint toàn workspace (`eslint .` với cấu hình TS/React), thêm Prettier check |
| TST-4 | P1 | Test phụ thuộc OpenSSL hệ thống và dễ hỏng vì cấu hình máy (đã tái hiện với `OPENSSL_CONF`) | `backend/apps/identity/test/tls.cjs`, `tests/helpers` | Sinh chứng chỉ test bằng `node:crypto` hoặc xóa `OPENSSL_CONF` trong helper trước khi gọi `openssl` |
| TST-5 | P1 | Chưa có load test, chưa có test chịu lỗi (kill service, mất broker, DB chậm) ở mức hệ thống | T29 `TODO` | k6 hoặc Artillery cho các luồng chính, đặt ngưỡng p95 và tỉ lệ lỗi |
| TST-6 | P2 | Không đo coverage | | `node --test --experimental-test-coverage` hoặc c8, đặt ngưỡng tối thiểu cho service lõi |
| TST-7 | P2 | Không có quét bảo mật tự động (SAST, dependency, container image, secret scan) | CI | Dependabot/Renovate, `pnpm audit --prod` làm gate, Trivy cho image, gitleaks |

### 3.3 Bảo mật

Điểm mạnh đã xác minh trong mã:

- mTLS bắt buộc với allowlist fingerprint caller theo từng endpoint (`backend/apps/identity/src/app.ts:41-71`).
- JWT RS256 hạn 5 phút, khóa RSA ≥2048 bit, hỗ trợ xoay khóa qua `IDENTITY_PREVIOUS_JWKS_FILE` (`backend/apps/identity/src/modules/accounts/crypto.ts`).
- argon2id (m=19456, t=2), giới hạn 4 phép băm đồng thời, so sánh `timingSafeEqual`.
- Token email mã hóa AES-256-GCM có AAD, lưu hash.
- CSRF bằng Origin + `x-smartgym-csrf` + `sec-fetch-site`. Cookie `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`.
- Rate limit bằng upsert nguyên tử trong PostgreSQL, dùng chung giữa các replica, không lưu IP thô.
- SQL tham số hóa. `ORDER BY` lấy từ whitelist.
- Lỗi trả theo `application/problem+json`, không lộ stack.
- Media qua ClamAV và ffprobe trước khi công bố.

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| SEC-1 | P0 | Rate limit theo IP dùng `req.socket.remoteAddress`. Sau reverse proxy hoặc load balancer, mọi người dùng có chung một IP. Giới hạn 100 request mỗi 15 phút mỗi nhóm sẽ khóa toàn bộ người dùng | `frontend/server/auth.mjs` (`ip = req.socket.remoteAddress`), `frontend/server.mjs:58` | Đọc `X-Forwarded-For` chỉ khi đến từ proxy tin cậy (cấu hình danh sách CIDR), lấy IP client đúng vị trí |
| SEC-2 | P1 | Không có Content-Security-Policy và HSTS. Chỉ có `X-Frame-Options` cho một số route | `frontend/next.config.ts` | CSP có nonce (script inline `THEME_INIT_SCRIPT` ở `app/layout.tsx:42` cần nonce/hash), `Strict-Transport-Security`, `frame-ancestors 'none'` toàn site, `Permissions-Policy` mặc định |
| SEC-3 | P1 | `ws@8.22.0` có lỗ hổng high (DoS do pong không giới hạn), dùng ở runtime Web và Pose cho WebSocket phòng tập | `frontend/package.json`, `backend/apps/pose/package.json` | Nâng `ws` lên bản vá, chạy lại `pnpm audit --prod` |
| SEC-4 | P1 | Lịch sử chat lưu trong `localStorage` với khóa cố định `smartgym_user_chat_history_v1`, không gắn user và không xóa khi đăng xuất. Trên máy dùng chung, người sau thấy câu hỏi sức khỏe của người trước | `frontend/app/hoi-dap/chat-helpers.tsx:81-82`, `frontend/components/user-menu.tsx:91` | Gắn khóa theo userId hoặc lưu phía server. Xóa khi logout |
| SEC-5 | P1 | Web tự kết thúc TLS bằng chứng chỉ từ CA tự tạo (hạn 365 ngày, CA 1825 ngày), không có tự động gia hạn và cảnh báo hết hạn | `scripts/prepare-compose-local.mjs:41-48` | Production: ingress (Caddy/Traefik/NGINX hoặc LB đám mây) với chứng chỉ công khai (ACME). CA nội bộ dùng công cụ quản lý (step-ca, cert-manager) và cảnh báo trước hạn 30 ngày |
| SEC-6 | P1 | Bí mật nằm trong file trên đĩa (`.local/compose`) và `.env`. Không có kho bí mật, không quy trình xoay vòng | `infra/compose.yaml` (`env_file`, `/run/secrets`) | Docker/K8s secrets hoặc Vault/SOPS. Runbook xoay khóa ký JWT, mật khẩu DB, token RAG |
| SEC-7 | P2 | Redis không mật khẩu, không TLS (đang được che bởi mạng `internal: true`) | `infra/compose.yaml` (service `redis`) | Bật ACL/requirepass khi chuyển sang hạ tầng nhiều máy |
| SEC-8 | P2 | Catalog public lắng nghe HTTP (`http://catalog:3001`) trong khi các service khác dùng mTLS | `infra/compose.yaml` (`CATALOG_URL`), `backend/apps/catalog/src/main.ts` | Bật `CATALOG_REQUIRE_AUTH`/TLS cho đồng nhất, hoặc ghi rõ lý do trong ADR |
| SEC-9 | P2 | Tìm kiếm user dùng `LIKE '%q%'` không escape `%` và `_` | `backend/apps/identity/src/modules/accounts/identity.service.ts:235` | Escape ký tự đặc biệt hoặc dùng `pg_trgm` |
| SEC-10 | P2 | Phân quyền admin ở route `/admin` dựa trên một lần gọi Identity mỗi request trang, không có MFA cho tài khoản ADMIN | `frontend/server.mjs:115-125` | MFA (TOTP/WebAuthn) cho ADMIN, nhật ký đăng nhập admin |

### 3.4 Độ tin cậy và xử lý lỗi

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| REL-1 | P0 | Web bắt `uncaughtException` rồi tiếp tục chạy. Process ở trạng thái không xác định vẫn nhận request. Handler `exit` in stack trace và các log `SIGINT/SIGTERM RECEIVED` là mã gỡ lỗi còn sót | `frontend/server.mjs:18-28` | Log rồi `process.exit(1)` để orchestrator khởi động lại. Xóa log gỡ lỗi |
| REL-2 | P1 | Các service tạo Nest với `logger: false`. `ProblemFilter` đổi mọi lỗi không xác định thành 503 mà không ghi log. Hàm `main().catch` in một câu chung chung, bỏ nguyên nhân. Lỗi lập trình bị che thành "tạm thời không khả dụng" | `backend/apps/*/src/app.ts`, `backend/apps/identity/src/app.ts:22-37`, `backend/apps/*/src/main.ts` | Log có cấu trúc (pino) kèm requestId và lỗi đã redact. Phân biệt 500 (bug) và 503 (phụ thuộc lỗi). Alert theo tỉ lệ 5xx |
| REL-3 | P1 | Service chính (identity, catalog, workout, progress, notification, pose, web) không có `restart:`. Chỉ relay/worker có `restart: on-failure` | `infra/compose.yaml` | `restart: unless-stopped` hoặc dùng orchestrator có self-healing |
| REL-4 | P1 | Mỗi request có JWT đều gọi Identity lấy JWKS qua kết nối TLS mới (`agent: false`), không cache. Identity thành điểm lỗi đơn và nút cổ chai, độ trễ tăng thêm một vòng mTLS | `backend/apps/{workout,progress,pose,notification}/src/auth.ts`, `backend/apps/catalog/src/modules/admin/admin-auth.ts:96` | Cache JWKS theo `kid` (vài phút), làm mới khi gặp `kid` lạ, dùng keep-alive agent. Gom logic auth trùng lặp vào thư viện hợp đồng chung |
| REL-5 | P1 | Migration chạy trong lệnh khởi động container (`node dist/migrate.js && exec node dist/main.js`). Khi scale nhiều replica hoặc migration dài, mọi replica chờ khóa. Không có down migration, rollback phải dựa vào restore | `infra/compose.yaml` (các `command`) | Tách migration thành job chạy một lần trước rollout. Quy ước expand/contract. Kiểm migration trên bản sao dữ liệu thật |
| REL-6 | P2 | `requestTimeout = 10000` cho toàn bộ server Web. Upload video Pose hoặc media lớn qua BFF có thể bị cắt | `frontend/server.mjs:131` | Timeout riêng cho route upload, hoặc upload trực tiếp lên object storage bằng presigned URL |
| REL-7 | P2 | Kiểm tra schema bằng số phiên bản viết cứng trong `main.ts` (`version=6`) dễ lệch khi thêm migration | `backend/apps/workout/src/main.ts:12` | So với migration lớn nhất trong thư mục đã đóng gói |

### 3.5 Container và hạ tầng

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| INF-1 | P0 | Chỉ có Docker Compose trên một máy. Không có môi trường staging/production, không HA cho DB, broker, object storage. Tài liệu ghi đích hosting "cần xác nhận ở M6" | `docs/guides/OPERATIONS.md`, `infra/compose.yaml` | Chọn đích (VPS + Compose có giám sát, hoặc Kubernetes/managed). Tối thiểu: PostgreSQL managed hoặc có replica, backup tự động, ingress TLS, object storage có versioning |
| INF-2 | P0 | Mail dùng Mailpit, chỉ bắt thư để xem cục bộ. Email xác minh và đặt lại mật khẩu không tới người dùng thật | `infra/compose.yaml` (service `mail`) | Nhà cung cấp SMTP thật (SES, Postmark, SendGrid...) với SPF, DKIM, DMARC |
| INF-3 | P1 | Image một tầng: cài toàn bộ workspace kể cả devDependencies, chứa mã nguồn TS và package.json của mọi service. Image lớn và bề mặt tấn công rộng | `infra/docker/Dockerfile.*` | Multi-stage: build rồi `pnpm deploy --prod` sang image runtime (distroless hoặc slim), chỉ chứa `dist` và dependency production |
| INF-4 | P1 | Image không pin: `rustfs/rustfs:latest`, `ollama/ollama:latest`, `clamav/clamav:stable`, `axllent/mailpit:v1`, `postgres:18`, `rabbitmq:4.4` | `infra/compose.yaml` | Pin phiên bản cụ thể kèm digest `@sha256:` |
| INF-5 | P1 | Pose Engine và RAG được build/mount từ thư mục repo bên cạnh (`../../SmartGym`, `../../smart-gym-ai/...`) và model trong `%USERPROFILE%/.ollama` | `infra/compose.yaml` (`pose-engine`, `rag`, `ollama`) | Đóng gói thành image có version và model digest, lưu trong registry hoặc artifact store |
| INF-6 | P2 | `Dockerfile.web` khai báo `EXPOSE 3000` nhưng chạy cổng 3100 | `infra/docker/Dockerfile.web` | Sửa cho khớp |
| INF-7 | P2 | Một PostgreSQL riêng cho mỗi service (6 instance), mỗi instance 768 MB. Chi phí và vận hành cao khi chưa có quy mô | `infra/compose.yaml` | Một cluster với database và role riêng mỗi service vẫn giữ ranh giới sở hữu dữ liệu |

### 3.6 Dữ liệu, backup và phục hồi

| ID | Mức | Phát hiện | Khắc phục |
|---|---|---|---|
| DAT-1 | P0 | Không có cơ chế backup cho 6 DB, object storage (media, video Pose), RabbitMQ. Chưa diễn tập restore (T29 `TODO`) | `pg_dump` hoặc WAL archiving (pgBackRest/wal-g) theo lịch, lưu ngoài máy, mã hóa. Đặt RPO/RTO. Diễn tập restore định kỳ và ghi bằng chứng |
| DAT-2 | P1 | Chưa có chính sách lưu giữ cho video tập luyện, log, audit, outbox đã publish, snapshot feed (tài liệu ghi "chưa có purge tự động") | Job dọn dẹp theo thời hạn đã công bố với người dùng |
| DAT-3 | P1 | Không có seed/bootstrap admin đầu tiên được mô tả cho production (README nói tài khoản cần chuẩn bị riêng) | Lệnh `admin` một lần có kiểm toán, không dùng mật khẩu mặc định |

### 3.7 Observability và vận hành

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| OBS-1 | P1 | Telemetry mặc định tắt (`OTEL_SDK_DISABLED=true`). Stack quan sát chạy theo profile tùy chọn, giữ dữ liệu 3 ngày | `infra/compose.yaml` | Bật mặc định ở production, giữ dữ liệu ≥14–30 ngày |
| OBS-2 | P1 | Alertmanager có receiver `local` không có kênh gửi. Cảnh báo không tới ai | `infra/ops/alertmanager.yaml` | Thêm email/Telegram/Slack. Chỉ định người trực |
| OBS-3 | P1 | Chỉ có 4 alert (telemetry mất, 5xx, latency, outbox trễ). Thiếu: DB đầy/kết nối, disk, chứng chỉ sắp hết hạn, queue/DLQ, worker heartbeat, backup thất bại, tỉ lệ đăng nhập thất bại | `infra/ops/alerts.yaml` | Bổ sung theo SLO |
| OBS-4 | P1 | Chưa có SLO, error budget, runbook sự cố (ai làm gì khi DB down, khi lộ khóa) | `docs/guides/OPERATIONS.md` | Viết SLO cho luồng chính (đăng nhập, thư viện, lưu buổi tập) và runbook theo từng alert |
| OBS-5 | P2 | Healthcheck readiness có, nhưng không có endpoint metrics nghiệp vụ (số buổi tập, job Pose lỗi...) | | Thêm metric nghiệp vụ vào dashboard |

### 3.8 Frontend

| ID | Mức | Phát hiện | Vị trí | Khắc phục |
|---|---|---|---|---|
| FE-1 | P1 | Component rất lớn: `workout-planner.tsx` 1887 dòng, `pose-studio.tsx` 1878, `fitness-tools.tsx` 1264, `chat.tsx` 1134. Khó review, khó test, dễ lỗi | `frontend/components`, `frontend/app` | Tách theo tính năng, đưa logic ra hook/store có unit test |
| FE-2 | P1 | Router BFF viết tay trong một hàm (`server.mjs`), chuỗi `if` theo path. Dễ sót kiểm tra khi thêm route | `frontend/server.mjs:42-128` | Bảng route khai báo với middleware dùng chung (auth, CSRF, body limit, log) |
| FE-3 | P2 | Không có test unit/component cho React. Playwright có nhưng không chạy trong CI | `tests/browser` | Vitest + Testing Library cho component chính. Chạy Playwright và axe trong CI |
| FE-4 | P2 | Chưa đo Web Vitals/bundle size. `body-map-3d`, `motion`, nhiều trang client lớn | | `@next/bundle-analyzer`, Lighthouse CI với ngưỡng |
| FE-5 | P2 | Chưa có công cụ báo lỗi phía client (Sentry hoặc tương đương) | | Báo lỗi client có redact dữ liệu cá nhân |

### 3.9 Tuân thủ và pháp lý

Ứng dụng xử lý email, hồ sơ, chỉ số cơ thể, video tập luyện và câu hỏi sức khỏe. Với người dùng tại Việt Nam, đây là dữ liệu cá nhân, một phần có thể là dữ liệu nhạy cảm theo quy định bảo vệ dữ liệu cá nhân hiện hành. Cần người có chuyên môn pháp lý xác nhận phạm vi áp dụng.

| ID | Mức | Phát hiện | Khắc phục |
|---|---|---|---|
| LEG-1 | P0 | Không có trang Chính sách quyền riêng tư và Điều khoản sử dụng (tìm trong `frontend/app` không thấy) | Soạn và hiển thị khi đăng ký, lưu phiên bản đã đồng ý |
| LEG-2 | P0 | Không có đồng ý rõ ràng cho xử lý video và dữ liệu sức khỏe, và cho gửi dữ liệu tới nhà cung cấp AI đám mây (Gemini, Qwen khi bật) | Màn hình đồng ý riêng, có thể rút lại. Mặc định chỉ dùng model cục bộ khi chưa đồng ý |
| LEG-3 | P1 | Không có tự xóa tài khoản và xuất dữ liệu cho người dùng (chỉ admin xóa mềm) | API `DELETE /api/v1/me` và export, lan truyền xóa qua sự kiện tới mọi service sở hữu dữ liệu |
| LEG-4 | P2 | Nội dung tư vấn tập luyện/AI cần cảnh báo y tế | Disclaimer ở Hỏi đáp và Phòng tập |

## 4. Lộ trình đề xuất

### Giai đoạn 0: ổn định mã nguồn (1–3 ngày)

1. Commit toàn bộ thay đổi theo nhóm, trước hết là 13 migration (SRC-1, SRC-2).
2. Sửa Catalog test (TST-1). Sửa helper OpenSSL (TST-4).
3. Sửa trigger CI cho nhánh thật, bật branch protection (SRC-3).
4. Nâng `ws`, pin `sonner` (SEC-3, SRC-6).
5. Sửa `uncaughtException` và xóa log gỡ lỗi (REL-1).

Tiêu chí xong: `git status` sạch, CI xanh trên nhánh chính, `pnpm audit --prod` không còn high/critical ở runtime.

### Giai đoạn 1: chặn rủi ro an ninh và dữ liệu (1–2 tuần)

1. IP client qua proxy tin cậy (SEC-1).
2. CSP, HSTS (SEC-2). Chat localStorage theo user và xóa khi logout (SEC-4).
3. Log lỗi có cấu trúc, phân biệt 500/503 (REL-2).
4. Cache JWKS và gom auth chung (REL-4).
5. Backup tự động, diễn tập restore một lần có biên bản (DAT-1).
6. SMTP thật với SPF/DKIM/DMARC (INF-2).
7. Privacy policy, terms, màn hình đồng ý (LEG-1, LEG-2).

### Giai đoạn 2: hạ tầng và phát hành (2–3 tuần, tương ứng T28)

1. Dockerfile multi-stage, image có version và digest, đẩy lên registry (INF-3, INF-4, SRC-4).
2. Đóng gói Pose Engine, RAG và model thành artifact (INF-5).
3. Chọn đích triển khai, dựng staging giống production, ingress TLS công khai (INF-1, SEC-5).
4. Kho bí mật và runbook xoay khóa (SEC-6).
5. Tách migration thành job trước rollout (REL-5). `restart` policy (REL-3).
6. CD: build → staging tự động → production có phê duyệt, có rollback theo version.

### Giai đoạn 3: hardening và nghiệm thu (2 tuần, tương ứng T29–T30)

1. Load test các luồng chính, đặt ngưỡng p95 và tỉ lệ lỗi (TST-5).
2. Bật telemetry mặc định, kênh alert, bổ sung alert và SLO, runbook sự cố (OBS-1..4).
3. Chạy toàn bộ test tích hợp và Playwright trong CI (TST-2, FE-3). Lint toàn workspace (TST-3).
4. Quét bảo mật tự động và pentest nhẹ theo OWASP ASVS L1 (TST-7).
5. Xóa/xuất dữ liệu tự phục vụ (LEG-3). MFA cho admin (SEC-10).
6. Release candidate, kiểm thử chấp nhận, tag phiên bản.

### Sau phát hành

Tách component lớn (FE-1), router BFF khai báo (FE-2), coverage (TST-6), Web Vitals (FE-4), báo lỗi client (FE-5), gom PostgreSQL (INF-7), chính sách lưu giữ (DAT-2).

## 5. Checklist cổng production

- [ ] Working tree sạch, mọi migration trong Git, phiên bản được tag
- [ ] CI xanh trên nhánh phát hành: build, lint toàn bộ, unit, integration, contract, E2E, audit, image scan
- [ ] Image multi-stage, pin digest, có SBOM, lưu trong registry
- [ ] Staging giống production, deploy và rollback theo version đã diễn tập
- [ ] Ingress TLS công khai, HSTS, CSP, IP client đúng sau proxy
- [ ] Bí mật trong kho bí mật, có runbook xoay vòng
- [ ] Backup tự động ngoài máy, restore đã diễn tập trong RTO
- [ ] Telemetry bật, alert có người nhận, SLO và runbook sự cố
- [ ] Load test đạt ngưỡng đã chốt
- [ ] SMTP thật, SPF/DKIM/DMARC đạt
- [ ] Privacy policy, terms, consent cho video, sức khỏe và AI đám mây, xóa/xuất dữ liệu
- [ ] Các task `BLOCKED` (T07, T27, T36) được giải quyết hoặc tính năng tương ứng tắt bằng cờ khi phát hành
