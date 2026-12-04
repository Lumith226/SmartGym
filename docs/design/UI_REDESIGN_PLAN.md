# Kế hoạch nâng cấp giao diện SmartGym Web

[UI_UX](UI_UX.md) · [Route frontend](FRONTEND_ARCHITECTURE.md) · [ADR 0024](../adr/0024-frontend-ui-stack.md)

Mục tiêu: mọi màn hình dùng chung một ngôn ngữ thiết kế, mỗi màn hình có một việc chính rõ ràng, và bố cục theo mẫu mà người tập đã quen từ các ứng dụng thật. Phạm vi chỉ là giao diện: không đổi API, hợp đồng hay dữ liệu. Stack giữ nguyên Next.js, Tailwind 4, Radix theo ADR 0024.

Trạng thái: đề xuất, chờ người dùng duyệt. Ngày lập: 2026-12-04.

## 1. Nguồn tham khảo và giới hạn

Các mẫu dưới đây lấy từ quy ước công khai của ứng dụng tập luyện (Fitbod, Hevy, Strong, Nike Training Club, Freeletics, Sweat, Apple Fitness), Apple HIG mục Workouts và Material Design, cùng các bài phân tích flow đã công bố. Chưa mở trực tiếp màn hình ứng dụng thật qua thư viện như UXKIN; khi cần dẫn chứng bằng ảnh cho báo cáo thì bổ sung sau. Chỉ học mẫu bố cục và tương tác, không sao chép thương hiệu, icon, minh họa hay câu chữ.

## 2. Ngôn ngữ thiết kế chung

Giữ bản sắc đen–vàng hiện có, nâng chất lượng thay vì đổi phong cách.

**Màu**

| Vai trò | Tối | Sáng |
|---|---|---|
| Nền trang | `#0E0E0D` | `#F6F5F2` |
| Bề mặt (thẻ) | `#171716` | `#FFFFFF` |
| Bề mặt nổi (header trang, dải) | `#141413` | `card/60` |
| Viền | `white/8` | `black/8` |
| Nhấn chính | `#FCC100` (nền nút, chấm, vạch) | `#FCC100` nền, chữ vàng dùng `#8A6500` |
| Thành công / cảnh báo / lỗi | emerald-500 / amber-500 / destructive | như cũ |

Quy tắc: vàng chỉ dùng cho **một** hành động chính mỗi màn hình và cho dữ liệu "đã làm"; không dùng vàng làm nền trang trí.

**Chữ**

- Archivo (display, 800–900) cho tiêu đề trang, tên buổi, con số lớn.
- Inter Tight cho nội dung và nhãn.
- Bỏ JetBrains Mono khỏi giao diện người dùng; số dùng `tabular-nums`. Mono chỉ còn cho mã, log admin.
- Thang chữ: 12 / 14 / 16 / 18 / 24 / 32 / 44. Nhãn viết thường đầu câu, không viết hoa toàn bộ, không dùng eyebrow trên mọi tiêu đề.

**Hình khối và khoảng cách**

- Bo góc: 6px cho nút và ô nhập, 12px cho thẻ và khối, tròn cho badge và chip.
- Khoảng cách theo bậc 4: 8 / 12 / 16 / 24 / 32. Khối cách nhau 24px.
- Không bóng đổ; phân tầng bằng màu nền bề mặt và viền.

**Tương tác và khả năng tiếp cận**

- Vùng chạm tối thiểu 44px trên mobile, viền focus vàng 2px.
- Chuyển động chỉ khi người dùng thao tác (mở, chọn, xác nhận); tôn trọng `prefers-reduced-motion`.
- Mỗi màn hình có đủ trạng thái tải (skeleton đúng hình), rỗng (kèm hành động kế tiếp), lỗi (nói rõ và có nút thử lại).
- Link không gắn ký tự "→"; dùng icon khi thật sự cần.

## 2A. Đánh giá phong cách và hướng tạo dấu ấn

**Tên gọi.** Không có tên chuẩn quốc tế; phong cách ghép từ flat design, minimalism, dark mode UI và bold typography. Mô tả dùng trong báo cáo: *tối giản phẳng (flat minimalism) với chữ đậm (bold typography), chủ đạo nền tối và một màu nhấn vàng #FCC100, xây trên shadcn/ui*. Không thuộc neo-brutalism, glassmorphism hay neumorphism.

**Phù hợp với dự án**

| Tiêu chí | Đánh giá |
|---|---|
| Lĩnh vực | Nền tối, chữ đậm, màu nhấn mạnh là ngôn ngữ quen của ứng dụng thể thao (Nike Training Club, Tonal, Whoop, Strava, Peloton) |
| Phòng tập AI | Nền tối không tranh chấp với khung camera; số rep vàng trên đen đọc được từ 2–3 m |
| Dùng khi đang tập | Số lớn, ít chi tiết, một nút chính: liếc giữa hai set là biết làm gì |
| Chữ | Archivo đậm có cá tính và đủ dấu tiếng Việt; Inter Tight dễ đọc ở cỡ nhỏ |
| Màu nhấn | `#FCC100` trên nền đen tương phản > 11:1; vàng mang nghĩa năng lượng, hành động, thành tích |
| Kỹ thuật | Phẳng, không bóng: dễ đồng nhất với Tailwind và shadcn, trang nhẹ, dễ có chế độ sáng/tối |

**Rủi ro và cách xử lý**

| Rủi ro | Xử lý |
|---|---|
| "Nền tối + một màu nhấn" là kiểu rất phổ biến, dễ trông như mẫu có sẵn | Tạo dấu ấn riêng (bên dưới) |
| Vàng trên nền sáng chỉ ~1.6:1, chữ vàng phải đổi sang `#8A6500` nên chế độ sáng kém nổi | Thiết kế chế độ sáng có chủ đích: vàng chỉ làm nền nút và vạch, không làm chữ |
| Nền tối trên máy chiếu bị bệt khi bảo vệ | Demo bằng chế độ sáng hoặc thử máy chiếu trước |
| Màn hình nhiều dữ liệu (admin, bảng, biểu đồ) dễ nặng trên nền tối | Giãn khoảng cách, giảm viền, dùng separator thay khung |
| Thiếu hình ảnh, giao diện khô | Bổ sung ảnh/video bài tập, xử lý tông tối |
| Lạm dụng màu vàng làm giao diện ồn | Giữ quy tắc một hành động vàng mỗi màn hình |

**Hiện trạng thẩm mỹ** (đã xem trực tiếp ở chế độ tối, desktop và mobile): `/app` đạt mức mẫu chuẩn; các màn hình đã dọn chi tiết sạch và đồng nhất nhưng bố cục còn là lưới thẻ cũ; các màn hình chưa sửa còn lệch. Chế độ sáng thật chưa kiểm.

**Hướng tạo dấu ấn riêng**

1. **Motif lặp lại:** vạch vàng dọc bên trái khối nhấn (đã có ở `/app`) dùng cho mọi HeroCard; dải nhịp tuần dạng thanh làm ký hiệu nhận diện; hình nhóm cơ cách điệu đơn sắc cho bài tập.
2. **Hình ảnh:** ảnh/video thật cho bài tập và lộ trình, tông tối, cùng góc chụp và nền; không dùng ảnh stock rời rạc.
3. **Chế độ sáng chỉn chu:** nền ngà, chữ gần đen, vàng chỉ làm nền khối hành động; kiểm tương phản ≥ 4.5:1 cho mọi chữ.

Kết luận: giữ phong cách, không đổi; đầu tư vào dấu ấn, hình ảnh và chế độ sáng để đẹp và khác biệt.

## 3. Bộ component dùng chung

Hiện có hai bộ chồng nhau: shadcn trong `components/ui` (21 component Radix + cva, 12 cái chưa dùng) và `page-kit.tsx` tự viết, trong đó Button và Badge trùng với shadcn nhưng khác kiểu. Hướng xử lý: **shadcn là nền, tùy biến ngay trong file của nó**, không viết lại.

**3.1 Tùy biến shadcn theo token**

- Khai báo màu, bo góc, focus bằng biến CSS trong `globals.css` (`--primary` vàng, `--ring` vàng, `--radius`), component đọc biến, không ghi mã màu cứng.
- `button.tsx`: variant `primary` (vàng), `outline`, `ghost`, `destructive`, `accent`; cỡ `h-11` mobile, `h-10` desktop.
- `badge.tsx`: bo tròn, chữ thường đầu câu; tone `accent`, `success`, `muted`.
- `input`, `textarea`, `select`, `native-select`, `checkbox`, `switch`: cùng chiều cao, viền, focus vàng, trạng thái lỗi `aria-invalid`.
- `card`, `dialog`, `dropdown-menu`, `tooltip`, `table`, `tabs`, `progress`, `alert`, `avatar`, `skeleton`: chỉnh bo góc và màu bề mặt theo mục 2.

**3.2 Gỡ trùng lặp**

- `Button`, `ButtonLink`, `Badge`, `Notice` trong `page-kit` chuyển thành lớp mỏng gọi `button`, `badge`, `alert` của shadcn, rồi thay import dần và xóa.
- `Segmented` dùng `tabs` (hoặc toggle group) của shadcn.
- `Loading` dùng `skeleton` đúng hình khối.

**3.3 Đưa component chưa dùng vào màn hình**

| Component | Dùng ở |
|---|---|
| `switch` | Cài đặt thông báo, hồ sơ |
| `tabs` | Chế độ xem lịch, thư viện, tiến độ |
| `table` + `pagination` | Admin, nhật ký dạng bảng |
| `progress` | Onboarding, macro, mục tiêu tuần |
| `tooltip` | Nút chỉ có icon |
| `alert` | Thông báo lỗi/thành công |
| `avatar` | Hồ sơ, header |
| `checkbox` | Đánh dấu set xong, bộ lọc |
| `separator` | Thay viền chia tay tự viết |

**3.4 Khối bố cục riêng của SmartGym (giữ trong `page-kit`)**

| Khối | Dùng cho |
|---|---|
| `PageHeader` | Tiêu đề trang, mô tả, nút chính |
| `HeroCard` | Khối nhấn duy nhất của trang |
| `Panel`, `SectionHeading` | Khối nội dung có tiêu đề |
| `StatRow` | 2–4 số liệu ngăn bằng vạch, thay lưới ô giống nhau |
| `DayStrip` | Dải 7 ngày |
| `ExerciseRow` | Một bài: thứ tự, ảnh, tên, set × rep |
| `MediaCard` | Thẻ bài tập/lộ trình có ảnh |
| `StickyActionBar` | Thanh hành động dính đáy mobile |
| `EmptyState` | Trạng thái rỗng kèm hành động |

Các khối này ghép từ component shadcn, không tự định kiểu nút hay badge.

## 4. Kế hoạch theo từng màn hình

Cột "Mẫu tham khảo" ghi kiểu bố cục phổ biến ở ứng dụng thật được chọn làm hướng.

### 4.1 Công khai và tài khoản

| Màn hình | Việc chính | Mẫu tham khảo | Thay đổi chính | Trạng thái |
|---|---|---|---|---|
| `/` Trang chủ | Hiểu sản phẩm, vào tập | Trang giới thiệu ứng dụng tập (NTC, Freeletics) | Giữ hero; thay ba thẻ tính năng bằng ảnh màn hình thật của SmartGym; một CTA chính "Bắt đầu miễn phí" cho khách, "Vào tổng quan" khi đã đăng nhập | Đã sửa lỗi dấu và số liệu giả |
| `/dang-nhap`, `/dang-ky` | Vào tài khoản | Form một cột, nút đầy chiều rộng | Bỏ tab trùng với link dưới form; tiêu đề display; lỗi dưới từng ô (đã có) | Chưa |
| `/quen-mat-khau`, `/dat-lai-mat-khau`, `/xac-minh-email` | Khôi phục | Một việc mỗi màn hình | Cùng khung với đăng nhập; màn hình xác nhận có icon và bước tiếp theo | Chưa |
| `/bai-tap` Thư viện | Tìm bài | Thư viện bài của Hevy/Fitbod: tìm kiếm trên cùng, chip nhóm cơ, danh sách có ảnh | Thanh tìm kiếm dính trên cùng; chip nhóm cơ cuộn ngang; chế độ lưới và danh sách; badge cấp độ viết gọn "Cơ bản" | Đã dọn chi tiết |
| `/bai-tap/[slug]` Chi tiết bài | Học kỹ thuật, thêm vào kế hoạch | Trang bài tập của Fitbod/NTC: media lớn, nhóm cơ, các bước đánh số | Media đầu trang; hình nhóm cơ chính/phụ; các bước thực hiện đánh số; lỗi thường gặp; thanh dính "Thêm vào kế hoạch" và "Tập với AI" | Chưa |
| `/ban-do-co-the` | Chọn nhóm cơ | Bản đồ cơ tương tác | Hình người to ở giữa, danh sách nhóm cơ bên cạnh trên desktop, bên dưới trên mobile | Chưa |
| `/ke-hoach-tap` Thư viện lộ trình | Chọn lộ trình | Danh sách chương trình của Fitbod/Sweat: lọc theo mục tiêu, cấp độ, số buổi | Bộ lọc dạng chip; thẻ có ảnh, số buổi/tuần, thời lượng; khối "Đề xuất cho bạn" từ onboarding đặt trên cùng | Đã dọn chi tiết |
| `/ke-hoach-tap/[id]` Chi tiết lộ trình | Hiểu và áp dụng | Trang chương trình: tổng quan tuần, danh sách buổi | Hero tên lộ trình + số liệu; dải tuần thể hiện ngày tập/nghỉ; danh sách buổi mở rộng được; nút dính "Áp dụng vào lịch" | Chưa |
| `/ke-hoach-tap/tu-tao`, `cua-toi` | Tự soạn, quản lý | Trình soạn routine của Hevy: thêm bài, kéo thả, set × rep | Cột trái danh sách ngày, cột phải bài trong ngày; mobile dạng tab ngày; thanh lưu dính đáy | Đã dọn chi tiết |
| `/hoi-dap` Trợ lý | Hỏi về tập luyện | Giao diện chat: tin nhắn, nguồn trích dẫn | Gợi ý câu hỏi khi trống; nguồn dạng thẻ gập; ô nhập dính đáy | Chưa |
| `/cong-cu` Công cụ | Tính chỉ số | Máy tính một cột, kết quả ngay | Nhóm theo việc (BMI/TDEE, macro, 1RM); kết quả cập nhật khi nhập; nút lưu vào hồ sơ | Chưa |
| `/ket-qua-tap` | Xem kết quả | Lịch sử hoạt động | Danh sách theo ngày, mỗi mục có điểm và bài | Chưa |

### 4.2 Khu người dùng `/app`

| Màn hình | Việc chính | Mẫu tham khảo | Thay đổi chính | Trạng thái |
|---|---|---|---|---|
| `/app` Tổng quan | Biết hôm nay tập gì | "Today" của Fitbod, Stronger, Tonal | Khối Buổi tiếp theo, dải Nhịp tuần, số liệu, nhật ký, năng lượng | **Đã làm, mẫu chuẩn** |
| `/app/bat-dau` Onboarding | Thiết lập mục tiêu | Fitbod, Sweat: mỗi bước một câu hỏi | Đã sửa lỗi từng ô và nhãn số buổi; tách câu hỏi kinh nghiệm và nơi tập khi backend hỗ trợ | Đã nâng cấp chữ |
| `/app/lich` Lịch | Xem và đổi lịch | Lịch tuần của Google Calendar/Fitbod | Dải tuần chọn ngày ở trên; danh sách buổi của ngày chọn bên dưới; nút "Tạo lịch" | Đã dọn chi tiết |
| `/app/lich/buoi/[id]` Chi tiết buổi | Bắt đầu tập | Màn hình trước buổi của Hevy/Apple Fitness | HeroCard tên buổi, giờ, thời lượng; `ExerciseRow` có ảnh; thanh dính "Bắt đầu" và "Tập với AI" | Chưa |
| `/app/nhat-ky/moi` Ghi buổi tập | Ghi set nhanh | Màn hình đang tập của Hevy/Strong: bảng set, đánh dấu xong | Mỗi bài một khối; hàng set có ô kg/rep lớn, nút tích xong; số buổi trước làm gợi ý mờ; thanh dính "Hoàn tất" | Chưa |
| `/app/nhat-ky` Nhật ký | Xem lại | Lịch sử của Hevy | Nhóm theo tuần; thẻ buổi có tên, thời lượng, số set, điểm nổi bật | Đã dọn chi tiết |
| `/app/nhat-ky/[id]` | Xem/sửa buổi | Chi tiết workout của Strong | Tóm tắt đầu trang; bảng set; nút sửa | Chưa |
| `/app/tap-ai` Phòng tập AI | Tập với camera | Màn hình tập có camera của ứng dụng huấn luyện AI | Khung camera chiếm chính; số rep và trạng thái tư thế to, đọc được từ xa; điều khiển gom đáy | Đã dọn chi tiết |
| `/app/tap-ai/ket-qua/[id]` | Hiểu kết quả | Tóm tắt sau buổi của Apple Fitness | HeroCard điểm và số rep; dòng thời gian lỗi tư thế; nút lưu vào nhật ký | Chưa |
| `/app/tien-do` Tiến độ | Thấy mình tiến bộ | Tab tiến độ của Hevy/Strong | StatRow có so sánh kỳ trước; biểu đồ tần suất, cân nặng; kỷ lục cá nhân | Đã dọn chi tiết |
| `/app/thong-bao`, `/app/cai-dat/thong-bao` | Đọc và chỉnh nhắc | Hộp thư iOS | Danh sách gọn, chấm chưa đọc; cài đặt dạng nhóm công tắc | Đã dọn chi tiết |
| `/app/ho-so` | Quản lý tài khoản | Trang cài đặt iOS | Nhóm mục có tiêu đề; ảnh đại diện và tên đầu trang; đăng xuất tách cuối | Chưa |

### 4.3 Khu quản trị `/admin`

Ưu tiên rõ ràng và mật độ thông tin, không cần thẩm mỹ như khu người dùng. Dùng chung token màu và chữ; bảng dữ liệu theo một kiểu (tiêu đề dính, hàng 48px, thao tác ở cuối hàng); form chỉnh sửa hai cột với khung xem trước. Áp dụng cho 12 màn hình admin trong một đợt.

## 5. Lộ trình thực hiện

| Đợt | Nội dung | Kết quả |
|---|---|---|
| 0 | Biến CSS token; tùy biến các component shadcn (3.1); gỡ trùng `page-kit` (3.2); thêm HeroCard, StatRow, DayStrip, ExerciseRow, StickyActionBar (3.4) | Một bộ component duy nhất, dashboard dùng lại được |
| 1 | Luồng tập chính: chi tiết buổi, ghi buổi tập, kết quả AI, Phòng tập AI | Vòng lặp hằng ngày hoàn chỉnh |
| 2 | Thư viện và chi tiết bài, bản đồ cơ, lộ trình (danh sách, chi tiết, tự tạo) | Khám phá và lên kế hoạch |
| 3 | Tiến độ, nhật ký, lịch, thông báo, hồ sơ | Theo dõi |
| 4 | Trang chủ, tài khoản, hỏi đáp, công cụ, kết quả tập | Bề mặt công khai |
| 5 | Admin | Đồng bộ khu quản trị |

Mỗi đợt: sửa, dựng lại container web, xem trên trang thật ở 375 / 768 / 1440px, tối và sáng, thử bàn phím, chụp ảnh trước–sau. Chạy Playwright các luồng liên quan ở cuối toàn bộ kế hoạch.

## 6. Tiêu chí hoàn thành

- Không còn nhãn mono viết hoa, mũi tên ký tự, hay số liệu không có nguồn trên giao diện người dùng.
- Mỗi màn hình có một hành động chính màu vàng, nhìn thấy mà không cần cuộn trên 375px.
- Tương phản chữ ≥ 4.5:1 ở cả tối và sáng; vùng chạm ≥ 44px trên mobile.
- Đủ trạng thái tải, rỗng, lỗi cho mọi khối lấy dữ liệu.
- Ảnh chụp trước–sau từng màn hình lưu trong `.local/ui-review/` để đưa vào báo cáo.

## 7. Quyết định cần người dùng

1. Thứ tự đợt: đề xuất bắt đầu từ Đợt 0–1 (luồng tập chính) vì đây là phần hội đồng sẽ thử nhiều nhất.
2. Ảnh minh họa: tiếp tục dùng bộ hình bài tập hiện có, hay bổ sung ảnh/video thật cho trang chi tiết bài.
3. Onboarding hỏi thêm kinh nghiệm và nơi tập: cần thêm trường trong Progress và logic đề xuất trong Catalog, nằm ngoài phạm vi giao diện.

## Phụ lục A. Tham chiếu

Mỗi màn hình chỉ dùng 2–3 nguồn công khai, xem khi bắt đầu đợt tương ứng. Chỉ học bố cục và tương tác; không lấy logo, ảnh hay câu chữ. Ảnh chụp lưu ở `.local/ui-review/references/` (không commit).

| Nguồn | Học gì |
|---|---|
| Hevy (hevy.com, bản web) | Bảng set kg × rep, đánh dấu xong, gợi ý số buổi trước; lịch sử; thư viện bài |
| Strong | Màn hình đang tập gọn, thanh hoàn tất |
| Strava (strava.com) | Trang hoạt động: số liệu đầu trang, thống kê, biểu đồ |
| Nike Training Club, Tonal | Hero tông tối, ảnh người tập, trang chương trình |
| Fitbod (fitbod.me) | Onboarding từng câu hỏi, lộ trình, chi tiết bài với nhóm cơ |
| Apple Fitness | Tóm tắt sau buổi, vòng tiến độ, dải tuần |
| Mobbin (bản miễn phí) | Ảnh màn hình iOS thật để đối chiếu |
| Apple HIG Workouts, Material Design | Vùng chạm, điều hướng, trạng thái |

| Màn hình | Nguồn chính |
|---|---|
| Chi tiết buổi | Hevy (routine), Apple Fitness |
| Ghi buổi tập | Hevy, Strong |
| Phòng tập AI | Tonal, Apple Fitness+ (số lớn, điều khiển gom đáy) |
| Kết quả AI | Apple Fitness, Strava (trang hoạt động) |
| Thư viện, chi tiết bài | Hevy, Fitbod |
| Lộ trình | Fitbod, Nike Training Club |
| Tiến độ, nhật ký | Strava, Hevy |
| Onboarding | Fitbod |
