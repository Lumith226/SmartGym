# MA TRẬN TRUY VẾT 9 CHẶNG VÀ BÁO CÁO KIỂM CHỨNG CUỐI CÙNG – CHƯƠNG 2 SMARTGYM WEB

- **Ngày kiểm chứng**: 2026-12-03 (Đợt 05 – Hoàn thiện báo cáo)
- **Tài liệu đích**: `E:\do an\SmartGym_Web\docs\chuong-2\Chuong_2_SmartGym_Web_Revised.docx` (`2.81 MB`, `48` hình vẽ, `10` bảng biểu) & `CHUONG_2_FULL.md`.
- **Project Visual Paradigm**: `E:\do an\SmartGym_Web\docs\chuong-2\diagrams\SmartGym_Web_UML_Fixed.vpp` (bản gốc dự phòng tại `backup_pre_standardization/`).

---

## 1. Ma trận truy vết 9 chặng cho 4 Use Case cốt lõi

`Actor → Use Case → Scenario → Analysis Class → Activity / Sequence Analysis → Design Class → Sequence Design → API / Code → Storage`

| Chức năng cốt lõi | Actor | Use Case (`Hình 2.1–2.5`) | Kịch bản (`Bảng 2.3–2.6`) | Lớp phân tích (`Hình 2.6–2.13`) | Activity & Sequence phân tích (`Hình 2.14–2.21`) | Lớp thiết kế (`Hình 2.22`, `2.26–2.32`) | Sequence thiết kế (`Hình 2.33–2.36`) | API / Mã nguồn thực tế | Kho lưu trữ thực tế (`2.2.7`) |
|---|---|---|---|---|---|---|---|---|---|
| **1. Lập lịch tập luyện** | Người dùng (+ Dịch vụ Email cho nhắc lịch) | `Lập lịch tập luyện` (`Tạo lịch tập mới`, `Dời hoặc hủy buổi tập`, `Hình 2.2`) | `Bảng 2.3` (Luồng chính, 2a dời/hủy, Ngoại lệ 4.1 chưa có plan & 6.1 trùng giờ) | `User`, `WorkoutPlan`, `WorkoutPlanItem`, `WorkoutSchedule`, `WorkoutOccurrence`, `Notification` (`Hình 2.9`, `2.12`) | `AD-01` (`Hình 2.14`, có loop quay lại chọn giờ), `SD-PT-01` (`Hình 2.18`, `alt` trùng giờ) | `WebWorkoutBff`, `SchedulingController`, `SchedulesService`, `WorkoutDatabase`, `ScheduleMaterializer & OutboxRelay` (`Hình 2.28`) | `SD-TK-01` (`Hình 2.33`, mTLS JWT, `Idempotency-Key`, GiST `23P01` → `409`) | `frontend/server/workout.mjs`, `backend/apps/workout/src/modules/scheduling/{scheduling.controller.ts, schedules.service.ts}` | `workout_db` (`workout_plans`, `workout_plan_items`, `workout_schedules`, `workout_occurrences` GiST, `outbox_events`, `schedule_conflicts`) |
| **2. Tập luyện với AI Pose** | Người dùng | `Tập luyện với AI Pose` (`Tập qua camera trực tiếp`, `Tải video`, `Xem báo cáo kỹ thuật AI`, `Lưu vào nhật ký`, `Hình 2.3`) | `Bảng 2.4` (Luồng chính, 3a tải video, 5a lưu nhật ký, Ngoại lệ 3.1/3a.1/4.1/5a.1) | `User`, `Exercise`, `PoseJob`, `PoseLiveSession`, `PoseResult`, `PoseRep`, `WorkoutLog`, `LogExercise`, `LogSet` (`Hình 2.10`, `2.11`) | `AD-02` (`Hình 2.15`, check trùng/hạn 30d), `SD-PT-02` (`Hình 2.19`, `opt` lưu nhật ký) | `WebPoseStudioBff`, `PoseJobsController`, `PoseLiveController`, `PoseJobsService`, `PoseEngineFastAPI`, `LogsController`, `LogsService` (`Hình 2.29`, `2.30`) | `SD-TK-02` (`Hình 2.34`, `POST /api/analyze-video`, `opt` Idempotent Import sang Progress) | `frontend/server/{pose-studio,pose-live,progress}.mjs`, `backend/apps/pose/src/modules/analysis/*`, `backend/apps/progress/src/modules/logs/*` | `pose_db` (`pose_jobs`, `pose_live_sessions`, `pose_results` 30d, `pose_reps`) + RustFS (xóa <= 24h) + `progress_db` (`workout_logs`, `progress_idempotency`) |
| **3. Hỏi đáp với Trợ lý AI** | Người dùng (+ Dịch vụ LLM bên ngoài) | `Hỏi đáp với Trợ lý AI` (`Nhập câu hỏi`, `Xem câu trả lời & nguồn`, `Đính kèm kết quả AI`, `Hình 2.4`) | `Bảng 2.5` (Luồng chính, 1a gắn kết quả Pose, Ngoại lệ 4.1 hết hạn, 4.2 thiếu căn cứ, 4.3 timeout) | `Question`, `PoseContext`, `Answer`, `Citation`, `Evidence`, `TechniqueCriterion`, `KnowledgeSource`, `KnowledgeChunk` (`Hình 2.13`) | `AD-03` (`Hình 2.16`, loop chọn lại ngữ cảnh), `SD-PT-03` (`Hình 2.20`, `opt` PoseContext, `alt` đủ/thiếu căn cứ) | `WebChatBff`, `KbFastApiApp`, `ChatbotEngine`, `Retriever`, `KnowledgeGraph`, `LlmProviders` (`Hình 2.32`) | `SD-TK-03` (`Hình 2.35`, Pose raw mTLS, BM25+Vec+KG Neo4j, Redis Tombstones, 45s Fault Isolation `503`) | `frontend/server/chat.mjs`, `services/kb_rag/kb_service/{app.py, engine.py, retrieval.py, graph.py, providers.py, gemini.py}` | Phi quan hệ (`Hình 2.47`): `snapshot.json`, `embeddings.json` (`six_exercises_20261202_r4`) + Neo4j (5 nút / 6 cạnh) + Redis `smartgym:rag:tombstones` |
| **4. Quản lý và xuất bản bài tập** | Quản trị viên | `Quản lý bài tập` (`Soạn thảo`, `Xem trước`, `Xuất bản`, `Lưu trữ / khôi phục`, `Hình 2.5`) | `Bảng 2.6` (Luồng chính, 2a lưu trữ/khôi phục, Ngoại lệ 5.1 media lỗi, 8.1 xung đột phiên bản) | `Exercise`, `ExerciseRevision`, 3 Association Class (`RevisionMuscleGroup`, `RevisionEquipment`, `RevisionMedia`), `MuscleGroup`, `Equipment`, `MediaAsset`, `AuditLog` (`Hình 2.8`) | `AD-04` (`Hình 2.17`, 2 loop quay lại sửa bản nháp), `SD-PT-04` (`Hình 2.21`, `alt` hợp lệ vs xung đột) | `WebCatalogBff`, `AdminExercisesController`, `AdminCatalogService`, `CatalogDatabase`, `MediaVerifierWorker` (`Hình 2.27`) | `SD-TK-04` (`Hình 2.36`, ClamAV `READY`, `If-Match: editVersion`, `200 OK` vs `412 Precondition Failed`) | `frontend/server/catalog-admin.mjs`, `backend/apps/catalog/src/modules/exercises/{admin-exercises.controller.ts, admin-catalog.service.ts}` | `catalog_db` (`exercises`, `exercise_revisions` PK ghép, `revision_*` PK ghép, `catalog_audit`, `outbox_events`, `media_uploads`) + RustFS |

---

## 2. Báo cáo kiểm chứng cuối cùng (16/16 Tiêu chí theo Mục 13 `CHAPTER2_TASK.md`)

| STT | Tiêu chí kiểm chứng | Kết quả | Bằng chứng kiểm chứng |
| :---: | :--- | :---: | :--- |
| 1 | Mỗi Use Case có tác nhân phù hợp | **PASS** | 20 UC khớp 1–1 giữa `Bảng 2.1`, `Hình 2.1` (`UC-01.png`) và `Bảng 2.2` (2 tác nhân chính + 3 tác nhân hỗ trợ ngoài ranh giới). |
| 2 | Mỗi chức năng trọng tâm có kịch bản chính, thay thế và ngoại lệ | **PASS** | `Bảng 2.3–2.6` đủ 7 mục chuẩn; đã sửa mâu thuẫn Tiền điều kiện vs Ngoại lệ `4.1` ở `Bảng 2.3`. |
| 3 | Mỗi hành động trong kịch bản phản ánh đúng trong biểu đồ liên quan | **PASS** | `AD-01..04` (`Hình 2.14–2.17`) khớp từng nhánh ngoại lệ và có đường quay lại chọn/nhập lại dữ liệu. |
| 4 | Mỗi lifeline có căn cứ trong mô hình lớp tương ứng | **PASS** | Tất cả lifeline ở `SD-PT-01..04` khớp `BCE-01..07`; tất cả lifeline ở `SD-TK-01..04` khớp `CD-Design-01..07`. |
| 5 | Mỗi thông điệp nghiệp vụ có phương thức hoặc ánh xạ rõ ràng | **PASS** | Xóa sạch 100% nhãn `"gọi đến"` trên `SD-PT-01..04`; toàn bộ thông điệp mang tên phương thức cụ thể. |
| 6 | Mỗi lớp thực thể có lý do tồn tại | **PASS** | 29 lớp thực thể (`Hình 2.6`) + 8 đối tượng tri thức Chatbot (`Hình 2.13`) đều được trích danh từ và đối chiếu mã nguồn/migration (`ENTITY_DESIGN_DB_MAPPING.md`). |
| 7 | Mỗi quan hệ có đúng ngữ nghĩa UML | **PASS** | Đã phân biệt rõ `Association`, `Aggregation`, `Composition`, `Generalization`, `Dependency`, `Association Class`; bỏ `Aggregation` sai cho DI ở `CD-Design-01..07`. |
| 8 | Multiplicity nhất quán giữa các biểu đồ | **PASS** | Bội số trên `Hình 2.6`, `Hình 2.7–2.13` và `Hình 2.22` thống nhất 100%. |
| 9 | Association Class được ánh xạ đúng sang pha thiết kế & CSDL | **PASS** | 3 UML Association Class thật (`IAssociationClass` trong VP) cho `RevisionMuscleGroup`, `RevisionEquipment`, `RevisionMedia` → 3 lớp khóa ghép `{PK}` ở `Hình 2.22` → 3 bảng khóa ghép ở `Bảng 2.9` & `2.10`. |
| 10 | Các lớp thiết kế và CSDL khớp với mã nguồn thực tế | **PASS** | Đối chiếu trực tiếp toàn bộ SQL migrations (`001–018`), controllers/services NestJS, `frontend/server/*.mjs` và `services/kb_rag/kb_service/*.py`. |
| 11 | Không có khóa ngoại vật lý xuyên database (Database per Service) | **PASS** | `CD-Design-Entity` và `2.2.2`/`2.2.7` phân biệt rõ FK nội bộ vs tham chiếu logic xuyên dịch vụ (`ownerUserId`, `exerciseId`, `occurrenceId`, `poseResultId`). |
| 12 | Không báo cáo chức năng đã triển khai khi chưa có trong code | **PASS** | Khẳng định rõ không dùng Saga/CQRS/Event Sourcing; cập nhật đúng 3 kênh Retrieval (`BM25 + Dense Vector + KG Neo4j/snapshot`) đã có thật trong `retrieval.py` & `graph.py`. |
| 13 | Không có mâu thuẫn giữa nội dung, bảng và hình | **PASS** | Kiểm chứng tự động: `48/48` hình đánh số liên tục `2.1–2.48`, `10/10` bảng đánh số liên tục `2.1–2.10`, `0` ảnh thiếu, `0` lỗi `isRequired` / `"gọi đến"`. |
| 14 | Tên các service thống nhất toàn bộ báo cáo | **PASS** | Thống nhất 9 service (`web`, `identity-service`, `catalog-service`, `workout-service`, `progress-service`, `pose-service`, `notification-service`, `pose-engine`, `kb-rag-service`). |
| 15 | Không còn ảnh lỗi, thiếu hình hoặc hình không đọc được | **PASS** | Toàn bộ 34 biểu đồ vẽ mới/vẽ lại trong Đợt 02–04 đều được mở kiểm tra trực quan bằng `read_file` sau khi xuất từ VP CE 18.1; `Chuong_2_SmartGym_Web_Revised.docx` nhúng đủ `48/48` ảnh. |
| 16 | Biểu đồ pha phân tích và pha thiết kế không bị trộn lẫn | **PASS** | Pha `2.1` thuần ngôn ngữ nghiệp vụ (không kiểu dữ liệu, không HTTP/SQL/JWT/Redis); Pha `2.2` tách riêng kiến trúc, kiểu TS/Python, API, GiST, Outbox/Inbox và lưu trữ. |

---

## 3. Ghi nhận giới hạn công cụ & phạm vi đã bảo vệ

- **Không sửa mã nguồn ứng dụng**: Toàn bộ logic nghiệp vụ, migrations SQL, database production, `services/kb_rag`, mô hình AI, `AGENTS.md` và cấu hình agent giữ nguyên 100%.
- **Giới hạn Visual Paradigm Enterprise cho 7 ảnh ERD**: 7 ảnh ERD (`ERD-Overview`, `ERD-Identity..Notification`) cần VP 18.1 Enterprise (có hộp thoại Evaluation cần click thủ công của người dùng và watermark chéo); do đó giữ nguyên 7 ảnh ERD đã xuất trước đó, đồng thời chuẩn hóa 100% đặc tả khóa ghép, tên bảng/cột thực tế (`credentials`, `equipment`, `body_goals`, `body_measurements`, `pose_live_sessions`, `program_categories`) tại `Bảng 2.9`, `Bảng 2.10` và `ENTITY_DESIGN_DB_MAPPING.md`.
