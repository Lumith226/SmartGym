# BÁO CÁO AUDIT CHƯƠNG 2 — V4.1 (CHAPTER2_AUDIT_V4_1)

- **Ngày thực hiện**: 2026-12-03
- **Phạm vi**: Nghiệm thu đầy đủ **48 hình** (`Hình 2.1` → `Hình 2.48`), **10 bảng** (`Bảng 2.1` → `Bảng 2.10`) và toàn văn Chương 2 theo tiêu chí Prompt V4.1.

## 1. Cổng nghiệm thu P0+ (Văn phong học thuật)
- **Trạng thái**: **PASS** (chi tiết tại `CHAPTER2_LANGUAGE_AUDIT_V4_1.md`).
- Đã loại bỏ 100% cụm so sánh bài mẫu (`Book Room`, `Manage Room`, `UserRole như mô hình đa vai trò`), cụm nhật ký audit (`đã kiểm chứng`, `khớp migration thực tế`), khẳng định tuyệt đối (`luôn hoạt động bình thường`, `cô lập hoàn toàn`, `không bao giờ lộ JWT`, `Mọi chức năng nghiệp vụ đều yêu cầu đăng nhập`, `mặc định không thuộc phạm vi`).
- Tách sạch thuật ngữ công nghệ khỏi pha phân tích (`0` từ khóa kỹ thuật rò rỉ trong `2.1`).

## 2. Kết quả nghiệm thu theo nhóm biểu đồ (48 hình)

| Nhóm hình | Hình | Trạng thái | Kết quả xác minh & cập nhật V4.1 |
|---|---|---|---|
| Use Case (`2.1.2–2.1.3`) | `Hình 2.1` – `Hình 2.5` (`UC-01`, `UC-KB-01..04`) | **PASS** | Giữ 2 tác nhân (`Người dùng`, `Quản trị viên`), giữ khung xanh System Boundary; sửa `Hình 2.2` thành `Quản lý lịch tập` (`Tạo lịch tập mới`, `Dời buổi tập`, `Hủy buổi tập` `«extend»`, `Tạo lịch tập mới` `«include»` chọn chương trình & khung giờ); giữ 2 `Generalization` cho AI Pose (`Hình 2.3`); giữ `«extend»` cho Quản lý bài tập (`Hình 2.5`); mọi mũi tên chạm khít viền oval. |
| Lớp phân tích (`2.1.4`, `2.1.6`) | `Hình 2.6` – `Hình 2.13` (`CD-Analysis-Entity`, `BCE-01..07`) | **PASS** | 29 lớp thực thể (bao gồm 3 UML Association Class nét đứt) + 8 đối tượng miền Chatbot; `Hình 2.6` đặt trang ngang A4. |
| Hoạt động (`2.1.7`) | `Hình 2.14` – `Hình 2.17` (`AD-01..04`) | **PASS** | Đa swimlane (`Actor | Giao diện | Miền nghiệp vụ`); `AD-03.png` bổ sung nút `Decision` chỉ gọi `Miền Pose` khi `[Có đính kèm kết quả AI]`, nhánh `[Không đính kèm]` đi thẳng tới `Miền Chatbot`. |
| Tuần tự phân tích (`2.1.8`) | `Hình 2.18` – `Hình 2.21` (`SD-PT-01..04`) | **PASS** | Đủ Actor/Boundary/Control/Entity, `alt`/`opt`, không có actor LLM. |
| Lớp thiết kế (`2.2.1`, `2.2.4`) | `Hình 2.22`, `Hình 2.26` – `Hình 2.32` | **PASS** | 29 lớp thực thể thiết kế (trang ngang A4) + 7 biểu đồ lớp thiết kế 4 tầng dọc khớp mã nguồn, bỏ câu áp đặt mọi kết nối liên tầng là `Association`. |
| Tuần tự thiết kế (`2.2.5`) | `Hình 2.33` – `Hình 2.36` (`SD-TK-01..04`) | **PASS** | 4 kịch bản thiết kế Scenario v3. |
| Kiến trúc, Gói, Pattern, Giao tiếp | `Hình 2.24` (`DEP-01`), `Hình 2.25` (`PKG-01`), `Hình 2.37–2.40` (`SD-01..04`), `Hình 2.48` (`COMM-01`) | **PASS** | `DEP-01.png` tách riêng `LLM Provider (Ollama/Gemini)` (`<<external>>`) khỏi `JSON Release + Neo4j KG` (`<<storage>>`), đổi caption thành *Biểu đồ kiến trúc logic hệ thống Microservice*; `COMM-01.png` dùng mũi tên nét đứt chỉ hướng gọi rõ ràng. |
| Lưu trữ KB-RAG (`2.2.7 g`) | `Hình 2.47` (`KB-Storage.png`) | **PASS** | Đã khôi phục mục `2.2.7 g` và `Hình 2.47` tách bạch hoàn toàn `LLM Provider` khỏi khối lưu trữ phi quan hệ (`snapshot.json`, `embeddings.json`, 5 loại nút & 6 loại cạnh Neo4j, `RedisRagTombstones`). |
| ERD (`2.2.2`, `2.2.7 a–f`) | `Hình 2.23`, `Hình 2.41` – `Hình 2.46` | **TOOL_LIMITATION** | Visual Paradigm Community Edition 18.1 khóa tính năng tạo/chỉnh sửa ERD (chỉ mở trên bản Enterprise kèm watermark Evaluation). Đã sửa chính xác khóa chính ghép từng bảng trong `Bảng 2.9` (`PK(exercise_id, version)` cho `exercise_revisions`; `PK(exercise_id, version, group_id/equipment_id/media_id)` cho 3 bảng liên kết) và đặt `Hình 2.23` ở trang ngang A4. |

## 3. Bảng ánh xạ số hình cũ (Final 47 hình) → mới (Final_V3 48 hình)
- `Hình 2.1` – `Hình 2.46`: Giữ nguyên số thứ tự (riêng `Hình 2.2` đổi tên thành *Quản lý lịch tập*, `Hình 2.24` đổi tên thành *Biểu đồ kiến trúc logic hệ thống Microservice*).
- `Hình 2.47` (khôi phục): `KB-Storage.png` — *Mô hình lưu trữ phi quan hệ kho tri thức kb-rag-service*.
- `Hình 2.48` (từ `Hình 2.47` cũ): `COMM-01.png` — *Sơ đồ các thành phần dịch vụ và cơ chế giao tiếp trong hệ thống*.
