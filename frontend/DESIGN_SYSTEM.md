# SmartGym Web — Design System (`DESIGN_SYSTEM.md`)

Tài liệu quy chuẩn UI duy nhất cho toàn bộ `frontend/` của SmartGym Web, xây dựng trên nền ngôn ngữ thiết kế **Boostcamp** kết hợp độ hoàn thiện sản phẩm kiểu **Linear / Stripe**.

---

## 1. Nhận diện & Bảng màu (Tokens — Light / Dark)

| Vai trò | Light Mode | Dark Mode | Ghi chú |
|---|---|---|---|
| Canvas chính (`--background`) | `#f3f1ec` (Alabaster) | `#111111` (Obsidian) | Nền toàn trang |
| Band 1 Hero / Surface nâng | `bg-card/80` / `#ffffff` | `#1a1a1a` | Full-bleed dưới header `72px` |
| Surface thẻ / panel (`--card`) | `#ffffff` | `#141413` / `#181817` | Ưu tiên viền `1px` thay cho shadow dày |
| Chữ chính (`--foreground`) | `#111111` | `#f3f1ec` | Tương phản cao |
| Chữ phụ (`--muted-foreground`) | `#5c5952` | `#8f8c85` / `#a8a49b` | Hạ tương phản rõ ràng |
| Accent / Primary CTA | `#fcc100` (Boostcamp Gold) | `#fcc100` | Chữ trên nền vàng luôn là `#000000`, hover `#ffd429` |
| Accent text trên nền sáng | `#9c7200` / `#b58400` | `#fcc100` | Đảm bảo độ tương phản WCAG trên nền `#f3f1ec` |
| Viền mảnh (`--border`) | `rgba(17,17,17,0.1)` | `rgba(255,255,255,0.08–0.1)` | Luôn `1px` hairline |
| Ngữ nghĩa (Semantic) | Emerald (tốt/đạt), Rose (lỗi form/xóa), Amber (cảnh báo) | Emerald / Rose / Amber | Chỉ dùng cho trạng thái thật, không trang trí |

---

## 2. Typography & Tiếng Việt
- **Display / Heading (`font-display`):** `Archivo` (700–900), `tracking-tight`, hỗ trợ đầy đủ dấu tiếng Việt.
- **Body (`font-sans`):** `Inter Tight` (400–700), `clamp(15px, 0.2vw + 13.5px, 19px)` trên `html` để cân bằng từ `1440px` tới `2560px`.
- **Số liệu / Thời gian / Mã (`font-mono`):** `JetBrains Mono`, bắt buộc `tabular-nums` cho mọi chỉ số, đếm rep, phần trăm, ngày giờ.

---

## 3. Hình học, Bố cục & Motion
- **Bo góc:**
  - Nút, input, badge, segmented tab: `rounded-[4px]`
  - Card, panel, popover, modal: `rounded-[10px]`
- **Bố cục 2-Band chuẩn Boostcamp** (các trang được thêm vào `isStudio` trong `app-shell.tsx`):
  - **Band 1 (Full-bleed Hero):** `border-b border-border bg-card/80 dark:border-white/[0.08] dark:bg-[#1a1a1a]` bọc container `mx-auto max-w-[1240px] px-4 py-8 sm:px-6 lg:px-10`. Chứa tiêu đề, mô tả ngắn và **duy nhất 1 Primary CTA `#fcc100`**.
  - **Band 2 (Main Workspace):** `mx-auto max-w-[1240px] px-4 pt-8 pb-16 sm:px-6 lg:px-10`.
- **Phân tách bề mặt:** Ưu tiên lưới hairline (`gap-px bg-border` hoặc `divide-y divide-border`), khoảng trắng và nền lệch tông nhẹ thay vì lồng nhiều card `shadow-md/lg`.
- **Motion:** Easing `--ease-boostcamp: cubic-bezier(0.16, 1, 0.3, 1)`, tôn trọng `prefers-reduced-motion: reduce`.

---

## 4. Quy tắc Anti-Slop & 5 Trạng thái bắt buộc
- **Cấm:** Bọc mọi cụm nhỏ vào card `rounded-xl shadow-md`, gradient tím/xanh, glow màu mè, icon trang trí vô nghĩa trước tiêu đề, chia 3–4 cột đều tăm tắp khi mức ưu tiên khác nhau.
- **5 Trạng thái bắt buộc cho mọi màn hình dữ liệu:**
  1. **Populated:** Xử lý `truncate`/wrap mượt cho tiêu đề tiếng Việt dài, số liệu `tabular-nums`.
  2. **Loading:** Skeleton khớp đúng cấu trúc 2-Band và lưới thật.
  3. **Empty:** Thông điệp rõ ràng + 1 CTA hành động tiếp theo.
  4. **Error:** Khối báo lỗi rõ ràng kèm nút thử lại.
  5. **Responsive:** Không tràn ngang từ `375px` (Mobile) đến `2560px` (Ultra-wide).

---

## 5. Phạm vi kỹ thuật
- Không sửa `backend/*`, `frontend/server/*`, API contract hoặc luồng auth.
- Giữ nguyên 100% tính năng, API calls, filter, modal, hành động của từng màn hình.
- Verify bằng `docker compose --env-file .env -f infra/compose.yaml up -d --build --no-deps web` (exit `0`).

---

## 6. Danh mục toàn bộ 34 Màn hình người dùng (User-Facing Inventory)

### A. Công khai & Khám phá (Public & Discovery)
| # | Route | File chính | Loại màn hình | Primary CTA | Trạng thái |
|---|---|---|---|---|---|
| 1 | `/` | `app/page.tsx` | Landing | Bắt đầu miễn phí / Vào Phòng tập AI | `[x]` Đã rà soát & nâng cấp |
| 2 | `/bai-tap` | `app/bai-tap/page.tsx` + `exercise-library-client.tsx` + `exercise-preview-modal.tsx` + `loading.tsx` | Danh sách / Thư viện | Lọc & mở xem nhanh bài tập | `[x]` Đã rà soát & nâng cấp |
| 3 | `/bai-tap/[slug]` | `app/bai-tap/[slug]/page.tsx` + `loading.tsx` | Trang chi tiết | Thêm vào kế hoạch / Tập với AI | `[x]` Đã rà soát & nâng cấp |
| 4 | `/ban-do-co-the` | `app/ban-do-co-the/page.tsx` + `loading.tsx` + `app/muscle-map.tsx` | Công cụ tương tác 2D/3D | Chọn nhóm cơ & xem bài tập | `[x]` Đã rà soát & nâng cấp |
| 5 | `/cong-cu` | `app/cong-cu/page.tsx` + `loading.tsx` + `components/fitness-tools.tsx` | Công cụ tính toán (BMI/TDEE/Macro/1RM/%Mỡ) | Lưu mục tiêu vào tài khoản | `[x]` Đã rà soát & nâng cấp |
| 6 | `/hoi-dap` | `app/hoi-dap/page.tsx` + `chat.tsx` + `loading.tsx` | AI Chat Workspace (RAG) | Gửi câu hỏi tới Trợ lý AI | `[x]` Đã rà soát & nâng cấp |

### B. Kế hoạch tập (Workout Plans)
| # | Route | File chính | Loại màn hình | Primary CTA | Trạng thái |
|---|---|---|---|---|---|
| 7 | `/ke-hoach-tap` | `app/ke-hoach-tap/page.tsx` + `loading.tsx` + `components/planner/library-view.tsx` + `program-card.tsx` + `planner-header.tsx` | Danh sách giáo án chuẩn | Tự tạo kế hoạch / Mở giáo án | `[x]` Đã rà soát & nâng cấp |
| 8 | `/ke-hoach-tap/[id]` | `app/ke-hoach-tap/[id]/page.tsx` | Chi tiết giáo án mẫu | Áp dụng giáo án này | `[ ]` Chờ rà soát |
| 9 | `/ke-hoach-tap/cua-toi` | `app/ke-hoach-tap/cua-toi/page.tsx` | Danh sách kế hoạch cá nhân | Tạo kế hoạch mới | `[ ]` Chờ rà soát |
| 10 | `/ke-hoach-tap/cua-toi/[id]` | `app/ke-hoach-tap/cua-toi/[id]/page.tsx` | Chi tiết kế hoạch cá nhân | Chỉnh sửa / Bắt đầu tập | `[ ]` Chờ rà soát |
| 11 | `/ke-hoach-tap/tu-tao` | `app/ke-hoach-tap/tu-tao/page.tsx` | Form tạo kế hoạch | Lưu kế hoạch mới | `[ ]` Chờ rà soát |

### C. Phòng tập AI & Kết quả tập (AI Pose & Results)
| # | Route | File chính | Loại màn hình | Primary CTA | Trạng thái |
|---|---|---|---|---|---|
| 12 | `/app/tap-ai` | `app/app/tap-ai/page.tsx` + `components/pose-studio.tsx` | AI Pose Studio (Realtime) | Mở Camera / Tải Video phân tích | `[ ]` Chờ rà soát |
| 13 | `/app/tap-ai/ket-qua/[id]` | `app/app/tap-ai/ket-qua/[id]/page.tsx` + `training.tsx` | Chi tiết phiên AI vừa tập | Lưu vào nhật ký / Tập lượt mới | `[ ]` Chờ rà soát |
| 14 | `/ket-qua-tap` | `app/ket-qua-tap/page.tsx` + `training-results.tsx` | Danh sách lịch sử tập AI | Tập với AI | `[ ]` Chờ rà soát |
| 15 | `/ket-qua-tap/[id]` | `app/ket-qua-tap/[id]/page.tsx` + `ai-log-detail.tsx` | Chi tiết kết quả tập AI | Tập lượt mới | `[ ]` Chờ rà soát |

### D. Không gian người tập (`/app/*`)
| # | Route | File chính | Loại màn hình | Primary CTA | Trạng thái |
|---|---|---|---|---|---|
| 16 | `/app` | `app/app/page.tsx` + `overview-client.tsx` | Dashboard Tổng quan | Bắt đầu buổi tập | `[ ]` Chờ rà soát |
| 17 | `/app/bat-dau` | `app/app/bat-dau/page.tsx` | Onboarding thiết lập mục tiêu | Hoàn tất thiết lập | `[ ]` Chưa sửa |
| 18 | `/app/chuong-trinh` | `app/app/chuong-trinh/page.tsx` | Danh sách chương trình cá nhân | Tạo chương trình mới | `[ ]` Chưa sửa |
| 19 | `/app/chuong-trinh/moi` | `app/app/chuong-trinh/moi/page.tsx` | Form tạo chương trình | Lưu chương trình | `[ ]` Chưa sửa |
| 20 | `/app/chuong-trinh/[id]` | `app/app/chuong-trinh/[id]/page.tsx` | Chi tiết chương trình | Chỉnh sửa / Lên lịch | `[ ]` Chưa sửa |
| 21 | `/app/lich` | `app/app/lich/page.tsx` | Lịch tập theo tuần/tháng | Tạo buổi tập mới | `[ ]` Chưa sửa |
| 22 | `/app/lich/buoi/[id]` | `app/app/lich/buoi/[id]/page.tsx` | Chi tiết buổi tập theo lịch | Hoàn thành / Ghi nhật ký | `[ ]` Chưa sửa |
| 23 | `/app/nhat-ky` | `app/app/nhat-ky/page.tsx` | Danh sách nhật ký tập | Ghi buổi tập mới | `[ ]` Chưa sửa |
| 24 | `/app/nhat-ky/moi` | `app/app/nhat-ky/moi/page.tsx` | Form ghi nhật ký | Lưu nhật ký tập | `[ ]` Chưa sửa |
| 25 | `/app/nhat-ky/[id]` | `app/app/nhat-ky/[id]/page.tsx` | Chi tiết & sửa nhật ký | Lưu thay đổi | `[ ]` Chưa sửa |
| 26 | `/app/tien-do` | `app/app/tien-do/page.tsx` | Phân tích tiến độ & biểu đồ | Ghi chỉ số mới | `[ ]` Chưa sửa |
| 27 | `/app/ho-so` | `app/app/ho-so/page.tsx` | Hồ sơ & bảo mật tài khoản | Lưu hồ sơ | `[ ]` Chưa sửa |
| 28 | `/app/thong-bao` | `app/app/thong-bao/page.tsx` | Trung tâm thông báo | Đánh dấu đã đọc | `[ ]` Chưa sửa |
| 29 | `/app/cai-dat/thong-bao` | `app/app/cai-dat/thong-bao/page.tsx` | Cài đặt nhắc lịch & thông báo | Lưu cài đặt | `[ ]` Chưa sửa |

### E. Xác thực tài khoản (`(account)/*`)
| # | Route | File chính | Loại màn hình | Primary CTA | Trạng thái |
|---|---|---|---|---|---|
| 30 | `/dang-nhap` | `app/(account)/dang-nhap/page.tsx` | Auth — Đăng nhập | Đăng nhập | `[ ]` Chưa sửa |
| 31 | `/dang-ky` | `app/(account)/dang-ky/page.tsx` | Auth — Đăng ký | Tạo tài khoản | `[ ]` Chưa sửa |
| 32 | `/quen-mat-khau` | `app/(account)/quen-mat-khau/page.tsx` | Auth — Quên mật khẩu | Gửi liên kết đặt lại | `[ ]` Chưa sửa |
| 33 | `/dat-lai-mat-khau` | `app/(account)/dat-lai-mat-khau/page.tsx` | Auth — Đặt lại mật khẩu | Cập nhật mật khẩu | `[ ]` Chưa sửa |
| 34 | `/xac-minh-email` | `app/(account)/xac-minh-email/page.tsx` | Auth — Xác minh email | Xác minh / Gửi lại email | `[ ]` Chưa sửa |

