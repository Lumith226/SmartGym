# Kiến trúc frontend SmartGym Web

Tài liệu liên quan: [yêu cầu sản phẩm](PRD.md) · [luồng nghiệp vụ](USER_FLOWS.md) · [UI/UX](UI_UX.md) · [kiến trúc hệ thống](ARCHITECTURE.md)

## 1. Công nghệ và nguyên tắc

- Next.js (App Router), React, TypeScript, Tailwind CSS, Radix UI. Mã nằm ở [`frontend/`](../../frontend/), build độc lập.
- Trang công khai và khung trang được render ở máy chủ. Phần tương tác (bộ lọc, trình soạn kế hoạch, camera, chat) là client component.
- Trình duyệt gọi API cùng origin qua Gateway. Server component lấy hồ sơ bằng `GET /api/v1/me`, chuyển tiếp cookie của request.
- Frontend không import mã backend; hai bên chỉ giao tiếp qua hợp đồng API.
- Quyền được kiểm ở service. Việc ẩn nút ở giao diện không thay thế kiểm quyền.

## 2. Các trang

| Nhóm | Đường dẫn |
|---|---|
| Công khai | `/`, `/bai-tap`, `/bai-tap/[slug]`, `/ban-do-co-the`, `/cong-cu`, `/hoi-dap` |
| Tài khoản | `/dang-ky`, `/dang-nhap`, `/xac-minh-email`, `/quen-mat-khau`, `/dat-lai-mat-khau` |
| Kế hoạch tập | `/ke-hoach-tap`, `/ke-hoach-tap/[id]`, `/ke-hoach-tap/cua-toi`, `/ke-hoach-tap/tu-tao`, `/ke-hoach-tap/buoi/[id]` |
| Người dùng | `/app`, `/app/bat-dau`, `/app/lich`, `/app/lich/buoi/[id]`, `/app/tap-ai`, `/app/tien-do`, `/ket-qua-tap`, `/app/ho-so`, `/app/cai-dat/thong-bao` |
| Quản trị | `/admin` (bài tập, nội dung, kế hoạch mẫu, người dùng, nhập xuất, nhật ký, phòng tập, tri thức) |

## 3. Tổ chức mã

| Thư mục | Nội dung |
|---|---|
| `app/` | Route, trang và logic gắn với trang |
| `components/` | Thành phần dùng chung; `components/ui/` là thành phần cơ sở, `components/planner/` là phần kế hoạch tập |
| `lib/` | Tiện ích |
| `public/` | Tài nguyên tĩnh |

## 4. Giao diện

Giao diện phẳng, góc vuông, màu nhấn đỏ, có chế độ sáng và tối. Màu và chữ khai báo bằng token trong `app/globals.css`. Nội dung tiếng Việt. Xem [UI/UX](UI_UX.md).
