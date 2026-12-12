# BÁO CÁO NGHIỆM THU CUỐI CHƯƠNG 2 — V5 (CHAPTER2_FINAL_AUDIT_V5)

- **Ngày nghiệm thu**: 2026-12-03
- **Nhánh / Commit nguồn**: `SmartGym_Web` @ `a3141b9`
- **Bản Word bàn giao**: `E:\do an\SmartGym_Web\docs\chuong-2\Chuong_2_SmartGym_Web_FINAL_NGHIEM_THU.docx` (`48/48` hình, `10/10` bảng, `2.38 MB`)
- **Dự án Visual Paradigm**: `E:\do an\SmartGym_Web\docs\chuong-2\SmartGym_Web_UML_Fixed.vpp`

## 1. Kết quả cổng nghiệm thu bắt buộc (Definition of Done)
- **P0+ Văn phong học thuật**: **PASS** (`0` cụm so sánh bài mẫu khách sạn/nha khoa, `0` nhật ký audit, `0` khẳng định tuyệt đối, `0` từ khóa kỹ thuật rò rỉ trong `2.1`, đã Việt hóa cụm khó hiểu theo mục 2.2 V5).
- **P0 Cổng nghiệm thu ERD (7/7 ảnh vẽ mới hoàn toàn trong VP CE 18.1 — HẾT WATERMARK CHÉO)**: **PASS**
  - Đối chiếu trực tiếp đủ **38 tệp SQL migration** (`identity` 6, `catalog` 18, `workout` 6, `progress` 2, `pose` 3, `notification` 3).
  - Đã vẽ mới, xuất PNG và kiểm tra trực quan cả **7 lược đồ ERD** trong Visual Paradigm CE 18.1:
    1. `ERD-Identity.png` (`Hình 2.41`): đủ `users` (có `google_subject`, `deleted_at`, không có `password_hash`), tách `credentials`, `sessions`, `email_actions`, `identity_audit`, `outbox_events`, `identity_rate_limits`.
    2. `ERD-Catalog.png` (`Hình 2.42`): đủ khóa chính ghép `exercise_revisions(exercise_id, version)` và 3 bảng liên kết (`revision_muscle_groups`, `revision_equipment`, `revision_media`), bổ sung `program_categories`, `program_template_categories`, `media_uploads`, `catalog_pose_exercise_links`, `catalog_audit`.
    3. `ERD-Workout.png` (`Hình 2.43`): đủ `workout_plans`, `workout_plan_items`, `workout_schedules`, `workout_occurrences`, `schedule_conflicts`, **`workout_sessions`** (`006_workout_sessions.sql`), `workout_idempotency` (PK 3 cột), `outbox_events`.
    4. `ERD-Progress.png` (`Hình 2.44`): đủ `workout_logs`, `log_exercises`, `log_sets`, `progress_idempotency`, **`body_goals`** (`PK owner_user_id`), **`body_measurements`**.
    5. `ERD-Pose.png` (`Hình 2.45`): đủ `pose_uploads`, `pose_jobs`, **`pose_live_sessions`**, `pose_results` (nullable `job_id` + `live_session_id` XOR), `pose_reps`, `pose_dedupe`, `pose_idempotency`.
    6. `ERD-Notification.png` (`Hình 2.46`): đủ `occurrence_projection`, `notifications`, `notification_preferences` (**`PK user_id`**), `delivery_jobs`, `delivery_attempts`, `delivery_resolutions`, `inbox_events` (PK 2 cột).
    7. `ERD-Overview.png` (`Hình 2.23`): lược đồ tổng thể mức logic (trang ngang A4), **0 khóa ngoại vật lý xuyên database**, sạch watermark.
- **P0 Đồng bộ Chương 3–4 & Kho tri thức KB-RAG (`Hình 2.47`)**: **PASS**
  - Xác minh trực tiếp `services/kb_rag/data/releases/six_exercises_20261202_r4/snapshot.json` & `embeddings.json`: `kb_0a7d5e565036a19b`, `qwen3-embedding:0.6b` (1.024 chiều), **13 hồ sơ nguồn**, **285 đoạn**, **38 tiêu chí**, **470 nút** (`13 Source`, `285 Chunk`, `6 Exercise`, `38 TechniqueCriterion`, `128 ModelLabel`), **569 cạnh có hướng** (`285 HAS_CHUNK`, `36 MENTIONS`, `38 HAS_CRITERION`, `39 SUPPORTED_BY`, `128 HAS_LABEL`, `43 RETRIEVES_CRITERION`).
  - Vẽ lại `KB-Storage.png` (`Hình 2.47`) với đủ 6 quan hệ có hướng khớp Bảng 4.6, sửa `qwen3-embedding:0.6b (1024 cosine)`, tách `LLM Provider` khỏi khối lưu trữ.

## 2. Tổng hợp 48 hình và 10 bảng
- **Tổng số hình**: `48/48` liên tục (`Hình 2.1` → `Hình 2.48`), `0` ảnh thiếu, `0` watermark Evaluation, trang ngang A4 cho `Hình 2.6`, `Hình 2.22`, `Hình 2.23`.
- **Tổng số bảng**: `10/10` liên tục (`Bảng 2.1` → `Bảng 2.10`), khóa chính ghép chính xác từng bảng trong `Bảng 2.9`.
- **Hạn chế / mục chưa xác minh trực tiếp**: Tệp `SmartGym_Bao_cao_Do_an_Tong_hop_Chuong_3_4_Hoan_chinh(2).docx` không tồn tại trong đường dẫn workspace `E:\do an\SmartGym_Web\docs` (chỉ đối chiếu theo các số liệu Chương 3–4 được trích dẫn trong Prompt V5 và xác minh trực tiếp bằng dữ liệu thật `six_exercises_20261202_r4/snapshot.json` & `embeddings.json`).

## Cập nhật cuối (V5 – đối chiếu Chương 3–4)

- Đã đọc trực tiếp `docs/references/SmartGym_Bao_cao_Do_an_Tong_hop_Chuong_3_4_Hoan_chinh.docx`. Chương 2 đồng bộ: KB R4 (13 nguồn, 285 đoạn, 38 tiêu chí, 470 nút, 569 cạnh, 6 loại cạnh đúng số lượng Bảng 4.6), `qwen3-embedding:0.6b` 1.024 chiều, BM25 k1=1,5 b=0,75, RRF 60, Gemini 3.5 Flash-Lite, API `message/task/records/conversation`, `SmartGymKB` tách `SmartGymTrace`; pose-engine: mô hình cải tiến 5 bài, gốc cho Chống đẩy; video toàn clip `repCount=null`.
- Vẽ lại và kiểm tra trực quan (read_file): KB-Storage, DEP-01, COMM-01 (nhãn cạnh hiển thị), SD-TK-02 (tách alt video HTTP/Job và camera WSS, opt lưu nhật ký), BCE-05 (ràng buộc {xor} trên PoseResult).
- Sửa văn bản: Bảng 2.3 hậu điều kiện (xem/tạo/dời/hủy), mục 2.1.8 bảng trách nhiệm 8 lớp Boundary/Control, Bảng 2.8 (pose-engine, kb-rag-service).
- Kiểm chứng DOCX: 48/48 hình, 10/10 bảng, 0 ảnh thiếu, 0 tham chiếu hỏng; 48/48 ảnh nhúng khớp SHA-256 với docs/chuong-2/diagrams.
- Chưa thực hiện (NOT RUN): ghép thử vào báo cáo tổng hợp trong Word (không ghi đè bản gốc); kiểm tra hiển thị trang bằng Word thật.
- Chưa kiểm tra lại từng hình ngoài 5 hình trên ở lượt này (các hình khác đã kiểm tra ở lượt trước).
