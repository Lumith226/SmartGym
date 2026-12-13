# Thay đổi: Progress chỉ dùng số lượt của Pose

Ngày 13/12/2026. Đây là các thay đổi **chưa commit**, làm sau commit `7183672`.

## 1. Vì sao sửa

Báo cáo kiểm thử `SmartGym_Final` ghi một lỗi nhất quán: khi Pose đo 5 lượt nhưng trình duyệt khai tóm tắt 2 và hiệp 4, tóm tắt được sửa thành 5 còn hiệp vẫn là 4. Nguyên nhân là trình duyệt tự đếm lượt rồi gửi lên, và Progress chỉ sửa hiệp khi số hiệp bằng đúng số trình duyệt khai.

Yêu cầu: nhật ký AI chỉ dùng số của Pose, bỏ hẳn số do trình duyệt gửi.

## 2. Đã sửa gì

### Backend Progress
Tệp `backend/apps/progress/src/modules/logs/logs.service.ts`, hàm `adopt`:

- Nhật ký AI (`aiSummary` và từng mục trong `aiResults`) **bắt buộc có `poseResultId`**.
- Số lượt của tóm tắt và của hiệp tương ứng **luôn lấy từ kết quả Pose**. Số trình duyệt gửi bị ghi đè.
- Các lỗi mới (đều không lưu nhật ký):

| Mã | Khi nào |
|---|---|
| 422 `POSE_RESULT_REQUIRED` | Không có `poseResultId` |
| 422 `POSE_RESULT_NOT_FOUND` | Mã không tồn tại, hết hạn hoặc của người khác |
| 422 `POSE_REPS_MISSING` | Pose không có số lượt từ 1 trở lên |
| 503 `POSE_UNAVAILABLE` | Pose không gọi được (như cũ) |

- Trước đây mã không tồn tại thì bỏ mã và giữ số của trình duyệt. Cách đó đã bỏ.
- Nhật ký ghi tay cho bài không có Pose (bài gym có tạ) **giữ nguyên**.

### Frontend
Tệp `frontend/components/pose-studio.tsx`, hàm `saveAiLog`: nếu không có mã kết quả của Pose thì không lưu, chỉ hiện thông báo. Trước đây khi mất mã, nó vẫn lưu bằng số tự đếm.

### Hợp đồng
- `docs/api/openapi.yaml`: `AiStudioSummary` bắt buộc có `poseResultId`, cập nhật mô tả, thêm ba mã 422 cho `POST /api/v1/progress/logs`.
- `backend/apps/progress/data/contracts.json`: sinh lại bằng `scripts/sync-progress-contract.mjs`, không sửa tay.
- `pnpm run check:contracts` chạy sạch (exit 0).

### Tài liệu
`docs/adr/0037-thong-nhat-luu-ket-qua-ai.md`: ghi lại quy tắc mới thay cho quy tắc "bỏ mã và giữ số trình duyệt".

## 3. Các sửa khác chưa commit (từ trước)

- `backend/apps/identity/test/identity.test.cjs`: sửa cho khớp chính sách xác minh email mềm hiện tại.
- `backend/apps/catalog/test/catalog.test.cjs`: đếm bài theo ID thay vì tổng số.
- `package.json`: ba script `test:*-bff` trỏ đúng tệp test hiện có.
- `docs/THAY_DOI_7183672.md`: tóm tắt commit `7183672`.

## 4. Chưa làm / chưa kiểm

- Chưa có test cho ba lỗi 422 mới. Test cũ ở `tests/integration/progress.test.mjs` dòng 141 không dùng Pose giả nên không bắt được thay đổi này.
- `docs/api/API_CONTRACTS.md` chưa nhắc ba mã mới.
- Chưa dựng lại container Progress và web, chưa thử với Pose thật.
- Chưa kiểm luồng buổi tập theo lịch có AI (`active-workout-session.tsx`) xem còn gửi tóm tắt AI không có mã hay không. Nếu còn, luồng đó sẽ bị 422.
- Lỗi "LIVE đếm 4 so với 5 lượt" chưa sửa. Nghi do tốc độ xử lý trên CPU và lượt cuối bị bỏ khi kết thúc phiên.
- Cách này chỉ áp dụng cho bài có Pose. Bỏ hẳn ghi tay cho mọi bài (cách 2) không được chọn, vì Pose chỉ chấm được 6 bài.
