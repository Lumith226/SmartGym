# Audit và refactor các luồng tập luyện — 2026-12-04

Trạng thái: IN_PROGRESS. Phạm vi người dùng giao: lập lịch, chuẩn bị tập, tập thường, tập AI; từ logic tới giao diện và dữ liệu lưu bền. Không commit, không sửa Chương 2, không xóa dữ liệu người dùng. T86 là nền tảng chương trình đã có; không thay bằng mô hình plan rời cũ. Chatbot ngoài phạm vi.

## Tiếp tục theo yêu cầu người dùng — 04/12/2026

Người dùng giao lại toàn bộ phạm vi audit và tự refactor đến nghiệm thu. Tiếp tục T87, giữ bằng chứng cũ nhưng kiểm lại bản đang chạy; không suy ra hoàn tất từ build hoặc mã nguồn.

### Lập lịch tập

- Từ kế hoạch đã lưu và tạo lịch lẻ: dữ liệu ban đầu, tên buổi, ngày, giờ, thời lượng, lặp, ngày kết thúc, múi giờ.
- Kiểm tra ngày quá khứ, thiếu/sai giá trị, trùng lịch, phản hồi lỗi và khả năng sửa lại; không tạo lịch một phần khi áp dụng nhiều buổi thất bại.
- Mở lịch sau lưu; dời riêng một buổi, sửa quy tắc, hủy riêng/hủy chuỗi; kiểm tra dữ liệu bền và liên kết nhật ký.

### Chuẩn bị tập

- Đi từ lịch, bản kế hoạch và lộ trình mẫu; đúng buổi/ngày/snapshot, mục tiêu hiệp/lần/giây/nghỉ.
- Xem hướng dẫn, chọn tập thường hoặc AI theo capability; trạng thái trống, hủy, đã bắt đầu/hoàn thành, hết phiên đăng nhập.
- Màn hình nhỏ, bàn phím, thông báo tải/lỗi; không mở phiên trùng hoặc bỏ dữ liệu đang nhập.

### Tập thông thường

- Ghi số thực tế, lỗi từng trường, hiệp theo lần/giây/tạ; thêm/bỏ/tick hiệp; tổng chỉ tính hiệp hoàn thành.
- Đồng hồ, nghỉ, pause/resume, chuyển tổng kết/quay lại, đóng/reload/khôi phục và retry.
- Lưu nhật ký đúng occurrence và thời gian, idempotency, lỗi mạng, lỗi đồng bộ session sau khi log đã lưu; xác nhận DB không trùng.

### Tập với AI

- Bài được hỗ trợ, liên kết Catalog/Pose, video/camera, consent/quyền và hủy; trạng thái engine chưa sẵn sàng.
- Giữ thông báo rõ và không ảnh hưởng tập thường; kết quả/lịch sử/import một lần được kiểm qua service nếu inference thật chưa chạy được.
- Ghi BLOCKED riêng inference khi thiếu engine/video; không dùng dữ liệu giả để nghiệm thu.

Mỗi phần đi theo vòng: browser baseline → nguyên nhân và sửa → kiểm nhẹ → build/deploy phần liên quan → browser + DB. Cuối cùng hồi quy chéo cả bốn luồng.

## Ma trận nghiệm thu

| Luồng | Nội dung bắt buộc | Bằng chứng cần có |
|---|---|---|
| Lập lịch | Áp dụng chương trình và tạo lịch lẻ; ngày/giờ/múi giờ/DST/lặp; giới hạn và xung đột; nguyên tử, idempotency; sửa cả quy tắc hoặc một buổi; hủy; owner/ETag; empty/loading/error/mobile | Workout integration + trình duyệt + DB lịch và occurrence sau reload |
| Chuẩn bị tập | Từ lịch và tập ngay; đúng snapshot bài/hiệp/rep/thời lượng/tạ/nghỉ; hướng dẫn; đã hủy/đã bắt đầu; mở phiên; chọn tập thường/AI; quay lại không mất dữ liệu | UI các điểm vào + API/session và snapshot |
| Tập thường | Nhập số liệu thật, đánh dấu hiệp; thêm/bỏ hiệp; pause/resume/nghỉ; đóng và reload; chỉ ghi hiệp hoàn thành; liên kết occurrence; retry không trùng; lưu nhật ký thành công độc lập bước hoàn thành phiên | Integration Progress/Workout, UI thao tác đến log thật, DB/source/dedupe |
| Tập AI | Capability và bài được hỗ trợ; liên kết Catalog; camera/video; quyền/consent; cancel/disconnect/retry; owner kết quả; nhập Progress một lần; UI khi provider/media thiếu | Contract và integration; UI tới giới hạn thực tế; inference thật chỉ khi đủ engine/video |

## Thứ tự thực hiện

1. Kiểm kê code và T86, tạo baseline; sửa các lỗi đường chuyển tiếp/session/log có thể làm sai dữ liệu.
2. Audit lập lịch và chuẩn bị tập theo mọi điểm vào; refactor component/API chung; test ngắn mỗi thay đổi.
3. Hoàn thiện tập thường: validation, vòng đời phiên và nhật ký, resume/retry; xác minh qua browser và DB.
4. Audit Pose theo capability hiện có, sửa UI/logic độc lập provider. Không dùng fixture giả để tuyên bố inference thật.
5. Build/deploy service bị ảnh hưởng; hồi quy đầy đủ cuối; rà từng hàng ma trận, giữ IN_PROGRESS cho phần thiếu bằng chứng.

## Phát hiện ban đầu qua source

- Gateway route Workout bỏ sót workout-sessions.
- ActiveWorkoutSession POST mở session thiếu X-SmartGym-CSRF.
- Khi chưa tick hiệp, lưu nhật ký tự ghi toàn bộ hiệp theo kế hoạch.
- POST nhật ký tạo idempotency key mới mỗi lần gửi, thời điểm tập cũng đổi khi retry.
- POST nhật ký không gửi occurrenceId; ghi buổi tập theo lịch mất liên kết nguồn.
- Nhật ký đã lưu nhưng PATCH hoàn thành session lỗi sẽ hiện như lưu nhật ký thất bại, khuyến khích người dùng gửi lại.

Các phát hiện trên chưa thay cho audit đầy đủ UI. Chưa đánh dấu bất kỳ luồng nào hoàn tất.

## Bằng chứng đợt đầu

## Đợt tiếp tục — bản mới 04/12

### Bằng chứng browser/DB sau triển khai

### Nguồn lịch và trạng thái kế hoạch

- Migration008 thêm `workout_schedules.program_application_id` FK workout_programs, index ACTIVE. Insert từ apply và ngày thêm khi sửa chương trình gắn marker; lịch lẻ để null. Backfill chỉ nhận nhóm lịch WEEKLY đồng nhất ngày bắt đầu/kết thúc/giờ/múi giờ và đủ các ngày active của chương trình, không nhận lịch một lần/nhóm thiếu.
- Gỡ lịch chương trình chỉ hủy lịch có marker; archive vẫn chặn cả lịch lẻ active. Đổi rule sang plan khác gỡ marker. Header/thẻ ghi số buổi có lịch, hỗ trợ Nhiều khung giờ khi người dùng sửa giờ từng rule. Không suy ra đã áp dụng cả chương trình từ một lịch lẻ.
- Program edit không thay snapshot của buổi đã bắt đầu/kết thúc; snapshot tương lai đổi phải tăng occurrence version và phát event.
- Triển khai migration bằng `docker exec smartgym-workout-1 node dist/migrate.js` trước khi chạy image yêu cầu migration8 (image workdir là /app/backend/apps/workout). Startup/readiness/materializer đều phải yêu cầu8.
- Workout32/32 PASS với ca one-off không đánh dấu applied, apply toàn chương trình và unapply giữ lịch lẻ, archive vẫn chặn lịch lẻ. Pose8PASS/1SKIP sau sửa fixture chứng chỉ Progress; ca SKIP là inference thật thiếu POSE_TEST_SOURCE_ROOT/video, không nới mTLS.
- UI đã thử: applycustom06:30 thành công; applyFullBody06:30 lỗi, DB không có lịchFullBody tạo dở; sửa07:30 rồi apply thành công. RuleMonday đổi07:30→08:30→07:30, giữ occurrenceID; hủyriêngMonday07/12 thànhCANCELED và không cònCTA tập/AI.

- Dời occurrence thử từ 18:00 sang 19:30 thành công, DB `overridden=true`, version=2.
- Trên Web mới, nhập -3 giây rồi tick: báo giới hạn, giữ -3 để sửa và không đánh dấu hiệp. Sửa 37 giây, tick một hiệp; pause, đóng có xác nhận, mở lại giữ 37/0 kg, 1/3 hiệp, 00:03 và nghỉ 00:57 đang tạm dừng.
- Lưu log `2db10e18-ec9f-46ac-9ed4-30772c65c1dd`: DB có đúng 1 log cho occurrence `a4c29fd9-841e-4ac0-9537-f6cd9e287ed8`, source OCCURRENCE, đúng 1 set Plank 37 giây/0 kg/RPE7. Session `c94cd741-2718-4321-abbe-001cba4e48d1` PARTIALLY_COMPLETED version6. Mở lại bị chặn màn nhập mới, hướng dẫn xem nhật ký.
- AI sau deploy: các nút có tên Dùng camera/Dùng video; bấm Video chuyển đúng trạng thái, nút giữa thành Chọn video và hiện hướng dẫn. Chưa chọn tệp/cấp camera nên chưa chạy phân tích.
- Phát hiện sau lưu: lịch cũ vẫn ghi Đã lên lịch. Đã thêm trạng thái session và tên buổi vào hợp đồng/read model Workout, cập nhật hai consumer Web/Progress. Cần kiểm UI lại bản triển khai cuối.
- Khóa session start/update cùng owner với scheduling; sửa/hủy rule và occurrence giữ buổi đã STARTED/PAUSED/COMPLETED dù tập sớm trước giờ dự kiến. Kiểm integration mới PASS trong Workout 32/32.
- Nhật ký thủ công: hiệp mới không tự điền mục tiêu thành thực tế; thời lượng phút giữ phần lẻ thay vì làm tròn khi hiển thị. AI save local dùng ID quan sát ổn định và chống nhấn lưu trùng; nhãn nói rõ lưu trên thiết bị. Measurement/local result tests 4/4 PASS, Gateway10/10 PASS.
- Progress toàn bộ có lỗi ngoài T87 ở ca T89 dinh dưỡng mới (ngày nhận 03/12 thay vì 04/12); không hoàn tác/sửa mã dinh dưỡng. Migration replay test đã cập nhật kiểm tên/checksum tất cả migration theo thư mục thay vì hard-code ba file. Cần giữ FAIL riêng, không tuyên bố toàn bộ Progress PASS.

- UI tạo lịch một lần PASS, đã tạo occurrence `a4c29fd9-841e-4ac0-9537-f6cd9e287ed8` từ buổi Plank thử. Đổi giờ 18:10 gây overlap đúng; lỗi cũ lộ mã UUID và UTC, đã đổi sang hướng dẫn người dùng xem lịch.
- Baseline buổi tập: nhập -3 giây tự clamp 1 rồi cho tick; bản source validation chưa deploy trước đó. Đã build và triển khai Web mới.
- Chuẩn bị tập: bỏ CTA nhật ký lặp, thẻ bài có hướng dẫn trực tiếp theo slug, chỉ đưa AI cho bài có mapping; dùng lịch sử tập chung. Nhãn thời gian đã tới không tự khẳng định người dùng đã bắt đầu.
- Tập thường: bản nháp trong sessionStorage tách owner/buổi, giữ key/payload retry; đọc phiên bản session hiện tại sau POST replay; hoàn thành một phần dùng PARTIALLY_COMPLETED, chặn màn nhập mới khi session đã kết thúc. Còn cần browser/DB để nghiệm thu.
- AI baseline: camera/video không có accessible name trên màn hình nhỏ; chọn Video khi chưa có tệp không đổi UI. Đã thêm nhãn, chuyển mode rõ, kiểm video 0/100 MB, consent trước gửi phân tích; video draft tách account. Chưa chọn video/cấp camera; không khẳng định inference.
- Kiểm nhẹ: measured set tests 3/3 PASS; frontend tsc PASS; Docker Web build PASS. Workout suite từ lượt trước đã kết thúc 32/32 PASS (log training-audit-workout-tests.log), không còn chạy.
- Tiếp theo: browser/DB trên bản deploy mới, rồi hoàn thiện lịch sửa/hủy/áp dụng chương trình và hồi quy AI độc lập inference. T87 vẫn IN_PROGRESS.
- Frontend typecheck PASS; Gateway build PASS; member-access suite 7/7 PASS (có ca route workout-sessions POST/PATCH và scope user/same-origin). Logs .local/training-audit-*.log.
- Chưa deploy T87, chưa browser/DB; không suy ra các luồng đã hoàn tất từ kiểm tra này.

## Đợt vòng đời phiên
- Điểm mở từ occurrence đã dùng ActiveWorkoutSession (trước đây chỉ POST rồi báo chữ, không mở trình tập).
- Đồng bộ session được xếp hàng và dùng version hiện tại; pause dừng cả nghỉ; lưu từ PAUSED chuyển STARTED trước COMPLETED.
- Payload nhật ký được chốt khi gửi, retry mạng giữ nguyên key/body; validation từ chối rõ ràng cho phép sửa và gửi mới. Frontend typecheck và Docker build Web/Gateway PASS.
- Còn: số liệu hiệp hiện vẫn clamp, cần validation rõ; resume/reload, timer thực, cảnh báo đóng, kiểm DB/UI, lịch và Pose vẫn chưa nghiệm thu.
- pnpm test:workout đang chạy (session 48696), log .local/training-audit-workout-tests.log. Không chạy lại nếu chưa xác minh handle kết thúc.
