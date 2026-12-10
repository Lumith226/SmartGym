# ADR 0034 — Phòng tập AI tự lưu vào nhật ký Progress

**ACCEPTED — 2026-12-04.** Căn cứ: người dùng chọn "hướng A" (gộp hai màn hình kết quả về `/ket-qua-tap`, nhật ký phải tự lưu). Thay thế phần giao diện của [ADR 0021](0021-pose-progress-import.md); API `pose-imports` của ADR 0021 vẫn giữ cho tương thích.

## Bối cảnh

Phòng tập AI (`/app/tap-ai`) gọi Pose Engine trực tiếp qua `/api/pose-studio/live` và `/api/pose-studio/analyze-video`, không tạo job/live session của service Pose. Vì vậy luồng nhập `POST /api/v1/progress/pose-imports` (ADR 0021) và trang `/app/tap-ai/ket-qua/{id}` không có kết quả nào để mở. Kết quả chỉ được lưu vào localStorage khi người dùng tự bấm "Lưu trên thiết bị", nên `/ket-qua-tap` và nhật ký không đồng bộ.

## Quyết định

- Progress có nguồn nhật ký thứ tư `AI`. Migration 006 mở rộng CHECK: log `AI` không có `occurrence_id`/`pose_result_id` và bắt buộc `source_snapshot.aiSummary` là object.
- `WorkoutLogInput` nhận `aiSummary` tùy chọn (schema `AiStudioSummary`: nguồn LIVE/VIDEO, `poseExerciseId`, `repCount` 1–500, `formStatus`, `modelVersion`, `activeSeconds`, `feedbackVi`, tối đa 40 nhãn tư thế). Không đi cùng `occurrenceId`. Có `aiSummary` thì log có `source=AI`; tóm tắt bất biến khi sửa (409 `SOURCE_IMMUTABLE`), các hiệp thực tế vẫn sửa được.
- `GET /api/v1/progress/logs` nhận bộ lọc `source`.
- Phòng tập AI tự gửi `POST /api/v1/progress/logs` khi một lượt có ít nhất 1 rep kết thúc: dừng camera/video, đổi bài hoặc nguồn, rời trang (`keepalive`). Mỗi lượt có một Idempotency-Key, nên gửi lại không tạo log trùng. Bài AI được ánh xạ sang bài Catalog qua `pose-exercise-links`; bài chưa liên kết thì không lưu và báo người dùng. Nút "Lưu trên thiết bị" bị bỏ.
- `/ket-qua-tap` liệt kê mọi log (AI hoặc không, từ 2026-12-06 thay cả `/app/nhat-ky`) từ máy chủ, chi tiết tại `/ket-qua-tap/{logId}`. Các đường dẫn cũ `/app/tap-ai/ket-qua/{id}` và `/app/nhat-ky` đã xóa. UI nhập kết quả Pose (`pose-import.tsx`) bị gỡ.

## Hệ quả và kiểm chứng

Số rep do trình duyệt báo về, không có bằng chứng từ service Pose; đây là dữ liệu tự ghi của chính người dùng như nhật ký thủ công, chỉ khác nhãn nguồn. Pose service, job/live và pose_results không đổi nhưng chưa được UI dùng. Kết quả cũ trong localStorage không được chuyển lên máy chủ. Kiểm bằng `pnpm run test:progress` (ca T84), `pnpm run check:contracts`, typecheck/build Web. Xem lại khi phòng tập AI chuyển sang service Pose (khi đó log nên trỏ `pose_result_id`).

## Bổ sung 2026-12-07

Camera đếm được nhúng trong buổi tập. `WorkoutLogInput.aiResults` lưu tóm tắt AI theo từng hiệp (`exerciseId`, `ordinal`, `summary`) trong `source_snapshot.aiResults`; nguồn log vẫn là OCCURRENCE/MANUAL, bất biến khi sửa, không cần migration.
