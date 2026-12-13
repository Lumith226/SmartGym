# ADR 0036: Ảnh minh họa lượt sai của buổi tập AI

- Trạng thái: ACCEPTED
- Ngày: 2026-12-11

## Quyết định

- Kết quả AI lưu thêm kết quả từng lượt (`aiSummary.reps`, tối đa 100).
- Mỗi lượt sai có thể kèm một ảnh JPEG nhỏ (tối đa 45 000 byte, 20 ảnh mỗi buổi, 2 000 ảnh mỗi tài khoản) do Progress sở hữu, bảng `log_rep_images`. Chỉ chủ tài khoản đọc được. Ảnh bị xóa cùng tài khoản và người dùng xóa được ở trang kết quả. Tùy chọn "Lưu ảnh lượt sai" mặc định bật, tắt được trong menu phòng tập.
- Ảnh chỉ để minh họa, không tham gia nhận diện. Với video tải lên, ảnh được đọc từ tệp sau khi phân tích; với camera, trình duyệt giữ vài khung nhỏ gần nhất.
- Không lưu video.

## Hệ quả

Ảnh người tập là dữ liệu cá nhân được lưu lâu hơn giới hạn 24 giờ của video upload trong SECURITY.md; giới hạn đó vẫn áp dụng cho video. Nhật ký bị xóa mềm vẫn giữ ảnh để khôi phục được. Phiên tập trong buổi theo giáo án chưa lưu ảnh.
