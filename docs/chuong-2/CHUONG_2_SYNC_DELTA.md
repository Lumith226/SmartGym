# Đối chiếu thay đổi Code so với Chương 2 (Phân tích & Thiết kế)

> **Mục đích:** Tài liệu tổng hợp chính xác các phần đã được bổ sung hoặc nâng cấp trong mã nguồn thực tế (`SmartGym_Web`) so với tài liệu thiết kế hiện tại tại [CHUONG_2_FULL.md](CHUONG_2_FULL.md), dùng làm đầu vào để rà soát, cập nhật biểu đồ (Use Case, Class, ERD, Sequence) và nội dung Chương 2 cho khớp 100% với bản cài đặt.
>
> **Trạng thái nền tảng:** Toàn bộ phần lõi đã khớp với Chương 2 (9 microservice, loại bỏ Guest, 4 microservice pattern: Web BFF Session-to-JWT + mTLS, Transactional Outbox/Inbox + GiST, AI Pose bất biến + Idempotent Import, Fault Isolation 45s cho RAG). Các mục dưới đây là phần **mở rộng mới** cần cập nhật thêm vào thiết kế.

---

## 1. Bảng tổng hợp các hạng mục cần cập nhật theo mục của Chương 2

| Mục trong Chương 2 | Trạng thái hiện tại | Cần bổ sung / điều chỉnh |
|---|---|---|
| **2.1.1 Bảng 2.1** (Tác nhân & hoạt động chính) | Admin chỉ có: xem/khóa/phân quyền user; chưa có quản lý lộ trình mẫu & kho tri thức RAG. | Mở rộng dòng **Quản trị viên** thêm: tạo/sửa/xóa mềm/khôi phục người dùng; quản lý lộ trình tập mẫu; theo dõi & thu hồi trích dẫn kho tri thức RAG; kiểm duyệt hàng đợi upload media; xem nhật ký quản trị cả 2 miền (Catalog & Identity). |
| **2.1.2 Bảng 2.2 & Hình 2.1 (`UC-01`)** | 18 Use Case; Quản lý người dùng chưa đủ CRUD; chưa có UC cho Lộ trình mẫu & Kho tri thức RAG. | Cập nhật mô tả UC **Quản lý người dùng**, **Kiểm duyệt hình ảnh/video**, **Xem báo cáo thống kê**, **Xem lịch sử thao tác quản trị** và **Ghi nhật ký tập luyện** (thêm khôi phục nhật ký); cân nhắc bổ sung 2 UC mới (hoặc gộp rõ) cho **Quản lý lộ trình tập mẫu** và **Quản trị kho tri thức AI**. |
| **2.2.1 & 2.2.2 (`CD-Design-Entity`, `ERD-Overview`)** | 24 lớp thực thể / 24 bảng dữ liệu. | Nâng lên **25 bảng**: thêm thực thể/bảng `ProgramTemplate` (`program_templates`) thuộc `catalog-db`, và bổ sung thuộc tính `deletedAt` (`deleted_at`) cho thực thể `User` (`users`) + bảng `identity_audit` (nếu muốn hiện rõ lịch sử kiểm toán Identity). |
| **2.2.4 Biểu đồ lớp pha thiết kế từng dịch vụ** | `Identity`, `Catalog`, `Progress`, `Pose`, `Web BFF` chưa phản ánh các endpoint/controller quản trị mới. | Bổ sung phương thức mới cho `IdentityService`/`AccountsController`, `CatalogService`/`AdminExercisesController`, `ProgressService`, `PoseService` và lớp BFF `WebAdminUsersBff`, `WebChatBff` (tombstones). |
| **2.2.6 Thiết kế CSDL từng dịch vụ (`ERD-Identity`, `ERD-Catalog`)** | Thiếu `users.deleted_at` và bảng `program_templates`. | Cập nhật `ERD-Identity` và `ERD-Catalog` theo lược đồ chi tiết ở Mục 3 bên dưới. |
| **2.2.7 & 2.2.8 (Redis & Tổng hợp liên dịch vụ)** | Chưa nêu cơ chế tổng hợp Dashboard KPI và cơ chế thu hồi trích dẫn RAG. | Bổ sung 2 ứng dụng mới của Redis: **Cache KPI tổng quan Admin (TTL 30s)** gọi song song 5 service và **RAG Tombstones (`smartgym:rag:tombstones`)** thu hồi trích dẫn theo thời gian thực. |

---

## 2. Chi tiết thay đổi về Chức năng & Use Case (Phần 2.1)

### 2.1. Mở rộng các Use Case hiện có

1. **Quản lý người dùng (Admin)** — *Trước đây chỉ có xem, khóa/mở khóa, phân quyền:*
   - **Tạo mới tài khoản** (email, mật khẩu, tên hiển thị, vai trò `USER`/`ADMIN`, chọn bỏ qua xác minh email nếu cần).
   - **Cập nhật thông tin tài khoản** (tên hiển thị) kèm kiểm soát xung đột ghi đồng thời (**Optimistic Locking** bằng `If-Match` / `version`).
   - **Xóa mềm (`deleted_at`) & Khôi phục tài khoản** (chặn tự xóa tài khoản Admin đang đăng nhập; khi xóa mềm sẽ thu hồi toàn bộ phiên đăng nhập hiện hành).
   - **Tìm kiếm, lọc đa điều kiện** (trạng thái, vai trò, bao gồm/ẩn tài khoản đã xóa), **sắp xếp** và **phân trang**.
   - Giao diện: `/admin/nguoi-dung`.

2. **Kiểm duyệt hình ảnh, video minh họa (Admin):**
   - Quyền sở hữu / kiểm duyệt media (`media_rights`) khi tạo mới mặc định ở trạng thái **`PENDING`** (chờ duyệt) thay vì tự động hợp lệ.
   - Bổ sung màn hình theo dõi **Hàng đợi tải lên & quét mã độc ClamAV** (`MediaUploadQueue` — hiển thị trạng thái `PENDING`, `SCANNING`, `VERIFIED`, `REJECTED`/`FAILED`).
   - Giao diện: `/admin/noi-dung/media`.

3. **Xem lịch sử thao tác quản trị (Admin):**
   - Mở rộng từ 1 nguồn (`catalog-service`) sang **2 miền kiểm toán độc lập**:
     - **Tab Danh mục (Catalog):** mọi thao tác tạo/sửa/xuất bản/lưu trữ/khôi phục bài tập, danh mục, media, lộ trình mẫu.
     - **Tab Tài khoản & phân quyền (Identity):** mọi thao tác tạo/sửa/khóa/mở khóa/đổi quyền/xóa mềm/khôi phục tài khoản từ bảng `identity_audit`.
   - Giao diện: `/admin/nhat-ky` và `/admin/nhat-ky?tab=identity`.

4. **Xem báo cáo thống kê tổng quan (Admin):**
   - Chuyển từ thống kê tĩnh đơn lẻ sang **Operational Dashboard** tổng hợp song song từ **5 service** (`identity`, `catalog`, `progress`, `pose`, `rag`) qua endpoint BFF `GET /api/v1/admin/overview-stats`:
     - `identity`: tổng người dùng, đang hoạt động, bị khóa, admin, người dùng mới 7 ngày.
     - `catalog`: tổng bài tập, công khai, nháp, lưu trữ, **media chờ duyệt**, **media lỗi scan**, tổng lộ trình mẫu.
     - `progress`: tổng nhật ký, nhật ký từ AI Pose, người dùng hoạt động, nhật ký 7 ngày.
     - `pose`: tổng job phân tích video, thành công, **thất bại (tính tỷ lệ lỗi %)**, phiên live, kết quả còn hiệu lực.
     - `rag`: trạng thái sẵn sàng (`ready`), phiên bản kho tri thức (`kbVersion`), số nguồn tri thức, số trích dẫn đang bị thu hồi (`tombstoneCount`).
   - Áp dụng **Redis cache TTL 30 giây** tại Web BFF để tránh nghẽn khi nhiều Admin mở Dashboard cùng lúc, có cơ chế fallback an toàn nếu một service thành phần tạm gián đoạn.

5. **Ghi nhật ký tập luyện (Người dùng):**
   - Khi xóa mềm nhật ký tập luyện (`deleted_at`), hệ thống **bảo toàn toàn bộ dữ liệu gốc** (`notes`, `duration_seconds`, `source_snapshot`, danh sách bài tập `log_exercises` và hiệp tập `log_sets`).
   - Bổ sung chức năng **Khôi phục nhật ký đã xóa mềm** (`POST /api/v1/progress/logs/:id/restore`).

### 2.2. Hai nhóm chức năng Quản trị mới bổ sung

1. **Quản lý lộ trình tập mẫu (Admin — `/admin/lo-trinh-mau`):**
   - Thay thế hoàn toàn danh sách lộ trình mẫu hard-code trước đây bằng bảng `program_templates` trong `catalog-db` (seed sẵn 4 lộ trình chuẩn).
   - Hỗ trợ đầy đủ CRUD: tạo mới, chỉnh sửa, sắp xếp thứ tự (`sort_order`), chuyển vòng đời (`DRAFT` / `PUBLISHED` / `ARCHIVED`), xóa mềm (`deleted_at`) và kiểm soát `edit_version`.
   - Phía Người dùng đọc dữ liệu động qua `GET /api/v1/program-templates`.

2. **Quản trị Kho tri thức Trợ lý AI RAG (Admin — `/admin/tri-thuc`):**
   - Kiểm tra tình trạng sức khỏe (`ready`, `kbVersion`), danh sách nguồn tri thức đang phục vụ trong `kb-rag-service`.
   - Quản lý danh sách **Thu hồi trích dẫn (RAG Tombstones)** lưu trên Redis (`smartgym:rag:tombstones`):
     - Tự động gắn tombstone ngay khi Quản trị viên lưu trữ (`ARCHIVED`) hoặc xóa bài tập trong `catalog-service`, ngăn Trợ lý AI trích dẫn nội dung đã ngừng hiệu lực trước khi chạy re-index lại Vector/BM25.
     - Cho phép Quản trị viên xem, thêm hoặc gỡ bỏ tombstone thủ công trên CMS.

---

## 3. Chi tiết thay đổi Cơ sở dữ liệu (Phần 2.2.2 & 2.2.6)

### 3.1. `identity-db` (Migration `006_identity_admin_crud.sql`)

- **Bảng `users`** — bổ sung cột xóa mềm:
  ```sql
  ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
  ```
- **Bảng `identity_audit`** — bổ sung chỉ mục phục vụ trang tra cứu nhật ký quản trị Identity:
  ```sql
  CREATE INDEX IF NOT EXISTS identity_audit_at ON identity_audit(at DESC);
  ```

> **Ghi chú cập nhật `ERD-Identity`:** Thêm thuộc tính `deleted_at: timestamp (NULL)` vào bảng `users`. Nếu ERD hiện tại chưa vẽ bảng `identity_audit` (lưu lịch sử kiểm toán tài khoản), nên bổ sung để đối xứng với bảng `audit_logs` bên `catalog-db`.

### 3.2. `catalog-db` (Migration `014_program_templates.sql`)

- **Thêm bảng mới `program_templates`** (nâng tổng số bảng logic từ **24 lên 25 bảng**):

| Cột | Kiểu vật lý (PostgreSQL) | Ràng buộc & Ghi chú |
|---|---|---|
| `id` | `text` | `PRIMARY KEY`, khớp regex `^[a-z][a-z0-9_-]{1,63}$` |
| `title` | `text` | `NOT NULL`, độ dài 1–120 ký tự |
| `subtitle` | `text` | `NOT NULL DEFAULT ''` |
| `level` | `text` | `NOT NULL DEFAULT 'Trung bình'` |
| `days_per_week` | `integer` | `NOT NULL DEFAULT 3`, `CHECK (1..7)` |
| `duration_weeks` | `integer` | `NOT NULL DEFAULT 6`, `CHECK (1..52)` |
| `focus` | `text` | `NOT NULL DEFAULT 'Toàn thân'` |
| `schedule` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb` |
| `lifecycle` | `text` | `NOT NULL DEFAULT 'PUBLISHED'`, `IN ('DRAFT','PUBLISHED','ARCHIVED')` |
| `sort_order` | `integer` | `NOT NULL DEFAULT 0` |
| `edit_version` | `integer` | `NOT NULL DEFAULT 1`, `CHECK (> 0)` (Optimistic Locking) |
| `deleted_at` | `timestamptz` | `NULL` (xóa mềm) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

- **Chỉ mục:** `program_templates_lifecycle ON program_templates(lifecycle, sort_order) WHERE deleted_at IS NULL`.
- **Dữ liệu khởi tạo (seed):** 4 lộ trình mẫu (`full_body`, `upper_lower`, `push_pull_legs`, `home_no_equip`).

### 3.3. Mở rộng vai trò của Redis (Phần 2.2.2 & 2.2.8)

Ngoài lưu cache phiên đăng nhập & giới hạn tần suất (rate-limit) đã mô tả trong Chương 2, Redis hiện đảm nhận thêm 2 vai trò:
1. **Cache tổng hợp KPI vận hành Admin:** TTL `30 giây` cho kết quả gom từ 5 service tại Web BFF.
2. **Danh sách thu hồi trích dẫn RAG (`smartgym:rag:tombstones`):** lưu các khóa nội dung đã bị lưu trữ/gỡ bỏ để `WebChatBff` lọc bỏ trích dẫn cũ ngay lập tức mà không cần chờ rebuild index.

---

## 4. Danh sách API mới bổ sung (phục vụ mục 2.2.4 & 2.2.7)

### 4.1. `identity-service`
- `POST /api/v1/admin/users` — Tạo tài khoản mới.
- `PATCH /api/v1/admin/users/:id` — Cập nhật hồ sơ người dùng (hỗ trợ header `If-Match` chống ghi đè).
- `DELETE /api/v1/admin/users/:id` — Xóa mềm tài khoản và thu hồi toàn bộ phiên.
- `POST /api/v1/admin/users/:id/restore` — Khôi phục tài khoản đã xóa mềm.
- `GET /api/v1/admin/identity-audit` — Tra cứu nhật ký thao tác quản trị tài khoản (phân trang, lọc).
- `GET /api/v1/admin/stats` — Thống kê số liệu tài khoản phục vụ Dashboard.

### 4.2. `catalog-service`
- `GET /api/v1/program-templates` — Lấy danh sách lộ trình mẫu đang công khai (`PUBLISHED`) cho Người dùng.
- `GET /api/v1/admin/program-templates` — Danh sách lộ trình mẫu (gồm cả `DRAFT`/`ARCHIVED`) cho Admin.
- `POST /api/v1/admin/program-templates` — Tạo mới lộ trình mẫu.
- `PATCH /api/v1/admin/program-templates/:id` — Cập nhật lộ trình mẫu (kiểm soát `edit_version`).
- `DELETE /api/v1/admin/program-templates/:id` — Xóa mềm lộ trình mẫu.
- `GET /api/v1/admin/media-uploads` — Lấy danh sách hàng đợi upload & trạng thái quét mã độc ClamAV.
- `GET /api/v1/admin/stats` — Mở rộng trả thêm `pendingMediaRights`, `failedMediaUploads`, `programTemplates`.

### 4.3. `progress-service` & `pose-service`
- `POST /api/v1/progress/logs/:id/restore` — Khôi phục nhật ký tập luyện đã xóa mềm.
- `GET /api/v1/admin/progress/stats` — Thống kê nhật ký tập luyện phục vụ Dashboard Admin.
- `GET /api/v1/admin/pose/stats` — Thống kê phiên tập AI Pose & tỷ lệ lỗi job phục vụ Dashboard Admin.

### 4.4. `web` (Web BFF)
- `GET /api/v1/admin/overview-stats` — Gom số liệu song song từ 5 service kèm Redis cache 30s.
- `GET /api/v1/admin/rag/status` & `GET/POST/DELETE /api/v1/admin/rag/tombstones` — Giám sát RAG và quản lý danh sách thu hồi trích dẫn.
- Toàn bộ route BFF ủy quyền tương ứng cho `admin/users`, `admin/identity-audit`, `admin/media-uploads`, `admin/program-templates` và `program-templates` (đã đồng bộ tại `docs/api/openapi.yaml`).

---

## 5. Checklist biểu đồ & văn bản cần sửa ở Chương 2

Dùng danh sách dưới đây để rà soát nhanh khi cập nhật báo cáo Chương 2:

- [ ] **Bảng 2.1 & Bảng 2.2** (`CHUONG_2_FULL.md`): Cập nhật mô tả các chức năng Quản trị viên (CRUD User, Lộ trình mẫu, Kho tri thức RAG, Kiểm duyệt hàng đợi Media, Nhật ký 2 miền, Operational Dashboard) và Khôi phục nhật ký ở phía Người dùng.
- [ ] **Hình 2.1 (`UC-01`)**: Bổ sung/mở rộng nhánh Use Case cho Quản trị viên nếu muốn phản ánh trực quan trên sơ đồ tổng quát.
- [ ] **Hình 2.22 (`CD-Design-Entity`) & Hình 2.23 (`ERD-Overview`)**: Cập nhật số lượng từ **24 → 25** lớp thực thể/bảng (thêm `ProgramTemplate` / `program_templates`), thêm `deletedAt` / `deleted_at` cho `User` / `users`.
- [ ] **Hình 2.26 (`CD-Design-01`) & Hình 2.27 (`CD-Design-02`)**: Bổ sung các phương thức CRUD User, Identity Audit, Program Templates, Media Upload Queue vào lớp Controller/Service tương ứng.
- [ ] **Hình 2.37 (`ERD-Identity`) & `ERD-Catalog`**: Vẽ thêm cột `users.deleted_at` và bảng `program_templates` (cùng chỉ mục tương ứng).
- [ ] **Mục 2.2.2, 2.2.7 & 2.2.8**: Thêm 1 đoạn ngắn mô tả Redis cache 30s cho Dashboard tổng hợp 5 service và cơ chế RAG tombstones (`smartgym:rag:tombstones`) để đảm bảo tính nhất quán tri thức khi bài tập bị lưu trữ.
- [ ] *(Tùy chọn cho bảo vệ)*: Nếu không muốn vẽ lại toàn bộ sơ đồ Chương 2, có thể giữ Chương 2 ở mức 24 bảng cốt lõi và trích dẫn tài liệu này làm mục **"Các cải tiến và mở rộng khi hiện thực"** ở **Chương 3**.
