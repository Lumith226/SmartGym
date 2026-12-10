# BÁO CÁO KIỂM ĐỊNH VĂN PHONG HỌC THUẬT (CHAPTER2_LANGUAGE_AUDIT_V4_1)

- **Ngày thực hiện**: 2026-12-03
- **Phạm vi**: Toàn bộ văn bản Chương 2 (`2.1_phan_tich_he_thong.md`, `2.2_thiet_ke_he_thong.md`, caption, bảng biểu và kết luận).
- **Ghi chú**: Tài liệu kiểm định nội bộ, **không đưa vào báo cáo Word chính thức**.

## Bảng các trường hợp đã rà soát và hiệu chỉnh

| Vị trí | Câu cũ | Câu sửa | Lý do | Trạng thái |
|---|---|---|---|---|
| `2.1.1` (đoạn 1) | *"Mọi chức năng nghiệp vụ đều yêu cầu đăng nhập tài khoản hợp lệ."* | *"Các chức năng truy cập trước khi đăng nhập gồm đăng ký tài khoản, xác minh email, đăng nhập và khôi phục mật khẩu; các chức năng tập luyện cá nhân và quản trị hệ thống yêu cầu tài khoản đã xác thực hợp lệ."* | Loại trừ chính xác các chức năng truy cập trước đăng nhập thay vì khẳng định tuyệt đối sai thực tế. | **PASS** |
| `2.1.1` (đoạn 2) | *"Hệ thống phục vụ sự tương tác của 2 tác nhân chính..."* | *"Mô hình ca sử dụng của SmartGym Web trong phạm vi trình bày này tập trung vào hai vai trò người sử dụng trực tiếp là Người dùng và Quản trị viên... Các dịch vụ hỗ trợ bên ngoài (xác thực Google, gửi email, nhà cung cấp mô hình ngôn ngữ) được trình bày ở pha thiết kế kiến trúc và tương tác kỹ thuật tương ứng."* | Trình bày trung thực phạm vi 2 tác nhân người dùng, không hàm ý UML cấm tác nhân ngoài. | **PASS** |
| `2.1.1` (sau Bảng 2.1) | *"Những chức năng không được đề cập trong bảng trên mặc định không thuộc phạm vi của hệ thống."* | *(Đã xóa)* | Bảng 2.1 chỉ tóm tắt hoạt động chính, không nên khẳng định loại trừ cứng. | **PASS** |
| `2.1.3` (dưới Hình 2.3) | *"...(tương tự mô hình Book Room cho hai phương thức đặt phòng khác nhau)."* | *"Tập qua camera trực tiếp và Tải video phân tích tư thế là hai ca sử dụng chuyên biệt (`Generalization`) của Tập luyện với AI Pose. Chế độ camera cung cấp phản hồi về tư thế trong quá trình tập, còn chế độ video xử lý tệp bài tập do Người dùng tải lên."* | Loại bỏ liên hệ máy móc với bài toán khách sạn (`Book Room`). | **PASS** |
| `2.1.3` (dưới Hình 2.4) | *"...danh sách tài liệu trích dẫn đã kiểm chứng."* | *"...danh sách tài liệu trích dẫn từ kho tri thức."* | Tránh cụm từ mang tính tự xác nhận nội bộ (`đã kiểm chứng`). | **PASS** |
| `2.1.3` (dưới Hình 2.5) | *"...(theo mô hình Manage Room)."* | *"Từ danh sách bài tập của ca sử dụng cơ sở Quản lý bài tập, Quản trị viên có thể lựa chọn thực hiện các hành vi mở rộng (`«extend»`): Soạn thảo và chỉnh sửa bài tập, Xuất bản bài tập, và Lưu trữ hoặc khôi phục bài tập."* | Loại bỏ liên hệ máy móc với ví dụ khách sạn (`Manage Room`). | **PASS** |
| `2.1.4 a` | *"...do đó không tách thành lớp UserRole như mô hình đa vai trò."* | *"...mỗi tài khoản chỉ mang một giá trị vai trò đơn trị `USER` hoặc `ADMIN` nên được mô hình hóa trực tiếp thành thuộc tính `role` của lớp `User`."* | Giải thích trực tiếp theo nghiệp vụ SmartGym, bỏ so sánh thừa với bài mẫu đa vai trò. | **PASS** |
| `2.2.4` (đoạn mở đầu) | *"...kết nối giữa các tầng bằng quan hệ `Association`..."* | *"...thể hiện các mối liên kết giữa các tầng xử lý và các quan hệ `Composition`, `Aggregation`, `Association` ở tầng thực thể:"* | Không mặc định mọi quan hệ liên tầng đều là `Association`. | **PASS** |
| `2.2.6` (đoạn mở đầu) | *"...4 mẫu xử lý phân tán và nhất quán cốt lõi đã được kiểm chứng trong mã nguồn..."* | *"...4 mẫu xử lý phân tán và đảm bảo tính nhất quán dữ liệu phù hợp với đặc thù nghiệp vụ..."* | Bỏ cụm từ kiểu nhật ký audit (`đã được kiểm chứng trong mã nguồn`). | **PASS** |
| `2.2.6 a` | *"...giúp không bao giờ lộ JWT ra trình duyệt và thu hồi phiên tức thời..."* | *"...giúp tránh lưu trữ hoặc truyền trực tiếp JWT trên trình duyệt và cho phép thu hồi phiên khi đăng xuất hoặc khóa tài khoản."* | Bỏ khẳng định tuyệt đối (`không bao giờ`, `tức thời`). | **PASS** |
| `2.2.6 d` | *"...cô lập hoàn toàn sự cố mô hình AI... bảo đảm thư viện bài tập, lịch tập và nhật ký tập luyện luôn hoạt động bình thường..."* | *"`WebChatBff` giới hạn thời gian chờ tối đa 45 giây đối với dịch vụ hỏi đáp AI (`kb-rag-service`). Khi dịch vụ này không khả dụng hoặc vượt quá thời gian chờ, hệ thống trả về phản hồi lỗi phù hợp (`503 Degraded`); các chức năng không phụ thuộc vào dịch vụ AI không phải chờ xử lý yêu cầu hỏi đáp."* | Bỏ khẳng định tuyệt đối (`cô lập hoàn toàn`, `luôn hoạt động bình thường`). | **PASS** |
| `Bảng 2.9` (tiêu đề cột 2) | *"Ràng buộc chính (khớp migration thực tế)"* | *"Ràng buộc chính"* | Bỏ ngoặc đơn kiểu ghi chú audit. | **PASS** |

## Các trường hợp giữ lại có căn cứ
- `2.1:L55` (`kịch bản tương tác chuẩn`): thuật ngữ chuyên ngành hợp lệ.
- `2.1:L149` (`một bài tập cũ`, `phiên bản cũ`): ngữ nghĩa nghiệp vụ quản lý phiên bản bài tập, không phải lịch sử sửa báo cáo.
- Tên kỹ thuật hợp lệ: `Gemini`, `AI Pose`, `Ollama`, `Neo4j`, `PostgreSQL 18`, `Redis`, `RabbitMQ`, `RustFS`.
