## Refactor đồ án — checkpoint 2026-12-03

- **Mốc đích:** R0–R1 của [kế hoạch refactor](THESIS_REFACTOR_PLAN.md). Task hiện tại: T60 (ổn định), T61 (ADR). Cả hai `IN_PROGRESS`.
- **Đã làm:** kế hoạch, ADR 0028–0030, task T60–T78 trong TASKS.md, mục lục ADR. Sửa test Catalog (bổ sung migration 018 vào danh sách hạ cấp, so số bài với giá trị trước vòng lặp). Helper TLS test bỏ qua `OPENSSL_CONF` trỏ tới file không tồn tại. `frontend/server.mjs`: lỗi không bắt được thì ghi log và thoát, bỏ log debug, dừng có hạn 10 giây. Compose: RustFS pin 1.0.5, `restart: unless-stopped` cho 6 API và Web. `ws` 8.23.0. CI chạy trên `SmartGym_Web`/`SmartGym_Integrated` và thêm test Workout/Progress.
- **Kiểm tra (Windows, Node 26.13.1 qua pnpm 11.25, PostgreSQL nhúng của test):** Catalog 10/10 PASS. Identity 18 PASS, 2 bỏ qua theo môi trường. `test:bff` 11/11 PASS. `check:boundaries` PASS. `check:contracts` PASS. `docker compose --env-file .env config` PASS. `test:workout` 31/31 PASS. `test:progress` 17/17 PASS.
- **Chưa làm:** commit (chờ người dùng đồng ý), CI trên GitHub NOT RUN.
- **Task kế tiếp:** T62 (gộp PostgreSQL/RustFS, Nginx), T63 (`backend/libs/common`).


## C2 update — calendar semantics

- Fixed build regression from duplicate `role` attribute; frontend build PASS.
- Calendar rule form now has real checkbox inputs for weekdays, accessible labels, persistent success feedback, and expected action labels.
- Browser weekly flow now passes form interaction and success feedback but still fails because the test expects direct `<li>` children while the current calendar layout uses nested card/grid markup. This requires aligning test semantics with the intended responsive UI, not masking it with invalid markup.
- C2 remains incomplete; session browser E2E and final UI/UX audit are still pending.
