# BÁO CÁO RÀ SOÁT CHƯƠNG 2 — V2 (CHAPTER2_AUDIT_V2)

- **Ngày thực hiện**: 2026-12-03
- **Phạm vi**: Audit đủ **48 hình** của bản Revised (hiện còn **47 hình** sau khi người dùng chốt bỏ `2.2.7 g` / `KB-Storage.png` và `2.2.9`) cùng 10 bảng, đối chiếu trực tiếp:
  1. 5 ảnh gốc từ website thầy Nguyễn Mạnh Hùng (`manage_room.png`, `book_room.png`, `view_report.png`, `class_edit.png`, `seq_edit.png`).
  2. Đồ án mẫu `ĐỒ-ÁN-TỐT-NGHIỆP-2912.pdf` (tr. 31–95 PDF).
  3. Giáo trình PTTKHTTT — Trần Đình Quế (2013).
  4. Mã nguồn & migration SQL thực tế tại `E:\do an\SmartGym_Web`.

---

## 1. Kết quả kiểm tra SHA-256 giữa bản gốc và bản Revised

Có đúng **14 ảnh PNG** trong `docs/chuong-2/diagrams/` vẫn giữ nguyên hash SHA-256 từ bản sao lưu trước chuẩn hóa (`backup_pre_standardization/Chuong_2_SmartGym_Web.docx`):

| Nhóm | Tệp ảnh | SHA-256 (16 hex) | Đánh giá thực tế |
|---|---|---|---|
| Kiến trúc & Gói | `DEP-01.png`, `PKG-01.png` | `2ba406c19f9affc5`, `8c858a69c3b64aa7` | `DEP-01.png` dùng hộp 3D gom chung 5 NestJS APIs (khác `2912 Hình 2.25` tách từng service + DB); `PKG-01.png` cần kiểm tra bố cục. |
| Giao tiếp | `COMM-01.png` | `651dc70b20b2541d` | Dùng Node 3D + đường trơn không mũi tên (khác `2912 Hình 2.67` dùng Component Diagram + mũi tên nét đứt có hướng). **Cần vẽ lại ở Giai đoạn F.** |
| Pattern | `SD-01.png` .. `SD-04.png` | `b192f594...`, `2ff63c85...`, `10109385...`, `2f5a4d09...` | Nội dung khớp 4 pattern thực tế của SmartGym; cần kiểm tra trực quan chất lượng đường/chữ. |
| ERD (7 ảnh) | `ERD-Overview.png`, `ERD-Identity..Notification.png` | `93f10977...` .. `d4dfc78b...` | Có watermark chéo `VP Enterprise [evaluation copy]` và bị thiếu vài bảng/cột migration mới (`credentials`, `body_goals`, `body_measurements`, `pose_live_sessions`, `program_categories`; còn `is_required` cũ). **Giới hạn công cụ**: VP CE 18.1 không hỗ trợ tạo/sửa ERD (khóa bản Enterprise). |

---

## 2. Bảng kiểm tra chi tiết 48 hình gốc (47 hình hiện hành)

| Hình | Tệp PNG | Tham chiếu 2912 / Website | Trạng thái hiện tại | Vấn đề xác nhận / Hành động V2 | Mức độ |
|---|---|---|---|---|---|
| 2.1 | `UC-01.png` | 2912 H2.1 | **PASS** | Đã bỏ toàn bộ actor ngoài theo chốt người dùng, 2 actor bên trái, 0 đường cắt oval. | Đã xong |
| 2.2 | `UC-KB-01.png` | Manage Room | **NEEDS POLISH** | Đã sạch đầu nối; kiểm tra ngữ nghĩa `Lập lịch tập luyện` vs `Quản lý lịch tập` ở Giai đoạn B. | Thấp |
| 2.3 | `UC-KB-02.png` | Book Room | **NEEDS UPDATE (B)** | Theo `Book Room` (`image-2.png`), 2 chế độ `Tập qua camera trực tiếp` & `Tải video phân tích tư thế` là **Generalization (`◁──`)** hợp lệ của `Tập luyện với AI Pose` (hiện đang vẽ `<<Extend>>`). Sửa lại thành `Generalization` ở Giai đoạn B! | Trung bình |
| 2.4 | `UC-KB-03.png` | Hỏi đáp AI | **PASS** | Đã bỏ actor LLM bên ngoài, đầu nối chạm khít, 0 chồng chữ. | Đã xong |
| 2.5 | `UC-KB-04.png` | Manage Room | **NEEDS POLISH (B)** | Đã bỏ Generalization; có thể đồng bộ đúng `Manage Room` (`Tạo/Chỉnh sửa`, `Xuất bản`, `Lưu trữ/khôi phục` đều `<<Extend>>` `Quản lý bài tập`, `Xem trước` `<<Extend>>` `Soạn thảo/chỉnh sửa`). | Trung bình |
| 2.6 | `CD-Analysis-Entity.png` | 2912 H2.6 | **PASS (chèn trang ngang H)** | Đủ 29 thực thể (gồm 3 UML Association Class nét đứt), `Composition ◆`, `Aggregation ◇`, `Association`. Sửa caption `"29 thực thể và 3 lớp liên kết"` → `"29 lớp thực thể (bao gồm 3 lớp liên kết)"` và đặt trang ngang A4 ở Giai đoạn H. | Thấp |
| 2.7–2.10 | `BCE-01..04.png` | 2912 H2.7–2.16 | **PASS** | Khớp thực thể phân tích từng miền; bổ sung bảng/mô hình View Class ở Giai đoạn C. | Thấp |
| 2.11 | `BCE-05.png` | 2912 H2.11 | **NEEDS POLISH (C)** | Thêm ghi chú `{xor}` rõ ràng giữa `PoseJob` và `PoseLiveSession` tới `PoseResult`. | Thấp |
| 2.12–2.13 | `BCE-06-Notification.png`, `BCE-07-Chatbot.png` | 2912 H2.16 | **PASS** | Đúng nghiệp vụ Notification và 8 đối tượng miền Chatbot. | Đã xong |
| 2.14–2.17 | `AD-01..04.png` | 2912 H2.17–2.19 | **NEEDS UPGRADE (D)** | Hiện dùng 2 swimlane (`Người dùng | Hệ thống`). Nâng cấp lên đa swimlane (`Actor | Giao diện | Miền nghiệp vụ`) giống `2912 Hình 2.17–2.19` ở Giai đoạn D! | Trung bình |
| 2.18 | `SD-PT-01.png` | 2912 H2.20 / `seq_edit.png` | **NEEDS POLISH (D)** | Nhãn `[Không trùng khung giờ]` bị thanh activation của `GDLichTap` đè nhẹ. Sửa ở Giai đoạn D. | Trung bình |
| 2.19–2.21 | `SD-PT-02..04.png` | 2912 H2.21–2.22 | **PASS** | Thông điệp rõ ràng, có `alt`/`opt`, không có actor LLM. | Đã xong |
| 2.22 | `CD-Design-Entity.png` | 2912 H2.23 | **PASS (chèn trang ngang H)** | 29 lớp thiết kế kèm `{PK}` ghép, `Composition ◆`/`Aggregation ◇`. Đặt trang ngang A4 ở Giai đoạn H. | Thấp |
| 2.23 | `ERD-Overview.png` | 2912 H2.24 | **TOOL_LIMITATION** | Ảnh cũ có watermark VP Enterprise và thiếu vài bảng mới; đặt trang ngang A4 và ghi rõ giới hạn công cụ VP CE 18.1. | Cao (giới hạn tool) |
| 2.24 | `DEP-01.png` | 2912 H2.25 | **NEEDS REDRAW (F)** | Vẽ lại tách rõ từng service + từng DB + RabbitMQ giống phong cách kiến trúc Microservice `2912 Hình 2.25`. | Cao |
| 2.25 | `PKG-01.png` | Monorepo | **VERIFY (F)** | Mở kiểm tra trực quan ở Giai đoạn F. | Thấp |
| 2.26–2.32 | `CD-Design-01..07` | 2912 H2.26–2.54 | **PASS** | Vừa vẽ lại v4 theo đúng 4 tầng dọc `2912`, đầy đủ chữ ký, 0 cắt cụt, đã kiểm tra trực quan 7/7 PNG. | Đã xong |
| 2.33–2.36 | `SD-TK-01..04.png` | `seq_design` | **PASS** | 4 biểu đồ tuần tự thiết kế (Scenario v3) khớp code thực tế. | Đã xong |
| 2.37–2.40 | `SD-01..04.png` | 2912 H2.55–2.56 | **VERIFY (F)** | Mở kiểm tra trực quan `SD-02..04.png` ở Giai đoạn F. | Thấp |
| 2.41–2.46 | `ERD-Identity..Notification.png` | 2912 H2.57–2.66 | **TOOL_LIMITATION** | Giới hạn VP CE 18.1 không hỗ trợ sửa ERD không watermark; đã bổ sung `Bảng 2.9` & `Bảng 2.10` phản ánh 100% migration SQL thực tế. | Cao (giới hạn tool) |
| (2.47 cũ) | `KB-Storage.png` | Phi quan hệ | **REMOVED BY USER** | Người dùng đã yêu cầu bỏ `2.2.7 g` để mục `2.2.7` thuần nhất 6 ERD như `2912`. | Đã chốt |
| 2.47 mới | `COMM-01.png` | 2912 H2.67 | **NEEDS REDRAW (F)** | Đang dùng hộp 3D + đường trơn không mũi tên. Vẽ lại thành **UML Component Diagram** (`<<component>> <<service>>`) với mũi tên nét đứt chỉ hướng (`mTLS REST`, `WSS`, `Outbox AMQP`) giống `2912 Hình 2.67` ở Giai đoạn F! | Cao |

---

## 3. Tóm tắt các điểm ưu tiên sửa trong Giai đoạn B → H
1. **Giai đoạn B**: Cập nhật `UC-KB-02.png` (`Hình 2.3`, khôi phục 2 `Generalization` chuẩn `Book Room`) và `UC-KB-04.png` (`Hình 2.5`, 4 nhánh `<<Extend>>` chuẩn `Manage Room` gồm `Soạn thảo và chỉnh sửa bài tập`, `Xuất bản bài tập`, `Lưu trữ hoặc khôi phục bài tập` mở rộng `Quản lý bài tập`, `Xem trước bài tập` mở rộng `Soạn thảo và chỉnh sửa bài tập`).
2. **Giai đoạn C**: Sửa diễn đạt caption `Hình 2.6` (`29 lớp thực thể (bao gồm 3 lớp liên kết)`), thêm `{xor}` cho `PoseResult` trên `BCE-05.png`, bổ sung bảng trách nhiệm lớp giao diện (`View/Boundary`) theo `Classes diagram (analysis)`.
3. **Giai đoạn D**: Vẽ lại 4 Activity Diagrams (`AD-01..04.png`) theo **đa swimlane** (`Actor | Giao diện | Miền nghiệp vụ`) giống `2912 Hình 2.17–2.19`, và sửa nhãn `[Không trùng khung giờ]` bị đè trên `SD-PT-01.png`.
4. **Giai đoạn F**: Vẽ lại `DEP-01.png` (`Hình 2.24`, kiến trúc Microservice tách rõ 9 dịch vụ + kho dữ liệu) và `COMM-01.png` (`Hình 2.47`, Component Diagram mũi tên nét đứt có hướng như `2912 Hình 2.67`), kiểm tra trực quan `PKG-01.png` & `SD-02..04.png`.
5. **Giai đoạn G–H**: Thêm **trang ngang A4 (Landscape)** cho các biểu đồ lớn (`Hình 2.6`, `Hình 2.22`, `Hình 2.23`) trong `build_chuong2_docx.mjs`, xuất `Chuong_2_SmartGym_Web_Final.docx` (và đồng bộ `Chuong_2_SmartGym_Web_Revised.docx`), hoàn thiện bảng kiểm chứng cuối cùng.
