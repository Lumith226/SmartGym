# Gửi email xác minh thật

## Nhận thư trong Gmail

Người dùng nhập địa chỉ Gmail thật ở biểu mẫu đăng ký. Notification cần SMTP gửi ra Internet thay Mailpit; không cần đổi Identity hay sử dụng Gmail API để người dùng nhận thư. Hộp thư người nhận có thể thuộc nhà cung cấp khác.

## Dùng Gmail làm tài khoản gửi

1. Bật xác minh hai bước cho tài khoản Google gửi thư và tạo App Password nếu tài khoản cho phép. Không dùng mật khẩu đăng nhập Google thông thường.
2. Trong `.env` cục bộ, thêm:

```dotenv
SMARTGYM_SMTP_HOST=smtp.gmail.com
SMARTGYM_SMTP_PORT=465
SMARTGYM_SMTP_SECURE=true
SMARTGYM_SMTP_USER=dia-chi-gui@gmail.com
SMARTGYM_SMTP_FROM=dia-chi-gui@gmail.com
```

3. Tự lưu App Password vào `.local/compose/notification/smtp-password` (chỉ nội dung mật khẩu, không chèn khoảng trắng phân nhóm). Thư mục Notification đã được mount chỉ đọc tới `/run/secrets`; với `SMARTGYM_CONFIG_DIR` tùy chỉnh thì dùng thư mục `notification` tương ứng. Không đưa mật khẩu vào chat hoặc Git.
4. Giữ các file Compose đang dùng, thêm `-f infra/compose.smtp.yaml` cuối cùng và cập nhật riêng service Notification. Ví dụ với bản cài cơ bản:

```powershell
docker compose --env-file .env -f infra/compose.yaml -f infra/compose.smtp.yaml up -d --no-deps notification
```

Nếu stack đang có override AI/khác, giữ các override đó trước `compose.smtp.yaml`. Các khóa SMTP trong override này ghi đè cấu hình Mailpit, bỏ CA cục bộ để dùng CA hệ thống cho Gmail. Có thể dùng cổng 587 với `SMARTGYM_SMTP_SECURE=false` để bật STARTTLS bắt buộc.

5. Đăng ký bằng địa chỉ thật hoặc yêu cầu gửi lại xác minh. Kiểm tra hộp thư và thư rác, mở liên kết, bấm xác nhận rồi đăng nhập. Kiểm thử SMTP thật chỉ hoàn tất khi thư đến hộp thư người nhận; phản hồi “đã tiếp nhận” trên Web chưa xác nhận việc phát thư.

## Địa chỉ website trong email

`IDENTITY_WEB_ORIGIN` tạo liên kết xác minh/reset; `NOTIFICATION_WEB_ORIGIN` tạo liên kết nhắc lịch. Bản cục bộ dùng `https://127.0.0.1:3100`, nên thư có thể đến Gmail thật nhưng chỉ mở được đúng website trên chính máy đang chạy. Để người khác mở từ điện thoại hoặc máy khác, cần triển khai website ở tên miền HTTPS truy cập được, cấu hình đồng nhất origin của Identity/Notification/Gateway/Web, cookie/origin và Google redirect URI nếu dùng Google Login. Không thay riêng link trong nội dung thư.

## Đăng nhập bằng Google

Đây là luồng OAuth riêng: cần Google Cloud OAuth client, consent screen và redirect URI đúng cấu hình Gateway. Nó không thay thế cấu hình SMTP cho người đăng ký bằng email/mật khẩu.

## Nguồn và trạng thái

Kiểm ngày 2026-12-04: [Google — App Passwords](https://support.google.com/mail/answer/185833), [Google — SMTP và cổng TLS](https://developers.google.com/workspace/gmail/imap/imap-smtp). App Password cần xác minh hai bước; một số loại tài khoản/chính sách tổ chức không cho phép dùng.

Override đã chuẩn bị để người dùng cấu hình, chưa bật gửi thư thật và chưa kiểm thư đến Gmail do chưa có tài khoản gửi/App Password. Mailpit vẫn là cấu hình mặc định.
