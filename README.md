> **SmartGym_Final** · Dùng [hướng dẫn cài đặt và khởi động](docs/guides/SMARTGYM_FINAL.md) cho bản hợp nhất. Hướng dẫn cũ bên dưới chỉ áp dụng cho phiên bản tương ứng.

# SmartGym Web

SmartGym là nền tảng web tập luyện tiếng Việt: tra cứu bài tập theo nhóm cơ, lập kế hoạch và lịch tập, theo dõi tiến độ, tập cùng AI qua camera và hỏi đáp kiến thức tập luyện.

## Tính năng

| Nhóm | Nội dung |
|---|---|
| Bài tập | Thư viện có bộ lọc, hướng dẫn thực hiện, bản đồ cơ thể |
| Kế hoạch và lịch | Kế hoạch mẫu, tự tạo kế hoạch, xếp lịch, ghi buổi tập |
| Phòng tập AI | Phân tích tư thế qua camera hoặc video, đếm rep, chỉ lỗi |
| Tiến độ | Nhật ký, kỷ lục, cân nặng, dinh dưỡng, công cụ tính |
| Hỏi đáp | Trợ lý trả lời dựa trên kho tri thức |
| Tài khoản | Đăng ký, xác minh email, đăng nhập Google, thông báo |
| Quản trị | Quản lý nội dung, người dùng, nhập xuất dữ liệu, nhật ký thao tác |

## Kiến trúc

```mermaid
flowchart LR
    B["Trình duyệt"] --> E["Nginx"] --> G["Gateway"]
    G --> W["Web (Next.js)"]
    G --> S["Identity · Catalog · Workout · Progress · Notification · Pose · Chat"]
    S --> D[("PostgreSQL · Redis · RabbitMQ · RustFS")]
    S --> AI["Pose engine · RAG"]
```

Chi tiết ở [kiến trúc hệ thống](docs/design/ARCHITECTURE.md).

## Công nghệ

Next.js, React, TypeScript, Tailwind CSS · NestJS · FastAPI, ONNX Runtime · PostgreSQL, Redis, RabbitMQ · Docker Compose. Phiên bản cụ thể: [tech stack](docs/guides/TECH_STACK.md).

## Chạy trên máy mới

Làm theo [hướng dẫn cài đặt bằng Docker](docs/guides/GETTING_STARTED.md), rồi mở `https://127.0.0.1:3100`. Bản clone có mã nguồn và migration; tài khoản, dữ liệu bài tập, media và model AI cần chuẩn bị riêng.

## Cấu trúc repository

| Thư mục | Nội dung |
|---|---|
| [frontend/](frontend/) | Giao diện người dùng và quản trị |
| [backend/apps/](backend/apps/) | Gateway và các service NestJS |
| [services/](services/) | Dịch vụ RAG |
| [infra/](infra/) | Docker Compose, Dockerfile, cấu hình hạ tầng |
| [scripts/](scripts/) | Chuẩn bị cấu hình, kiểm tra hợp đồng, vận hành |
| [tests/](tests/) | Kiểm thử hợp đồng, hệ thống, trình duyệt |
| [docs/](docs/README.md) | Tài liệu |
