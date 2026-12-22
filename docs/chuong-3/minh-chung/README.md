# SmartGym · Minh chứng Chương 3 (Deep Learning)

Bộ minh chứng giúp hội đồng và giảng viên đối chiếu toàn bộ **Chương 3 (*Thực nghiệm và đánh giá mô hình AI*)** và **Phụ lục E** của báo cáo đồ án SmartGym với nguồn dữ liệu, mã nguồn thực nghiệm, nhật ký huấn luyện, kết quả đánh giá và mô hình triển khai thực tế trên nhánh `SmartGym_Final`.

> **Cam kết toàn vẹn:** Toàn bộ số liệu, tệp JSON/CSV, nhật ký huấn luyện và biểu đồ trong thư mục này đều là hiện vật gốc của quá trình thực nghiệm — không tạo log giả, không huấn luyện lại và không chỉnh sửa số liệu.

[Nguồn dữ liệu](01-du-lieu/NGUON_DU_LIEU.md) · [10 mô hình Fit3D](02-fit3d-10-mo-hinh/KET_QUA.md) · [Thử nghiệm RepCount](03-repcount-thu-nghiem-dau/repcount_evidence.json) · [Tiền xử lý ST-GCN++](04-tien-xu-ly-stgcn/QUY_TRINH_TIEN_XU_LY.md) · [Kết quả 6 bài ST-GCN++](05-stgcn-6-bai/comparison.json) · [Đối chiếu triển khai](06-lua-chon-trien-khai/DOI_CHIEU_TRIEN_KHAI.md) · [40 Hình Chương 3](07-hinh/)

---

## 1. Tổng quan quá trình nghiên cứu Chương 3

Pipeline phân tích động tác của SmartGym gồm 2 giai đoạn được đánh giá độc lập trên các bộ dữ liệu tham chiếu chuyên biệt:

1. **Giai đoạn 1 — Ước lượng tư thế 2D (Tìm khớp):** Đánh giá 10 mô hình có sẵn trọng số trên **160 video Fit3D** (5 bài tập × 8 người × 4 góc camera) theo các chỉ số `PCK@0.2`, tốc độ `FPS` (ONNX Runtime DirectML, AMD RX 5600 XT) và sai số đếm lượt `MAE`. Kết quả chọn **RTMPose-m** (dẫn đầu PCK ở Chống đẩy 53,39% và Mule kick 57,67%; tốc độ 37,8–39,1 FPS).
2. **Giai đoạn 2 — Phân tích kỹ thuật động tác bằng ST-GCN++ đa nhãn:**
   - **Thử nghiệm ban đầu trên RepCount:** Phân loại 4 lớp đơn nhãn theo quy tắc góc/khoảng cách khớp tự xây dựng (Squat, Push-up, Jumping Jacks). Do nhãn phụ thuộc ngưỡng tự đặt, nhóm chuyển sang **Qualcomm QEVD-FIT-300K** (21.444 video, 6 bài, 128 nhãn đa nhãn có kiểm duyệt chuyên môn).
   - **So sánh ST-GCN++ gốc và cải tiến trên 6 bài Qualcomm:** Giữ cố định kiến trúc ST-GCN++ (10 khối đồ thị–thời gian), bộ chia theo video, bộ cắt lượt SciPy (`find_peaks`), chuỗi 64 thời điểm × 17 khớp và seed `42`; so sánh **Mô hình gốc** (`image_height_only`) với **Mô hình cải tiến** (bổ sung chuẩn hóa theo cơ thể `sequence_median_pelvis_and_torso`, lật trái–phải 50% khi học trừ High Knees, và nhiễu chuẩn `σ = 0,008` khi học).
   - **Lựa chọn triển khai (theo Macro F1 theo lượt):** Chọn **Mô hình cải tiến** cho 5 bài (*Squat, Jumping Jack, Reverse Crunch, High Knees, Butt Kickers*) và **Mô hình gốc** cho *Push-up*.

---

## 2. Danh mục cấu trúc thư mục minh chứng

| Thư mục / Tệp | Nội dung chính |
|---|---|
| [01-du-lieu/](01-du-lieu/) | Nguồn gốc, phạm vi, danh mục 128 nhãn và thống kê chia tập của Fit3D, RepCount và Qualcomm QEVD-FIT-300K. |
| [02-fit3d-10-mo-hinh/](02-fit3d-10-mo-hinh/) | Kết quả gốc (`summary.json`, `speed_results.json`, CSV theo camera), nguồn gốc trọng số 10 mô hình (`MODEL_PROVENANCE.json`), manifest 160 video và mã nguồn đánh giá (tổng hợp từ nhánh `origin/phanan04/fit3d-pose-benchmark`). |
| [03-repcount-thu-nghiem-dau/](03-repcount-thu-nghiem-dau/) | Kết quả đánh giá RepCount (`repcount_evidence.json`), ngưỡng quy tắc ban đầu (`config_thresholds.json`) và mã nguồn trích xuất/gán nhãn quy tắc. |
| [04-tien-xu-ly-stgcn/](04-tien-xu-ly-stgcn/) | Quy trình chuẩn bị đầu vào ST-GCN++ (huấn luyện vs suy luận), mã tiền xử lý so sánh A vs AB, giao thức thí nghiệm, script huấn luyện & xuất ONNX, kiến trúc ST-GCN++ đa nhãn. |
| [05-stgcn-6-bai/](05-stgcn-6-bai/) | Kết quả tổng hợp 6 bài (`comparison.json`) và thư mục riêng từng bài (`squat`, `pushup`, `jumpjack`, `crunch`, `highknees`, `buttkickers`) gồm cấu hình, nhật ký theo epoch, báo cáo kiểm tra, `control_checks.json` và thí nghiệm bổ sung `without_body_normalization` cho Push-up. |
| [06-lua-chon-trien-khai/](06-lua-chon-trien-khai/) | Hồ sơ chốt mô hình (`Chot_mo_hinh_SmartGym.json`), bảng đối chiếu tự động SHA-256/epoch/ngưỡng/tiền xử lý giữa Chương 3 và bản triển khai `SmartGym_Final`, kèm ghi nhận sai khác Push-up epoch 27. |
| [07-hinh/](07-hinh/) | Toàn bộ **40 hình và biểu đồ gốc** (Hình 3.1 – Hình 3.40) xuất hiện trong Chương 3 & Phụ lục E, kèm 6 ma trận nhầm lẫn đã xác minh cấu hình trong `ma-tran-nham-lan-6-bai/`. |
| [SHA256SUMS.txt](SHA256SUMS.txt) | Danh sách mã băm SHA-256 kiểm tra toàn vẹn tất cả tệp trong thư mục minh chứng. |

---

## 3. Bảng ánh xạ minh chứng với các mục, bảng và hình trong báo cáo

| Vị trí trong báo cáo Chương 3 | Nội dung | Tệp minh chứng đối chiếu |
|---|---|---|
| Mục 3.2.1 · Bảng 3.1 · Hình 3.1–3.2 | PCK@0.2 của 10 mô hình trên 5 bài Fit3D (160 video) | [02-fit3d-10-mo-hinh/summary.json](02-fit3d-10-mo-hinh/summary.json), [run_manifest.json](02-fit3d-10-mo-hinh/run_manifest.json), [3-01](07-hinh/3-01_fit3d_hinh_01.jpg), [3-02](07-hinh/3-02_fit3d_tong_quan_pck.png) |
| Mục 3.2.2 · Hình 3.3–3.7 | Phân tích theo 4 góc camera và ảnh hưởng che khuất | [comparison_camera_summary.csv](02-fit3d-10-mo-hinh/comparison_camera_summary.csv), [comparison_by_exercise_camera.csv](02-fit3d-10-mo-hinh/comparison_by_exercise_camera.csv), [3-03..3-07](07-hinh/) |
| Mục 3.2.3 · Bảng 3.2 · Hình 3.8 | Tốc độ FPS, MAE đếm lượt và lý do chọn RTMPose-m | [speed_results.json](02-fit3d-10-mo-hinh/speed_results.json), [rtmpose_speed.json](02-fit3d-10-mo-hinh/rtmpose_speed.json), [KET_QUA.md](02-fit3d-10-mo-hinh/KET_QUA.md), [3-08](07-hinh/3-08_fit3d_hinh_12.png) |
| Mục 3.2.4 · Bảng 3.3 | Kiến trúc, thông số và nguồn trọng số 10 mô hình tìm khớp | [MODEL_CONFIG.md](02-fit3d-10-mo-hinh/MODEL_CONFIG.md), [MODEL_PROVENANCE.json](02-fit3d-10-mo-hinh/MODEL_PROVENANCE.json) |
| Mục 3.3.1 · Bảng 3.4–3.5 · Hình 3.9–3.10 | Phân bố dữ liệu và nhãn RepCount & Qualcomm (21.444 video) | [NGUON_DU_LIEU.md](01-du-lieu/NGUON_DU_LIEU.md), [qualcomm_split_summary.json](01-du-lieu/qualcomm_split_summary.json), [bang_nhan_qualcomm.csv](01-du-lieu/bang_nhan_qualcomm.csv), [3-09](07-hinh/3-09_repcount_phan_bo_nhan.png), [3-10](07-hinh/3-10_qualcomm_phan_bo_nhan_sau_bai.png) |
| Mục 3.3.2 · Hình 3.11 | Quy trình trích khớp, cắt lượt, nội suy 64 thời điểm & ST-GCN++ | [QUY_TRINH_TIEN_XU_LY.md](04-tien-xu-ly-stgcn/QUY_TRINH_TIEN_XU_LY.md), [3-11](07-hinh/3-11_pipeline_current.png) |
| Mục 3.3.3–3.3.4 · Bảng 3.6–3.7 · Hình 3.12–3.13 | Kết quả thử nghiệm RepCount & lý do chuyển sang Qualcomm | [repcount_evidence.json](03-repcount-thu-nghiem-dau/repcount_evidence.json), [config_thresholds.json](03-repcount-thu-nghiem-dau/config_thresholds.json), [3-12](07-hinh/3-12_repcount_tong_quan_ket_qua.png), [3-13](07-hinh/3-13_repcount_ma_tran_squat.png) |
| Mục 3.3.5 · Hình 3.14–3.16 | Minh họa nhận đúng, báo thêm, bỏ sót trên video Squat | [3-14](07-hinh/3-14_squat_demo_match.png), [3-15](07-hinh/3-15_squat_demo_extra.png), [3-16](07-hinh/3-16_squat_demo_missing.png) |
| Mục 3.4.1–3.4.2 · Bảng 3.8–3.12 | Khác biệt mô hình gốc vs cải tiến, siêu tham số, số lượt & epoch | [preprocess_six_exercises.py](04-tien-xu-ly-stgcn/preprocess_six_exercises.py), [protocol_six_exercises.json](04-tien-xu-ly-stgcn/protocol_six_exercises.json), [05-stgcn-6-bai/](05-stgcn-6-bai/) |
| Mục 3.4.3 · Bảng 3.13–3.15 · Hình 3.17–3.22 | So sánh Macro F1, Micro F1, Exact Match, AP theo lượt và video | [05-stgcn-6-bai/comparison.json](05-stgcn-6-bai/comparison.json), [3-17..3-22](07-hinh/) |
| Mục 3.4.4–3.4.5 · Bảng 3.16–3.17 · Hình 3.23–3.27 | Ví dụ video thực tế & phân tích 2 ca đặc biệt (Push-up, High Knees) | [pushup/without_body_normalization_comparison.json](05-stgcn-6-bai/pushup/without_body_normalization_comparison.json), [pushup/real_examples.json](05-stgcn-6-bai/pushup/real_examples.json), [highknees/real_examples.json](05-stgcn-6-bai/highknees/real_examples.json), [3-23..3-27](07-hinh/) |
| Mục 3.4.6 · Bảng 3.18 | Lựa chọn 6 mô hình triển khai cho SmartGym | [DOI_CHIEU_TRIEN_KHAI.md](06-lua-chon-trien-khai/DOI_CHIEU_TRIEN_KHAI.md), [doi_chieu_trien_khai.json](06-lua-chon-trien-khai/doi_chieu_trien_khai.json) |
| Phụ lục E.1 · Hình 3.28–3.35 | Biểu đồ & minh họa từng bài Fit3D | [3-28..3-35](07-hinh/) |
| Phụ lục E.2 · Bảng 3.19–3.24 | Kết quả F1 từng nhãn (128 nhãn) trên đủ 6 bài Qualcomm | [05-stgcn-6-bai/comparison.json](05-stgcn-6-bai/comparison.json) (`results.<exercise>.<original|improved>.test.per_label`) |
| Phụ lục E.3 · Hình 3.36–3.40 | Đường học và ví dụ video bổ sung | [3-36..3-40](07-hinh/) |

---

## 4. Hướng dẫn đọc kết quả thực nghiệm

1. **Kết quả 10 mô hình Fit3D (`02-fit3d-10-mo-hinh/summary.json`):** Mỗi khóa bài tập (`squat`, `pushup`, `deadlift`, `dumbbell_reverse_lunges`, `mule_kick`) chứa danh sách 10 mô hình với `pck` (PCK@0.2 tính theo %), `fps` / `fps_pose` (khung hình/giây), `mae` (sai số đếm lượt ở Squat và Push-up). Lưu ý: toàn bộ 10 mô hình sử dụng trọng số huấn luyện sẵn từ nguồn công khai ([MODEL_PROVENANCE.json](02-fit3d-10-mo-hinh/MODEL_PROVENANCE.json)), không phải mô hình do nhóm tự huấn luyện.
2. **Kết quả RepCount (`03-repcount-thu-nghiem-dau/repcount_evidence.json`):** Phản ánh bài toán phân loại **đơn nhãn 4 lớp** dựa trên quy tắc hình học do nhóm xây dựng (`test_accuracy`, `test_macro_f1`, `confusion_matrix`). Không so sánh trực tiếp điểm số với Qualcomm do khác nguồn nhãn và bản chất bài toán.
3. **Kết quả 6 bài ST-GCN++ Qualcomm (`05-stgcn-6-bai/comparison.json`):**
   - `results.<exercise>.original` là **Mô hình gốc (Variant A)**; `results.<exercise>.improved` là **Mô hình cải tiến (Variant AB)**.
   - `test`: đánh giá **theo lượt** (`macro_f1`, `micro_f1`, `exact_match`, `macro_ap_present`, `per_label`). Tiêu chí chính chọn mô hình là `test.macro_f1`.
   - `parent_video_test`: đánh giá **theo video** (gộp điểm cao nhất theo nhãn trên các lượt cắt được; video không cắt được lượt có tập dự đoán rỗng và vẫn tính vào mẫu số).
   - Nhật ký từng epoch nằm trong `05-stgcn-6-bai/<exercise>/{original,improved}_history.json`; checkpoint được chọn theo `val_ap` cao nhất trên tập xác thực (early stopping patience = 16).

---

## 5. Bảng lựa chọn 6 mô hình triển khai & vị trí tài nguyên

Trọng số `.onnx` và hợp đồng mô hình đã được theo dõi trực tiếp trên nhánh `SmartGym_Final` (không tạo bản sao dung lượng lớn trong `docs/`):

| Bài tập | Mô hình chọn | Epoch | Macro F1 lượt | Tệp ONNX triển khai (`SmartGym_Final`) | Hợp đồng mô hình (`SmartGym_Final`) | Ghi chú đối chiếu |
|---|---|---:|---:|---|---|---|
| Squat | Cải tiến | 16 | 57,75% | [best_stgcnpp_squat_v4_multihead.onnx](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/best_stgcnpp_squat_v4_multihead.onnx) | [squat_v4_contract.json](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/squat_v4_contract.json) | Khớp 100% |
| Push-up | Gốc | 27 | 37,31% | [best_stgcnpp_pushup_v4_multihead.onnx](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/best_stgcnpp_pushup_v4_multihead.onnx) | [pushup_v4_contract.json](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/pushup_v4_contract.json) | Khớp trọng số & ngưỡng; **lưu ý sai khác tiền xử lý** (xem [DOI_CHIEU_TRIEN_KHAI.md](06-lua-chon-trien-khai/DOI_CHIEU_TRIEN_KHAI.md#3-sai-khác-phát-hiện-được-khi-kiểm-tra-push-up-epoch-27)) |
| Jumping Jack | Cải tiến | 16 | 39,07% | [best_stgcnpp_jumpjack_v4_multihead.onnx](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/best_stgcnpp_jumpjack_v4_multihead.onnx) | [jumpjack_v4_contract.json](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/jumpjack_v4_contract.json) | Khớp 100% |
| Reverse Crunch | Cải tiến | 35 | 45,52% | [best_stgcnpp_crunch_v4_multihead.onnx](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/best_stgcnpp_crunch_v4_multihead.onnx) | [crunch_v4_contract.json](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/crunch_v4_contract.json) | Khớp 100% |
| High Knees | Cải tiến | 18 | 31,19% | [best_stgcnpp_highknees_v4_multihead.onnx](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/best_stgcnpp_highknees_v4_multihead.onnx) | [highknees_v4_contract.json](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/highknees_v4_contract.json) | Khớp 100% |
| Butt Kickers | Cải tiến | 24 | 46,59% | [best_stgcnpp_buttkickers_v4_multihead.onnx](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/best_stgcnpp_buttkickers_v4_multihead.onnx) | [buttkickers_v4_contract.json](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/buttkickers_v4_contract.json) | Khớp 100% |

- **Hồ sơ tổng hợp SHA-256 & nhãn dịch vụ Pose:** [backend/apps/pose/data/models.json](../../../backend/apps/pose/data/models.json)
- **Script kiểm tra / tải trọng số:** [scripts/fetch-pose-weights.sh](../../../scripts/fetch-pose-weights.sh)
- **Mã suy luận runtime:** [onnx_gym_analyzer.py](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/onnx_gym_analyzer.py), [rep_skeleton.py](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/rep_skeleton.py), [scipy_rep_cutter.py](../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/scipy_rep_cutter.py).

---

## 6. Hướng dẫn kiểm tra và tái tạo thực nghiệm

1. **Kiểm tra tính toàn vẹn tệp minh chứng:** Chạy `sha256sum -c SHA256SUMS.txt` ngay trong thư mục `docs/chuong-3/minh-chung/` trên Git Bash hoặc Linux.
2. **Tái tạo thực nghiệm Fit3D (10 mô hình):** Khi đã có bộ dữ liệu Fit3D gốc và trọng số theo [MODEL_PROVENANCE.json](02-fit3d-10-mo-hinh/MODEL_PROVENANCE.json), sử dụng nhánh `origin/phanan04/fit3d-pose-benchmark` hoặc các script trong [02-fit3d-10-mo-hinh/scripts/](02-fit3d-10-mo-hinh/scripts/).
3. **Tái tạo so sánh ST-GCN++ (6 bài Qualcomm):** Khi đã trích xuất chuỗi khớp RTMPose-m từ Qualcomm QEVD-FIT-300K, chạy [run_six_exercises_comparison.py](04-tien-xu-ly-stgcn/run_six_exercises_comparison.py) với giao thức [protocol_six_exercises.json](04-tien-xu-ly-stgcn/protocol_six_exercises.json) và tiền xử lý [preprocess_six_exercises.py](04-tien-xu-ly-stgcn/preprocess_six_exercises.py).
