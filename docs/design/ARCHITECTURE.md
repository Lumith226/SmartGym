# Kiến trúc hệ thống SmartGym Web

Tài liệu liên quan: [yêu cầu sản phẩm](PRD.md) · [ranh giới service](SERVICE_BOUNDARIES.md) · [dữ liệu](DATABASE.md) · [bảo mật](SECURITY.md) · [hợp đồng API](../api/openapi.yaml) · [quyết định kiến trúc](../adr/README.md)

## 1. Tổng quan

SmartGym Web theo kiến trúc microservices. Trình duyệt chỉ nói chuyện với một cổng vào HTTPS. Mỗi service sở hữu dữ liệu của mình và giao tiếp với service khác qua API hoặc sự kiện.

```mermaid
flowchart LR
    B["Trình duyệt"] -->|HTTPS| E["Edge (Nginx)<br/>TLS, giới hạn tải"]
    E --> G["Gateway (NestJS)<br/>phiên, CSRF, định tuyến"]
    G --> W["Web (Next.js)"]
    G --> I["Identity"]
    G --> C["Catalog"]
    G --> WO["Workout"]
    G --> P["Progress"]
    G --> N["Notification"]
    G --> CH["Chat"]
    G --> PO["Pose"]
    G --> PE["Pose engine (FastAPI, ONNX)"]
    CH --> R["RAG (FastAPI)"]
    R --> O["Ollama / nhà cung cấp mô hình"]
    PO --> PE
    I & C & WO -->|outbox| MQ["RabbitMQ"]
    MQ --> N
    C --> S["Object storage (RustFS)"]
    PO --> S
```

## 2. Thành phần

| Thành phần | Công nghệ | Trách nhiệm | Dữ liệu |
|---|---|---|---|
| Edge | Nginx | Cổng công khai duy nhất, TLS, giới hạn tốc độ cho API và đăng nhập | Không |
| Gateway | NestJS | Cookie phiên, refresh token, CSRF, đăng nhập Google, định tuyến, timeout và circuit breaker | Redis |
| Web | Next.js | Giao diện người dùng và trang quản trị | Không |
| Identity | NestJS | Tài khoản, xác minh email, phiên, phân quyền | PostgreSQL |
| Catalog | NestJS | Bài tập, nhóm cơ, kế hoạch mẫu, CMS, media | PostgreSQL, object storage |
| Workout | NestJS | Kế hoạch, lịch tập, buổi tập, nhắc lịch phát sinh | PostgreSQL |
| Progress | NestJS | Nhật ký, chỉ số cơ thể, dinh dưỡng, thống kê | PostgreSQL |
| Notification | NestJS | Hộp thư thông báo, tùy chọn, gửi email | PostgreSQL |
| Pose | NestJS | Tải video, phiên tập trực tiếp, kết quả phân tích | PostgreSQL, object storage |
| Pose engine | FastAPI, ONNX | Ước lượng tư thế, đếm rep | Không |
| Chat | NestJS | Hội thoại hỏi đáp, kiểm quyền và nguồn trả lời | PostgreSQL, Redis |
| RAG | FastAPI | Truy xuất kho tri thức và sinh câu trả lời | Kho tri thức |

Bảy service dữ liệu dùng chung một máy chủ PostgreSQL nhưng mỗi service có database và tài khoản riêng. Toàn bộ chạy bằng Docker Compose ([infra/compose.yaml](../../infra/compose.yaml)). Giám sát dùng Grafana OTel LGTM và Alertmanager.

## 3. Xác thực và bảo mật giữa các thành phần

- Access token (JWT, 15 phút) và refresh token xoay vòng nằm trong cookie `HttpOnly` ([ADR 0029](../adr/0029-auth-tokens-and-rate-limit.md)).
- Gateway kiểm chữ ký token, hỏi Identity trạng thái phiên (cache tối đa 30 giây), rồi ký token nội bộ cho service đích. Cookie không đi tới service ([ADR 0031](../adr/0031-thin-gateway-without-bff.md)).
- Kết nối nội bộ dùng HTTPS, phần lớn là mTLS. Mỗi service tự kiểm quyền sở hữu bản ghi.
- Chi tiết: [bảo mật](SECURITY.md).

## 4. Hợp đồng

- API đồng bộ: [OpenAPI](../api/openapi.yaml). Bảng định tuyến của Gateway: [routes.ts](../../backend/apps/gateway/src/routing/routes.ts).
- Sự kiện: [events.yaml](../api/events.yaml). Producer ghi outbox cùng giao dịch nghiệp vụ; consumer chống xử lý trùng bằng inbox; thông điệp lỗi vào dead-letter queue.
- Không service nào đọc database của service khác.

## 5. Luồng chính

### Đặt lịch và nhắc lịch

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant G as Gateway
    participant W as Workout
    participant Q as RabbitMQ
    participant N as Notification
    U->>G: Tạo lịch tập
    G->>W: Chuyển tiếp kèm token nội bộ
    W->>W: Ghi lịch và outbox (chặn trùng giờ)
    W-->>U: Lịch mới
    W->>Q: Sự kiện lịch thay đổi
    Q->>N: Giao sự kiện
    N->>N: Chống trùng, lập thông báo nhắc
```

### Phân tích video tập

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant P as Pose
    participant S as Object storage
    participant E as Pose engine
    participant R as Progress
    U->>P: Xin quyền tải video
    U->>S: Tải video trực tiếp
    P->>E: Phân tích
    E-->>P: Số rep và lỗi tư thế
    P-->>U: Kết quả
    U->>R: Lưu vào nhật ký
    R->>P: Đọc kết quả, kiểm đúng chủ sở hữu
```

## 6. Cấu trúc mã nguồn

```text
frontend/        Next.js
backend/apps/    identity, catalog, workout, progress, notification, pose, chat, gateway
backend/libs/    thư viện kỹ thuật dùng chung
services/kb_rag/ dịch vụ RAG
infra/           Docker Compose, Dockerfile, cấu hình hạ tầng
tests/           kiểm thử hợp đồng, hệ thống, trình duyệt
docs/            tài liệu
```
