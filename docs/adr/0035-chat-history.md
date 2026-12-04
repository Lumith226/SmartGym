# ADR 0035 — Lưu lịch sử hỏi đáp theo tài khoản

**ACCEPTED — 2026-12-04.** Căn cứ: người dùng yêu cầu lưu cuộc hội thoại vào database ("Có, làm đi"). Bổ sung [ADR 0031](0031-thin-gateway-without-bff.md) và [ADR 0030](0030-backend-platform-libraries.md).

## Bối cảnh

Trước đây lịch sử hỏi đáp chỉ nằm trong state React của tab; tải lại trang hoặc đổi thiết bị là mất.

## Quyết định

- Chat service sở hữu kho mới `smartgym_chat` (role `smartgym_chat`, alias `chat-db`) trên server PostgreSQL chung. Chỉ Chat ghi/đọc. Migration `backend/apps/chat/migrations/NNN_*.sql` chạy lúc khởi động dưới advisory lock, bảng `chat_migrations` giữ checksum.
- Bảng `chat_conversations(id uuid, owner_user_id, title ≤120, turns jsonb 1–200, created_at, updated_at, version)`. Client sinh UUID; `PUT` tạo hoặc thay toàn bộ (idempotent). Mọi truy vấn lọc theo `owner_user_id` từ Internal JWT; id của người khác trả 404 như không tồn tại.
- API qua Gateway (route `chat`, giới hạn thân 512 KiB): `GET/DELETE /api/v1/chat/conversations`, `GET/PUT/PATCH/DELETE /api/v1/chat/conversations/{id}`. Danh sách trả 50 mục mới nhất, chỉ tiêu đề.
- Lưu giữ 90 ngày kể từ lần cập nhật cuối; Chat xóa định kỳ (6 giờ/lần).
- Web lưu sau mỗi câu trả lời (best-effort: lỗi lưu không chặn câu trả lời), tải danh sách khi mở trang và tải nội dung khi mở một cuộc.

## Hệ quả

Nội dung hỏi đáp (có thể chứa thông tin sức khỏe) nay lưu phía máy chủ: chỉ chủ tài khoản đọc được, có xóa từng cuộc và xóa toàn bộ. Chat là participant thứ năm của saga xóa tài khoản (T72): Identity gọi `DELETE /internal/v1/users/{id}/data` trên Chat (caller `identity`, scope `users.purge`), Chat xóa mọi `chat_conversations` của user. Saga tạo trước thay đổi này không có bước `chat`; lịch sử của họ vẫn bị xóa sau 90 ngày. Healthcheck postgres đếm 7 database. Kiểm bằng `pnpm run check:contracts`, typecheck Web và thử trên web.
