# BẢNG ÁNH XẠ 4 CỘT: LỚP PHÂN TÍCH → LỚP THIẾT KẾ → MÃ NGUỒN → LƯU TRỮ (SMARTGYM WEB)

Tài liệu kỹ thuật đối chiếu truy vết đầy đủ theo yêu cầu Mục 8 & 9 trong `CHAPTER2_TASK.md`, đảm bảo khớp 100% với migrations PostgreSQL 18 và cấu trúc lưu trữ phi quan hệ `services/kb_rag`.

---

## 1. Bảng ánh xạ 29 lớp thực thể nghiệp vụ (và 8 đối tượng miền Chatbot)

| STT | Lớp pha Phân tích (`Hình 2.6` / `2.7–2.13`) | Lớp pha Thiết kế (`Hình 2.22` / `2.26–2.32`) | Thành phần mã nguồn thực tế | Bảng / Cấu trúc lưu trữ tương ứng | Ghi chú khóa & chuyển đổi |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `User` | `User` (TS) + `Credential` (tách mật khẩu) | `backend/apps/identity/src/modules/accounts/identity.service.ts` | `identity_db.users` (`PK: id uuid`) + `identity_db.credentials` (`PK/FK: user_id`) | `role` đơn trị (`USER`/`ADMIN`) → không tạo `UserRole`; hỗ trợ `google_subject` và xóa mềm `deleted_at`. |
| 2 | `Session` | `Session` (TS) | `identity.service.ts` | `identity_db.sessions` (`PK: id uuid`, `FK: user_id ON DELETE CASCADE`) | Composition thuộc `User`; lưu `secret_hash`. |
| 3 | `EmailAction` | `EmailAction` (TS) | `identity.service.ts` | `identity_db.email_actions` (`PK: id uuid`, `FK: user_id ON DELETE CASCADE`) | Composition thuộc `User`; `purpose IN ('VERIFY_EMAIL','RESET_PASSWORD')`. |
| 4 | `AuditLog` | `AuditLog` (TS) | `identity.service.ts`, `admin-catalog.service.ts` | `identity_db.identity_audit` (`PK: id uuid`) & `catalog_db.catalog_audit` (`PK: sequence bigint`) | Một khái niệm nghiệp vụ chung ở pha phân tích, tách 2 bảng theo quyền sở hữu DB ở pha thiết kế. |
| 5 | `Exercise` | `Exercise` (TS) | `backend/apps/catalog/src/modules/exercises/{exercise-library,admin-catalog}.service.ts` | `catalog_db.exercises` (`PK: id text`) | Có `edit_version` (Optimistic Locking) và `deleted_at`. |
| 6 | `ExerciseRevision` | `ExerciseRevision` (TS) | `admin-catalog.service.ts`, `admin-revisions.controller.ts` | `catalog_db.exercise_revisions` (**Khóa ghép** `PK: (exercise_id, version)`) | Không tạo cột `id` giả; Composition thuộc `Exercise`. |
| 7 | `MuscleGroup` | `MuscleGroup` (TS) | `admin-support.service.ts`, `catalog-references.controller.ts` | `catalog_db.muscle_groups` (`PK: id text`) | Danh mục độc lập, có `slug`, `lifecycle`. |
| 8 | `Equipment` | `Equipment` (TS) | `admin-support.service.ts` | `catalog_db.equipment` (`PK: id text`) | Tên bảng số ít `equipment` (không phải `equipments`). |
| 9 | `MediaAsset` | `MediaAsset` (TS) | `admin-media.service.ts`, `public-media.controller.ts` | `catalog_db.media_assets` (`PK: id text`) + tệp nhị phân trên RustFS (S3) | Đi kèm bảng kỹ thuật `media_uploads` quản lý trạng thái quét ClamAV. |
| 10 | `RevisionMuscleGroup` *(Association Class)* | `RevisionMuscleGroup` (TS) | `admin-catalog.service.ts` | `catalog_db.revision_muscle_groups` (**Khóa ghép** `PK: (exercise_id, version, group_id)`) | Ánh xạ từ Association Class pha phân tích; `rank text CHECK ('PRIMARY'|'SECONDARY')`. |
| 11 | `RevisionEquipment` *(Association Class)* | `RevisionEquipment` (TS) | `admin-catalog.service.ts` | `catalog_db.revision_equipment` (**Khóa ghép** `PK: (exercise_id, version, equipment_id)`) | Ánh xạ từ Association Class; không có cột `is_required`. |
| 12 | `RevisionMedia` *(Association Class)* | `RevisionMedia` (TS) | `admin-catalog.service.ts` | `catalog_db.revision_media` (**Khóa ghép** `PK: (exercise_id, version, media_id)`) | Ánh xạ từ Association Class; `UNIQUE(exercise_id, version, display_order)`. |
| 13 | `ProgramTemplate` | `ProgramTemplate` (TS) | `catalog/migrations/014–017`, `exercise-library.service.ts` | `catalog_db.program_templates` (`PK: id text`) | Chứa `schedule jsonb` tham chiếu `exerciseId`; có `edit_version`, `deleted_at`. |
| 14 | `ProgramCategory` | `ProgramCategory` (TS) | `catalog/migrations/018_program_categories.sql` | `catalog_db.program_categories` (`PK: id text`) + bảng nối `program_template_categories` (`PK: (template_id, category_id)`) | Liên kết `n–n` với `ProgramTemplate`. |
| 15 | `WorkoutPlan` | `WorkoutPlan` (TS) | `backend/apps/workout/src/modules/plans/plans.service.ts` | `workout_db.workout_plans` (`PK: id uuid`) | Tham chiếu logic `owner_user_id uuid` (không FK vật lý sang `identity_db`). |
| 16 | `WorkoutPlanItem` *(Lớp nghiệp vụ trung gian)* | `WorkoutPlanItem` (TS) | `plans.service.ts` | `workout_db.workout_plan_items` (`PK: id uuid`, `UNIQUE(plan_id, sort_order)`) | Có định danh `id` riêng vì 1 `exercise_id` có thể xuất hiện nhiều lần ở các `sort_order` khác nhau; lưu `title_snapshot`. |
| 17 | `WorkoutSchedule` | `WorkoutSchedule` (TS) | `schedules.service.ts`, `schedule-changes.service.ts` | `workout_db.workout_schedules` (`PK: id uuid`, `FK: plan_id`) | Lưu `plan_snapshot jsonb`, `mode IN ('ONCE','WEEKLY')`. |
| 18 | `WorkoutOccurrence` | `WorkoutOccurrence` (TS) | `schedules.service.ts` | `workout_db.workout_occurrences` (`PK: id uuid`, `FK: schedule_id`) | Có ràng buộc loại trừ `EXCLUDE USING gist (owner_user_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE status='SCHEDULED'`. |
| 19 | `WorkoutLog` | `WorkoutLog` (TS) | `backend/apps/progress/src/modules/logs/logs.service.ts` | `progress_db.workout_logs` (`PK: id uuid`) | Tham chiếu logic `occurrence_id`, `pose_result_id` có `UNIQUE` chống nhập trùng; xóa mềm bảo toàn dữ liệu qua `deleted_at`. |
| 20 | `LogExercise` *(Lớp nghiệp vụ trung gian)* | `LogExercise` (TS) | `logs.service.ts` | `progress_db.log_exercises` (`PK: id uuid`, `UNIQUE(log_id, exercise_id)`) | Có `id` riêng để làm thực thể cha (Composition) cho `LogSet`; lưu `title_snapshot`. |
| 21 | `LogSet` | `LogSet` (TS) | `logs.service.ts` | `progress_db.log_sets` (`PK: id uuid`, `FK: log_exercise_id ON DELETE CASCADE`) | `CHECK (repetitions IS NOT NULL OR duration_seconds IS NOT NULL)`. |
| 22 | `BodyGoal` | `BodyGoal` (TS) | `progress/migrations/002_body_goals.sql`, `summary.service.ts` | `progress_db.body_goals` (`PK: owner_user_id uuid`) | Phục vụ tính BMI, BMR, TDEE, Macro. |
| 23 | `BodyMeasurement` | `BodyMeasurement` (TS) | `progress/migrations/002_body_goals.sql`, `summary.service.ts` | `progress_db.body_measurements` (`PK: id uuid`) | Lưu lịch sử cân nặng / % mỡ cơ thể theo thời gian. |
| 24 | `PoseJob` | `PoseJob` (TS) | `backend/apps/pose/src/modules/analysis/pose-jobs.service.ts` | `pose_db.pose_jobs` (`PK: id uuid`, `FK: upload_id`) | Quản lý tác vụ phân tích video tải lên (video gốc xóa sau tối đa 24h). |
| 25 | `PoseLiveSession` | `PoseLiveSession` (TS) | `backend/apps/pose/src/modules/live/pose-live.controller.ts` | `pose_db.pose_live_sessions` (`PK: id uuid`) | Quản lý phiên tập camera trực tiếp WSS (`pose_live_owner_open` unique index). |
| 26 | `PoseResult` | `PoseResult` (TS) | `pose-jobs.service.ts` | `pose_db.pose_results` (`PK: id uuid`, `FK: job_id` XOR `FK: live_session_id`) | Bất biến, lưu tối đa 30 ngày (`expires_at`); ràng buộc `CHECK ((job_id IS NULL) <> (live_session_id IS NULL))`. |
| 27 | `PoseRep` | `PoseRep` (TS) | `pose/migrations/003_pose_alignment.sql` | `pose_db.pose_reps` (`PK: id uuid`, `FK: result_id ON DELETE CASCADE`) | `UNIQUE(result_id, rep_seq)`. |
| 28 | `Notification` | `Notification` (TS) | `backend/apps/notification/src/modules/inbox/notifications.service.ts` | `notification_db.notifications` (`PK: id uuid`, `FK: occurrence_id -> occurrence_projection`) | Hộp thư nhắc lịch trong ứng dụng. |
| 29 | `NotificationPreference` | `NotificationPreference` (TS) | `notifications.service.ts` | `notification_db.notification_preferences` (`PK: user_id uuid`) | Tối đa 1 cài đặt nhắc lịch trên 1 người dùng. |
| 30 | `Question`, `Answer`, `Citation`, `Evidence`, `PoseContext` *(Miền Chatbot)* | Pydantic DTO (`QueryRequest`, `ChatbotResponse`, `Evidence`) (Python) | `services/kb_rag/kb_service/{models.py, chatbot.py, engine.py}` | **Stateless (không lưu bảng SQL)**; phiên hội thoại giữ trên bộ nhớ tab trình duyệt; danh sách thu hồi lưu Redis (`smartgym:rag:tombstones`). | Giải thích rõ: đối tượng nghiệp vụ tồn tại ở pha phân tích nhưng không tạo bảng SQL ở pha thiết kế. |
| 31 | `KnowledgeSource`, `KnowledgeChunk`, `TechniqueCriterion` *(Miền Chatbot)* | Node/Document trong `Retriever` & `graph.py` (Python) | `services/kb_rag/kb_service/{retrieval.py, graph.py, ingest.py}` | **Lưu trữ phi quan hệ**: JSON release (`data/releases/six_exercises_20261202_r4/snapshot.json`, `embeddings.json`) + đồ thị **Neo4j** (`smartgym_six_kb.cypher`). | 5 loại nút (`Source`, `Exercise`, `Chunk`, `TechniqueCriterion`, `ModelLabel`) & 6 loại cạnh. |

---

## 2. Các bảng kỹ thuật chỉ tồn tại ở pha Thiết kế & CSDL (không đưa vào mô hình nghiệp vụ `Hình 2.6`)

| Bảng kỹ thuật | Cơ sở dữ liệu sở hữu | Vai trò kỹ thuật |
| :--- | :--- | :--- |
| `outbox_events` | `identity_db`, `catalog_db`, `workout_db` | Mẫu **Transactional Outbox** bảo đảm phát sự kiện lên RabbitMQ nguyên tử cùng giao dịch nghiệp vụ (kèm `lease_token`, `traceparent`). |
| `inbox_events` | `notification_db` | Mẫu **Idempotent Consumer (Inbox)** khử trùng sự kiện RabbitMQ theo khóa ghép `(consumer, event_id)`. |
| `idempotency_keys` / `workout_idempotency` / `progress_idempotency` / `pose_idempotency` | `catalog_db`, `workout_db`, `progress_db`, `pose_db` | Chống ghi lặp API theo `(owner_user_id, operation, key)` kèm `request_fingerprint` và `expires_at` (24 giờ). |
| `delivery_jobs`, `delivery_attempts`, `delivery_resolutions` | `notification_db` | Hàng đợi lập lịch, thử gửi có giãn cách (`FOR UPDATE SKIP LOCKED`) và ghi nhận kết quả gửi Email/In-app. |
| `occurrence_projection` | `notification_db` | Bản chiếu đọc (Read Projection) của buổi tập nhận qua RabbitMQ để `notification-service` không truy vấn chéo `workout_db`. |
| `schedule_conflicts` | `workout_db` | Ghi nhận xung đột phát sinh khi mở rộng cuốn chiếu lịch định kỳ 5 tuần. |
| `pose_uploads`, `pose_dedupe` | `pose_db` | Theo dõi tải lên Presigned URL RustFS và chống phân tích trùng cùng tệp video (`sha256`). |
| `media_uploads`, `support_revisions`, `slug_history`, `publication_revisions`, `catalog_imports`, `catalog_import_jobs`, `catalog_exports`, `catalog_feed_snapshots`, `catalog_pose_exercise_links`, `exercise_variants`, `revision_variants` | `catalog_db` | Hạ tầng kiểm duyệt ClamAV, lịch sử slug SEO, xuất bản bất biến, feed đồng bộ và liên kết mã Pose. |
| `identity_rate_limits` | `identity_db` | Giới hạn tần suất đăng nhập sai chống Brute-Force theo `bucket_hash`. |
