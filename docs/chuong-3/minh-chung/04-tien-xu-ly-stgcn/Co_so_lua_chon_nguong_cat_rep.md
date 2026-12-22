# Nguồn tham khảo và cách lựa chọn ngưỡng cắt rep

Ngày tìm kiếm: 16/11/2026. Phạm vi: căn cứ thiết kế bộ nhận biết pha và đếm lượt; không xác lập chuẩn lâm sàng hoặc quy tắc đánh giá mọi lỗi kỹ thuật. Chưa thay đổi mã hoặc ngưỡng trong ứng dụng.

## 1. Các nguồn có thể trích dẫn

| Nguồn | Nội dung xác nhận được | Phạm vi sử dụng |
|---|---|---|
| [Google ML Kit — RepetitionCounter](https://github.com/googlesamples/mlkit/blob/master/android/vision-quickstart/app/src/main/java/com/google/mlkit/vision/demo/java/posedetector/classification/RepetitionCounter.java) | Đếm khi đi vào rồi thoát trạng thái; hai ngưỡng vào/ra. Mã mẫu dùng điểm phân loại 6 và 4 trên thang gắn với bộ k-NN | Cơ sở cho hysteresis (hai ngưỡng tránh dao động), không phải ngưỡng góc và không phải xác suất 60%/40% |
| [LearnOpenCV — AI Fitness Trainer](https://learnopencv.com/ai-fitness-trainer-using-mediapipe/) | Theo dõi các pha squat; tác giả công khai ngưỡng được chọn bằng kinh nghiệm và thử nghiệm | Tiền lệ triển khai máy trạng thái, không phải tiêu chuẩn thể thao chính thức |
| [LearnOpenCV — tệp cấu hình](https://github.com/spmallick/learnopencv/blob/master/AI-Fitness-Trainer-Using-MediaPipe-Analyzing-Squats/thresholds.py) | Các khoảng góc hip–knee so với phương dọc; khác nhau giữa chế độ beginner/pro | Không sao chép sang góc trong hông–gối–cổ chân của dự án vì khác định nghĩa |
| [Sousa và cộng sự, 2026 — A Movement Description Language for Functional Training Exercise Analysis](https://doi.org/10.3390/jfmk11020162) | Máy trạng thái dùng các đại lượng góc ước lượng; Listing 1 có gối >160° ở pha đứng, <100° ở pha hạ. Các giá trị được ghi rõ là mặc định, có thể điều chỉnh | Căn cứ khoa học cho thiết kế theo pha và mốc khởi đầu khảo sát. Không xác nhận 160°, 100° hay 162° là đúng phổ quát |
| [RepCount chính thức](https://svip-lab.github.io/dataset/RepCount_dataset.html) | Cung cấp số lượt và vị trí chu kỳ trên trục thời gian | Dữ liệu tham chiếu để chọn/đánh giá ngưỡng cắt; không cung cấp ngưỡng góc sinh học sẵn |
| [Hsu và cộng sự, 2021 — Viewpoint-Invariant Exercise Repetition Counting](https://arxiv.org/html/2107.13760) | Đếm từ tính tuần hoàn tín hiệu khớp; khảo sát độ dài cửa sổ và bước trượt | Hướng thay thế ít phụ thuộc một góc cố định; cần phát triển thêm, không tự cho biên từng rep chính xác hoặc loại được mọi chuyển động thừa |

Các nguồn trên hỗ trợ cách thiết kế và cách kiểm chứng. Không lấy điểm đánh giá của các tác giả làm điểm của SmartGym. Bài MDL cũng nêu góc từ ảnh là đại lượng thay thế gần đúng và còn cần kiểm chứng bằng hệ đo chuẩn.

## 2. Phân biệt ba loại ngưỡng

1. Ngưỡng cắt/đếm: xác định bắt đầu, chuyển hướng, trở lại và chống đếm lặp.
2. Tiêu chí kỹ thuật: mô tả yêu cầu của một biến thể bài tập. Không đồng nhất ngưỡng bắt đầu một pha với tiêu chí một lượt đúng.
3. Ngưỡng đầu ra mô hình: chọn từ tập xác thực để biến điểm nhãn thành quyết định; không đo bằng độ.

Trong SmartGym, góc gối là góc trong hông–gối–cổ chân, duỗi thẳng lý tưởng gần 180°. Góc gập theo quy ước duỗi thẳng bằng 0° và góc của đoạn đùi so với phương dọc là các định nghĩa khác. Chỉ quy đổi khi các quy ước và mặt phẳng đo thực sự tương ứng; không thay tên đơn vị rồi dùng trực tiếp.

## 3. Phương án đề xuất cho SmartGym

- Giữ máy trạng thái hiện có làm mốc đối chiếu, không mặc định thay toàn bộ.
- Viết rõ định nghĩa góc, hệ tọa độ, điều kiện đủ khớp và tín hiệu hông.
- Dùng các ngưỡng hiện có và giá trị tham khảo làm ứng viên thử, không tự gọi là chuẩn đã xác nhận.
- Đọc các mốc lượt của RepCount; kiểm tra thủ công một phần để thống nhất ý nghĩa mốc với định nghĩa lượt của hệ thống. Một mốc chu kỳ không mặc nhiên là nhãn chi tiết mọi pha.
- Chọn ngưỡng bằng tập huấn luyện/xác thực theo video. Kiểm tra có giữ được những lượt nông mà hệ thống muốn phân tích hay không; bổ sung video chỉnh tư thế/nhún nhẹ/đi lại vào phép đánh giá âm tính.
- Có thể khảo sát mốc đứng tương đối theo người từ các thời điểm đứng đủ ổn định. Đây là đề xuất hiệu chỉnh ngoài mô hình, cần kiểm tra riêng; không phải thêm đặc trưng ngữ cảnh vào ST-GCN++.
- Dùng thời gian thực cho điều kiện duy trì pha, thời lượng và khóa chống lặp để không phụ thuộc FPS danh nghĩa.
- Khóa cấu hình trước khi đánh giá cuối. Đo đếm thừa, bỏ sót, sai số số lượt và sai lệch ranh giới; không chỉ báo tổng số đếm khớp vì sai thừa/thiếu có thể bù nhau.

Không cam kết bộ ngưỡng sẽ loại được mọi động tác thừa. Nếu chỉnh tư thế có dạng chuyển động gần giống squat thì cần kiểm tra thực tế; bộ đếm dựa trên vài tín hiệu có thể không phân biệt hoàn toàn.

## 4. Về cách lấy trung điểm hai trung vị trong mã cũ

`analyze_thresholds.py` đọc squat_features_augmented.csv để phân biệt các nhóm kỹ thuật. Tệp config_thresholds.json không phải kết quả chọn ngưỡng bắt đầu/kết thúc từ RepCount. Trung điểm hai trung vị là một quy tắc phân định đơn giản, không có bảo đảm tối ưu khi hai phân bố chồng lấn hoặc đổi góc camera/hệ đo.

Trong tệp extract_repcount_squat.py đã kiểm tra, đọc JSON và in thông báo chưa đi kèm gán lại các biến ngưỡng mặc định. Vì vậy không lấy thông báo đó làm bằng chứng các giá trị cấu hình được sử dụng. Tài liệu này ghi nhận hiện trạng; không sửa mã huấn luyện lịch sử.

## 5. Cách mô tả trong báo cáo sau khi hoàn thành thực nghiệm

“Bộ đếm được tổ chức theo máy trạng thái, theo dõi các pha của chu kỳ động tác và sử dụng ngưỡng vào/ra cùng điều kiện thời gian để hạn chế đếm lặp. Các ngưỡng ban đầu được tham khảo từ tài liệu và cấu hình hiện có; giá trị sử dụng được lựa chọn trên dữ liệu xác thực có mốc lượt tham chiếu. Góc khớp ước lượng từ ảnh được dùng để nhận biết pha, không được xem là phép đo cơ sinh học chính xác hoặc tiêu chí xác nhận mọi lỗi kỹ thuật.”

Đoạn mô tả trên chỉ dùng sau khi thực sự thực hiện bước lựa chọn và đánh giá; hiện mới có khảo sát nguồn và kế hoạch.
