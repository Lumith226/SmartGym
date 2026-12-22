# Quy trình chuẩn bị dữ liệu đầu vào cho ST-GCN++

Tài liệu mô tả chi tiết các bước chuẩn bị chuỗi khớp cho ST-GCN++ đa nhãn trên dữ liệu Qualcomm QEVD-FIT-300K, phân biệt rõ bước áp dụng chung, bước riêng giữa **Mô hình gốc** và **Mô hình cải tiến**, cũng như bước dùng khi **huấn luyện** so với khi **suy luận**.

## 1. Các bước dùng chung (cả huấn luyện và suy luận)

1. **Trích xuất tọa độ khớp bằng RTMPose-m:**
   - Bộ phát hiện người YOLOX-m (`yolox_m_8xb8-300e_humanart-c2c7a14a.onnx`) kết hợp bộ ước lượng tư thế RTMPose-m (`rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504.onnx`) trích 17 khớp COCO mỗi khung hình `(x, y, confidence)`.
   - Tọa độ `x, y` được chia cho chiều cao ảnh (`image_height`) để giữ cùng tỷ lệ trên hai trục.
   - Mã nguồn triển khai sẵn trong repository: [rtmpose_tracker.py](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/rtmpose_tracker.py).
2. **Tách từng lượt tập (Rep cutting):**
   - Theo dõi tín hiệu chuyển động đặc trưng theo từng bài (ví dụ độ cao hông ở squat, góc khuỷu ở chống đẩy) và tìm đỉnh cục bộ bằng `scipy.signal.find_peaks` sau khi làm mượt.
   - Mã nguồn triển khai sẵn trong repository: [scipy_rep_cutter.py](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/scipy_rep_cutter.py), [rep_tracker.py](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/rep_tracker.py), [running_rep_counter.py](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/running_rep_counter.py).
   - Cơ sở lựa chọn ngưỡng cắt lượt: [Co_so_lua_chon_nguong_cat_rep.md](Co_so_lua_chon_nguong_cat_rep.md).
3. **Nội suy về 64 thời điểm & xử lý khớp độ tin cậy thấp:**
   - Nội suy tuyến tính đều từ đầu đến cuối lượt để thu được chuỗi kích thước `(3, 64, 17)` gồm 3 kênh `(x, y, confidence)`, 64 thời điểm, 17 khớp.
   - Các khớp có độ tin cậy `< 0.2` được đặt tọa độ `(x, y) = (0, 0)` và giữ nguyên giá trị độ tin cậy.

## 2. Khác biệt giữa Mô hình gốc và Mô hình cải tiến (Bảng 3.8)

| Thao tác xử lý | Mô hình gốc (Variant A) | Mô hình cải tiến (Variant AB) | Giai đoạn áp dụng |
|---|---|---|---|
| Chia tọa độ theo chiều cao ảnh (`image_height_only`), nội suy 64 thời điểm, lọc khớp `< 0.2` | Có | Có | Huấn luyện & Suy luận |
| **Chuẩn hóa theo cơ thể (`sequence_median_pelvis_and_torso`)**: trừ trung vị tâm hông, chia trung vị chiều dài thân (tính trên các khung hình nhìn rõ vai–hông với `conf >= 0.2`), giới hạn `[-8, 8]` | **Không** | **Có** | **Huấn luyện & Suy luận** |
| **Lật trái–phải (Horizontal Flip)**: xác suất 50%, phản chiếu trục ngang và hoán đổi 8 cặp khớp trái–phải | **Không** | **Có** (5 bài; riêng *Nâng cao gối* tắt để bảo toàn nhãn chân trái/phải) | **Chỉ khi huấn luyện** |
| **Thêm nhiễu chuẩn (Gaussian Noise)**: độ lệch chuẩn `0.008` trên `x, y` các khớp có `conf >= 0.2` | **Không** | **Có** | **Chỉ khi huấn luyện** |

## 3. Ánh xạ mã nguồn

- Tiền xử lý so sánh trực tiếp Variant A (`image_height_only`) vs Variant AB (`sequence_median_pelvis_and_torso`): [preprocess_six_exercises.py](preprocess_six_exercises.py).
- Tiền xử lý suy luận chuẩn hóa theo cơ thể trong hệ thống triển khai: [rep_skeleton.py](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/rep_skeleton.py).
- Script huấn luyện và xuất ONNX cho mô hình cải tiến: [train_rep_no_context_v4.py](train_rep_no_context_v4.py).
- Script chạy so sánh 6 bài: [run_six_exercises_comparison.py](run_six_exercises_comparison.py).
- Giao thức kiểm soát thực nghiệm (seed 42, AdamW, lr=0.001, weight_decay=0.0002, dropout=0.35, batch_size=32, tối đa 70 epoch, early stopping patience=16, 33 ngưỡng `0.10..0.90` bước `0.025`): [protocol_six_exercises.json](protocol_six_exercises.json), [protocol_squat_full_B.json](protocol_squat_full_B.json).
- Kiến trúc ST-GCN++ đa nhãn (10 khối đồ thị–thời gian, đầu ra Sigmoid độc lập theo nhãn): [stgcnpp_architecture/](stgcnpp_architecture/).
