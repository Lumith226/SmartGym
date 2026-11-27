# Tech Stack chi tiết — SmartGym Web

Tài liệu tổng hợp toàn bộ công nghệ, framework, thư viện và hạ tầng đi kèm của **SmartGym Web**, trích xuất từ các manifest (`package.json`), lockfile AI (`infra/ai/*.lock.txt`) và cấu hình hạ tầng (`infra/compose.yaml`).

> Xem bằng chứng kiểm tra phiên bản theo từng mốc tại [TECHNOLOGY_VERSIONS.md](TECHNOLOGY_VERSIONS.md) và kiến trúc tổng thể tại [ARCHITECTURE.md](../design/ARCHITECTURE.md).

---

## 1. Frontend & Web BFF (`frontend/`)

| Nhóm | Công nghệ / Thư viện | Phiên bản | Vai trò |
|---|---|---|---|
| **Framework & Runtime** | **Next.js** (App Router) | `16.4.5` | Framework Web SSR/CSR và tầng BFF (`frontend/server/*.mjs`) |
| | **React / React DOM** | `19.3.1` | Thư viện xây dựng giao diện người dùng |
| | **TypeScript** | `5.9.3` | Ngôn ngữ lập trình chính |
| | **Node.js** | `24.22.1` | Runtime cho Next.js và custom BFF server (`server.mjs`) |
| **UI & Styling** | **Tailwind CSS** (`@tailwindcss/postcss`) | `4.3.5` | Framework CSS tiện ích |
| | **Radix UI** (`react-dialog`, `react-dropdown-menu`, `react-slot`) | `1.3.1` / `2.2.1` / `1.5.0` | Component headless chuẩn accessibility |
| | **Lucide React** | `1.70.0` | Bộ icon vector |
| | **Motion** | `14.10.1` | Hiệu ứng chuyển động UI |
| | `clsx`, `tailwind-merge`, `class-variance-authority` | `2.1.1` / `3.7.0` / `0.7.1` | Quản lý biến thể class CSS |
| **State & Form** | **Zustand** | `5.1.0` | Quản lý state phía client |
| | **React Hook Form** + `@hookform/resolvers` | `7.91.0` / `7.0.3` | Quản lý biểu mẫu |
| | **Zod** | `4.6.7` | Validate dữ liệu form phía client |
| **Auth, API & Thời gian** | **NextAuth (`next-auth`)** + `@auth/core` | `5.0.0-beta.32` / `0.41.3` | Hỗ trợ luồng OAuth (Google) |
| | **jose** | `6.2.17` | Xử lý JWT / JWKS phía BFF |
| | **ws** | `8.22.0` | Proxy WebSocket (WSS) cho phòng tập AI Live |
| | **AJV** + `ajv-formats` | `8.20.0` / `3.0.1` | Validate hợp đồng API OpenAPI tại runtime |
| | `@js-temporal/polyfill` | `0.5.1` | Xử lý ngày giờ và múi giờ IANA |

---

## 2. Backend Core — 6 Microservices (`backend/apps/*`)

Gồm 6 service độc lập theo kiến trúc Nest CLI Monorepo: `identity`, `catalog`, `workout`, `progress`, `notification`, `pose`.

| Nhóm | Công nghệ / Thư viện | Phiên bản | Vai trò |
|---|---|---|---|
| **Framework & Runtime** | **NestJS** (`@nestjs/core`, `common`, `platform-express`) | `12.4.0` | Framework backend theo kiến trúc module |
| | **Nest CLI** (Monorepo Mode) | `12.0.13` | Build độc lập từng service trong monorepo |
| | **Node.js** / **TypeScript** | `24.22.1` / `5.9.3` | Runtime và ngôn ngữ lập trình |
| | **RxJS** / `reflect-metadata` | `7.8.2` / `0.2.2` | Thư viện nền tảng của NestJS |
| **Database & SQL** | **node-postgres (`pg`)** | `8.23.1` | Kết nối PostgreSQL bằng SQL thuần và migration SQL (không dùng ORM) |
| | **PGlite** (`@electric-sql/pglite`) | `0.5.15` | PostgreSQL nhúng phục vụ kiểm thử cục bộ (dev) |
| **Giao tiếp & Hàng đợi** | **amqplib** | `2.2.1` | Giao tiếp RabbitMQ (Outbox/Inbox relay tại `identity`, `catalog`, `workout`, `notification`) |
| | **ws** | `8.22.0` | WebSocket server cho `pose` live session |
| | **Node HTTPS + mTLS** | Built-in | Xác thực chứng chỉ hai chiều giữa BFF và các service nội bộ |
| **Lưu trữ & Tiện ích** | **AWS SDK S3** (`@aws-sdk/client-s3`, `s3-request-presigner`) | `3.1161.0` | Upload và cấp Presigned URL cho media/video (`catalog`, `pose`) |
| | **Nodemailer** | `10.3.1` | Gửi email xác minh, đặt lại mật khẩu và nhắc lịch (`notification`) |
| | **AJV** + `ajv-formats` | `8.20.0` / `3.0.1` | Validate payload theo hợp đồng OpenAPI |
| | `@js-temporal/polyfill` | `0.5.1` | Xử lý lịch tập, DST và múi giờ IANA (`workout`, `progress`) |

---

## 3. Backend AI Services — 2 Engine Python (`pose-engine`, `rag`)

| Service | Công nghệ / Thư viện | Phiên bản | Vai trò |
|---|---|---|---|
| **Pose Analysis Engine** | **FastAPI** + **Uvicorn** | `0.162.0` / `0.54.0` | API và WebSocket suy luận tư thế |
| | **ONNX Runtime** (CPU / DirectML / CUDA 12.8) | `1.31.1` (CPU) / `1.26.0` (CUDA) | Chạy model **RTMPose** nhận diện khung xương và tính góc khớp |
| | **NumPy** / **Pillow** / **Pydantic** | `2.0.2` / `11.3.0` / `2.14.3` | Xử lý khung hình, toán học góc khớp và validate schema |
| **RAG Chatbot Service** | **FastAPI** + **Uvicorn** | `0.162.0` / `0.54.0` | API `/v1/chatbot` truy xuất tri thức và sinh câu trả lời |
| | **Ollama** / **Gemini API** | `latest` | LLM sinh câu trả lời (cục bộ hoặc đám mây) |
| | **Neo4j** (Python driver) | `6.4.1` | Graph database tùy chọn cho tri thức thể hình |
| | **HTTPX** / **Pydantic** | `0.28.1` / `2.14.2` | Gọi HTTP bất đồng bộ và validate DTO |

---

## 4. Giao tiếp API & Đồng bộ sự kiện

| Lớp giao tiếp | Giao thức / Cơ chế | Bảo mật & Hợp đồng |
|---|---|---|
| **Browser ↔ Web BFF** | HTTPS REST/JSON + WebSocket (WSS cho Pose Live) | Cookie `__Host-sg_session` (`HttpOnly`, `Secure`, `SameSite=Lax`), kiểm tra Origin/CSRF |
| **Web BFF ↔ Services** | HTTPS REST/JSON + WSS (chuyển tiếp Pose Live) | **mTLS** hai chiều + đổi session thành **JWT ngắn hạn** (TTL tối đa 5 phút) qua Identity |
| **Service ↔ Service (Đồng bộ)** | HTTPS REST/JSON | **mTLS** + kiểm tra quyền caller và ownership (`sub`) |
| **Service ↔ Service (Bất đồng bộ)** | **RabbitMQ** (AMQP topic exchange) | **Outbox Pattern** (`identity`, `catalog`, `workout`) + **Inbox Pattern** (`notification`) |
| **Đặc tả & Kiểm soát hợp đồng** | **OpenAPI** ([openapi.yaml](../api/openapi.yaml)) | Validate runtime bằng **AJV** và kiểm tra tự động qua `check:contracts`, `check:boundaries` |

---

## 5. Hạ tầng, Lưu trữ, Giám sát & Kiểm thử đi kèm

| Nhóm | Công nghệ | Phiên bản / Image | Vai trò |
|---|---|---|---|
| **Cơ sở dữ liệu** | **PostgreSQL** (`btree_gist`) | `postgres:18` (`18.6`) | 6 DB tách biệt theo service; `btree_gist` chặn chồng lịch tập nguyên tử |
| | **Redis** | `redis:8.2-alpine` (client `6.3.1`) | Hạ tầng cache |
| **Message Broker** | **RabbitMQ** | `rabbitmq:4.4` (`4.4.0`) | Điều phối sự kiện bất đồng bộ giữa các service |
| **Object Storage & Media** | **RustFS** (S3-compatible) | `rustfs/rustfs:latest` | Lưu trữ media bài tập (`catalog-objects`) và video (`pose-objects`) |
| | **ClamAV** & **FFmpeg** | `clamav/clamav:stable` | Quét mã độc và kiểm tra metadata media upload |
| **Email (Local/Dev)** | **Mailpit** | `axllent/mailpit:v1` | Hộp thư cục bộ kiểm tra email xác minh và nhắc lịch |
| **Giám sát (Observability)** | **OpenTelemetry** (`@opentelemetry/api`, `auto-instrumentations-node`) | `1.10.0` / `0.83.1` | Thu thập trace, metric và log |
| | **Grafana OTEL-LGTM** (Loki, Grafana, Tempo, Mimir) | `grafana/otel-lgtm:0.34.0` | Dashboard giám sát tập trung |
| | **Prometheus Alertmanager** | `prom/alertmanager:v0.28.1` | Quản lý cảnh báo hệ thống |
| **Container & Quản lý gói** | **Docker & Docker Compose** | Compose v2 (`gpus: all`) | Đóng gói và điều phối toàn bộ stack (CPU / CUDA / Vulkan) |
| | **pnpm Workspaces** | Monorepo | Quản lý dependency và lockfile tập trung |
| **Kiểm thử & Chất lượng mã** | **Playwright** | `1.65.0` | Kiểm thử E2E trình duyệt (Chromium) |
| | **Node Test Runner** (`node --test`) | Built-in Node 24 | Kiểm thử contract, integration, system |
| | **axe-core** | `4.11.4` | Kiểm thử khả năng tiếp cận (WCAG 2.2) |
| | **Swagger Parser** | `13.1.0` | Kiểm tra tính hợp lệ của `openapi.yaml` |
| | **ESLint** / **Prettier** | `10.10.0` / `3.9.6` | Kiểm tra chuẩn mã nguồn và định dạng |
