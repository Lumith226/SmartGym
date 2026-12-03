# Chuẩn hướng dẫn Phân tích & Thiết kế Hệ thống — Chương 2 (SmartGym Web)

## 1. Nguyên tắc nền tảng (Bắt buộc)

1. **Làm Phân tích Thiết kế Hệ thống (PTTKHT) độc lập với code:**
   - Thiết kế đi từ **bài toán nghiệp vụ thực tế** (top-down), **KHÔNG** suy ngược hay bị trói buộc bởi code, route, controller hay bảng CSDL hiện có trong repo.
   - Nếu một chức năng hoặc cấu trúc cần có theo đúng chuẩn PTTKHT nhưng code hiện tại chưa có (hoặc làm khác), **vẫn thiết kế đúng theo chuẩn PTTKHT** và ghi chú lại để cập nhật code sau khi review xong toàn bộ Chương 2.
2. **Bộ 4 tài liệu chuẩn tham chiếu bắt buộc:**
   - **Thu thập yêu cầu:** `E:\do an\SmartGym_Web\docs\references\B1.Thu-thap-yeu-cau.docx`
   - **Pha Phân tích:** `E:\do an\SmartGym_Web\docs\references\B2.-Phan-tich-final.docx`
   - **Pha Thiết kế:** `E:\do an\SmartGym_Web\docs\references\B3.Thiet-ke-final.docx`
   - **Bố cục, văn phong & kiến trúc Microservices:** `E:\do an\SmartGym_Web\docs\references\ĐỒ-ÁN-TỐT-NGHIỆP-2912.pdf`
3. **Tách bạch tuyệt đối giữa Pha Phân tích (`2.1`) và Pha Thiết kế (`2.2`):**
   - **Pha Phân tích (`2.1`):** Chỉ dùng ngôn ngữ nghiệp vụ tự nhiên. **Cấm** đưa tên công nghệ, giao thức hay chi tiết cài đặt (`BFF`, `JWT`, `Cookie`, `mTLS`, `PostgreSQL`, `btree_gist`, `ClamAV`, `Redis`, `RabbitMQ`, `SMTP`, `Gemini`, `API`, `JSONB`, `xóa mềm`, `slug`...).
   - **Pha Thiết kế (`2.2`):** Chuyển đổi có truy vết 1–1 từ pha Phân tích sang kiến trúc Microservices, kiểu dữ liệu ngôn ngữ lập trình, lược đồ CSDL, pattern và cơ chế đáp ứng yêu cầu phi chức năng.

---

## 2. Chuẩn Pha Thu thập yêu cầu (`2.1.1` – `2.1.3`, theo `B1` & `2912`)

### 2.1.1. Tác nhân và chức năng
- **Bỏ hoàn toàn Khách vãng lai (`Guest`)**: mọi chức năng của trang web chỉ sử dụng sau khi đăng ký và đăng nhập.
- **2 tác nhân chính**: `Người dùng` và `Quản trị viên` (kế thừa `Quản trị viên ──▷ Người dùng`). Không đưa hệ thống hạ tầng ngoài (`Google OAuth`, `Email Provider`, `Cloud LLM`) làm Actor ở pha phân tích.
- Nêu rõ mục đích hệ thống, mỗi gạch đầu dòng là 1 nhóm chức năng nghiệp vụ rõ ràng (không viết chi tiết nút bấm UI), kết thúc bằng câu chốt phạm vi theo `B1`.

### 2.1.2. Biểu đồ Use Case tổng quát (`Hình 2.1` & `Bảng 2.2`)
- Tên Use Case bắt đầu bằng **động từ chỉ hành động chủ động của Actor** (không dùng hành động tự động của hệ thống; không dùng *"Quản lý"* cho thao tác cá nhân đơn lẻ của `Người dùng`).
- Không tách thao tác cấu hình kỹ thuật/tiện ích phụ (*Cấu hình ID AI Pose*, *Import/Export dữ liệu*) thành UC lớn độc lập trên `UC-01`.
- Danh sách UC trên `Hình 2.1` và `Bảng 2.2` khớp **1–1** với `Bảng 2.1`.

### 2.1.3. Biểu đồ Use Case chi tiết & Kịch bản
- **Biểu đồ UC chi tiết:**
  - Trích **đúng tên 1 UC chính** từ `Hình 2.1`.
  - Phân rã UC con theo từng giao diện/bước tương tác của Actor; đúng ngữ nghĩa `<<Include>>` (bắt buộc) và `<<Extend>>` (tùy chọn).
  - Các UC yêu cầu đăng nhập có `<<Include>>` tới UC đăng nhập tương ứng (theo mẫu `B1`).
  - Không hiển thị khung chữ giữ chỗ `extension points / ExtensionPoint`.
  - Có mô tả ngắn các UC con ngay dưới mỗi hình.
- **Bảng kịch bản:**
  - Đủ **6 mục chuẩn**: `Use case`, `Actor`, `Tiền điều kiện`, `Hậu điều kiện`, `Kịch bản chính`, `Ngoại lệ`.
  - 1 bảng kịch bản tương ứng 1 UC chính, khớp 100% với hình UC chi tiết phía trên; mô tả rõ thông tin hệ thống hiển thị và thao tác nhập liệu ở từng màn hình.

---

## 3. Chuẩn Pha Phân tích (`2.1.4` – `2.1.8`, theo `B2` & `2912`)

### 2.1.4. Biểu đồ lớp thực thể pha phân tích (5 bước theo `B2`)
1. Tổng hợp mô tả hệ thống thành đoạn văn nghiệp vụ.
2. Trích danh từ (mỗi danh từ tính 1 lần, phân nhóm: người / vật / thông tin).
3. Đánh giá từng danh từ: chọn làm **Lớp thực thể**, chuyển thành **Thuộc tính**, hoặc **Loại bỏ** (quá trừu tượng / ngoài phạm vi).
4. Xác định **quan hệ số lượng**:
   - `1-1`: giữ nguyên hoặc gộp lại.
   - `1-n`: giữ nguyên.
   - **`n-n`: BẮT BUỘC đề xuất lớp thực thể trung gian ngay ở pha phân tích để tách thành ít nhất 2 quan hệ `1-n`** (không để sót quan hệ `n-n` trên biểu đồ lớp thực thể).
5. Xác định **quan hệ đối tượng** (thành phần, liên kết, kế thừa; các lớp thống kê nếu có sẽ kế thừa từ thực thể tương ứng).
- **Lưu ý vẽ `CD-Analysis-Entity` (theo `B2`):**
  - Đặt tên lớp và thuộc tính theo **code convention ngay từ pha phân tích** để sang pha thiết kế không phải đổi tên.
  - Thuộc tính **chưa có kiểu dữ liệu**.
  - Các lớp thực thể **chưa có thuộc tính `id`** trong pha phân tích.
  - Ghi đủ **bội số 2 đầu** trên mọi đường nối.

### 2.1.5 – 2.1.6. Phân rã miền & Biểu đồ lớp pha phân tích từng dịch vụ (BCE, theo `B2`)
- Mỗi giao diện xuất hiện đề xuất thành 1 lớp biên (`<<Boundary>>`, tiền tố `GD...`); các thành phần nhập (`in`), hiển thị (`out`), submit (`sub`) đề xuất thành thuộc tính của lớp biên.
- Mỗi xử lý tầng dưới đề xuất phương thức (tên theo code convention, rõ đầu vào / đầu ra) và gán cho lớp điều khiển (`<<Control>>`) / thực thể (`<<Entity>>`) tương ứng.
- Thuộc tính **chưa có kiểu dữ liệu**.
- **Quan hệ giữa các lớp thực thể trong biểu đồ modul phải thống nhất 100%** với biểu đồ lớp thực thể toàn hệ thống (`2.1.4`).

### 2.1.7 – 2.1.8. Biểu đồ hoạt động & Biểu đồ tuần tự pha phân tích (theo `B2`)
- **Biểu đồ hoạt động (`2.1.7`):** Tiêu đề và nội dung thuần ngôn ngữ nghiệp vụ; có Swimlane phân làn (*Tác nhân* / *Hệ thống*); không hiện `DecisionNode*` hay ngoặc kép `[[...]]`.
- **Biểu đồ tuần tự pha phân tích (`2.1.8`):**
  - Xuất phát từ kịch bản v2 (mỗi bước là 1 hành động của tác nhân hoặc lớp trong biểu đồ lớp modul).
  - Tuân thủ nghiêm **luật BCE**: `Boundary` không bao giờ gọi trực tiếp `Entity`.
  - Mọi thông điệp phải khớp **1–1** với tên phương thức và quan hệ đã khai trong `2.1.6`; mũi tên phản hồi dùng nét đứt; vẽ theo kịch bản chuẩn (theo mẫu `B2`), dành khung `alt` cho các nhánh lỗi kỹ thuật ở pha thiết kế (`2.2.5`).

---

## 4. Chuẩn Pha Thiết kế (`2.2.1` – `2.2.7`, theo `B3` & `2912`)

### 2.2.1. Thiết kế biểu đồ lớp thực thể (4 bước bắt buộc theo `B3`)
1. **Bổ sung thuộc tính `id`** cho các lớp thực thể, **trừ** các lớp kế thừa từ lớp cha (và lớp thống kê).
2. **Bổ sung kiểu dữ liệu tường minh** cho toàn bộ thuộc tính theo ngôn ngữ lập trình đã chọn (TypeScript).
3. **Chuyển đổi quan hệ `Association` sang `Aggregation (◇)` / `Composition (◆)`** (đúng ngữ nghĩa *whole–part*; không dùng sai Aggregation cho tham chiếu chéo).
4. **Bổ sung thuộc tính đối tượng tường minh**: giữa 2 lớp có quan hệ `Aggregation`/`Composition`, lớp chứa khai báo tường minh thuộc tính có kiểu là lớp còn lại (số ít `T` hoặc số nhiều `T[]` tương ứng bội số).
- Đặt tên lớp và thuộc tính theo code convention thống nhất với pha phân tích (nếu có đổi tên phải có bảng ánh xạ truy vết).

### 2.2.2 & 2.2.6. Thiết kế cơ sở dữ liệu (5 bước bắt buộc theo `B3` + chuẩn Microservices `2912`)
1. Mỗi lớp thực thể đề xuất 1 bảng dữ liệu tương ứng có tên gợi nhớ thống nhất.
2. Bỏ qua các thuộc tính kiểu đối tượng, đưa các thuộc tính kiểu cơ bản làm cột của bảng với **kiểu dữ liệu chuẩn PostgreSQL** (`uuid`, `timestamptz`, `boolean`, `text`, `jsonb`, `integer`, `numeric`).
3. Chuyển quan hệ số lượng giữa các lớp sang quan hệ giữa các bảng (`1-1` gộp nếu cùng miền; `1-n` giữ nguyên; không còn `n-n` vì đã tách bằng lớp trung gian từ `2.1.4`).
4. Thiết lập **PK** (`id` hoặc khóa phức hợp) và **FK** (bảng phía `n` tham chiếu PK bảng phía `1`); đầu Crow's Foot khớp bản số (`1:1` không vẽ chân gà); không vẽ FK vật lý xuyên CSDL ở mô hình Database-per-Service.
5. **Loại bỏ thuộc tính dẫn xuất / dư thừa dữ liệu** và **loại bỏ bảng cho các lớp thống kê** (tính động bằng truy vấn). Bổ sung bảng đặc tả **Ràng buộc, Chỉ mục (Index)** và **Vòng đời dữ liệu** (`deleted_at`, `expires_at`, dọn định kỳ).

### 2.2.3, 2.2.4, 2.2.5, 2.2.7. Kiến trúc, Thiết kế tĩnh & động từng dịch vụ (theo `B3` & `2912`)
- **Kiến trúc & Gói (`2.2.3`):** Tổ chức gói phân tầng rõ ràng; có bảng ánh xạ `Miền chức năng ↔ Service`.
- **Biểu đồ lớp pha thiết kế từng dịch vụ (`2.2.4`):** Thể hiện rõ lớp giao diện/BFF, Controller, Service, lớp truy xuất dữ liệu (Database/DAO/Repository) và lớp thực thể; dùng đúng `Aggregation (◇)` cho quan hệ giữ tham chiếu; không đè nhãn lên tên phương thức.
- **Thiết kế động (`2.2.5`):** Kịch bản v3 → Biểu đồ tuần tự cho từng luồng pattern cốt lõi, khớp đúng lớp/hàm đã thiết kế, có nhánh lỗi (`alt`), mũi tên Return nét đứt, Async đầu mở.
- **Phi chức năng (NFR):** Trình bày rõ cơ chế đáp ứng bảo mật, hiệu năng, độ sẵn sàng (chống SPOF, retry/DLQ, rate-limit, optimistic locking).

---

## 5. Quy trình làm việc & Công cụ vẽ

- **Công cụ vẽ:** Chỉ sử dụng **Visual Paradigm** (UML xuất sạch không watermark bằng **VP CE 18.1** theo đúng `diagramId`; ERD xuất bằng **VP Enterprise**).
- **Kiểm chứng bắt buộc:** Sau mỗi lần xuất ảnh PNG, **bắt buộc mở kiểm tra trực tiếp ảnh bằng `read_file`** trước khi đóng gói Word.
- **Định dạng & văn phong Word:**
  - Chữ đứng bình thường hoàn toàn trong đoạn văn, danh sách liệt kê và nội dung ô bảng (không in nghiêng, không in đậm nhấn mạnh thừa). Chỉ giữ in đậm ở tiêu đề mục, nhãn `Bảng 2.x:` / `Hình 2.x:`, hàng tiêu đề bảng và cột tên mục của bảng kịch bản.
  - Văn phong đồ án học thuật ngắn gọn, súc tích theo mẫu `ĐỒ-ÁN-TỐT-NGHIỆP-2912.pdf`: đi thẳng vào kết quả phân tích/thiết kế, **không** viết dài dòng lặp ý giữa các mục và **không** chép/kể lại câu lý thuyết hay lời khuyên của bài giảng (`B1`/`B2`/`B3`) vào thân báo cáo.
- **Review cuốn chiếu:** Sửa xong từng tiểu mục phải tự đánh giá phản biện theo góc nhìn PTTKHT rồi dừng lại để người dùng review trước khi chuyển sang mục kế tiếp.
