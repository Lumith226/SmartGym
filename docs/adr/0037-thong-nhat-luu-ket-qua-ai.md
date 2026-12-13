# ADR 0037 — Thống nhất lưu kết quả AI: Progress đọc kết quả Pose theo mã

ACCEPTED. Thay phần "Phòng tập AI tự khai số liệu" của [ADR 0034](0034-ai-studio-auto-log.md); phục hồi một phần ý của [ADR 0021](0021-pose-progress-import.md) (Progress gọi Pose), nhưng không khôi phục endpoint `pose-imports`.

## Quyết định
- Mọi đường lưu của Phòng tập AI (Chấm cả video, Tập theo video, camera) đều tạo log nguồn `AI` kèm `aiSummary.poseResultId`.
- **Camera và "Tập theo video" dùng một đường duy nhất qua Pose**: trình duyệt mở phiên `live-sessions` (khung ≤640×480, ≤10 khung/giây) và Pose phát lại cho trình duyệt từng kết quả engine đã kiểm (`frame`: khung xương, nhãn cửa sổ, lượt vừa xong) rồi lưu kết quả có mã khi kết thúc. Không còn kênh thẳng tới engine cho hai chế độ này và không còn "phiên bóng" hay chấm lại tệp. Tua video gửi `reset` để Pose bắt đầu đoạn mới mà giữ số lượt. "Chấm cả video" vẫn đi theo đường tải tệp. Pose lưu thêm kết quả engine của từng lượt (`rep_results`) trong kết quả LIVE.
- **Progress tự đọc kết quả Pose** khi tạo log có `poseResultId`: gọi `GET /internal/v1/pose/results/{id}` và `/video` bằng chứng chỉ khách của Progress và JWT nội bộ (audience `pose`, actor là chủ log). Số lượt, nguồn, `formStatus`, `modelVersion`, danh sách lượt (thời điểm, đủ dữ liệu, lỗi) và nhãn lấy từ Pose; tên nhãn tiếng Việt, ghi chú, thời lượng, ảnh lượt sai vẫn do trình duyệt gửi.
- Nhật ký AI bắt buộc có `poseResultId`; số lượt (tóm tắt và hiệp) chỉ lấy từ kết quả Pose, số trình duyệt gửi bị ghi đè. Thiếu mã: `422 POSE_RESULT_REQUIRED`. Mã không tồn tại, hết hạn hoặc của người khác: `422 POSE_RESULT_NOT_FOUND`. Pose không có số lượt: `422 POSE_REPS_MISSING`. Pose không gọi được: `503 POSE_UNAVAILABLE`. Các trường hợp này đều không lưu. Nhật ký ghi tay cho bài không có Pose giữ nguyên.
- Chưa cấu hình `PROGRESS_POSE_ORIGIN`: Progress giữ nguyên số liệu trình duyệt gửi (bản triển khai cũ).
- Nhật ký trong Progress là bản lưu lâu dài; kết quả Pose hết hạn sau 30 ngày. Trang Kết quả tập hiện trạng thái Pose (còn lưu / hết hạn / chưa gắn).
- Bỏ cơ chế chống lưu trùng theo tệp (cả ở trình duyệt lẫn bảng `pose_dedupe` của Pose): mỗi lần phân tích tạo một log và một mã mới. `Idempotency-Key` vẫn chống lặp do mạng.
- Ranh giới ADR 0036 giữ nguyên: Pose không lưu video lâu hơn 24 giờ và không lưu ảnh; ảnh lượt sai thuộc Progress.

## Hệ quả và giới hạn
- Kết quả LIVE vẫn mỏng hơn VIDEO: nhãn từng lượt do engine báo ở khung hoàn thành lượt; lượt thiếu cờ `just_finished_rep` sẽ không có nhãn.
- Khung xương cập nhật tối đa 10 khung/giây (hợp đồng live), thấp hơn đường thẳng cũ (~18); đo local: độ trễ trung vị 53 ms ở cả hai đường. Có thể bỏ sót lượt so với chấm cả video (đã thấy 4 so với 5 lượt trên video demo).
- Phiên Pose sống tối đa 15 phút; buổi dài hơn bị đóng và trình duyệt lưu phần đã có.
- Ảnh lượt sai chụp ở trình duyệt có thể lệch lượt nếu số lượt hai bên khác nhau.
- Phụ thuộc Pose lúc lưu: Pose lỗi thì log có mã không lưu được (503).
