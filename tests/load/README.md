# Kiểm thử tải k6 (T75)

Ba kịch bản chạy qua Nginx edge và Gateway của stack cục bộ:

| Script | Nội dung | Ngưỡng |
|---|---|---|
| `library.js` | Danh sách bài tập, trang kế tiếp theo cursor, tìm kiếm | p95 < 300 ms, lỗi < 1% |
| `login.js` | Đăng nhập theo nhịp cố định | p95 < 800 ms; 429 khi vượt hạn mức là đúng |
| `planner.js` | Kế hoạch, lịch, lịch buổi tập 4 tuần của người dùng đã đăng nhập | p95 < 500 ms, lỗi < 1% |

```powershell
k6 run -e BASE_URL=https://127.0.0.1:3100 -e LOAD_EMAIL=<tài khoản test> -e LOAD_PASSWORD=<mật khẩu test> --summary-export .local/load/planner.json tests/load/planner.js
```

- Chỉ dùng tài khoản test đã xác minh (seed), không dùng tài khoản thật.
- Hạn mức Gateway (`GATEWAY_RATE_LIMIT_*`) và Nginx `limit_req` vẫn bật; với `library.js` nhiều VU từ một máy, nâng `GATEWAY_RATE_LIMIT_IP_PER_MINUTE` cho lần đo hoặc giảm `VUS`.
- Kết quả thô (`--summary-export`, `--out`) lưu dưới `.local/load/`, không commit. Ghi số p95 và tỉ lệ lỗi vào báo cáo kiểm thử.
