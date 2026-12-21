# SmartGym_Final · Chạy bản hợp nhất trên máy phát triển

Dùng thư mục gốc của **SmartGym_Final**. Web, Chat, Pose và bộ xử lý `services/kb_rag` ở cùng một checkout. `infra/rag` là lớp tích hợp. Không trỏ sang checkout cũ. Không dùng workflow VPS, dữ liệu người dùng hoặc bản dump từ máy khác để khởi tạo.

## Cài lần đầu trên Windows

1. Chuẩn bị Git cho Windows có OpenSSL, Python với `python-dotenv`, Node.js 24.22.1, pnpm 11.25.0 cho phát triển, Docker Desktop ở chế độ Linux và Ollama. Dành đủ bộ nhớ cho Docker. Dừng stack khác đang giữ cổng 3100. Dùng bản clone sạch, không sao chép `.env` mẫu đè lên cấu hình thật.
2. Chạy `node scripts/setup-integrated.mjs`. Lệnh kiểm tra phiên bản và SHA của KB, chuẩn bị cấu hình cục bộ và chứng chỉ. Nếu lỗi, kiểm tra quyền ghi và OpenSSL. Không phát hành `.env`, `.local`, khóa CA hoặc tệp bí mật. Xác nhận `SMARTGYM_RAG_SOURCE` trỏ tới `services/kb_rag` trong bản này. Giữ bản `six_exercises_20261202_r4` và `SMARTGYM_RAG_PRESERVE_RELEASE=true`.
3. Đặt chín tệp ONNX đã kiểm tra vào `backend/apps/pose/engine/source/smart_gym_test_rtmpose_v4/weights/`. Nếu máy sạch chưa có bộ tệp, chạy `bash scripts/fetch-pose-weights.sh` từ Git Bash với quyền đọc commit `539e34b`. Script có thể thay tệp khác phiên bản. Kiểm tra SHA các mô hình với `backend/apps/pose/data/models.json` và hợp đồng Chat trước khi khởi động. Mốc epoch của Push-up cần đối chiếu với nhóm huấn luyện.
4. Dùng kho có `qwen3-embedding:0.6b`. Chỉ chạy `ollama pull qwen3-embedding:0.6b` khi thiếu. Đặt `SMARTGYM_OLLAMA_MODELS` thành thư mục models của Ollama nếu khác mặc định. Trong `.env` đặt `SMARTGYM_OLLAMA_ORIGIN=http://ollama:11434`, `SMARTGYM_OLLAMA_MEMORY=8g`, `SMARTGYM_GEMINI_PRIVATE_CONTEXT=false`. Pose Engine và embedding dùng CPU. LLM hỏi kiến thức dùng Gemini.
5. Dùng một tệp riêng có giới hạn quyền đọc ngoài Git chứa một khóa mỗi dòng. Thay đường dẫn và hạn mức theo project được phép dùng. Giá 0 chỉ dành cho project miễn phí. Không đưa khóa vào dòng lệnh. Script chuẩn bị `active.secret` cạnh tệp gốc và cấu hình nhà cung cấp Gemini. Mặc định chỉ một khóa. Nếu chủ động ghi thêm khóa vào `active.secret` (mỗi dòng một khóa), dịch vụ RAG tự chuyển sang khóa kế khi khóa trước hết quota hoặc bị từ chối; chỉ tăng quota khi các khóa thuộc project khác nhau và cần tuân thủ điều khoản của Google.

```powershell
python scripts/configure-gemini.py --vault "C:\Secure\gemini.txt" --row 1 --model gemini-3.5-flash-lite --rpm 15 --tpm 250000 --rpd 500 --input-price 0 --output-price 0
$stack = @('compose','-p','smartgym-rc','--env-file','.env','-f','infra/compose.yaml','-f','infra/compose.rag-integrated.yaml','-f','infra/compose.gemini.yaml','--profile','pose','--profile','rag','--profile','ollama')
docker @stack config --quiet
docker @stack up -d --build --wait --wait-timeout 300
docker @stack ps -a
```

Truy cập https://127.0.0.1:3100 sau khi xác minh CA cục bộ. Hai tiến trình tạo bucket được phép kết thúc với mã 0. Kiểm tra đăng ký và xác minh thư thử. Mailpit lắng nghe cổng 8025 **bên trong** container mail. Nếu cần, chỉ trong môi trường thử nghiệm riêng, tạo tệp override trong `.local` thêm `services: {mail: {ports: ["127.0.0.1:8025:8025"]}}` và thêm `-f` với tệp đó vào danh sách Compose. Không công khai Mailpit. Để cấp quyền cho tài khoản quản trị thử nghiệm đã xác minh, dùng `docker @stack exec identity node dist/admin.js <uuid> ADMIN operator` với UUID thực của tài khoản thuộc quyền quản lý.

## Dữ liệu minh họa cho Phòng tập

Trên **CSDL phát triển mới**, nếu thiếu danh mục Pose, tạo bộ sáu bài từ dữ liệu mẫu. Không chạy trên dữ liệu có sẵn khi chưa kiểm tra trùng ID. Bộ nhập kiểm tra quyền và phân loại như bình thường.

```powershell
node scripts/pose-catalog.mjs
docker @stack cp .local/pose-six.json catalog:/tmp/pose-six.json
docker @stack exec -e NODE_ENV=development -e ALLOW_DEVELOPMENT_CONTENT=true catalog node dist/import.js /tmp/pose-six.json
```

Tại `admin/phong-tap`, kiểm tra các liên kết `squat → bodyweight_squat`, `push_up → push_up`, `jump_jack → jumping_jacks`, `situp → reverse_crunch`, `high_knees → high_knees`, `butt_kickers → butt_kicks`. Mẫu chỉ dùng cho phát triển. Không có bản sao DB hoặc thư viện video cá nhân đi kèm.

## Khởi động lại và kiểm tra

Mở Docker Desktop, đặt lại biến `$stack` như trên với đúng các tệp override của máy, rồi dùng `docker @stack up -d --no-build --no-recreate --pull never --wait --wait-timeout 300`. Kiểm tra `docker @stack ps -a`. Máy nghiệm thu dùng thêm `-f .local/compose/rc.yaml` sau tệp Gemini để chọn các image cục bộ. Máy mới không cần tệp này. Dừng bằng `docker @stack stop` để giữ dữ liệu.

Kiểm tra đăng nhập, câu hỏi kiến thức có nguồn, lưu video và dùng dấu + để hỏi về lượt tập. Xác minh trường hợp thiếu quan sát và quyền sở hữu bằng tài khoản thử nghiệm. Tách biệt kịch bản giả lập và kết quả video thật. Nếu gặp 502 sau khi thay Gateway, kiểm tra Gateway đã sẵn sàng, DNS và log edge trước khi chạy `docker @stack exec edge nginx -t` rồi `docker @stack exec edge nginx -s reload`. Không xóa volume để xử lý lỗi khởi động.
