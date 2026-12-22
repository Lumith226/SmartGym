# Nguồn dữ liệu nghiên cứu Chương 3

Tài liệu tổng hợp thông tin nguồn gốc, phạm vi lựa chọn, phương pháp chuẩn bị dữ liệu và phân chia tập huấn luyện/xác thực/kiểm tra của ba bộ dữ liệu sử dụng trong Chương 3 đồ án SmartGym. Không phân phối lại video hay dataset gốc do dung lượng lớn và điều khoản sử dụng của từng bộ dữ liệu.

## 1. Fit3D

- **Nguồn gốc:** Fieraru et al., *AIFit: Automatic 3D Human-Interpretable Feedback Models for Fitness Training*, CVPR 2021 — https://fit3d.imar.ro/fit3d
- **Mục đích trong đồ án:** Đánh giá độc lập và so sánh 10 mô hình ước lượng tư thế 2D (tìm khớp) dựa trên tọa độ khớp 3D tham chiếu được chiếu xuống mặt phẳng ảnh.
- **Phạm vi dữ liệu đã chọn:** **160 video** thuộc 5 bài tập (`squat`, `pushup`, `deadlift`, `dumbbell_reverse_lunges`, `mule_kick`), gồm 8 người tập × 4 góc camera cho mỗi bài.
- **Chuẩn bị và đánh giá:** Chiếu tọa độ 3D xuống ảnh để đối chiếu 12 khớp tay–chân theo tiêu chí `PCK@0.2` (ngưỡng 20% chiều dài thân, tối thiểu 20 px; khớp thiếu tính sai). Lấy mẫu chuyển động ở 25 khung hình/giây; đo tốc độ FPS trên 30 khung hình chung/video (960 khung hình/bài) bằng ONNX Runtime DirectML trên AMD RX 5600 XT.
- **Tệp minh chứng liên quan:** [run_manifest.json](../02-fit3d-10-mo-hinh/run_manifest.json), [summary.json](../02-fit3d-10-mo-hinh/summary.json), [comparison_by_exercise_camera.csv](../02-fit3d-10-mo-hinh/comparison_by_exercise_camera.csv).

## 2. RepCount

- **Nguồn gốc:** Hu et al., *TransRAC: Encoding Multi-scale Temporal Correlation with Transformers for Repetitive Action Counting*, CVPR 2022 — https://svip-lab.github.io/dataset/RepCount_dataset.html
- **Mục đích trong đồ án:** Thử nghiệm ban đầu cho bài toán phân loại kỹ thuật theo lượt tập (đơn nhãn, 4 lớp do nhóm tự xây dựng quy tắc góc/khoảng cách khớp), sau đó dùng để đối chiếu và làm cơ sở chuyển sang dữ liệu Qualcomm QEVD-FIT-300K.
- **Phạm vi đối chiếu trong Chương 3 (Bảng 3.4 & 3.6):** 3 bài tập chung với Qualcomm (`squat`, `push_up`, `jump_jack`). Ngoài ra, kho dữ liệu thử nghiệm ban đầu còn có `pull_up`, `bench_pressing`, `situp` (lưu trong [repcount_evidence.json](../03-repcount-thu-nghiem-dau/repcount_evidence.json)).
- **Chuẩn bị dữ liệu và chia tập:** Dùng YOLOv8-Pose trích khớp, cắt từng lượt theo mốc thời gian RepCount, nội suy về 32 thời điểm (`(N, 3, 32, 17)`), gán 1 trong 4 nhãn theo quy tắc hình học ([config_thresholds.json](../03-repcount-thu-nghiem-dau/config_thresholds.json)). Chia tầng theo mẫu (`train_test_split`, `random_state=42`, tỷ lệ 70% / 15% / 15%).

| Bài tập RepCount (Bảng 3.4) | Huấn luyện | Xác thực | Kiểm tra | Tổng lượt | Phân bố 4 lớp (toàn bộ lượt) |
|---|---:|---:|---:|---:|---|
| Squat | 1.085 | 232 | 233 | 1.550 | 355 / 30 / 619 / 546 |
| Chống đẩy | 1.561 | 334 | 335 | 2.230 | 234 / 1.425 / 43 / 528 |
| Bật nhảy dang tay chân | 1.946 | 417 | 417 | 2.780 | 1.041 / 121 / 141 / 1.477 |

## 3. Qualcomm QEVD-FIT-300K

- **Nguồn gốc:** Panchal et al., *What to Say and When to Say it: Live Fitness Coaching as a Testbed for Situated Interaction*, NeurIPS 2024 — https://arxiv.org/html/2407.08101v3
- **Mục đích trong đồ án:** Bộ dữ liệu chính để huấn luyện, chọn ngưỡng và so sánh ST-GCN++ mô hình gốc và mô hình cải tiến trên 6 bài tập đa nhãn của SmartGym.
- **Lý do chuyển từ RepCount sang Qualcomm:** Các biến thể tư thế và lỗi trong QEVD-FIT-300K được xây dựng với sự tham vấn của huấn luyện viên thể hình, người tập quay theo hướng dẫn/video mẫu và được cộng tác viên kiểm tra thủ công, cho phép gán nhiều nhãn đồng thời cho một video — khắc phục hạn chế phụ thuộc ngưỡng tự đặt của thử nghiệm RepCount.
- **Phạm vi và phân chia (Bảng 3.5 & 3.9):** **21.444 video** thuộc 6 bài tập, chia hoàn toàn theo video (không rò rỉ video giữa các tập). Nhãn ở cấp video được kế thừa xuống từng lượt cắt được bằng bộ cắt SciPy (`find_peaks`).

| Bài tập Qualcomm | Số nhãn | Video Train | Video Val | Video Test | Tổng Video | Lượt Train | Lượt Val | Lượt Test |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Squat | 14 | 3.463 | 610 | 215 | 4.288 | 4.319 | 767 | 280 |
| Chống đẩy | 21 | 3.391 | 598 | 261 | 4.250 | 4.898 | 866 | 422 |
| Bật nhảy dang tay chân | 29 | 2.494 | 439 | 306 | 3.239 | 4.915 | 820 | 636 |
| Gập bụng ngược | 19 | 2.700 | 476 | 199 | 3.375 | 2.136 | 402 | 179 |
| Nâng cao gối | 31 | 3.015 | 532 | 307 | 3.854 | 16.992 | 3.017 | 2.249 |
| Chạy gót chạm mông | 14 | 1.969 | 347 | 122 | 2.438 | 9.789 | 1.635 | 778 |
| **Tổng** | **128** | **17.032** | **3.002** | **1.410** | **21.444** | **43.049** | **7.507** | **4.544** |

- **Tệp chi tiết:** [bang_nhan_qualcomm.csv](bang_nhan_qualcomm.csv), [phan_bo_so_nhan.json](phan_bo_so_nhan.json), [qualcomm_split_summary.json](qualcomm_split_summary.json).
