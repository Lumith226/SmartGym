## Mục lục

- [CHƯƠNG 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG](#chương-2-phân-tích-và-thiết-kế-hệ-thống)
  - [2.1. Phân tích hệ thống](#21-phân-tích-hệ-thống)
    - [2.1.1. Xác định các tác nhân và chức năng](#211-xác-định-các-tác-nhân-và-chức-năng)
    - [2.1.2. Biểu đồ Use Case tổng quát](#212-biểu-đồ-use-case-tổng-quát)
    - [2.1.3. Kịch bản các chức năng chính của hệ thống](#213-kịch-bản-các-chức-năng-chính-của-hệ-thống)
    - [2.1.4. Biểu đồ lớp toàn hệ thống](#214-biểu-đồ-lớp-toàn-hệ-thống)
    - [2.1.5. Phân rã hệ thống theo miền chức năng](#215-phân-rã-hệ-thống-theo-miền-chức-năng)
    - [2.1.6. Biểu đồ lớp pha phân tích từng dịch vụ](#216-biểu-đồ-lớp-pha-phân-tích-từng-dịch-vụ)
    - [2.1.7. Biểu đồ hoạt động](#217-biểu-đồ-hoạt-động)
    - [2.1.8. Biểu đồ tuần tự pha phân tích](#218-biểu-đồ-tuần-tự-pha-phân-tích)
  - [2.2. Thiết kế hệ thống](#22-thiết-kế-hệ-thống)
    - [2.2.1. Thiết kế biểu đồ lớp thực thể](#221-thiết-kế-biểu-đồ-lớp-thực-thể)
    - [2.2.2. Thiết kế cơ sở dữ liệu](#222-thiết-kế-cơ-sở-dữ-liệu)
    - [2.2.3. Thiết kế kiến trúc microservice](#223-thiết-kế-kiến-trúc-microservice)
    - [2.2.4. Biểu đồ lớp pha thiết kế từng dịch vụ](#224-biểu-đồ-lớp-pha-thiết-kế-từng-dịch-vụ)
    - [2.2.5. Biểu đồ tuần tự pha thiết kế](#225-biểu-đồ-tuần-tự-pha-thiết-kế)
    - [2.2.6. Các microservice pattern sử dụng trong hệ thống](#226-các-microservice-pattern-sử-dụng-trong-hệ-thống)
    - [2.2.7. Thiết kế lưu trữ dữ liệu từng dịch vụ](#227-thiết-kế-lưu-trữ-dữ-liệu-từng-dịch-vụ)
    - [2.2.8. Giao tiếp giữa các service](#228-giao-tiếp-giữa-các-service)
  - [2.3. Kết luận](#23-kết-luận)

---

# CHƯƠNG 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

## 2.1. Phân tích hệ thống

### 2.1.1. Xác định các tác nhân và chức năng

Hệ thống SmartGym Web hỗ trợ người dùng tra cứu thư viện bài tập, xây dựng chương trình và lập lịch tập luyện, phân tích tư thế bằng AI Pose, ghi nhật ký tiến độ, tính chỉ số thể hình, hỏi đáp kỹ thuật với Trợ lý AI và hỗ trợ quản trị viên quản lý nội dung, người dùng. Các chức năng truy cập trước khi đăng nhập gồm đăng ký tài khoản, xác minh email, đăng nhập và khôi phục mật khẩu; các chức năng tập luyện cá nhân và quản trị hệ thống yêu cầu tài khoản đã xác thực hợp lệ.

Mô hình ca sử dụng của SmartGym Web trong phạm vi trình bày này tập trung vào hai vai trò người sử dụng trực tiếp là **Người dùng** và **Quản trị viên**, trong đó Quản trị viên kế thừa toàn bộ chức năng của Người dùng. Các dịch vụ hỗ trợ bên ngoài như xác thực Google, gửi email và nhà cung cấp mô hình ngôn ngữ được trình bày ở pha thiết kế kiến trúc và tương tác kỹ thuật tương ứng.

#### Bảng 2.1: Tác nhân và các hoạt động chính của hệ thống

| STT | Tác nhân | Hoạt động chính |
|---|---|---|
| 1 | Người dùng | - Đăng ký tài khoản, xác minh email, đăng nhập bằng email/mật khẩu hoặc tài khoản Google, khôi phục mật khẩu và đăng xuất.<br>- Cập nhật hồ sơ cá nhân và đổi mật khẩu.<br>- Tra cứu, lọc bài tập theo từ khóa, Bản đồ cơ thể, dụng cụ, độ khó; xem hướng dẫn kỹ thuật và lộ trình tập mẫu.<br>- Tính và lưu mục tiêu chỉ số thể hình BMI, BMR, TDEE, Macro và theo dõi chỉ số cơ thể.<br>- Tạo, chỉnh sửa và quản lý chương trình tập cá nhân.<br>- Quản lý lịch tập luyện một lần hoặc định kỳ, dời giờ hoặc hủy buổi tập.<br>- Tập luyện với AI phân tích tư thế qua camera trực tiếp hoặc tải video và xem báo cáo kỹ thuật.<br>- Ghi nhật ký tập luyện thủ công, từ lịch hoặc từ AI Pose; chỉnh sửa, xóa mềm và khôi phục.<br>- Xem thống kê, biểu đồ tiến độ tập luyện.<br>- Hỏi đáp kỹ thuật thể hình với Trợ lý AI, tùy chọn đính kèm kết quả buổi tập AI.<br>- Xem thông báo và cài đặt nhận nhắc lịch tập. |
| 2 | Quản trị viên | - Thực hiện toàn bộ các chức năng của Người dùng.<br>- Quản lý tài khoản người dùng: tìm kiếm, lọc, tạo, sửa, khóa/mở khóa, xóa mềm, khôi phục và phân quyền.<br>- Xem báo cáo thống kê tổng quan hoạt động hệ thống.<br>- Quản lý thư viện bài tập: soạn thảo, xem trước, xuất bản, lưu trữ, khôi phục phiên bản và cấu hình AI Pose.<br>- Quản lý lộ trình tập mẫu, danh mục lộ trình và danh mục nhóm cơ, dụng cụ.<br>- Kiểm duyệt hình ảnh, video minh họa bài tập.<br>- Quản trị kho tri thức Trợ lý AI: giám sát nguồn tri thức và thu hồi trích dẫn hết hiệu lực.<br>- Xem lịch sử thao tác quản trị tài khoản và nội dung. |

### 2.1.2. Biểu đồ Use Case tổng quát

![UC-01](diagrams/UC-01.png)

*Hình 2.1: Biểu đồ Use Case tổng quát.*

Mô tả chi tiết 20 Use Case tổng quát của hệ thống:

#### Bảng 2.2: Danh sách các Use Case của hệ thống

| Use Case | Mô tả |
|---|---|
| Đăng ký tài khoản | Cho phép Người dùng tạo tài khoản mới và xác minh địa chỉ email để kích hoạt tài khoản. |
| Đăng nhập | Cho phép Người dùng đăng nhập bằng email/mật khẩu hoặc tài khoản Google, khôi phục mật khẩu khi quên và đăng xuất. |
| Cập nhật thông tin cá nhân | Cho phép Người dùng xem, chỉnh sửa thông tin hồ sơ cá nhân và đổi mật khẩu. |
| Tra cứu bài tập | Cho phép Người dùng tìm kiếm, lọc bài tập theo từ khóa, nhóm cơ trên Bản đồ cơ thể, dụng cụ, độ khó và xem chi tiết kỹ thuật, lộ trình tập mẫu. |
| Tính chỉ số thể hình | Cho phép Người dùng nhập thông số cơ thể, lưu mục tiêu thể hình để tính BMI, BMR, TDEE, Macro và ghi nhận diễn biến cân nặng theo thời gian. |
| Quản lý chương trình tập | Cho phép Người dùng tạo mới, chỉnh sửa, xem và xóa các chương trình tập luyện cá nhân. |
| Quản lý lịch tập | Cho phép Người dùng xem lịch tập cá nhân, tạo lịch tập mới một lần hoặc định kỳ hằng tuần, dời giờ hoặc hủy buổi tập. |
| Tập luyện với AI Pose | Cho phép Người dùng tập trực tiếp qua camera hoặc tải video lên để AI đếm số lần lặp, phát hiện lỗi tư thế và xem báo cáo kỹ thuật. |
| Ghi nhật ký tập luyện | Cho phép Người dùng ghi nhận buổi tập thủ công, từ buổi tập theo lịch hoặc nhập từ kết quả AI Pose; chỉnh sửa, xóa mềm và khôi phục nhật ký đã xóa. |
| Xem thống kê tiến độ | Cho phép Người dùng xem thống kê tổng hợp và biểu đồ tiến độ tập luyện theo thời gian. |
| Hỏi đáp với Trợ lý AI | Cho phép Người dùng đặt câu hỏi kỹ thuật thể hình, tùy chọn đính kèm kết quả buổi tập AI, để nhận câu trả lời có dẫn chứng nguồn tham khảo. |
| Xem thông báo và cài đặt nhắc lịch | Cho phép Người dùng xem danh sách thông báo và cài đặt kênh nhận nhắc lịch trong ứng dụng hoặc qua email cùng thời gian nhắc trước. |
| Quản lý người dùng | Cho phép Quản trị viên xem danh sách, tìm kiếm, lọc, tạo mới, chỉnh sửa, khóa/mở khóa, xóa mềm, khôi phục tài khoản và phân quyền người dùng. |
| Xem báo cáo thống kê | Cho phép Quản trị viên xem bảng điều khiển thống kê tổng quan về người dùng, thư viện nội dung, nhật ký tập luyện, phiên tập AI Pose và trạng thái kho tri thức AI. |
| Quản lý bài tập | Cho phép Quản trị viên soạn thảo, chỉnh sửa, xem trước, xuất bản, lưu trữ, gỡ bỏ, khôi phục phiên bản, cấu hình hỗ trợ AI Pose và nhập/xuất dữ liệu bài tập. |
| Quản lý lộ trình tập mẫu | Cho phép Quản trị viên tạo mới, chỉnh sửa, phân loại danh mục, sắp xếp thứ tự, xuất bản, lưu trữ và xóa mềm các lộ trình tập luyện mẫu. |
| Quản lý danh mục bài tập | Cho phép Quản trị viên thêm, sửa, lưu trữ và khôi phục danh mục nhóm cơ và dụng cụ tập luyện. |
| Kiểm duyệt hình ảnh, video minh họa | Cho phép Quản trị viên tải lên, duyệt quyền hiển thị, theo dõi hàng đợi kiểm tra an toàn tệp và quản lý hình ảnh, video minh họa cho bài tập. |
| Quản trị kho tri thức AI | Cho phép Quản trị viên giám sát trạng thái kho tri thức Trợ lý AI, xem nguồn tài liệu và thu hồi hoặc gỡ thu hồi các trích dẫn nội dung đã ngừng hiệu lực. |
| Xem lịch sử thao tác quản trị | Cho phép Quản trị viên tra cứu lịch sử thao tác quản trị trên cả hai miền: quản trị nội dung bài tập và quản trị tài khoản, phân quyền. |

### 2.1.3. Kịch bản các chức năng chính của hệ thống

Trong 20 Use Case ở mục 2.1.2, phần này tập trung đặc tả biểu đồ Use Case chi tiết và kịch bản tương tác chuẩn cho 4 chức năng nghiệp vụ cốt lõi. Để tránh dư thừa ký pháp UML, điều kiện đã xác thực tài khoản được quy ước thống nhất là Tiền điều kiện trong kịch bản thay vì lặp lại liên kết `<<Include>> Đăng nhập` trong mọi biểu đồ chi tiết.

##### a. Kịch bản các chức năng của Người dùng

- Chức năng "Quản lý lịch tập":

![UC-KB-01](diagrams/UC-KB-01.png)

*Hình 2.2: Biểu đồ Use Case chi tiết chức năng Quản lý lịch tập.*

Các ca sử dụng chi tiết:
- Từ màn hình xem lịch tập của ca sử dụng cơ sở Quản lý lịch tập, Người dùng có thể lựa chọn các hành vi mở rộng: Tạo lịch tập mới, Dời buổi tập hoặc Hủy buổi tập.
- Tạo lịch tập mới bao gồm hai hành vi bắt buộc: Chọn chương trình tập và Thiết lập khung giờ và chế độ lặp.

#### Bảng 2.3: Kịch bản chức năng Quản lý lịch tập

| Tên mục | Nội dung mô tả |
|---|---|
| **Use case** | Quản lý lịch tập |
| **Actor** | Người dùng |
| **Tiền điều kiện** | Người dùng đã đăng nhập thành công vào hệ thống. |
| **Hậu điều kiện** | - Thành công: Tùy thao tác của Người dùng, danh sách lịch tập được hiển thị đầy đủ; hoặc quy tắc lịch mới cùng các buổi tập dự kiến trong 5 tuần tới được lưu kèm lịch nhắc tập; hoặc buổi tập đã chọn được dời khung giờ mới (không trùng lịch) / chuyển trạng thái hủy và đồng bộ lại lịch nhắc tập.<br>- Thất bại: Không phát sinh lịch hoặc thay đổi trái quy tắc; dữ liệu lịch tập hiện có được giữ nguyên. |
| **Luồng chính** | 1. Từ giao diện chính, Người dùng chọn chức năng "Lịch tập".<br>2. Hệ thống hiển thị giao diện lịch tập cá nhân dạng tuần/tháng gồm danh sách các buổi tập đã đặt (ngày, khung giờ, tên chương trình, trạng thái) và nút "Đặt lịch mới".<br>3. Người dùng nhấn nút "Đặt lịch mới".<br>4. Hệ thống kiểm tra danh sách chương trình tập cá nhân và hiển thị giao diện tạo lịch gồm: danh sách chọn Chương trình tập, Chế độ lặp (Một lần / Hằng tuần), Các ngày trong tuần, Giờ bắt đầu, Thời lượng (phút), Múi giờ và nút "Xác nhận lập lịch".<br>5. Người dùng chọn chương trình tập, thiết lập khung giờ, chế độ lặp và nhấn "Xác nhận lập lịch".<br>6. Hệ thống sinh danh sách các buổi tập dự kiến trong 5 tuần tới và kiểm tra xung đột khung giờ với các buổi tập đang hoạt động của Người dùng.<br>7. Không phát hiện trùng lịch, hệ thống lưu lịch tập mới, tự động lên lịch nhắc tập theo cài đặt cá nhân và quay lại giao diện lịch tập kèm thông báo thành công. |
| **Luồng thay thế** | 2a. Người dùng muốn dời giờ hoặc hủy một buổi tập đã đặt: Tại giao diện lịch tập, Người dùng chọn buổi tập tương ứng, nhấn "Dời giờ" (nhập khung giờ mới để hệ thống kiểm tra không trùng lịch) hoặc "Hủy buổi" và xác nhận để hệ thống cập nhật trạng thái buổi tập và lịch nhắc tập. |
| **Luồng ngoại lệ** | 4.1. Người dùng chưa có chương trình tập cá nhân nào.<br>4.1.1. Hệ thống hiển thị thông báo chưa có chương trình tập kèm nút chuyển nhanh sang chức năng "Quản lý chương trình tập" để tạo mới.<br>6.1. Khung giờ mới bị trùng với một hoặc nhiều buổi tập đã đặt trước đó.<br>6.1.1. Hệ thống hủy thao tác lưu, hiển thị rõ danh sách các buổi tập bị trùng và giữ nguyên thông tin đang nhập để Người dùng quay lại bước 5 chọn khung giờ khác. |

- Chức năng "Tập luyện với AI Pose":

![UC-KB-02](diagrams/UC-KB-02.png)

*Hình 2.3: Biểu đồ Use Case chi tiết chức năng Tập luyện với AI Pose.*

Các ca sử dụng chi tiết:
- Tập qua camera trực tiếp và Tải video phân tích tư thế là hai ca sử dụng chuyên biệt của Tập luyện với AI Pose. Chế độ camera cung cấp phản hồi về tư thế trong quá trình tập, còn chế độ video xử lý tệp bài tập do Người dùng tải lên.
- Xem báo cáo kỹ thuật AI: Hành vi hiển thị tổng số lần lặp, đánh giá tư thế tổng quan và chi tiết lỗi kỹ thuật từng lần lặp sau khi phiên phân tích thành công.
- Lưu kết quả vào nhật ký tập luyện từ Xem báo cáo kỹ thuật AI: Hành vi tùy chọn tại màn hình báo cáo cho phép Người dùng lưu kết quả buổi tập AI vào nhật ký cá nhân.

#### Bảng 2.4: Kịch bản chức năng Tập luyện với AI Pose

| Tên mục | Nội dung mô tả |
|---|---|
| **Use case** | Tập luyện với AI Pose |
| **Actor** | Người dùng |
| **Tiền điều kiện** | Người dùng đã đăng nhập thành công; dịch vụ phân tích tư thế AI đang sẵn sàng và có danh sách bài tập hỗ trợ nhận diện tư thế. |
| **Hậu điều kiện** | - Thành công: Kết quả phân tích tư thế được lưu theo chính sách lưu trữ 30 ngày và hiển thị báo cáo chi tiết (kèm bản ghi nhật ký tập luyện mới nếu Người dùng chọn lưu).<br>- Thất bại: Phiên tập dừng an toàn, không tạo kết quả phân tích lỗi. |
| **Luồng chính** | 1. Từ giao diện chính, Người dùng chọn chức năng "Phòng tập AI".<br>2. Hệ thống hiển thị danh sách bài tập hỗ trợ AI Pose, hai lựa chọn chế độ ("Camera trực tiếp" / "Tải video lên"), ô xác nhận đồng ý xử lý hình ảnh và nút "Bắt đầu".<br>3. Người dùng chọn bài tập, tích ô đồng ý xử lý hình ảnh, chọn chế độ "Camera trực tiếp", cấp quyền camera và nhấn "Bắt đầu".<br>4. Hệ thống nhận diện khung xương 2D, đếm số lần lặp và cảnh báo lỗi tư thế theo thời gian thực cho đến khi Người dùng nhấn "Kết thúc buổi tập".<br>5. Hệ thống chốt kết quả phân tích (lưu trữ 30 ngày) và hiển thị màn hình "Báo cáo kỹ thuật AI" gồm: Tên bài tập, Chế độ tập, Tổng số lần lặp đo được, Đánh giá tư thế tổng quan, Bảng chi tiết từng lần lặp và các nút "Lưu vào nhật ký tập luyện", "Hỏi Trợ lý AI". |
| **Luồng thay thế** | 3a. Người dùng chọn chế độ "Tải video lên": Người dùng chọn tệp video từ thiết bị; hệ thống kiểm tra định dạng/dung lượng, tiếp nhận phân tích và chuyển sang bước 5 khi hoàn tất.<br>5a. Người dùng chọn "Lưu vào nhật ký tập luyện": Hệ thống mở biểu mẫu xác nhận (cho phép bổ sung mức tạ và ghi chú), kiểm tra điều kiện chống trùng/thời hạn 30 ngày, lưu bản ghi nhật ký mới và thông báo thành công. |
| **Luồng ngoại lệ** | 3.1. Người dùng từ chối quyền camera hoặc kết nối bị gián đoạn.<br>3.1.1. Hệ thống dừng phiên an toàn, hướng dẫn cấp quyền lại hoặc gợi ý chuyển sang chế độ tải video.<br>3a.1. Tệp video vượt giới hạn dung lượng, thời lượng hoặc sai định dạng.<br>3a.1.1. Hệ thống từ chối tệp và thông báo rõ điều kiện hợp lệ.<br>4.1. Không nhận diện được khung xương hoặc tư thế người tập rõ ràng trong khung hình.<br>4.1.1. Hệ thống thông báo không đủ dữ liệu để phân tích và hướng dẫn quay lại ở góc toàn thân, đủ ánh sáng.<br>5a.1. Kết quả AI này đã từng được lưu vào nhật ký trước đó hoặc đã quá thời hạn lưu trữ 30 ngày.<br>5a.1.1. Hệ thống không tạo trùng bản ghi và hiển thị thông báo tương ứng. |

- Chức năng "Hỏi đáp với Trợ lý AI":

![UC-KB-03](diagrams/UC-KB-03.png)

*Hình 2.4: Biểu đồ Use Case chi tiết chức năng Hỏi đáp với Trợ lý AI.*

Các ca sử dụng chi tiết:
- Nhập câu hỏi kỹ thuật: Cho phép Người dùng nhập nội dung thắc mắc về kỹ thuật bài tập hoặc dinh dưỡng và gửi tới Trợ lý AI.
- Xem câu trả lời và nguồn tham khảo: Cho phép Người dùng đọc câu trả lời tổng hợp cùng danh sách tài liệu trích dẫn từ kho tri thức.
- Đính kèm kết quả buổi tập AI: Hành vi tùy chọn gắn một kết quả phân tích AI Pose cá nhân còn hạn làm ngữ cảnh tư vấn.

#### Bảng 2.5: Kịch bản chức năng Hỏi đáp với Trợ lý AI

| Tên mục | Nội dung mô tả |
|---|---|
| **Use case** | Hỏi đáp với Trợ lý AI |
| **Actor** | Người dùng |
| **Tiền điều kiện** | Người dùng đã đăng nhập thành công; dịch vụ Trợ lý AI đang sẵn sàng. |
| **Hậu điều kiện** | - Thành công: Người dùng nhận được câu trả lời tư vấn kỹ thuật kèm danh sách nguồn tham khảo hợp lệ.<br>- Thất bại: Câu hỏi đang nhập được giữ nguyên và hệ thống hiển thị thông báo phù hợp. |
| **Luồng chính** | 1. Người dùng chọn chức năng "Hỏi đáp AI" từ giao diện chính.<br>2. Hệ thống hiển thị giao diện hội thoại gồm: khung lịch sử trao đổi trong phiên, ô tùy chọn đính kèm kết quả buổi tập AI gần đây, ô nhập câu hỏi và nút "Gửi".<br>3. Người dùng nhập câu hỏi kỹ thuật và nhấn nút "Gửi".<br>4. Hệ thống truy xuất bằng chứng liên quan trong kho tri thức thể hình (kết hợp từ khóa, ngữ nghĩa và đồ thị tri thức), tổng hợp câu trả lời và lọc bỏ các trích dẫn đã bị thu hồi.<br>5. Hệ thống hiển thị câu trả lời hoàn chỉnh kèm danh sách nguồn tri thức trích dẫn ngay trong khung hội thoại. |
| **Luồng thay thế** | 1a. Người dùng nhấn nút "Hỏi Trợ lý AI" từ màn hình Báo cáo kỹ thuật AI (hoặc chọn đính kèm tại bước 2): Hệ thống tự động gắn mã kết quả buổi tập AI làm ngữ cảnh, xác thực quyền sở hữu và thời hạn 30 ngày tại bước 4 trước khi truy xuất bằng chứng sửa lỗi tư thế tương ứng. |
| **Luồng ngoại lệ** | 4.1. Kết quả buổi tập AI đính kèm không hợp lệ, không thuộc quyền sở hữu hoặc đã hết hạn lưu trữ 30 ngày.<br>4.1.1. Hệ thống thông báo ngữ cảnh không còn hiệu lực và yêu cầu Người dùng quay lại bước 2 bỏ chọn hoặc chọn kết quả khác.<br>4.2. Kho tri thức không đủ căn cứ để trả lời câu hỏi.<br>4.2.1. Hệ thống thông báo chưa đủ căn cứ xác minh thay vì tự suy diễn.<br>4.3. Dịch vụ AI phản hồi quá thời gian chờ hoặc tạm gián đoạn.<br>4.3.1. Hệ thống giữ nguyên câu hỏi đã nhập và thông báo tạm gián đoạn để Người dùng thử lại sau. |

##### b. Kịch bản các chức năng của Quản trị viên

- Chức năng "Quản lý bài tập":

![UC-KB-04](diagrams/UC-KB-04.png)

*Hình 2.5: Biểu đồ Use Case chi tiết chức năng Quản lý bài tập.*

Các ca sử dụng chi tiết:
- Từ danh sách bài tập của ca sử dụng cơ sở Quản lý bài tập, Quản trị viên có thể lựa chọn thực hiện các hành vi mở rộng: Soạn thảo và chỉnh sửa bài tập, Xuất bản bài tập, và Lưu trữ hoặc khôi phục bài tập.
- Xem trước bài tập từ Soạn thảo và chỉnh sửa bài tập: Hành vi tùy chọn cho phép kiểm tra giao diện hiển thị của bản nháp trước khi quyết định xuất bản.

#### Bảng 2.6: Kịch bản chức năng Quản lý bài tập

| Tên mục | Nội dung mô tả |
|---|---|
| **Use case** | Quản lý bài tập |
| **Actor** | Quản trị viên |
| **Tiền điều kiện** | Quản trị viên đã đăng nhập bằng tài khoản có quyền quản trị hợp lệ. |
| **Hậu điều kiện** | - Thành công: Bản nháp được lưu, phiên bản công bố mới được cập nhật trên thư viện (nếu xuất bản) và lịch sử thao tác quản trị được ghi nhận.<br>- Thất bại: Phiên bản đang công bố hiện hành không bị ảnh hưởng và hệ thống thông báo rõ lý do từ chối. |
| **Luồng chính** | 1. Từ giao diện quản trị, Quản trị viên chọn chức năng "Quản lý bài tập".<br>2. Hệ thống hiển thị danh sách bài tập dạng bảng (Mã bài tập, Tên bài tập, Nhóm cơ chính, Trạng thái, Phiên bản hiện hành, Thao tác) cùng ô tìm kiếm, bộ lọc trạng thái và nút "Thêm bài tập mới".<br>3. Quản trị viên nhấn "Thêm bài tập mới" hoặc chọn "Chỉnh sửa" trên một bài tập hiện có.<br>4. Hệ thống mở giao diện soạn thảo bản nháp gồm: Tiêu đề, Mô tả, Độ khó, Các bước thực hiện, Lỗi thường gặp, Nhóm cơ, Dụng cụ, Tùy chọn hỗ trợ AI Pose, khu vực gắn Hình ảnh/Video minh họa và các nút "Lưu bản nháp", "Xem trước", "Xuất bản".<br>5. Quản trị viên nhập nội dung, đính kèm tệp hình ảnh/video minh họa đã đạt kiểm duyệt an toàn và nhấn "Lưu bản nháp".<br>6. Hệ thống kiểm tra tệp đính kèm, lưu phiên bản nháp mới và cho phép Quản trị viên nhấn "Xem trước" để kiểm tra giao diện hiển thị.<br>7. Khi nội dung đạt yêu cầu, Quản trị viên nhấn "Xuất bản" và xác nhận.<br>8. Hệ thống kiểm tra đầy đủ điều kiện xuất bản (nội dung bắt buộc, danh mục, media hợp lệ và không xung đột phiên bản chỉnh sửa đồng thời), chốt phiên bản công bố mới, ghi nhận lịch sử thao tác quản trị và thông báo xuất bản thành công. |
| **Luồng thay thế** | 2a. Quản trị viên chọn "Lưu trữ" để ngừng hiển thị một bài tập cũ trên thư viện công khai, hoặc chọn "Khôi phục" trên bài tập/phiên bản cũ để đưa hoạt động trở lại; hệ thống cập nhật trạng thái và ghi lịch sử thao tác quản trị. |
| **Luồng ngoại lệ** | 5.1. Tệp hình ảnh hoặc video tải lên không đạt kiểm duyệt an toàn hoặc sai định dạng.<br>5.1.1. Hệ thống từ chối tệp, thông báo lý do và yêu cầu Quản trị viên quay lại bước 5 chọn tệp hợp lệ.<br>8.1. Bài tập đang được quản trị viên khác chỉnh sửa đồng thời hoặc thiếu danh mục/hình ảnh hợp lệ.<br>8.1.1. Hệ thống từ chối xuất bản, giữ nguyên phiên bản công bố hiện hành và thông báo chi tiết để Quản trị viên quay lại bước 5 cập nhật bản nháp. |

### 2.1.4. Biểu đồ lớp toàn hệ thống

##### a. Xác định các lớp thực thể theo phương pháp trích danh từ

Áp dụng phương pháp trích danh từ từ mô tả nghiệp vụ, các Use Case và 4 kịch bản ở mục 2.1.1–2.1.3, danh sách danh từ quan trọng thu được gồm: hệ thống, trang web, người dùng, quản trị viên, tài khoản, phiên đăng nhập, yêu cầu email, mật khẩu, bài tập, phiên bản bài tập, lộ trình tập mẫu, danh mục lộ trình, nhóm cơ, dụng cụ, tài nguyên hình ảnh/video, chương trình tập, mục chương trình, lịch tập, buổi tập theo lịch, nhật ký tập luyện, bài tập trong nhật ký, hiệp tập, mục tiêu thể hình, chỉ số đo cơ thể, phiên phân tích video AI, phiên tập camera trực tiếp AI, kết quả phân tích AI, chi tiết từng lần lặp, thông báo, tùy chọn thông báo, nhật ký quản trị, câu hỏi, câu trả lời, ngữ cảnh buổi tập AI, bằng chứng, trích dẫn, nguồn tri thức, đoạn tri thức, tiêu chí kỹ thuật.

Phân loại và sàng lọc danh từ:
- Loại bỏ danh từ quá trừu tượng hoặc ranh giới hệ thống: *hệ thống*, *trang web*.
- Chuyển thành thuộc tính: *mật khẩu* thuộc thông tin xác thực tài khoản; *vai trò* được mô hình hóa trực tiếp thành thuộc tính `role` của lớp `User` do mỗi tài khoản chỉ mang một giá trị vai trò đơn trị `USER` hoặc `ADMIN`.
- Tách nhóm đối tượng tri thức và hỏi đáp gồm *câu hỏi*, *câu trả lời*, *ngữ cảnh buổi tập AI*, *bằng chứng*, *trích dẫn*, *nguồn tri thức*, *đoạn tri thức* và *tiêu chí kỹ thuật* vào mô hình nghiệp vụ riêng của miền Chatbot ở mục 2.1.6g để giữ biểu đồ tổng thể súc tích và phản ánh đúng đặc thù dữ liệu phi quan hệ.
- Gộp nhật ký quản trị tài khoản và nhật ký quản trị nội dung thành khái niệm nghiệp vụ chung `AuditLog` có thuộc tính `domain` ở pha phân tích.

Kết quả thu được **29 lớp thực thể nghiệp vụ** cho mô hình tổng thể toàn hệ thống:
- Nhóm Tài khoản và Kiểm toán (4): `User`, `Session`, `EmailAction`, `AuditLog`.
- Nhóm Thư viện bài tập và Lộ trình mẫu (10): `Exercise`, `ExerciseRevision`, `MuscleGroup`, `Equipment`, `MediaAsset`, 3 lớp liên kết (`RevisionMuscleGroup`, `RevisionEquipment`, `RevisionMedia`), `ProgramTemplate`, `ProgramCategory`.
- Nhóm Chương trình và Lịch tập (4): `WorkoutPlan`, `WorkoutPlanItem`, `WorkoutSchedule`, `WorkoutOccurrence`.
- Nhóm Nhật ký và Tiến độ thể hình (5): `WorkoutLog`, `LogExercise`, `LogSet`, `BodyGoal`, `BodyMeasurement`.
- Nhóm Phân tích tư thế AI (4): `PoseJob`, `PoseLiveSession`, `PoseResult`, `PoseRep`.
- Nhóm Thông báo (2): `Notification`, `NotificationPreference`.

##### b. Xác định quan hệ giữa các lớp

- Một người dùng có thể có nhiều phiên đăng nhập trên các thiết bị khác nhau, vòng đời gắn chặt với tài khoản → Quan hệ `User` – `Session` là `1 – 0..*`.
- Một người dùng có thể phát sinh nhiều yêu cầu xác minh email hoặc đặt lại mật khẩu, vòng đời gắn chặt với tài khoản → Quan hệ `User` – `EmailAction` là `1 – 0..*`.
- Một người dùng (đặc biệt là Quản trị viên) có thể thực hiện nhiều thao tác quản trị được ghi nhận vào nhật ký kiểm toán → Quan hệ `User` – `AuditLog` là `1 – 0..*`.
- Một người dùng có một cấu hình tùy chọn nhận thông báo cá nhân → Quan hệ `User` – `NotificationPreference` là `1 – 0..1`.
- Một người dùng có thể nhận nhiều thông báo nhắc tập hoặc thông báo hệ thống → Quan hệ `User` – `Notification` là `1 – 0..*`.
- Một người dùng thiết lập một hồ sơ mục tiêu thể hình (chiều cao, cân nặng, mức độ vận động, mục tiêu) → Quan hệ `User` – `BodyGoal` là `1 – 0..1`.
- Một người dùng có thể ghi nhận nhiều lần đo chỉ số cơ thể theo thời gian → Quan hệ `User` – `BodyMeasurement` là `1 – 0..*`.
- Một người dùng có thể tạo và quản lý nhiều chương trình tập cá nhân → Quan hệ `User` – `WorkoutPlan` là `1 – 0..*`.
- Một người dùng có thể ghi nhận nhiều nhật ký buổi tập theo thời gian → Quan hệ `User` – `WorkoutLog` là `1 – 0..*`.
- Một người dùng có thể gửi nhiều yêu cầu phân tích video tư thế AI → Quan hệ `User` – `PoseJob` là `1 – 0..*`.
- Một người dùng có thể thực hiện nhiều phiên tập trực tiếp qua camera với AI Pose → Quan hệ `User` – `PoseLiveSession` là `1 – 0..*`.
- Một bài tập có nhiều phiên bản biên tập và xuất bản theo lịch sử thay đổi, vòng đời gắn chặt với bài tập → Quan hệ `Exercise` – `ExerciseRevision` là `1 – 1..*`.
- Một phiên bản bài tập tác động lên nhiều nhóm cơ và một nhóm cơ xuất hiện ở nhiều phiên bản bài tập → Quan hệ `ExerciseRevision` – `MuscleGroup` là `n – n` → Đề xuất **lớp liên kết `RevisionMuscleGroup`** để xác định vai trò nhóm cơ chính/phụ.
- Một phiên bản bài tập sử dụng nhiều dụng cụ và một dụng cụ dùng cho nhiều phiên bản bài tập → Quan hệ `ExerciseRevision` – `Equipment` là `n – n` → Đề xuất **lớp liên kết `RevisionEquipment`**.
- Một phiên bản bài tập đính kèm nhiều hình ảnh/video minh họa và một tài nguyên media có thể dùng lại ở nhiều phiên bản bài tập → Quan hệ `ExerciseRevision` – `MediaAsset` là `n – n` → Đề xuất **lớp liên kết `RevisionMedia`** để lưu thứ tự hiển thị.
- Một lộ trình tập mẫu gồm nhiều bài tập và một bài tập có thể xuất hiện trong nhiều lộ trình tập mẫu → Quan hệ `ProgramTemplate` – `Exercise` là `0..* – 1..*`.
- Một lộ trình tập mẫu thuộc một hoặc nhiều danh mục phân loại lộ trình, và danh mục tồn tại độc lập với lộ trình → Quan hệ `ProgramTemplate` – `ProgramCategory` là `0..* – 1..*`.
- Một chương trình tập bao gồm nhiều mục bài tập có thứ tự và mục tiêu số hiệp/số lần lặp riêng; một bài tập có thể xuất hiện ở nhiều mục (kể cả lặp lại trong cùng chương trình) → Đề xuất lớp nghiệp vụ trung gian `WorkoutPlanItem` với quan hệ `WorkoutPlan` – `WorkoutPlanItem` là `1 – 1..*` và `Exercise` – `WorkoutPlanItem` là `1 – 0..*`.
- Một chương trình tập có thể được áp dụng cho nhiều quy tắc lịch tập khác nhau, trong khi quy tắc lịch tập có thể thay đổi độc lập → Quan hệ `WorkoutPlan` – `WorkoutSchedule` là `1 – 0..*`.
- Một quy tắc lịch tập sinh ra nhiều buổi tập cụ thể theo khung giờ (mở rộng cuốn chiếu 5 tuần tới), vòng đời gắn chặt với quy tắc lịch tập → Quan hệ `WorkoutSchedule` – `WorkoutOccurrence` là `1 – 0..*`.
- Một buổi tập theo lịch có thể phát sinh nhiều thông báo nhắc tập tương ứng → Quan hệ `WorkoutOccurrence` – `Notification` là `0..1 – 0..*`.
- Một buổi tập theo lịch có thể được ghi nhận hoàn thành bằng tối đa một nhật ký buổi tập → Quan hệ `WorkoutOccurrence` – `WorkoutLog` là `0..1 – 0..1`.
- Một nhật ký buổi tập gồm nhiều bài tập đã thực hiện, mỗi bài tập trong nhật ký có định danh riêng để sở hữu danh sách các hiệp tập → Đề xuất lớp nghiệp vụ trung gian `LogExercise` với quan hệ `WorkoutLog` – `LogExercise` là `1 – 1..*` và `Exercise` – `LogExercise` là `1 – 0..*`.
- Một bài tập trong nhật ký bao gồm nhiều hiệp tập chi tiết (số lần lặp, mức tạ, thời lượng, RPE), vòng đời gắn chặt với mục bài tập đó → Quan hệ `LogExercise` – `LogSet` là `1 – 1..*`.
- Một bài tập có thể là đối tượng phân tích của nhiều yêu cầu phân tích video AI hoặc nhiều phiên tập camera trực tiếp → Quan hệ `Exercise` – `PoseJob` là `1 – 0..*` và `Exercise` – `PoseLiveSession` là `1 – 0..*`.
- Một yêu cầu phân tích video hoặc một phiên tập camera trực tiếp khi hoàn tất sẽ sinh ra tối đa một kết quả phân tích AI (ràng buộc loại trừ XOR giữa hai nguồn) → Quan hệ `PoseJob` – `PoseResult` là `0..1 – 0..1` và `PoseLiveSession` – `PoseResult` là `0..1 – 0..1`.
- Một kết quả phân tích AI bao gồm chi tiết đánh giá của từng lần lặp động tác, vòng đời gắn chặt với kết quả đó → Quan hệ `PoseResult` – `PoseRep` là `1 – 0..*`.
- Một kết quả phân tích AI có thể được nhập vào tối đa một nhật ký buổi tập → Quan hệ `PoseResult` – `WorkoutLog` là `0..1 – 0..1`.
- Trong miền Chatbot tri thức, một nguồn tri thức gồm nhiều đoạn tri thức giữa `KnowledgeSource` và `KnowledgeChunk` với bội số `1 – 1..*` và một câu trả lời kèm nhiều trích dẫn tham khảo giữa `Answer` và `Citation` với bội số `1 – 0..*`.

##### c. Biểu đồ lớp thực thể pha phân tích

![CD-Analysis-Entity](diagrams/CD-Analysis-Entity.png)

*Hình 2.6: Biểu đồ lớp thực thể pha phân tích toàn hệ thống.*

### 2.1.5. Phân rã hệ thống theo miền chức năng

Dựa trên trách nhiệm nghiệp vụ, mức độ độc lập dữ liệu, khả năng mở rộng riêng biệt và ranh giới tự nhiên của các thực thể trong mô hình miền, hệ thống được phân rã thành 7 miền chức năng:

#### Bảng 2.7: Phân rã thành các miền chức năng

| STT | Miền chức năng | Mô tả |
|---|---|---|
| 1 | Identity | Quản lý tài khoản người dùng gồm đăng ký, xác minh email, đăng nhập, khôi phục mật khẩu, đăng xuất; quản lý phiên làm việc, cập nhật hồ sơ cá nhân, quản trị người dùng và lưu trữ lịch sử thao tác quản trị tài khoản. |
| 2 | Catalog | Quản lý thư viện bài tập với tra cứu, lọc theo Bản đồ cơ thể, dụng cụ, độ khó; quản lý lộ trình tập mẫu, danh mục lộ trình, nhóm cơ, dụng cụ, phiên bản bài tập, kiểm duyệt media và lưu lịch sử quản trị nội dung. |
| 3 | Workout | Quản lý chương trình tập luyện cá nhân, thiết lập quy tắc lịch tập một lần hoặc định kỳ 5 tuần và quản lý các buổi tập theo lịch gồm xem, dời giờ và hủy buổi tập. |
| 4 | Progress | Quản lý nhật ký tập luyện thủ công, từ lịch hoặc từ AI Pose có xóa mềm và khôi phục; quản lý mục tiêu, chỉ số thể hình BMI, BMR, TDEE, Macro, cân nặng và biểu đồ tiến độ. |
| 5 | Pose | Quản lý các phiên phân tích tư thế AI qua camera trực tiếp và tải video, đếm số lần lặp, phát hiện lỗi tư thế và lưu trữ báo cáo đánh giá kỹ thuật trong 30 ngày. |
| 6 | Notification | Quản lý tùy chọn nhận nhắc lịch tập, hộp thư thông báo cá nhân và điều phối gửi thông báo nhắc lịch qua ứng dụng hoặc email. |
| 7 | Chatbot | Tiếp nhận câu hỏi kỹ thuật có tùy chọn gắn ngữ cảnh buổi tập AI, truy xuất kho tri thức thể hình theo từ khóa, ngữ nghĩa và đồ thị tri thức, tổng hợp câu trả lời có trích dẫn và kiểm soát thu hồi trích dẫn hết hiệu lực. |

### 2.1.6. Biểu đồ lớp pha phân tích từng dịch vụ

Các biểu đồ dưới đây trích xuất trực tiếp các lớp thực thể theo từng miền chức năng từ Hình 2.6, giữ nhất quán tên lớp, thuộc tính, quan hệ và bổ sung phương thức nghiệp vụ tương ứng:

##### a. Biểu đồ lớp pha phân tích miền Identity

![BCE-01](diagrams/BCE-01.png)

*Hình 2.7: Biểu đồ lớp thực thể pha phân tích miền Identity.*

##### b. Biểu đồ lớp pha phân tích miền Catalog

![BCE-02](diagrams/BCE-02.png)

*Hình 2.8: Biểu đồ lớp thực thể pha phân tích miền Catalog.*

##### c. Biểu đồ lớp pha phân tích miền Workout

![BCE-03](diagrams/BCE-03.png)

*Hình 2.9: Biểu đồ lớp thực thể pha phân tích miền Workout.*

##### d. Biểu đồ lớp pha phân tích miền Progress

![BCE-04](diagrams/BCE-04.png)

*Hình 2.10: Biểu đồ lớp thực thể pha phân tích miền Progress.*

##### e. Biểu đồ lớp pha phân tích miền Pose

![BCE-05](diagrams/BCE-05.png)

*Hình 2.11: Biểu đồ lớp thực thể pha phân tích miền Pose.*

##### f. Biểu đồ lớp pha phân tích miền Notification

![BCE-06-Notification](diagrams/BCE-06-Notification.png)

*Hình 2.12: Biểu đồ lớp thực thể pha phân tích miền Notification.*

##### g. Biểu đồ lớp pha phân tích miền Chatbot

Miền Chatbot không tạo bảng hội thoại dài hạn mà vận hành trên 8 đối tượng nghiệp vụ và tri thức cốt lõi: `Question`, `PoseContext`, `Answer`, `Citation`, `Evidence`, `TechniqueCriterion`, `KnowledgeSource` và `KnowledgeChunk`.

![BCE-07-Chatbot](diagrams/BCE-07-Chatbot.png)

*Hình 2.13: Biểu đồ lớp thực thể pha phân tích miền Chatbot và kho tri thức.*

### 2.1.7. Biểu đồ hoạt động

##### a. Lập lịch tập luyện

![AD-01](diagrams/AD-01.png)

*Hình 2.14: Biểu đồ hoạt động "Lập lịch tập luyện".*

##### b. Tập luyện với AI Pose

![AD-02](diagrams/AD-02.png)

*Hình 2.15: Biểu đồ hoạt động "Tập luyện với AI Pose".*

##### c. Hỏi đáp với Trợ lý AI

![AD-03](diagrams/AD-03.png)

*Hình 2.16: Biểu đồ hoạt động "Hỏi đáp với Trợ lý AI".*

##### d. Quản lý và xuất bản bài tập

![AD-04](diagrams/AD-04.png)

*Hình 2.17: Biểu đồ hoạt động "Quản lý và xuất bản bài tập".*

### 2.1.8. Biểu đồ tuần tự pha phân tích

Các biểu đồ tuần tự dưới đây mô hình hóa tương tác giữa tác nhân, đối tượng biên (Boundary), đối tượng điều khiển (Control) và đối tượng thực thể (Entity) cho 4 chức năng cốt lõi. Trách nhiệm tĩnh của các lớp biên và điều khiển tham gia gồm:
- **Lập lịch tập luyện**: `GDLichTap` tiếp nhận yêu cầu xem, tạo, dời, hủy lịch và hiển thị cảnh báo trùng khung giờ; `DieuKhienLichTap` kiểm tra danh sách chương trình, sinh buổi tập cuốn chiếu 5 tuần, kiểm tra xung đột và đồng bộ lịch nhắc tập.
- **Tập luyện với AI Pose**: `GDPhongTapAI` thu nhận lựa chọn bài tập, xác nhận đồng ý xử lý hình ảnh, chế độ camera trực tiếp hoặc tải video và hiển thị báo cáo kỹ thuật AI; `DieuKhienPoseAI` điều phối phiên phân tích, lưu kết quả 30 ngày và chuyển tiếp thao tác lưu nhật ký tập luyện.
- **Hỏi đáp với Trợ lý AI**: `GDHoiDapAI` tiếp nhận câu hỏi, tùy chọn đính kèm kết quả buổi tập AI và hiển thị câu trả lời kèm danh sách nguồn tham khảo; `DieuKhienHoiDapAI` xác thực ngữ cảnh AI còn hạn, điều phối truy xuất bằng chứng và tổng hợp phản hồi.
- **Quản lý và xuất bản bài tập**: `GDQuanLyBaiTap` hiển thị bảng bài tập quản trị, biểu mẫu soạn thảo, xem trước bản nháp và trạng thái xuất bản; `DieuKhienThuVien` kiểm duyệt tệp đính kèm, kiểm soát phiên bản chỉnh sửa, xuất bản hoặc lưu trữ và ghi nhật ký quản trị.

##### a. Lập lịch tập luyện

![SD-PT-01](diagrams/SD-PT-01.png)

*Hình 2.18: Biểu đồ tuần tự pha phân tích "Lập lịch tập luyện".*

##### b. Tập luyện với AI Pose

![SD-PT-02](diagrams/SD-PT-02.png)

*Hình 2.19: Biểu đồ tuần tự pha phân tích "Tập luyện với AI Pose".*

##### c. Hỏi đáp với Trợ lý AI

![SD-PT-03](diagrams/SD-PT-03.png)

*Hình 2.20: Biểu đồ tuần tự pha phân tích "Hỏi đáp với Trợ lý AI".*

##### d. Quản lý và xuất bản bài tập

![SD-PT-04](diagrams/SD-PT-04.png)

*Hình 2.21: Biểu đồ tuần tự pha phân tích "Quản lý và xuất bản bài tập".*

## 2.2. Thiết kế hệ thống

### 2.2.1. Thiết kế biểu đồ lớp thực thể

Từ 29 lớp thực thể ở mục 2.1.4, biểu đồ lớp thực thể pha thiết kế được chuyển đổi theo các nguyên tắc sau:
- **Định danh và khóa chính**: Bổ sung `id: string` cho các thực thể độc lập; giữ **khóa chính ghép `{PK}`** cho `ExerciseRevision` `(exerciseId, version)` và 3 lớp chuyển đổi từ Association Class (`RevisionMuscleGroup`, `RevisionEquipment`, `RevisionMedia`); dùng khóa tự nhiên theo người dùng cho `NotificationPreference` (`userId`) và `BodyGoal` (`ownerUserId`).
- **Kiểu dữ liệu và kỹ thuật**: Gán kiểu tường minh theo TypeScript cho 6 dịch vụ nghiệp vụ và Python cho dịch vụ AI, đồng thời bổ sung thuộc tính khóa lạc quan `version`, `editVersion` và xóa mềm `deletedAt`.
- **Quan hệ theo vòng đời**: Giữ `Composition ◆` và `Aggregation ◇` trong cùng miền dữ liệu, khai báo tường minh mảng thành phần gồm `revisions`, `items`, `occurrences`, `exercises`, `sets`, `reps`, và dùng mã định danh tham chiếu `ownerUserId`, `exerciseId`, `occurrenceId`, `poseResultId` giữa các dịch vụ để bảo đảm độc lập dữ liệu.

![CD-Design-Entity](diagrams/CD-Design-Entity.png)

*Hình 2.22: Thiết kế biểu đồ lớp thực thể toàn hệ thống.*

### 2.2.2. Thiết kế cơ sở dữ liệu

Mô hình lớp thiết kế được ánh xạ thành lược đồ cơ sở dữ liệu quan hệ PostgreSQL 18 theo nguyên tắc Database per Service: mỗi dịch vụ nghiệp vụ sở hữu một cơ sở dữ liệu riêng. Trên lược đồ tổng thể mức logic, đường nét liền biểu diễn khóa ngoại nội bộ trong cùng miền, đường nét đứt biểu diễn tham chiếu logic xuyên dịch vụ. Bảng `credentials` được tách từ `users` để hỗ trợ đăng nhập Google OAuth qua `google_subject`; 3 lớp liên kết ánh xạ thành 3 bảng khóa ghép `revision_muscle_groups`, `revision_equipment`, `revision_media`.

Ngoài 6 cơ sở dữ liệu PostgreSQL 18, hệ thống sử dụng RustFS lưu hình ảnh và video, Redis làm bộ nhớ đệm cho phiên đăng nhập, giới hạn tần suất, KPI quản trị 30 giây và tập khóa `smartgym:rag:tombstones`, cùng kho tri thức phi quan hệ gồm tệp JSON release và Neo4j cho `kb-rag-service`.

![ERD-Overview](diagrams/ERD-Overview.png)

*Hình 2.23: Biểu đồ cơ sở dữ liệu tổng thể mức logic.*

### 2.2.3. Thiết kế kiến trúc microservice

Hệ thống được xây dựng theo kiến trúc Microservice gồm 9 dịch vụ độc lập trong một Monorepo thống nhất: 1 cổng truy cập web dạng Web BFF (`Next.js 16`), 6 dịch vụ nghiệp vụ (`NestJS` + `PostgreSQL 18`) và 2 dịch vụ trí tuệ nhân tạo (`Python FastAPI`) nhằm tách biệt tài nguyên tính toán và cô lập lỗi:
- `web` (Web BFF — Next.js 16)
- `identity-service` (NestJS)
- `catalog-service` (NestJS)
- `workout-service` (NestJS)
- `progress-service` (NestJS)
- `pose-service` (NestJS)
- `notification-service` (NestJS)
- `pose-engine` (Python FastAPI — RTMPose + ST-GCN++ V4)
- `kb-rag-service` (Python FastAPI — Hybrid Retrieval BM25 + Dense Vector + KG/Neo4j)

![DEP-01](diagrams/DEP-01.png)

*Hình 2.24: Biểu đồ kiến trúc logic hệ thống Microservice.*

![PKG-01](diagrams/PKG-01.png)

*Hình 2.25: Biểu đồ gói tổ chức mã nguồn Monorepo.*

#### Bảng 2.8: Danh sách các Service, ánh xạ Miền chức năng và Mô tả

| STT | Tên Service | Miền chức năng | Mô tả |
|---|---|---|---|
| 1 | `web` (Web BFF) | Cổng truy cập | Điểm truy cập duy nhất từ trình duyệt, quản lý giao diện, cookie phiên `__Host-`, tổng hợp KPI quản trị (cache Redis 30 giây), lọc trích dẫn `smartgym:rag:tombstones` và định tuyến yêu cầu qua mTLS. |
| 2 | `identity-service` | Identity | Quản lý tài khoản, xác thực mật khẩu Argon2id và Google OAuth, phiên đăng nhập, xác minh email, quản trị người dùng, nhật ký `identity_audit` và phát hành JWT ngắn hạn (5 phút). |
| 3 | `catalog-service` | Catalog | Quản lý thư viện bài tập, Bản đồ cơ thể, lộ trình tập mẫu (`program_templates`, `program_categories`), danh mục nhóm cơ/dụng cụ, phiên bản bài tập bất biến, kiểm duyệt media ClamAV và nhật ký `catalog_audit`. |
| 4 | `workout-service` | Workout | Quản lý chương trình tập luyện, quy tắc lịch tập, mở rộng chuỗi buổi tập cuốn chiếu 5 tuần và kiểm soát chống trùng lịch bằng ràng buộc `btree_gist`. |
| 5 | `progress-service` | Progress | Quản lý nhật ký tập luyện (xóa mềm bảo toàn dữ liệu và khôi phục), nhập chỉ số từ AI Pose chống trùng, lưu mục tiêu/chỉ số cơ thể (`body_goals`, `body_measurements`) và thống kê tiến độ. |
| 6 | `pose-service` | Pose | Điều phối phiên tập camera trực tiếp (`pose_live_sessions`) và hàng đợi phân tích video (`pose_jobs`), lưu kết quả bất biến 30 ngày (`pose_results`, `pose_reps`) và xóa video gốc sau tối đa 24 giờ. |
| 7 | `notification-service` | Notification | Tiêu thụ sự kiện từ RabbitMQ có khử trùng, lưu bản chiếu buổi tập (`occurrence_projection`), quản lý hộp thư thông báo và gửi email nhắc lịch qua `DeliveryWorker`. |
| 8 | `pose-engine` | Pose | Dịch vụ AI Python/FastAPI thực hiện tìm khớp cơ thể 2D và phân tích chuỗi động tác bằng ST-GCN++ theo hợp đồng nội bộ của miền Pose. Trong phạm vi nghiên cứu Chương 3 (6 bài tập), mô hình cải tiến được chọn cho 5 bài và mô hình gốc cho Chống đẩy; bản tích hợp web chạy qua cùng giao diện dịch vụ và tách biệt luồng video toàn clip (`repCount = null`) với luồng camera trực tiếp. |
| 9 | `kb-rag-service` | Chatbot | Dịch vụ Trợ lý AI Python/FastAPI tiếp nhận câu hỏi, nhóm chức năng, kết quả quan sát và lịch sử hội thoại (`/v1/chatbot`), thực hiện truy xuất lai 3 kênh (từ khóa BM25 + vector `qwen3-embedding:0.6b` + đồ thị Neo4j, hợp nhất bằng Reciprocal Rank Fusion với hằng số 60), sinh câu trả lời có dẫn chứng nguồn qua nhà cung cấp LLM cấu hình (Gemini 3.5 Flash-Lite ở bản bàn giao R4 hoặc Ollama cục bộ). |

### 2.2.4. Biểu đồ lớp pha thiết kế từng dịch vụ

Các biểu đồ lớp pha thiết kế dưới đây được tổ chức theo cấu trúc phân tầng, thể hiện các mối liên kết giữa các tầng xử lý và các quan hệ `Composition`, `Aggregation`, `Association` ở tầng thực thể:

##### a. Identity-service

![CD-Design-01](diagrams/CD-Design-01.png)

*Hình 2.26: Biểu đồ lớp pha thiết kế Identity-service.*

`WebAuthBff` quản lý cookie phiên và định tuyến tới `AccountsController`. `IdentityService` xử lý Argon2id, Google OAuth, phát hành JWT ngắn hạn, xóa mềm người dùng và ghi dữ liệu qua `IdentityDatabase` để `IdentityOutboxRelay` đẩy sự kiện sang RabbitMQ.

##### b. Catalog-service

![CD-Design-02](diagrams/CD-Design-02.png)

*Hình 2.27: Biểu đồ lớp pha thiết kế Catalog-service.*

`ExerciseLibraryController`, `AdminExercisesController` và `AdminMediaController` ủy quyền cho `ExerciseLibraryService`, `AdminCatalogService` và `MediaVerifierWorker` (quét ClamAV) thao tác qua `CatalogDatabase` trên nhóm thực thể bài tập, phiên bản, danh mục và media.

##### c. Workout-service

![CD-Design-03](diagrams/CD-Design-03.png)

*Hình 2.28: Biểu đồ lớp pha thiết kế Workout-service.*

`PlansController` và `SchedulingController` gọi `PlansService` và `SchedulesService` sinh buổi tập cho 5 tuần tới và lưu trong cùng một giao dịch xuống `WorkoutDatabase`; `ScheduleMaterializer` định kỳ bổ sung lịch các tuần tiếp theo và đẩy `outbox_events`.

##### d. Progress-service

![CD-Design-04](diagrams/CD-Design-04.png)

*Hình 2.29: Biểu đồ lớp pha thiết kế Progress-service.*

`LogsController` và `SummaryController` gọi `LogsService` để ghi nhật ký chống trùng, nhập kết quả AI Pose có xác minh chủ sở hữu, xóa mềm hoặc khôi phục; và gọi `SummaryService` để tính BMI, BMR, TDEE, Macro và tổng hợp tiến độ qua `ProgressDatabase`.

##### e. Pose-service và pose-engine

![CD-Design-05](diagrams/CD-Design-05.png)

*Hình 2.30: Biểu đồ lớp pha thiết kế Pose-service và pose-engine.*

`PoseJobsController` và `PoseLiveController` gọi `PoseJobsService` điều phối suy luận sang `PoseEngineFastAPI` (Python: `RTMPose` + `ST-GCN++ V4`), lưu `PoseResult`/`PoseRep` bất biến 30 ngày trên `PoseDatabase` và xóa video gốc trong 24 giờ.

##### f. Notification-service

![CD-Design-06-Notification](diagrams/CD-Design-06-Notification.png)

*Hình 2.31: Biểu đồ lớp pha thiết kế Notification-service.*

`InboxController` gọi `NotificationsService` tiếp nhận sự kiện RabbitMQ có loại bỏ sự kiện trùng lặp và cập nhật `NotificationDatabase`; thành phần `DeliveryWorker` nhận các thông báo đến hạn và sử dụng khóa dữ liệu `FOR UPDATE SKIP LOCKED` để tránh nhiều tiến trình cùng xử lý một thông báo.

##### g. kb-rag-service

![CD-Design-07-RAG](diagrams/CD-Design-07-RAG.png)

*Hình 2.32: Biểu đồ lớp pha thiết kế kb-rag-service.*

`WebChatBff` xác thực phiên, lấy ngữ cảnh AI Pose, áp dụng giới hạn chờ 45 giây và lọc `smartgym:rag:tombstones` trên Redis. Phía Python FastAPI, `KbFastApiApp` gọi `ChatbotEngine` phối hợp `Retriever` thực hiện 3 kênh BM25, Dense Vector và `KnowledgeGraph` Neo4j có dự phòng `local_snapshot`, sau đó gọi `LlmProviders` qua Ollama hoặc Gemini để sinh `ChatbotResponse` có trích dẫn nguồn.

### 2.2.5. Biểu đồ tuần tự pha thiết kế

Bốn biểu đồ tuần tự pha thiết kế dưới đây mô tả luồng gọi kỹ thuật chi tiết cho 4 chức năng cốt lõi:

##### a. Lập lịch tập luyện

![SD-TK-01](diagrams/SD-TK-01.png)

*Hình 2.33: Biểu đồ tuần tự pha thiết kế chức năng Lập lịch tập luyện.*

##### b. Tập luyện với AI Pose và Lưu nhật ký

![SD-TK-02](diagrams/SD-TK-02.png)

*Hình 2.34: Biểu đồ tuần tự pha thiết kế chức năng Tập luyện với AI Pose và Lưu nhật ký.*

##### c. Hỏi đáp với Trợ lý AI

![SD-TK-03](diagrams/SD-TK-03.png)

*Hình 2.35: Biểu đồ tuần tự pha thiết kế chức năng Hỏi đáp với Trợ lý AI.*

##### d. Quản lý và xuất bản bài tập

![SD-TK-04](diagrams/SD-TK-04.png)

*Hình 2.36: Biểu đồ tuần tự pha thiết kế chức năng Quản lý và xuất bản bài tập.*

### 2.2.6. Các microservice pattern sử dụng trong hệ thống

Bên cạnh hai mẫu kiến trúc nền tảng là Web BFF và Database per Service, hệ thống áp dụng 4 mẫu xử lý phân tán và đảm bảo tính nhất quán dữ liệu phù hợp với đặc thù nghiệp vụ mà không cần dùng Saga, Event Sourcing hay CQRS:

##### a. Mẫu Web BFF Session-to-JWT và xác thực mTLS nội bộ

![SD-01](diagrams/SD-01.png)

*Hình 2.37: Biểu đồ luồng Pattern Web BFF Session-to-JWT và mTLS.*

Trình duyệt chỉ giữ cookie phiên `__Host-sg_session`; Web BFF gọi `POST /internal/introspect` sang `identity-service` qua mTLS để nhận JWT ngắn hạn (5 phút) đính kèm khi gọi dịch vụ đích, giúp tránh lưu trữ hoặc truyền trực tiếp JWT trên trình duyệt và cho phép thu hồi phiên khi đăng xuất hoặc khóa tài khoản.

##### b. Mẫu Transactional Outbox / Inbox kết hợp chống chồng lịch GiST

![SD-04](diagrams/SD-04.png)

*Hình 2.38: Biểu đồ luồng Transactional Outbox/Inbox và chống chồng lịch GiST.*

`workout-service` lưu buổi tập và `outbox_events` trong cùng một giao dịch PostgreSQL. Tiến trình `OutboxRelay` nhận quyền xử lý bản ghi bằng khóa dữ liệu `FOR UPDATE SKIP LOCKED` kèm `lease_token` để đẩy sang RabbitMQ, còn `notification-service` loại bỏ sự kiện trùng lặp qua `inbox_events` trước khi lập lịch nhắc tập.

##### c. Mẫu kết quả AI không đổi và ngăn ghi dữ liệu trùng sang Progress

![SD-02](diagrams/SD-02.png)

*Hình 2.39: Biểu đồ luồng kết quả AI Pose không đổi và ngăn ghi trùng sang Progress.*

Kết quả AI được lưu ở trạng thái không đổi trong 30 ngày tại `pose-service`; khi Người dùng nhập vào nhật ký, `progress-service` gọi mTLS xác minh chủ sở hữu, sao chụp chỉ số cần thiết và ngăn ghi dữ liệu trùng qua bảng `progress_idempotency` cùng chỉ mục duy nhất `(owner_user_id, pose_result_id)`.

##### d. Mẫu Fault Isolation và xác thực ngữ cảnh cho Trợ lý AI RAG

![SD-03](diagrams/SD-03.png)

*Hình 2.40: Biểu đồ luồng Pattern Fault Isolation và xác thực ngữ cảnh RAG.*

`WebChatBff` giới hạn thời gian chờ tối đa 45 giây đối với dịch vụ hỏi đáp AI. Khi dịch vụ này không khả dụng hoặc vượt quá thời gian chờ, hệ thống trả về phản hồi lỗi phù hợp; các chức năng không phụ thuộc vào dịch vụ AI không phải chờ xử lý yêu cầu hỏi đáp.

### 2.2.7. Thiết kế lưu trữ dữ liệu từng dịch vụ

##### a. Identity-service

![ERD-Identity](diagrams/ERD-Identity.png)

*Hình 2.41: Lược đồ cơ sở dữ liệu Identity-service.*

Lưu trữ các bảng nghiệp vụ `users`, `credentials`, `sessions`, `email_actions`, `identity_audit` cùng các bảng kỹ thuật `outbox_events` và `identity_rate_limits`.

##### b. Catalog-service

![ERD-Catalog](diagrams/ERD-Catalog.png)

*Hình 2.42: Lược đồ cơ sở dữ liệu Catalog-service.*

Lưu trữ các bảng nghiệp vụ `exercises`, `exercise_revisions` (khóa ghép `(exercise_id, version)`), `muscle_groups`, `equipment`, `media_assets`, 3 bảng liên kết khóa ghép (`revision_muscle_groups`, `revision_equipment`, `revision_media`), `program_templates`, `program_categories`, `program_template_categories`, `catalog_audit` cùng các bảng kỹ thuật `media_uploads`, `support_revisions`, `slug_history`, `publication_revisions`, `outbox_events`, `idempotency_keys`, `catalog_pose_exercise_links`.

##### c. Workout-service

![ERD-Workout](diagrams/ERD-Workout.png)

*Hình 2.43: Lược đồ cơ sở dữ liệu Workout-service.*

Lưu trữ `workout_plans`, `workout_plan_items`, `workout_schedules`, `workout_occurrences`, `workout_sessions` và các bảng kỹ thuật `schedule_conflicts`, `workout_idempotency`, `outbox_events`.

##### d. Progress-service

![ERD-Progress](diagrams/ERD-Progress.png)

*Hình 2.44: Lược đồ cơ sở dữ liệu Progress-service.*

Lưu trữ `workout_logs`, `log_exercises`, `log_sets`, `body_goals`, `body_measurements` và bảng kỹ thuật `progress_idempotency`.

##### e. Pose-service

![ERD-Pose](diagrams/ERD-Pose.png)

*Hình 2.45: Lược đồ cơ sở dữ liệu Pose-service.*

Lưu trữ `pose_jobs`, `pose_live_sessions`, `pose_results`, `pose_reps` và các bảng kỹ thuật `pose_uploads`, `pose_dedupe`, `pose_idempotency`.

##### f. Notification-service

![ERD-Notification](diagrams/ERD-Notification.png)

*Hình 2.46: Lược đồ cơ sở dữ liệu Notification-service.*

Lưu trữ `notifications`, `notification_preferences` và các bảng kỹ thuật `inbox_events`, `occurrence_projection`, `delivery_jobs`, `delivery_attempts`, `delivery_resolutions`.

##### g. kb-rag-service

Khác với 6 dịch vụ nghiệp vụ, `kb-rag-service` không sử dụng cơ sở dữ liệu SQL quan hệ và không lưu lịch sử hội thoại dài hạn trên máy chủ. Kho tri thức thể hình phiên bản R4 gồm 13 hồ sơ nguồn, 285 đoạn văn bản, 38 tiêu chí kỹ thuật, 470 nút và 569 cạnh cho 6 bài tập trong phạm vi nghiên cứu, được tổ chức theo 3 thành phần lưu trữ tách biệt khỏi nhà cung cấp mô hình ngôn ngữ (chi tiết xây dựng và đánh giá trình bày tại Chương 4):
- **Tệp phát hành có phiên bản**: `snapshot.json` lưu nguồn tài liệu, đoạn văn bản, tiêu chí kỹ thuật và cấu trúc đồ thị dùng cho chỉ mục từ khóa BM25 trong bộ nhớ và cơ chế dự phòng cục bộ; `embeddings.json` lưu véc-tơ ngữ nghĩa 1.024 chiều từ mô hình `qwen3-embedding:0.6b` qua Ollama ánh xạ theo `chunk_id`.
- **Cơ sở dữ liệu đồ thị Neo4j**: Đồng bộ qua `smartgym_six_kb.cypher` dưới nhãn phiên bản hóa `SmartGymKB` gồm 5 loại nút (`Source`, `Chunk`, `Exercise`, `TechniqueCriterion`, `ModelLabel`) và 6 loại cạnh có hướng (`HAS_CHUNK`, `MENTIONS`, `HAS_CRITERION`, `SUPPORTED_BY`, `HAS_LABEL`, `RETRIEVES_CRITERION`), tách biệt với dữ liệu truy vết hội thoại riêng (`SmartGymTrace`) và tự động chuyển về tệp dự phòng cục bộ khi Neo4j tạm gián đoạn.
- **Danh sách định danh nguồn bị thu hồi trên Redis**: Tập `smartgym:rag:tombstones` lưu mã nguồn đã ngừng hiệu lực để `WebChatBff` lọc loại trừ trước khi hiển thị trích dẫn.

![KB-Storage](diagrams/KB-Storage.png)

*Hình 2.47: Mô hình lưu trữ phi quan hệ kho tri thức kb-rag-service.*

#### Bảng 2.9: Đặc tả ràng buộc, chỉ mục và vòng đời dữ liệu các kho lưu trữ

| Dịch vụ | Ràng buộc chính | Chỉ mục (Index) | Vòng đời dữ liệu |
|---|---|---|---|
| `identity-service` | `UNIQUE(email_normalized)`, `UNIQUE(google_subject)`; `CHECK(role IN ('USER','ADMIN'))`; Optimistic Locking `users.version`; FK `ON DELETE CASCADE` cho `sessions` và `email_actions`. | `sessions(user_id, expires_at)`, `email_actions(user_id, expires_at)`, `identity_audit(at DESC)`, `outbox_events(status)`. | Xóa mềm qua `users.deleted_at` (thu hồi toàn bộ phiên) kèm khôi phục; dọn định kỳ phiên và `email_actions` quá hạn. |
| `catalog-service` | Khóa chính ghép `PK(exercise_id, version)` trên `exercise_revisions`; `PK(exercise_id, version, group_id)` trên `revision_muscle_groups` (`rank IN ('PRIMARY','SECONDARY')`); `PK(exercise_id, version, equipment_id)` trên `revision_equipment`; `PK(exercise_id, version, media_id)` trên `revision_media` (`UNIQUE(exercise_id, version, display_order)`); Optimistic Locking `edit_version`; `program_templates` (`days_per_week 1..7`, `duration_weeks 1..52`). | `exercises(lifecycle)`, `exercise_revisions(search_key)`, `program_templates(lifecycle, sort_order) WHERE deleted_at IS NULL`, `catalog_audit(sequence)`. | Xóa mềm bài tập và lộ trình mẫu qua `deleted_at`; lưu bất biến các phiên bản đã xuất bản và nhật ký `catalog_audit`. |
| `workout-service` | Ràng buộc loại trừ `btree_gist` `workout_no_overlap` trên `workout_occurrences(owner_user_id, tstzrange(starts_at, ends_at, '[)')) WHERE status='SCHEDULED'`; `UNIQUE(plan_id, sort_order)` trên `workout_plan_items`; `PK(owner_user_id, operation, key)` trên `workout_idempotency`. | GiST index trên `workout_occurrences`; B-Tree trên `workout_plans(owner_user_id)`, `workout_idempotency(expires_at)`, `schedule_conflicts(schedule_id, occurrence_key)`. | Biên nhận chống trùng lưu 24 giờ (`expires_at`); mở rộng cuốn chiếu chuỗi buổi tập 5 tuần tới; bảo toàn `plan_snapshot` khi bài tập thay đổi. |
| `progress-service` | `UNIQUE(owner_user_id, pose_result_id) WHERE pose_result_id IS NOT NULL` và `UNIQUE(owner_user_id, occurrence_id) WHERE occurrence_id IS NOT NULL`; `UNIQUE(log_id, exercise_id)` trên `log_exercises`; `PK(owner_user_id)` trên `body_goals`; `PK(owner_user_id, operation, key)` trên `progress_idempotency`. | `workout_logs(owner_user_id, performed_at DESC)`, `body_measurements(owner_user_id, measured_at DESC)`, `progress_idempotency(expires_at)`. | Xóa mềm qua `workout_logs.deleted_at` bảo toàn nguyên vẹn dữ liệu gốc (`source_snapshot`, `log_exercises`, `log_sets`) để khôi phục. |
| `pose-service` | `CHECK((job_id IS NULL) <> (live_session_id IS NULL))` trên `pose_results`; `UNIQUE(result_id, rep_seq)` trên `pose_reps`; `pose_live_owner_open` giới hạn 1 phiên camera đang mở trên 1 người dùng; `pose_dedupe` chống phân tích trùng video. | `pose_jobs(owner_id, expires_at)`, `pose_results(expires_at)`, `pose_live_sessions(owner_id) WHERE status IN ('READY','ACTIVE')`. | Xóa video gốc trên RustFS ngay sau khi xử lý (tối đa 24 giờ); chỉ giữ kết quả số liệu/nhãn tối đa 30 ngày (`expires_at`). |
| `notification-service` | `PK(user_id)` trên `notification_preferences`; `PK(consumer, event_id)` trên `inbox_events`; `UNIQUE(user_id, kind, source_ref, source_version)` trên `notifications`; `FOR UPDATE SKIP LOCKED` kèm `lease_token` trên `delivery_jobs`. | `notifications(user_id, created_at DESC)`, `delivery_jobs(status, due_at)`. | Lưu `delivery_attempts` (tối đa 5 lần thử) và dọn định kỳ `inbox_events` quá hạn. |
| `kb-rag-service` | Ràng buộc duy nhất `SmartGymKB.key = kb_version:node_id` trong Neo4j; kiểm tra khớp `kb_version` và `embed_model` giữa `snapshot.json` và `embeddings.json`. | Unique constraint trên nhãn `SmartGymKB(key)` trong Neo4j; chỉ mục BM25 trong bộ nhớ và bảng băm `chunk_id -> vector`. | Phát hành bất biến theo thư mục release (`six_exercises_20261202_r4`); thu hồi trích dẫn tức thời qua Redis `smartgym:rag:tombstones`. |

#### Bảng 2.10: Tóm tắt ánh xạ từ lớp pha Phân tích sang Thiết kế và Kho lưu trữ

| Nhóm miền | Lớp pha Phân tích (`Hình 2.6` / `2.7–2.13`) | Chuyển đổi sang pha Thiết kế (`Hình 2.22`) | Kho lưu trữ thực tế |
|---|---|---|---|
| Identity | `User`, `Session`, `EmailAction`, `AuditLog` | Thêm `id: string`, tách `Credential` hỗ trợ Google OAuth, `Composition` cho `Session`/`EmailAction`. | `identity_db` (`users`, `credentials`, `sessions`, `email_actions`, `identity_audit`) |
| Catalog | `Exercise`, `ExerciseRevision`, `MuscleGroup`, `Equipment`, `MediaAsset`, 3 Association Class (`RevisionMuscleGroup`, `RevisionEquipment`, `RevisionMedia`), `ProgramTemplate`, `ProgramCategory` | Chuyển 3 Association Class thành 3 lớp khóa ghép `{PK}`, `Composition` từ `ExerciseRevision`; liên kết `ProgramTemplate` – `ProgramCategory`. | `catalog_db` (`exercises`, `exercise_revisions`, `revision_muscle_groups`, `revision_equipment`, `revision_media`, `program_templates`, `program_categories`, `catalog_audit`) + RustFS |
| Workout | `WorkoutPlan`, `WorkoutPlanItem`, `WorkoutSchedule`, `WorkoutOccurrence` | Giữ `id` riêng cho `WorkoutPlanItem`; `Composition` cho `WorkoutPlanItem` và `WorkoutOccurrence`; tham chiếu logic `ownerUserId`, `exerciseId`. | `workout_db` (`workout_plans`, `workout_plan_items`, `workout_schedules`, `workout_occurrences` GiST) |
| Progress | `WorkoutLog`, `LogExercise`, `LogSet`, `BodyGoal`, `BodyMeasurement` | `Composition` cho `LogExercise` → `LogSet`; tham chiếu logic `occurrenceId`, `poseResultId`; `ownerUserId` làm khóa chính `BodyGoal`. | `progress_db` (`workout_logs`, `log_exercises`, `log_sets`, `body_goals`, `body_measurements`) |
| Pose | `PoseJob`, `PoseLiveSession`, `PoseResult`, `PoseRep` | Ràng buộc XOR `jobId` / `liveSessionId` trên `PoseResult`; `Composition` cho `PoseRep`. | `pose_db` (`pose_jobs`, `pose_live_sessions`, `pose_results`, `pose_reps`) + RustFS (xóa <= 24h) |
| Notification | `Notification`, `NotificationPreference` | `userId` làm khóa chính `NotificationPreference`; tham chiếu `occurrenceId` tới `occurrence_projection`. | `notification_db` (`notifications`, `notification_preferences`, `occurrence_projection`) |
| Chatbot | `Question`, `PoseContext`, `Answer`, `Citation`, `Evidence`, `TechniqueCriterion`, `KnowledgeSource`, `KnowledgeChunk` | Chuyển thành Pydantic DTO (stateless) cho hỏi đáp và mô hình đồ thị/tệp JSON cho kho tri thức (không tạo bảng SQL). | `services/kb_rag` (`snapshot.json`, `embeddings.json`) + Neo4j + Redis `smartgym:rag:tombstones` |

### 2.2.8. Giao tiếp giữa các service

Các dịch vụ trong SmartGym Web giao tiếp theo hai cơ chế tách biệt:
- **Giao tiếp đồng bộ qua RESTful HTTPS mTLS và WebSocket WSS**: `Web BFF` là điểm vào duy nhất từ trình duyệt, thực hiện đổi cookie phiên lấy JWT ngắn hạn tại `identity-service`, gọi song song tổng hợp KPI quản trị từ 5 dịch vụ `identity`, `catalog`, `progress`, `pose`, `kb-rag` kèm cache Redis 30 giây và fallback độc lập từng nhánh, đồng thời proxy luồng WebSocket camera trực tiếp sang `pose-service` và `pose-engine`.
- **Giao tiếp bất đồng bộ qua RabbitMQ kết hợp Transactional Outbox / Inbox**: Phục vụ gửi email xác minh và đặt lại mật khẩu từ `identity` sang `notification`, lập lịch nhắc tập từ `workout` sang `notification` và đồng bộ sự kiện xuất bản nội dung từ `catalog` sang các consumer. Khi bài tập bị lưu trữ hoặc gỡ bỏ, `workout` và `progress` bảo toàn `title_snapshot` tại thời điểm tạo để không phá vỡ lịch sử, đồng thời `Web BFF` ghi khóa thu hồi vào `smartgym:rag:tombstones` trên Redis để chặn trích dẫn.

![COMM-01](diagrams/COMM-01.png)

*Hình 2.48: Sơ đồ các thành phần dịch vụ và cơ chế giao tiếp trong hệ thống.*

## 2.3. Kết luận

Chương 2 đã hoàn thiện quy trình phân tích và thiết kế hướng đối tượng cho hệ thống SmartGym Web từ yêu cầu nghiệp vụ đến kiến trúc triển khai thực tế. Ở pha phân tích, hệ thống xác định rõ 2 tác nhân là Người dùng và Quản trị viên, 20 Use Case tổng quát, 4 kịch bản nghiệp vụ cốt lõi, 29 lớp thực thể cùng 8 đối tượng tri thức miền Chatbot, 7 miền chức năng, 4 biểu đồ hoạt động và 4 biểu đồ tuần tự pha phân tích. Ở pha thiết kế, mô hình được chuyển đổi sang 29 lớp thực thể pha thiết kế giữ đúng khóa ghép, lược đồ cơ sở dữ liệu tổng thể, kiến trúc Microservices gồm 9 dịch vụ độc lập, 7 biểu đồ lớp thiết kế từng dịch vụ, 4 biểu đồ tuần tự pha thiết kế, 4 mẫu xử lý phân tán cốt lõi, cùng thiết kế lưu trữ chi tiết cho 6 cơ sở dữ liệu PostgreSQL 18 và kho tri thức phi quan hệ của `kb-rag-service`, tạo nền tảng trực tiếp cho chương triển khai và kiểm thử tiếp theo.