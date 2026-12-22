# Đối chiếu lựa chọn mô hình Chương 3 và bản triển khai trên `SmartGym_Final`

Tài liệu đối chiếu 6 mô hình ST-GCN++ được lựa chọn trong Chương 3 (Mục 3.4.6, Bảng 3.18) với trọng số `.onnx`, tệp hợp đồng (`*_v4_contract.json`), `backend/apps/pose/data/models.json`, `services/kb_rag/model_contracts/` và mã suy luận thực tế trên nhánh `SmartGym_Final` (kiểm tra tại commit `a9b6969`).

> **Nguyên tắc kiểm tra:** Không chỉ dựa vào tên tệp hay trường `best_epoch` trong JSON; đã đối chiếu trực tiếp mã băm SHA-256 của tệp `.onnx` triển khai với tệp `.onnx` xuất từ checkpoint `.pth` gốc và kiểm tra mã nguồn suy luận thực tế. Không thay đổi trọng số hay mã nguồn triển khai trong nhiệm vụ này.

## 1. Bảng đối chiếu 6 mô hình triển khai

| Bài tập | Cấu hình chọn (Chương 3) | Epoch chọn | Số nhãn | Macro F1 lượt | SHA-256 ONNX triển khai (khớp 100% chốt & `models.json`) | Tiền xử lý khi huấn luyện | Tiền xử lý hiện chạy trên `SmartGym_Final` | Trạng thái |
|---|---|---:|---:|---:|---|---|---|---|
| **Squat** | Mô hình cải tiến | 16 | 14 | 57,75% | `3d614cf1b7a3f6f6fa4d57248d705095b350eacf4228ade762431397b4a6faf3` | `sequence_median_pelvis_and_torso` | `sequence_median_pelvis_and_torso` | **Khớp hoàn toàn** |
| **Push-up** | Mô hình gốc | 27 | 21 | 37,31% | `0af90fad5aa993c4d651a5f85d02b20afb79c5350f951c72a948e021b6647a96` | `image_height_only` | `sequence_median_pelvis_and_torso` | **Khớp trọng số & ngưỡng; SAI KHÁC tiền xử lý (xem mục 3)** |
| **Jumping Jack** | Mô hình cải tiến | 16 | 29 | 39,07% | `04c10f7d3f82112675dfa1ead50e7ab36c63b1d6751366776e4a66b48425ceac` | `sequence_median_pelvis_and_torso` | `sequence_median_pelvis_and_torso` | **Khớp hoàn toàn** |
| **Reverse Crunch** | Mô hình cải tiến | 35 | 19 | 45,52% | `159dd566e3108a015872a98fd4853de73c031e7cd64f8e8d23fc3087312d2b3b` | `sequence_median_pelvis_and_torso` | `sequence_median_pelvis_and_torso` | **Khớp hoàn toàn** |
| **High Knees** | Mô hình cải tiến | 18 | 31 | 31,19% | `9e9fc4b7b0fae31c2622c59cef7e43859b731c6b5e717f0f4740fb66280d9132` | `sequence_median_pelvis_and_torso` | `sequence_median_pelvis_and_torso` | **Khớp hoàn toàn** |
| **Butt Kickers** | Mô hình cải tiến | 24 | 14 | 46,59% | `ae1a42f96109a70490d9440a39caaee9f411babf5a33c3f46806d6d86f39bb23` | `sequence_median_pelvis_and_torso` | `sequence_median_pelvis_and_torso` | **Khớp hoàn toàn** |

### Trọng số bộ phát hiện người & tìm khớp (Pose Backbone) đang triển khai

| Tệp trọng số trên `SmartGym_Final` | Dung lượng | SHA-256 |
|---|---:|---|
| [yolox_m_8xb8-300e_humanart-c2c7a14a.onnx](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/yolox_m_8xb8-300e_humanart-c2c7a14a.onnx) | 101.400.344 B | `3dea6513388889f0fff4b77bf7a26013600321b9eb9ceb0e9a400a82572f5f23` |
| [rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504.onnx](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504.onnx) | 54.330.655 B | `5c0a4bf67953e6d2ac43ce15e77dc9d5d354ae18430a47d2c5963a7bc5683e3c` |
| [rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504_batch.onnx](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504_batch.onnx) | 54.330.655 B | `5c0a4bf67953e6d2ac43ce15e77dc9d5d354ae18430a47d2c5963a7bc5683e3c` |

## 2. Đường dẫn tệp triển khai & quy trình xuất ONNX

- **Thư mục trọng số và hợp đồng mô hình (đã track trực tiếp trên `SmartGym_Final`):**
  - `backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/`
  - Danh mục hợp đồng đồng bộ với KB/RAG: `services/kb_rag/model_contracts/`
  - Hồ sơ đối chiếu SHA-256 & nhãn của dịch vụ Pose: [backend/apps/pose/data/models.json](../../../../backend/apps/pose/data/models.json)
  - Script tải/kiểm tra trọng số: [scripts/fetch-pose-weights.sh](../../../../scripts/fetch-pose-weights.sh)
- **Quy trình xuất checkpoint `.pth` sang `.onnx`:**
  - Thực hiện bằng `torch.onnx.export` trong [train_rep_no_context_v4.py](../04-tien-xu-ly-stgcn/train_rep_no_context_v4.py) (5 bài cải tiến) và [run_six_exercises_comparison.py](../04-tien-xu-ly-stgcn/run_six_exercises_comparison.py) (mô hình gốc Push-up) với đầu vào tên `skeleton`, kích thước `(batch, 3, 64, 17)`, đầu ra `logits` kích thước `(batch, num_labels)` và ghi kèm `onnx_sha256` vào contract JSON.

## 3. Sai khác phát hiện được khi kiểm tra Push-up epoch 27

1. **[DIFF-01 — Mức độ cao] Sai lệch phương pháp tiền xử lý (`normalization`) của Push-up epoch 27 trên nhánh triển khai `SmartGym_Final`:**
   - **Nguồn gốc trọng số đã xác minh:** Tệp `best_stgcnpp_pushup_v4_multihead.onnx` đang triển khai có SHA-256 `0af90fad5aa993c4d651a5f85d02b20afb79c5350f951c72a948e021b6647a96`, khớp tuyệt đối với tệp ONNX xuất từ checkpoint `.pth` gốc của **Mô hình gốc (Variant A)** (`epoch = 27` xác nhận trực tiếp từ tensor checkpoint `best_stgcnpp_pushup_v4_multihead.pth`). Ngưỡng dự đoán (`thresholds`) trong contract triển khai khớp 100% với ngưỡng đánh giá của mô hình gốc.
   - **Sai khác thực tế:** Khi huấn luyện và đánh giá trong Chương 3 (và ghi nhận trong [Chot_mo_hinh_SmartGym.json](Chot_mo_hinh_SmartGym.json)), mô hình gốc Push-up epoch 27 dùng tiền xử lý `normalization = "image_height_only"` (`preprocess_six_exercises.py::prepare(raw, "A")`). Tuy nhiên, trên `SmartGym_Final`:
     - Cả [backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/pushup_v4_contract.json](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/pushup_v4_contract.json) và [services/kb_rag/model_contracts/pushup_v4_contract.json](../../../../services/kb_rag/model_contracts/pushup_v4_contract.json) đều ghi `"normalization": "sequence_median_pelvis_and_torso"`.
     - Mã suy luận [onnx_gym_analyzer.py](../../../../backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/onnx_gym_analyzer.py#L289-L292) gọi chung `rep_skeleton.prepare_skeleton(raw_sequence, count=contract['frames'])` cho tất cả `rep_model` mà chưa rẽ nhánh sang `image_height_only` cho Push-up.
   - **Xử lý:** Ghi nhận nguyên trạng để báo nhóm trưởng thống nhất hướng xử lý riêng (chỉnh nhánh tiền xử lý theo `contract["normalization"]` và cập nhật lại contract hoặc giữ nguyên); **không tự sửa mã nguồn/trọng số trong nhiệm vụ upload minh chứng này**.

2. **[DIFF-02 — Mức độ thấp] Metadata `best_epoch` trong file contract gốc cục bộ của Push-up:**
   - Trong thư mục thực nghiệm gốc `comparison_A_AB/six_exercises/pushup/runs/original/pushup_v4_contract.json`, trường `best_epoch` ghi `33` do kế thừa khung metadata từ bản cải tiến khi xuất file, trong khi checkpoint `.pth` cùng thư mục ghi rõ `epoch = 27`, tệp `comparison.json` ghi `best_epoch = 27`, và contract triển khai trên `SmartGym_Final` đã được cập nhật đúng thành `best_epoch = 27` (commit `cfa6685` / `6d32082`).

Chi tiết đối chiếu tự động dạng JSON xem tại [doi_chieu_trien_khai.json](doi_chieu_trien_khai.json).
