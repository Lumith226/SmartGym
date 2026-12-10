# ADR 0032 — Website yêu cầu đăng nhập ngoài landing page

**ACCEPTED — 2026-12-04.** Căn cứ: người dùng yêu cầu chỉ landing page truy cập công khai trong phiên sửa luồng đăng ký. Thay chính sách thư viện công khai của PRD/roadmap trước đây ở lớp truy cập Web; Catalog vẫn giữ API nội bộ cho SSR và các service.

## Quyết định

- Gateway cho khách truy cập `/` và các trang đăng nhập, đăng ký, xác minh email, quên/đặt lại mật khẩu. Health và tài nguyên build cần để hiển thị trang vẫn hoạt động.
- Mọi trang chức năng, dữ liệu API và media đi qua Gateway cần phiên hợp lệ. API xác thực/Google callback hoạt động trước guard để tạo hoặc khôi phục phiên.
- Trang HTML và RSC chưa đăng nhập trả 303 tới đăng nhập, giữ đường dẫn và query trong `next`. API trả 401. Identity lỗi trả 503, không cho truy cập nội dung.
- Admin vẫn kiểm vai trò ADMIN sau bước kiểm phiên. HTML/RSC và dữ liệu đã xác thực không được cache chia sẻ.
- Frontend chỉ chấp nhận `next` thuộc các đường dẫn chức năng nội bộ, không chấp nhận URL ngoài hoặc đường dẫn giao thức tương đối.
- Biểu mẫu tài khoản báo lỗi tiếng Việt theo trường; đăng ký được tiếp nhận chuyển sang trạng thái chờ xác minh, có gửi lại sau 60 giây và đổi địa chỉ. Phản hồi tiếp nhận giữ cách diễn đạt không tiết lộ email đã tồn tại.

## Hệ quả và kiểm chứng

Thư viện không còn làm trang công khai cho SEO; các kiểm thử public cũ cần đăng nhập trước khi đánh giá nội dung. Quyết định này không yêu cầu mở cổng Catalog trực tiếp. Kiểm tra guard/return URL bằng `tests/integration/member-access.test.mjs`; hồi quy HTTP/TLS bằng `gateway.test.mjs`; kiểm thực tế trên Compose và trình duyệt cho đăng ký, xác minh và giao diện desktop/mobile.
