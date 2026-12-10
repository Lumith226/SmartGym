# Tiến độ sửa: Kế hoạch tập (T86)

Ngày: 2026-12-04 · Trạng thái: **DONE** (chưa commit) · Nguồn trạng thái chuẩn: [TASKS.md — T86](../planning/TASKS.md) · Quyết định: [ADR 0033](../adr/0033-workout-program-aggregate.md)

## 1. Vấn đề ban đầu

| # | Vấn đề | Ảnh hưởng |
|---|---|---|
| 1 | Không có khái niệm "chương trình" trong dữ liệu; mỗi ngày tập là một `workout_plan` rời, Web gom bằng tiền tố tên (`"Full Body … — T2: …"`) và khớp lộ trình mẫu theo tiêu đề | Đổi tên là mất liên kết; dễ tạo bản trùng |
| 2 | Kế hoạch tự tạo và sửa trên lộ trình mẫu chỉ nằm trong localStorage | Đổi máy/trình duyệt là mất |
| 3 | Hai kiểu đường dẫn và giao diện chi tiết khác nhau: `/ke-hoach-tap/full_body` và `/app/chuong-trinh/{id}` | Trải nghiệm không nhất quán |
| 4 | "Kế hoạch của bạn" làm khác phần thẻ lộ trình bên dưới; `components/workout-planner.tsx` ~2000 dòng gộp mọi thứ | Khó tái sử dụng, khó bảo trì |
| 5 | Trang `/ke-hoach-tap/tu-tao` khó dùng; "Mỗi buổi" hiển thị 45 phút trong khi ngày tập ~50 phút | UX kém, số liệu sai |
| 6 | Áp dụng lịch nhiều buổi không nguyên tử, trùng giờ phải dọn tay | Lịch bị ghi dở |

## 2. Việc đã làm

### Backend Workout
- [x] Migration `007_workout_programs.sql`: bảng `workout_programs`; `workout_plans` thêm `program_id`, `program_weekday`; backfill kế hoạch cũ (plan trùng thứ giữ làm buổi lẻ, không xóa dữ liệu).
- [x] `modules/programs/` (service, controller, module): `list`, `get`, `create` (idempotent), `replace` (ETag/If-Match), `apply` (một transaction, trùng giờ thì rollback), `unapply`, `archive`.
- [x] Mã lỗi: `PROGRAM_ALREADY_APPLIED`, `ACTIVE_SCHEDULE_EXISTS`, `PROGRAM_ARCHIVED`, `SCHEDULE_OVERLAP`, `VERSION_MISMATCH`.
- [x] Readiness yêu cầu migration 7.

### Hợp đồng và Gateway
- [x] `docs/api/openapi.yaml`: schema `WorkoutProgram*`, 7 path mới; `WorkoutPlan` thêm `programId`, `programWeekday`.
- [x] `backend/apps/workout/data/contracts.json` sinh lại bằng `scripts/sync-workout-contract.mjs`.
- [x] Gateway `routes.ts`: thêm `workout-programs`.

### Frontend
- [x] Tách `frontend/components/planner/`: `programs-api`, `schedule-utils`, `use-program-editor`, `use-training-history`, `ui`, `program-header`, `week-view`, `exercise-picker`, `apply-dialog`, `program-workspace`, `library-view`, `my-programs-view`, `my-program-card`, `program-card`.
- [x] Xóa `components/workout-planner.tsx` (bản sao lưu ở scratchpad phiên làm việc).
- [x] Route gộp về `/ke-hoach-tap`:

| Route | Trang |
|---|---|
| `/ke-hoach-tap` | Thư viện + "Kế hoạch của bạn" (cùng thẻ với lộ trình mẫu) |
| `/ke-hoach-tap/[templateId]` | Xem trước mẫu, "Dùng lộ trình này" / "Mở kế hoạch của bạn" |
| `/ke-hoach-tap/tu-tao` | Tự tạo, lưu lên server |
| `/ke-hoach-tap/cua-toi` | Danh sách: Đang dùng / Đã lưu trữ / Buổi tập lẻ |
| `/ke-hoach-tap/cua-toi/[id]` | Trang chương trình: sửa, lưu, áp dụng, gỡ lịch, lưu trữ, tập hôm nay |

- [x] Chuyển hướng: `/app/chuong-trinh` → `/ke-hoach-tap/cua-toi` (giữ `?status=ARCHIVED`); `/app/chuong-trinh/moi` → `/ke-hoach-tap/tu-tao`; `/app/chuong-trinh/{planId}` thuộc chương trình → trang chương trình, plan lẻ giữ trình sửa buổi.
- [x] UX: thanh "Lưu thay đổi" dính đáy, khóa áp dụng khi chưa lưu, cảnh báo rời trang, lỗi trùng giờ hiện trong hộp thoại kèm link Lịch tập; "Mỗi buổi" tính theo bài thực tế.
- [x] Bản nháp localStorage cũ được nạp một lần vào Tự tạo; **sửa thêm khi kiểm tra**: bản nháp đã được lưu thành chương trình thì không nạp lại (tránh tạo bản trùng "Buổi tối thử").

### Test
- [x] `tests/integration/workout-programs.test.mjs` (PostgreSQL thật): backfill, idempotency, apply/rollback trùng giờ, replace khi đang áp dụng, unapply, archive.
- [x] Sửa 2 ca hỏng từ trước trong `pnpm run test:workout`:
  - `session lifecycle…`: test mở DB Workout bằng `connectDatabase` của Catalog (thiếu `orm`) → dùng `connectDatabase` của Workout.
  - `Catalog failure preserves reads…`: Terminus tự gắn `Cache-Control: no-cache, no-store, must-revalidate` → `libs/common/src/health/health.module.ts` trả `no-store` như mọi phản hồi khác.

### Tài liệu
- [x] ADR 0033, `DATABASE.md`, `PRD.md` (WKT-004), `TRACEABILITY.md`, `TASKS.md` (T86).

## 3. Kiểm tra

| Lệnh / thao tác | Môi trường | Kết quả |
|---|---|---|
| `node --test tests/integration/workout-programs.test.mjs` | Local, PostgreSQL test | PASS 1/1 |
| `pnpm run check:contracts` | Local | PASS |
| `npx tsc --noEmit` (frontend) | Local | PASS |
| `pnpm run test:workout` | Local | PASS 32/32 (lần đầu 29/32, đã sửa 2 ca cũ) |
| Build + `up -d --no-deps` workout, workout-materializer, workout-relay, web, gateway | Docker Compose | EXIT 0, healthy |
| DB `smartgym_workout` | Compose | `workout_migrations` = 7; kế hoạch cũ đã thành chương trình |
| API qua Gateway | `https://127.0.0.1:3100` | create 201 (lặp key cùng id), PUT 200, PUT ETag cũ 412, apply 200, apply lại 409, DELETE khi còn lịch 409, unapply 200, DELETE 204; DB: plan `ARCHIVED`, lịch và 6 lần tập `CANCELED` |
| Trình duyệt: tự tạo → lưu → sửa → lưu → áp dụng trùng giờ (báo lỗi) → áp dụng 05:30 → gỡ lịch → lưu trữ | Compose | PASS |
| Trình duyệt: "Dùng lộ trình này" Upper/Lower → bản sao 4 buổi; trang mẫu đổi sang "Mở kế hoạch của bạn" | Compose | PASS |
| Trình duyệt: các link `/app/chuong-trinh*` cũ | Compose | Chuyển hướng đúng |

Dữ liệu kiểm thử chỉ gồm chương trình do lượt kiểm tra tạo, đã lưu trữ. Không sửa hay xóa kế hoạch có sẵn của người dùng.

## 4. Còn lại

- [ ] Commit (chờ người dùng đồng ý).
- [ ] Các service khác dùng `libs/common` nhận header health `no-store` ở lần build kế tiếp (header cũ vẫn chặn cache, không ảnh hưởng chức năng).
