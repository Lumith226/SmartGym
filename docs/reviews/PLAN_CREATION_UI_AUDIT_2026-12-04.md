# Kiểm tra thực tế chức năng tạo kế hoạch — 04/12/2026

## Phạm vi và cách kiểm tra

- Web đang chạy: `https://127.0.0.1:3100`.
- Thao tác trực tiếp qua giao diện bằng tài khoản thử `guest.audit.20261204@example.test`.
- Kiểm tra tự tạo và tạo bản riêng từ lộ trình đề xuất Full Body; đối chiếu PostgreSQL sau lưu.
- Quan sát giao diện màn hình nhỏ đang có và bố cục 1440 × 900; đã trả kích thước trình duyệt về mặc định.
- Không sửa source sản phẩm. Không kiểm tra chatbot. Không tiếp tục công việc refactor đang tạm dừng.
- Hai kế hoạch mới đều mang tên AUDIT. Không sửa kế hoạch có sẵn của người dùng.

## Điểm chặn môi trường

Ban đầu đăng nhập trả HTTP 503 với thông báo “Dịch vụ tài khoản đang gián đoạn. Bạn có thể thử lại sau.” Log Identity và Gateway cùng ghi lỗi tại `/api/v1/auth/login`.

Container Redis đang dừng; Identity dùng Redis cho rate limiter và từ chối đăng nhập khi limiter không hoạt động. Đã bật lại container có sẵn `smartgym-redis-1` và `smartgym-catalog-objects-1` để tiếp tục kiểm thử. Redis trả PONG; đăng nhập sau đó thành công. Không thay cấu hình hoặc xóa volume. Container Identity báo healthy trước đó vẫn không bảo đảm chức năng đăng nhập sử dụng được.

## Tự tạo kế hoạch

| Ca kiểm tra | Kết quả thực tế | Đánh giá |
| --- | --- | --- |
| Khách mở `/ke-hoach-tap` | Chuyển về đăng nhập, có `next=/ke-hoach-tap`; đăng nhập xong quay lại đúng trang | Đạt |
| Mở trang tự tạo sau lần lưu trước | Tên mặc định, không có bài; không tự nạp lại kế hoạch đã lưu | Đạt |
| Lưu kế hoạch chưa có bài | Nút Lưu bị vô hiệu hóa; có giải thích cần ít nhất một buổi | Đạt |
| Đổi tên | Tiêu đề trên trang đổi theo | Đạt |
| Chọn Thứ Hai | Ngày thêm bài và tab buổi cùng chuyển sang Thứ Hai | Đạt |
| Tìm chuỗi không tồn tại | Hiện “Không có bài phù hợp.” | Đạt |
| Tìm “squat” | Hiện Squat bật nhảy và Squat không tạ | Đạt |
| Lọc Ngực | Hiện các bài chống đẩy và Burpee | Đạt |
| Thêm Squat không tạ | Xuất hiện đúng ngày, thông số 3 × 12, nghỉ 60 giây | Đạt |
| Thêm bài thứ hai | Hiện hai bài, nút đổi thứ tự hoạt động theo vị trí | Đạt |
| Đưa Chống đẩy tiêu chuẩn lên đầu | Thứ tự trên giao diện đổi đúng; database sau lưu có sort_order 0 | Đạt |
| Sửa thông số thành 0 hiệp, -2 lần, -10 giây nghỉ | Tự biến thành 1 hiệp, 1 lần, 0 giây; không có lỗi giải thích | Cần cải thiện phản hồi nhập liệu |
| Thay Squat không tạ bằng Squat bật nhảy | Tên, liên kết, nút thao tác đổi đúng; giữ thông số 1 × 1, nghỉ 0 | Đạt cơ chế thay bài |
| Đổi tên buổi | Lưu được “Buổi sức mạnh thử” | Đạt |
| Dời Thứ Hai sang Thứ Tư đang trống | Thứ Hai thành nghỉ, Thứ Tư có đủ hai bài; tên buổi được giữ | Đạt |
| Thêm Plank theo thời gian | Chọn giây và 45 trước khi thêm; lưu thành 3 × 45s, nghỉ 60 | Đạt |
| Xóa trắng tên kế hoạch rồi Lưu | Vẫn tạo thành công với tên “Kế hoạch của tôi”, không cảnh báo | Cần làm rõ hành vi tên mặc định |
| Lưu thành công | Điều hướng sang URL kế hoạch riêng; có thông báo Đã lưu và hướng dẫn áp dụng lịch | Đạt |
| Đổi tên và thời lượng kế hoạch đã lưu | Đổi thành AUDIT, 6 tuần; xuất hiện thanh thay đổi chưa lưu | Đạt |
| Áp dụng khi có thay đổi chưa lưu | Nút bị khóa, có giải thích cần lưu trước | Đạt |
| Lưu thay đổi, rời trang, xem danh sách và mở dữ liệu đã lưu | Tên, 6 tuần, hai buổi và các bài được giữ; DB xác nhận | Đạt |
| Bỏ một bài trong bản chỉnh sửa rồi Bỏ thay đổi | Bài được khôi phục, trạng thái chưa lưu biến mất | Đạt |
| Dời Thứ Tư sang Thứ Sáu đã có Plank | Hai buổi đổi chỗ ngay: T4 nhận Plank, T6 nhận buổi sức mạnh; không có giải thích/xác nhận trước | Cần làm rõ thao tác hoán đổi |
| Bỏ thay đổi sau thử hoán đổi | Khôi phục đúng T4 sức mạnh, T6 Plank | Đạt |
| Mở Áp dụng vào lịch | Hiện ngày bắt đầu, giờ 18:00, hai buổi/tuần, sáu tuần và ngày kết thúc | Đạt bước mở; chưa xác nhận áp dụng |
| Tạo bản nháp rồi rời qua liên kết | Hiện xác nhận “Bạn có thay đổi chưa lưu. Rời trang và bỏ thay đổi?” | Đạt bảo vệ thay đổi |
| Đồng ý bỏ bản nháp rồi vào tạo mới | Trở về kế hoạch trống; bản nháp không được lưu vào danh sách | Đạt |

Đã thử gọi tải lại trang. Không dùng riêng thao tác này làm bằng chứng khôi phục bản nháp: việc trình duyệt bảo vệ thay đổi chưa lưu khiến kết quả điều hướng không đủ rõ. Bằng chứng bền vững của kế hoạch đã lưu là mở qua danh sách và truy vấn database.

## Tạo từ lộ trình đề xuất

| Ca kiểm tra | Kết quả thực tế | Đánh giá |
| --- | --- | --- |
| Mở Full Body đề xuất từ thư viện | Có cấp độ, số buổi/tuần, số tuần, dụng cụ, nhóm cơ và bài từng ngày | Đạt |
| Phân biệt bản mẫu và bản riêng | Có giải thích phải bấm “Dùng lộ trình này” để sửa bản riêng | Đạt |
| Bấm Dùng lộ trình này | Tạo URL chương trình riêng; 3 buổi T2/T4/T6, mỗi buổi 4 bài, 6 tuần | Đạt |
| Đổi tên bản riêng | Lưu được “AUDIT mẫu Full Body 04-12” | Đạt |
| Quay lại mẫu | Tên mẫu vẫn là Full Body; hiện tên bản riêng và nút “Mở kế hoạch của bạn” | Đạt |
| Ngăn tạo bản trùng qua nút dùng mẫu | Nút Dùng được thay bằng liên kết mở đúng bản đã tạo | Đạt hành vi giao diện; chưa thử yêu cầu đồng thời |
| Danh sách của tôi và thư viện | Hiện đúng hai thẻ mới, số buổi/tuần, số tuần, số bài và trạng thái Chưa xếp lịch | Đạt |

## Giao diện và những điểm cần cải thiện

1. **Phản hồi số không hợp lệ:** không báo lỗi theo trường mà tự sửa số âm/0. Người dùng có thể lưu một khối lượng tập khác ý định mà không nhận ra. Nên cho biết giới hạn hợp lệ và yêu cầu sửa rõ ràng.
2. **Tên trống:** được đổi thành tên mặc định khi lưu. Đây không phải lỗi mất dữ liệu, nhưng nên giải thích tên mặc định hoặc báo bắt buộc nhập nếu sản phẩm muốn mỗi kế hoạch có tên do người dùng chọn.
3. **Dời vào ngày có buổi:** thực chất hoán đổi hai buổi. Nên ghi rõ “Đổi chỗ với buổi Thứ Sáu” hoặc hiển thị giải thích trước khi thực hiện.
4. **Chỉnh đơn vị mục tiêu:** khung chỉnh bài đã thêm chỉ có Hiệp, Số lần (hoặc giây theo loại bài) và Nghỉ; không thấy điều khiển đổi giữa lần và giây trong khung này. Điều khiển đơn vị ở khung thêm bài là giá trị mặc định cho bài mới. Nên hỗ trợ đổi trực tiếp trên bài đã thêm.
5. **Bài thay thế:** danh sách “bài tương đương” có cả Tư thế đứa trẻ, Rắn hổ mang, Chống đẩy khi thay Squat. Chưa đủ cơ sở coi toàn bộ danh sách là tương đương về mục tiêu; nên tách bài gợi ý phù hợp khỏi danh sách mọi bài.
6. **Màn hình nhỏ:** toàn bộ bộ chọn bài nằm trước lịch tuần, nên phải cuộn nhiều để nhìn thấy buổi sau khi thêm. Hộp Áp dụng vừa bề ngang nhưng ô ngày/giờ native hẹp, giá trị ngày bị cắt và dùng định dạng trình duyệt; dòng ngày tiếng Việt bên dưới giúp đối chiếu. Nên làm rõ ô ngày, tăng không gian và có lối chuyển nhanh giữa chọn bài/buổi tập.
7. **Màn hình máy tính:** quan sát được bố cục hai cột chọn bài/lịch tuần và thanh lưu cuối màn hình. Không thực hiện kiểm toán toàn bộ breakpoint, tương phản màu hay trình đọc màn hình.

## Đối chiếu database

Chỉ truy vấn hai ID do phiên kiểm thử này tạo; không sửa DB.

| ID | Tên | Nguồn | Tuần | Buổi | Bài |
| --- | --- | --- | --- | --- | --- |
| `c0f2d023-80cd-4837-a3dd-456d83415ad8` | AUDIT tạo plan 04-12 10h35 | Tự tạo | 6 | 2 | 3 |
| `8f506d94-05d3-4dc1-a12a-d52a46c9466d` | AUDIT mẫu Full Body 04-12 | full_body | 6 | 3 | 12 |

- Tự tạo: T4 Chống đẩy 3 × 12 nghỉ 60, sau đó Squat bật nhảy 1 × 1 nghỉ 0; T6 Plank 3 × 45 giây nghỉ 60.
- Bản mẫu: có đủ 12 item, thứ tự và mục tiêu số lần/thời gian tương ứng.
- Cả hai ACTIVE; tổng số schedule liên quan bằng **0**, đúng với việc chỉ tạo kế hoạch và mở hộp áp dụng rồi đóng.
- SQL đọc dữ liệu được lưu tại `.local/plan-creation-audit.sql`.

## Chưa kiểm tra trong đợt này

- Lưu tên quá dài, số thập phân, giới hạn trên và số bài tối đa.
- Nhấn Lưu đồng thời, nhiều tab sửa cùng lúc, lỗi mạng giữa lúc lưu và retry.
- Các mẫu còn lại: Upper/Lower, Push/Pull/Legs, Tại nhà.
- Xác nhận áp dụng lịch, trùng lịch, nhắc lịch, lưu trữ/khôi phục kế hoạch.
- Bắt đầu buổi tập và ghi kết quả từ bản nháp/bản đã lưu/bản mẫu; AI và chatbot.

## Kết luận

Hai luồng tạo kế hoạch cơ bản hoạt động và lưu dữ liệu thật: tự tạo và sao chép mẫu đề xuất. Chưa thể kết luận mọi chức năng tạo plan đều đạt hoàn toàn. Các điểm đáng sửa nhất là phản hồi nhập liệu, diễn đạt hoán đổi ngày, đổi đơn vị bài đã thêm và trải nghiệm màn hình nhỏ. Đợt này chỉ đánh giá, chưa sửa các vấn đề đó.
