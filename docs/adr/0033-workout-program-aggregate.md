# ADR 0033 — Chương trình tập theo tuần trong Workout

**ACCEPTED — 2026-12-04.** Căn cứ: người dùng yêu cầu refactor khu vực Kế hoạch tập từ logic đến giao diện, chọn thêm khái niệm "chương trình" ở backend Workout và gộp mọi trang về `/ke-hoach-tap`. Bổ sung [ADR 0013](0013-workout-plan-implementation.md) và [ADR 0014](0014-workout-schedule-time.md), không thay thế.

## Bối cảnh

Trước đây mỗi ngày tập là một `workout_plan` rời. Web gom các plan theo tiền tố tên `"<chương trình> — T2: <buổi>"` và so lộ trình mẫu theo tiêu đề, nên đổi tên là mất liên kết. Kế hoạch tự tạo và chỉnh sửa trên lộ trình mẫu chỉ nằm trong localStorage. Áp dụng vào lịch là chuỗi request từ trình duyệt; một bước lỗi để lại plan thừa phải dọn tay.

## Quyết định

- Workout có aggregate `workout_programs` (tên 1–120, `source_template_id` tùy chọn, `duration_weeks` 1–52, ACTIVE/ARCHIVED, version). Plan vẫn là đơn vị mà schedule, occurrence và session tham chiếu; plan thuộc chương trình có `program_id` và `program_weekday` (1 = thứ Hai), tối đa một plan ACTIVE mỗi thứ.
- API `/api/v1/workout-programs`: list/create (Idempotency-Key, `program:create`)/get/replace (If-Match)/archive, `POST /{id}/apply`, `/{id}/unapply` và `/{id}/restore` (If-Match; khôi phục chương trình đã lưu trữ cùng các buổi được lưu trữ theo nó, không kèm lịch). Chương trình đã lưu trữ vẫn đọc được các buổi đó. Gateway định tuyến cùng nhóm Workout.
- Tạo, sửa, áp dụng chạy trong một transaction dưới owner lock 73021. Áp dụng tạo một schedule WEEKLY mỗi buổi, kết thúc sau `duration_weeks` tuần; GiST chống trùng giờ làm cả lần áp dụng rollback và trả 409 `SCHEDULE_OVERLAP`. Đã có lịch đang chạy thì 409 `PROGRAM_ALREADY_APPLIED`.
- Sửa chương trình đang áp dụng giữ plan của các ngày còn lại (lịch sử và schedule không đổi chủ), cập nhật snapshot của schedule và occurrence tương lai chưa bị dời; ngày bị bỏ thì hủy schedule và lưu trữ plan; ngày mới được lên lịch cùng giờ và ngày kết thúc. Lưu trữ chương trình còn lịch chạy trả 409 `ACTIVE_SCHEDULE_EXISTS`.
- Migration 007 backfill: plan ACTIVE gom theo (owner, tiền tố tên), thứ lấy từ nhãn `T2…CN`, rồi từ schedule, mặc định thứ Hai. Trùng thứ thì plan có lịch chạy (rồi mới nhất) vào chương trình, plan còn lại giữ là buổi lẻ. Không xóa dữ liệu. `source_template_id` để trống vì mẫu nằm ở database Catalog; Web khớp theo tên khi hiển thị.
- Web: `/ke-hoach-tap` (thư viện + kế hoạch của bạn), `/ke-hoach-tap/[mẫu]` (xem trước, "Dùng lộ trình này" tạo bản sao), `/ke-hoach-tap/tu-tao`, `/ke-hoach-tap/cua-toi` và `/ke-hoach-tap/cua-toi/[id]` dùng chung component trong `frontend/components/planner/`. `/app/chuong-trinh*` chuyển hướng; plan thuộc chương trình mở trang chương trình, buổi lẻ giữ trình sửa plan. Bản nháp tự tạo cũ trong localStorage được nạp một lần vào trang Tự tạo.

## Hệ quả và kiểm chứng

Plan API giữ nguyên, chỉ thêm `programId`/`programWeekday` tùy chọn. Startup, readiness và materializer yêu cầu migration 7. Kiểm bằng `tests/integration/workout-programs.test.mjs` (backfill, idempotency, apply/rollback khi trùng giờ, replace khi đang áp dụng, archive), `pnpm run check:contracts` và kiểm thực tế qua Gateway. Xem lại khi cần nhiều buổi trong một ngày hoặc chương trình theo chu kỳ khác tuần.
