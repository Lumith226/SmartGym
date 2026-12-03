# Handoff: Đối chiếu và Chỉnh sửa Mã nguồn theo Tài liệu PTTKHT (Chương 2)

Tài liệu này dùng để bàn giao ngữ cảnh sang phiên làm việc mới nhằm kiểm tra, đối chiếu và chỉnh sửa mã nguồn `SmartGym_Web` cho khớp với bộ tài liệu **Phân tích và Thiết kế Hệ thống (Chương 2)** đã chốt.

---

## 1. Tài liệu chuẩn cần đọc đầu tiên
1. `AGENTS.md` (quy tắc làm việc, ranh giới frontend/backend, quy trình kiểm thử và runtime AI).
2. `docs/chuong-2/CHUONG_2_FULL.md` (nguồn sự thật PTTKHT Chương 2 đã hoàn thiện — tương ứng `Chuong_2_SmartGym_Web.docx` và `Chuong_2_SmartGym_Web.pdf`).
3. `docs/adr/` và `docs/api/openapi.yaml` (đối chiếu những chỗ cần cập nhật ADR/hợp đồng khi đồng bộ theo Chương 2).

> **Lưu ý quan trọng**: Mã nguồn và một số file thiết kế cũ trong repo được viết trước khi chốt tài liệu PTTKHT Chương 2. Khi có mâu thuẫn về phạm vi nghiệp vụ giữa code cũ và `CHUONG_2_FULL.md`, **ưu tiên đối chiếu theo `CHUONG_2_FULL.md`** và ghi rõ điểm lệch cần sửa (trừ các ràng buộc cứng về môi trường/AI handoff trong `AGENTS.md` và ADR 0008/0010).

---

## 2. Các quyết định cốt lõi đã chốt ở Chương 2 cần đồng bộ vào Code

### A. Thay đổi nghiệp vụ & phân quyền (khác với code cũ)
1. **Bỏ hoàn toàn Khách vãng lai (`Guest`) — Bắt buộc đăng ký/đăng nhập cho mọi tính năng**:
   - Chỉ giữ công khai trang giới thiệu (landing) và các trang xác thực (`/dang-ky`, `/dang-nhap`, `/quen-mat-khau`, `/dat-lai-mat-khau`, `/xac-minh-email`).
   - Khóa các route và API hiện đang mở công khai (`/bai-tap`, `/ban-do-co-the`, `/cong-cu`, `/hoi-dap`, `/ke-hoach-tap`, `/ket-qua-tap` và các API public catalog/chat/pose) yêu cầu phiên đăng nhập hợp lệ qua Web BFF.
2. **Bổ sung đầy đủ chức năng cho `Quản trị viên` (`Quản trị viên ──▷ Người dùng`)**:
   - **Quản lý người dùng** (`/admin/nguoi-dung` + API ở `identity-service`): xem danh sách tài khoản, tìm kiếm, khóa/mở khóa tài khoản, phân quyền `USER`/`ADMIN` (hiện mới chỉ có CLI `backend/apps/identity/src/admin.ts`).
   - **Xem báo cáo thống kê tổng quan hệ thống**: tổng hợp số liệu từ `Identity`, `Catalog`, `Progress`, `Pose`.
   - **Quản lý bài tập & danh mục**: tách sạch danh mục (`MuscleGroup`, `Equipment`) với kiểm duyệt `MediaAsset`, có cấu hình hỗ trợ AI Pose, xem trước, xuất bản, lưu trữ/khôi phục và `AuditLog`.

### B. Kiến trúc, CSDL và Bảo mật cần kiểm tra khớp theo `2.2`
1. **Kiến trúc 9 service & 6 database PostgreSQL 18 độc lập**:
   - `web` (Next.js 16 Web BFF) + 6 NestJS services (`identity`, `catalog`, `workout`, `progress`, `pose`, `notification`) + 2 Python FastAPI AI services (`pose-engine`, `kb-rag-service`).
   - Tuyệt đối không có truy cập chéo DB, không gọi trực tiếp từ trình duyệt bỏ qua Web BFF (kể cả luồng AI Pose và RAG).
2. **Web BFF Session-to-JWT & Bảo mật (`2.2.5.a`, `2.2.8`)**:
   - Cookie phiên dạng `__Host-` (`HttpOnly`, `SameSite`, `Secure`), không lộ JWT ra trình duyệt.
   - Kiểm tra `Origin` chống CSRF, chống Brute-Force theo tài khoản/IP, xoay vòng phiên (`session rotation`) khi đăng nhập/đổi mật khẩu.
   - Nội bộ dùng mTLS + JWT ngắn hạn (5 phút, hỗ trợ `JWKS / kid`), cưỡng chế lọc `owner_user_id = sub` ở mọi truy vấn cá nhân chống IDOR.
   - Lược bỏ mật khẩu, token và dữ liệu nhạy cảm khỏi log.
3. **Workout-service (`Bảng 2.9`, `2.2.5.b`)**:
   - Ràng buộc loại trừ `btree_gist` trên `workout_occurrences(owner_user_id, tstzrange(starts_at, ends_at, '[)')) WHERE status = 'SCHEDULED'`.
   - `ScheduleMaterializer` mở rộng cuốn chiếu 5 tuần và ghi xung đột phát sinh vào `schedule_conflicts`.
   - Khóa chống lặp tổ hợp `(owner_user_id, operation, idempotency_key)` kèm `request_fingerprint`.
   - `OutboxRelay` dùng `FOR UPDATE SKIP LOCKED` kèm `lease_token`.
4. **Progress-service (`Bảng 2.9`, `2.2.5.c`)**:
   - Ràng buộc `UNIQUE(owner_user_id, pose_result_id) WHERE pose_result_id IS NOT NULL` và `UNIQUE(owner_user_id, occurrence_id) WHERE occurrence_id IS NOT NULL`.
   - Khóa chống lặp tổ hợp `(owner_user_id, operation, idempotency_key)` kèm `request_fingerprint`.
   - Xóa mềm qua `deleted_at`; giữ bản sao snapshot bài tập/kết quả AI.
5. **Pose-service & `pose-engine` (`Bảng 2.9`, `2.2.8`)**:
   - Bucket RustFS (S3) ở chế độ `private`, truy cập qua `Presigned URL` ngắn hạn.
   - Xóa video gốc ngay sau khi xử lý xong (tối đa 24 giờ); giữ kết quả phân tích `pose_results` tối đa 30 ngày (`expires_at`).
   - Áp dụng backpressure: giới hạn số phiên WSS đồng thời, FPS, dung lượng và thời lượng video.
6. **Notification-service (`Bảng 2.9`, `2.2.5.b`)**:
   - `inbox_events` với PK `(consumer, event_id)` chống xử lý lặp RabbitMQ.
   - `DeliveryWorker` dùng `FOR UPDATE SKIP LOCKED` kèm `lease_token`; gửi email qua `SMTP` và thông báo trong ứng dụng.
7. **`kb-rag-service` (`2.2.5.d`, `2.2.8`)**:
   - Giới hạn timeout 45 giây và cô lập lỗi (`Fault Isolation` trả `503 Degraded`, không ảnh hưởng các phân hệ khác).
   - Xác thực quyền sở hữu ngữ cảnh `poseResultId` qua Web BFF trước khi gọi RAG.
   - Tách bạch đầu vào người dùng/tài liệu truy xuất khỏi chỉ dẫn hệ thống để chống Prompt Injection.

---

## 3. Quy trình làm việc cho phiên mới
1. **Giai đoạn 1 — Audit chéo toàn dự án (Chỉ đọc, chưa sửa code)**:
   - Rà soát lần lượt: `frontend (Web BFF)` → `identity` → `catalog` → `workout` → `progress` → `pose` → `notification` → `kb-rag`.
   - Xuất bảng đối chiếu gọn: `[Service | Mục Chương 2 | Hiện trạng Code | Mức độ lệch | Đề xuất sửa]`.
2. **Giai đoạn 2 — Sửa theo từng service (Sau khi người dùng duyệt kế hoạch)**:
   - Sửa nhỏ từng service, giữ nguyên hành vi đúng đang chạy.
   - Cập nhật `openapi.yaml` / `events.yaml` / `ADR` / `TASKS.md` khi thay đổi hợp đồng hoặc phạm vi.
   - Chạy kiểm thử theo từng service (unit/integration/contract/build) trước khi chuyển sang service kế tiếp và báo kết quả `PASS` / `FAIL` / `NOT RUN` rõ ràng.
