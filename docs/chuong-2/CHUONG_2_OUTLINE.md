# Khung Chương 2: Phân tích và Thiết kế Hệ thống — SmartGym Web

> Bản refactor toàn diện bám sát 1:1 khung, cấu trúc bảng, cấu trúc biểu đồ và văn phong của đồ án mẫu [ĐỒ-ÁN-TỐT-NGHIỆP-2912.pdf](../references/ĐỒ-ÁN-TỐT-NGHIỆP-2912.pdf) theo kiến trúc **Microservices + Event-driven**.

## CHƯƠNG 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

### 2.1. Phân tích hệ thống
- **2.1.1. Xác định các tác nhân và chức năng**: `Bảng 2.1` (3 cột: `STT | Tác nhân | Hoạt động chính`).
- **2.1.2. Biểu đồ Use Case tổng quát**: `Hình 2.1` (`UC-01`) + `Bảng 2.2` (2 cột: `Use Case | Mô tả`).
- **2.1.3. Kịch bản các chức năng chính của hệ thống**: Phân nhóm theo tác nhân (`a.` Khách vãng lai + `UC-02`, `b.` Hội viên + `UC-03`, `c.` Quản trị viên CMS + `UC-04`), kèm 6 bảng kịch bản (`Bảng 2.3` → `Bảng 2.8`).
- **2.1.4. Biểu đồ lớp toàn hệ thống**: `a.` Xác định các lớp (trích danh từ), `b.` Xác định quan hệ số lượng giữa các lớp, `c.` Biểu đồ lớp thực thể pha phân tích (`Hình 2.5`: `CD-Analysis-Entity`).
- **2.1.5. Phân rã hệ thống theo miền chức năng**: 4 tiêu chí phân rã + `Bảng 2.9` (3 cột: `STT | Miền chức năng | Mô tả`).
- **2.1.6. Biểu đồ lớp chi tiết từng dịch vụ**: `a.` → `f.` cho 6 dịch vụ (`Hình 2.6` → `Hình 2.11`: `BCE-01` → `BCE-06`).
- **2.1.7. Biểu đồ hoạt động**: `a.` → `c.` (`Hình 2.12` → `Hình 2.14`: `AD-01` → `AD-03`).
- **2.1.8. Biểu đồ tuần tự**: `a.` → `d.` (`Hình 2.15` → `Hình 2.18`: `SD-PT-01` → `SD-PT-04`).

### 2.2. Thiết kế hệ thống
- **2.2.1. Thiết kế biểu đồ lớp thực thể**: `Hình 2.19` (`CD-Design-Entity` có `Composition`/`Aggregation`).
- **2.2.2. Thiết kế cơ sở dữ liệu**: Trình bày mô hình dữ liệu logic tổng thể và chiến lược Database-per-Service trên PostgreSQL 18 + kho bổ trợ (RustFS S3, Redis, RAG/Neo4j).
- **2.2.3. Thiết kế kiến trúc microservice**: Danh sách 9 service + `Hình 2.20` (`DEP-01`) + `Hình 2.21` (`PKG-01`) + `Bảng 2.10` (3 cột: `STT | Tên Service | Mô tả`).
- **2.2.4. Biểu đồ lớp pha thiết kế từng dịch vụ**: `a.` → `f.` cho 6 dịch vụ, mỗi dịch vụ gồm Biểu đồ lớp pha thiết kế (`Hình 2.22` → `Hình 2.27`: `CD-Design-01` → `CD-Design-06`) và **Khung thiết kế code chính tương ứng** (mô tả chi tiết lớp Controller, Service, Database/Worker).
- **2.2.5. Các microservice pattern sử dụng trong hệ thống**: Phân tích chi tiết 4 luồng Pattern cốt lõi kèm biểu đồ luồng (`Hình 2.28` → `Hình 2.31`: `SD-01`, `SD-04`, `SD-02`, `SD-03`) — gồm cả nhánh thành công và nhánh xử lý lỗi/rollback.
- **2.2.6. Thiết kế cơ sở dữ liệu từng dịch vụ**: Tách riêng 6 lược đồ ERD cho 6 dịch vụ (`Hình 2.32` → `Hình 2.37`: `ERD-Identity`, `ERD-Catalog`, `ERD-Workout`, `ERD-Progress`, `ERD-Pose`, `ERD-Notification`).
- **2.2.7. Giao tiếp giữa các service**: Phân tích cơ chế đồng bộ (`HTTPS mTLS` / `WSS`) và bất đồng bộ (`RabbitMQ AMQP + Outbox/Inbox`) + `Hình 2.38` (`COMM-01`).

### 2.3. Kết luận
