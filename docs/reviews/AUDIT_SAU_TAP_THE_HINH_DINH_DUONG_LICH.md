# Audit và kế hoạch refactor: Sau buổi tập, Thể hình, Dinh dưỡng, Lịch & Thông báo, Hỏi đáp AI

Ngày audit: 2026-12-04 · Môi trường: Docker Compose, `https://127.0.0.1:3100`, tài khoản kiểm thử, khung trình duyệt hẹp (~512 px, kiểm cả bố cục di động) · Dữ liệu đối chiếu trong `smartgym_progress`, `smartgym_workout`, `smartgym_notification`.

Ký hiệu mức độ: **S1** sai dữ liệu/luồng chính · **S2** thiếu chức năng hoặc gây hiểu nhầm · **S3** giao diện/UX.

## 1. Sau buổi tập (`Tập hôm nay` → tổng kết → `/app/nhat-ky`, `/ket-qua-tap`)

Đã thao tác: mở kế hoạch Full Body → "Tập hôm nay (T6)" → đánh dấu 3 hiệp (gồm 1 hiệp plank theo giây) → "Hoàn thành buổi tập" → RPE + ghi chú → "Lưu vào Nhật ký & Kết quả" → "Xem chi tiết Nhật ký". DB: log `MANUAL` mới, `occurrence_id` NULL.

| # | Mức | Phát hiện |
|---|---|---|
| A1 | S1 | Buổi bắt đầu từ trang kế hoạch không gắn với buổi trong lịch dù hôm nay có buổi 18:00 của chính kế hoạch đó: log ghi nguồn "Nhập tay", buổi trong lịch vẫn "Đã lên lịch" và nhắc 17:00 vẫn sẽ gửi. |
| A2 | S2 | Bắt đầu từ trang chi tiết buổi trong lịch: tiêu đề phiên luôn là "Thực hiện buổi tập", không có lịch sử lần trước; lưu xong hiện id thô "Đã lưu nhật ký buổi tập: <uuid>". |
| A3 | S3 | Trang chi tiết nhật ký chỉ là form sửa thô: mỗi set 5 ô dọc, không có phần tóm tắt (tổng hiệp, rep, khối lượng, thời lượng). Thời lượng nhập bằng giây; múi giờ là ô chữ tự do. |
| A4 | S3 | `/app/nhat-ky/moi`: bộ chọn bài không có kiểu (danh sách chữ + nút "Thêm"), nút "Lưu nhật ký" trông như chữ thường, liên kết điều hướng lặp 3 lần (một khối `nav.workout-actions hidden` vẫn hiện). |
| A5 | S3 | Danh sách nhật ký: lọc khoảng ngày cần nhập tay ngày + múi giờ IANA, không có lựa chọn nhanh 7/30/90 ngày; mỗi mục không có số rep/khối lượng. |

## 2. Theo dõi thể hình (`/app/tien-do`, phần BMI của `/cong-cu`)

| # | Mức | Phát hiện |
|---|---|---|
| B1 | S1 | Lịch sử cân nặng có trong DB (`body_measurements`, API `GET /progress/metrics/goal` trả `history`) nhưng **không trang nào hiển thị** (state `weightHistory` nạp rồi bỏ). |
| B2 | S2 | Chỉ ghi được cân nặng khi bấm "Lưu làm mục tiêu" (đồng thời ghi đè mục tiêu); không có thao tác "ghi cân nặng hôm nay", không xóa được lần ghi sai. Lưu mục tiêu và ghi cân nặng là hai câu lệnh không cùng transaction. |
| B3 | S3 | `/app/tien-do`: bảng 30 dòng toàn số 0, biểu đồ đường mảnh không nhãn, form khoảng ngày giống A5, liên kết lặp. Không có so sánh tuần này/tuần trước, không có chuỗi ngày tập. |

## 3. Dinh dưỡng (`/cong-cu` tab "Calories & Macro")

| # | Mức | Phát hiện |
|---|---|---|
| C1 | S1 | "Bữa ăn hôm nay" lưu trong `localStorage` một mảng duy nhất, **không theo ngày**: món ăn hôm qua vẫn tính vào "hôm nay", đổi thiết bị là mất. |
| C2 | S2 | Chỉ tiêu calo/macro lấy từ ô nhập hiện tại, không lấy từ mục tiêu đã lưu nếu người dùng đổi thanh trượt mà chưa lưu; không có lịch sử theo ngày. |
| C3 | S3 | Trang trộn công cụ tính (BMI/1RM/% mỡ) với nhật ký ăn uống; phần "Đồng bộ… Lưu làm mục tiêu" lặp ở mọi tab. |

## 4. Lịch & Thông báo (`/app/lich`, `/app/lich/buoi/{id}`, `/app/thong-bao`, `/app/cai-dat/thong-bao`)

DB: 44 nhắc IN_APP `PENDING` (sớm nhất 17:00 hôm nay), 80 nhắc đã hủy theo đổi lịch: luồng nhắc hoạt động.

| # | Mức | Phát hiện |
|---|---|---|
| D1 | S2 | Thẻ buổi và thẻ "Lịch định kỳ" không có tên kế hoạch/buổi, chỉ "4 bài tập" + múi giờ lặp lại; 12 quy tắc rời rạc không gom theo kế hoạch tuần → không biết buổi nào thuộc kế hoạch nào. |
| D2 | S2 | Chi tiết buổi: không có tên buổi, 3 lối "ghi nhật ký" trùng nhau, phần dời lịch luôn mở, câu chữ kỹ thuật (DST), múi giờ nhập tay. Không thấy buổi đã có nhật ký hay chưa. |
| D3 | S3 | Form "Ngày bắt đầu + Múi giờ + Xem lịch" thừa so với nút ‹ Hôm nay ›. |
| D4 | S3 | `/app/cai-dat/thong-bao`: checkbox và ô số dính liền không kiểu; hộp thông báo có liên kết lặp. Không có lối vào hộp thông báo từ thanh trên (chuông). |

## 5. Hỏi đáp AI (`/hoi-dap`) — theo yêu cầu chỉ ghi nhận, chưa sửa

| # | Mức | Phát hiện |
|---|---|---|
| E1 | S3 | Gợi ý "Lịch tập Push - Pull - Legs: 4 buổi/tuần" mâu thuẫn lộ trình mẫu PPL 6 buổi/tuần. |
| E2 | — | Kết nối provider AI chưa kiểm (bỏ qua theo yêu cầu). |

## 6. Kế hoạch refactor

Thứ tự theo mức độ; mỗi phần: sửa → build → deploy container liên quan → kiểm trên web và DB → ghi `TASKS.md`.

| Task | Phạm vi | Việc |
|---|---|---|
| **T87** Sau buổi tập | Web (Workout/Progress API sẵn có) | A1: "Tập hôm nay" tìm buổi `SCHEDULED` hôm nay của đúng plan và gắn `occurrenceId` (log nguồn "Theo lịch", phiên hoàn tất). A2: phiên từ lịch có tên buổi/kế hoạch, lịch sử, thông báo có link. A3–A5: dựng lại nhật ký: danh sách thẻ có tóm tắt + lọc nhanh, trang chi tiết có tóm tắt + bảng set gọn theo bài, thời lượng theo phút, múi giờ lấy từ hồ sơ, bộ chọn bài có kiểu. |
| **T88** Thể hình | Progress + Web | Bảng/endpoint ghi cân nặng riêng (`POST/DELETE /progress/metrics/measurements`), lưu mục tiêu trong transaction. Trang Tiến độ mới: thẻ số liệu, so sánh kỳ trước, biểu đồ cột theo ngày/tuần, khối cân nặng (biểu đồ + ghi nhanh + xóa). |
| **T89** Dinh dưỡng | Progress + Web | Bảng `nutrition_entries` theo ngày địa phương, API `GET/POST/DELETE /progress/nutrition/entries`, nhập món cũ từ localStorage vào hôm nay một lần. Tab dinh dưỡng: chọn ngày, chỉ tiêu từ mục tiêu đã lưu, lịch sử 7 ngày. |
| **T90** Lịch & Thông báo | Web | Tên buổi/kế hoạch trên thẻ buổi và quy tắc (gom theo kế hoạch), trang chi tiết buổi mới (một nút chính, dời lịch thu gọn, trạng thái đã ghi nhật ký), bỏ form thừa, trang tùy chọn nhắc lịch và hộp thông báo có kiểu, chuông thông báo trên thanh trên. |

Cập nhật hợp đồng OpenAPI/contract của Progress khi thêm API; test tích hợp Progress cho API mới; không đụng dữ liệu người dùng ngoài tài khoản kiểm thử.

## 7. Tiến độ

| Task | Trạng thái | Bằng chứng |
|---|---|---|
| T87 (Sau buổi tập) | Xong phần A1–A5; T87 tổng còn IN_PROGRESS theo TRAINING_FLOWS_AUDIT | Log `b19db0d7…` nguồn OCCURRENCE; nhắc của buổi `188fc0b7…` CANCELED/`OCCURRENCE_COMPLETED`; `reminders-completion.test.mjs` PASS |
| T88 | DONE | `test:progress` 19/19 PASS; web: ghi 68,4 kg hỏi chiều cao lần đầu, BMI 23,7 |
| T89 | DONE | `test:progress` PASS; web: thêm/xóa món, nhập món cũ, `local_date` đúng trong DB |
| T90 | DONE, trừ ô NOT RUN | Dời buổi hủy nhắc v1, tạo v2; đổi báo trước 30 phút dời `due_at`. NOT RUN: hộp thông báo có dữ liệu thật |

Kiểm thử tổng (2026-12-04): `test:progress` 19/19, `test:workout` 32/32, `test:notification` 11/11, `check:contracts` và `check:boundaries` PASS, `tsc` frontend PASS. `test:reminders`: ca T87 PASS, ca T19 FAIL (có sẵn từ T68). `test:*-ui` FAIL (có sẵn: thiếu `frontend/server.mjs` và test BFF đã xóa ở T65/T67).

## 8. Phát hiện thêm khi làm

- Broker không tự chạy lại sau khi Docker khởi động lại → thêm `restart: unless-stopped`.
- Quyền topic của user `workout` chặn `workout.session.changed.v1` → sửa `prepare-compose-local.mjs`.
- Topology retry/DLQ của T73 thiếu trong definitions cục bộ → sửa `provision-reminder-topology.mjs`, nạp lại.
- Người chưa lưu mục tiêu không ghi được lần cân đầu (thiếu chiều cao) → form hỏi chiều cao, migration 005 lưu chiều cao theo lần cân.
- Ngày món ăn lệch một ngày do pg `date` chuyển thành Date theo múi giờ → đọc `local_date::text`.
- Test `reminders` ca T19 hỏng từ T68 và các bộ test UI hỏng từ T65/T67: chưa sửa, cần task riêng.
- Hỏi đáp AI: bỏ qua theo yêu cầu.
