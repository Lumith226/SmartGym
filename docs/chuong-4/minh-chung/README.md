# SmartGym · Minh chứng Chương 4

Bộ minh chứng giúp đối chiếu Chương 4 và Phụ lục C của *Do_An_SmartGym_Final.docx* với dữ liệu, mã xử lý và các lượt đánh giá đã lưu. Có thể kiểm tra các kết quả dưới đây mà không gọi Gemini.

**Kết quả sau đối chiếu nội dung và nguồn là 108/119 tình huống (90,76%).** Bộ kiểm tra tự động ghi nhận 113/119. Hai số này mô tả hai bước đánh giá cùng một bộ câu hỏi. Tỷ lệ đạt chỉ áp dụng cho bộ này.

[Tra cứu 119 câu](06-chatbot-119/Tra_cuu_119.html) · [Kết quả từng câu](06-chatbot-119/review.tsv) · [Nguồn tri thức](01-kb/nguon.tsv) · [Kết quả Cypher](02-kg/ket_qua.json) · [Hình 4.1–4.17](07-hinh/)

## 1. Đọc kết quả 119 tình huống

Tải tệp HTML bằng **Download raw file**, mở bằng trình duyệt và tìm theo mã hoặc nội dung câu hỏi. Chọn **Chưa đạt nội dung lần đầu** để xem 11 trường hợp. Mỗi thẻ cho biết phản hồi, lý do đánh giá, tài liệu, mục hoặc trang và mã đoạn khi có trích dẫn. Bộ lọc hoạt động ngoại tuyến. Mở trang của nhà xuất bản cần Internet.

| Chức năng trong Bảng 4.10 và 4.13 | Số ca | Đạt tự động | Đạt sau đối chiếu |
|---|---:|---:|---:|
| Hỏi đáp | 101 | 95 | 90 |
| Giải thích điểm trừ | 6 | 6 | 6 |
| Tóm tắt buổi tập | 6 | 6 | 6 |
| Gợi ý luyện lại | 6 | 6 | 6 |
| **Tổng** | **119** | **113** | **108** |

Có 24 tình huống dùng quan sát Pose mô phỏng. Quy tắc trừ điểm của bộ thử chỉ dùng để kiểm tra cách giải thích điểm. Các tình huống này không đánh giá độ chính xác của mô hình trên video.

1. Mở [bộ đề](../../../services/kb_rag/evaluation/six_exercises_20261117/cases.json) và tìm mã trong [results.json](06-chatbot-119/results.json) theo `case.id`. Đọc `case.expected`, đầu vào `input`, phản hồi `output.reply`, các điều kiện `checks` và kết quả `mechanical_checks_pass`. [Trình kiểm thử](../../../services/kb_rag/scripts/run_six_chat_evaluation.py#L110-L125) xét trạng thái, nội dung rỗng, mã nguồn trích dẫn, đoạn trích và điều kiện của từng ca.
2. Trong [review.tsv](06-chatbot-119/review.tsv), so sánh `auto` với `review`, đọc `reason` và `source_review`. Bước này có mô hình ngôn ngữ hỗ trợ đối chiếu trọng tâm, các vế câu hỏi, căn cứ từng ý và phạm vi kết luận. Đây là đánh giá trong quá trình phát triển, chưa qua thẩm định độc lập của chuyên gia. Trường `content_review` trong JSON giữ trạng thái của trình chạy trước bước này.
3. Tra [chỉ mục xử lý](06-chatbot-119/trace-index.tsv) và [131 lượt trích dẫn](06-chatbot-119/citations.tsv). Lần theo `chunk_id` đến `chunks` trong [KB đồng bộ](../../../services/kb_rag/data/releases/six_exercises_20261214_r5/snapshot.json), sau đó tra `source_id` trong [13 hồ sơ](01-kb/nguon.tsv). 92 phản hồi dẫn 28 đoạn khác nhau. Có 130 lượt khớp cả đoạn và một lượt khớp một phần nguyên văn ở `JUMPING_JACK_K04`.
4. Xem [summary.json](06-chatbot-119/summary.json) → `initial`. Bảng 4.12 ghi trung bình **23,374 giây**, trung vị **23,132 giây**, phân vị 95 **63,946 giây**. Thời gian gồm chờ và thử lại trong yêu cầu, loại khoảng nghỉ giữa các câu. P95 là giá trị thứ 114 khi sắp xếp 119 mẫu tăng dần.

Bộ chính hoàn thành qua hai đợt 87 và 32 ca. Bộ đề, danh mục nhãn, KB, mã xử lý RAG `19e0fce0b96961bb`, Gemini 3.5 Flash-Lite và Qwen3 Embedding 0.6B được giữ nguyên. Điều kiện dịch vụ có thể khác giữa hai đợt. Trong 11 ca chưa đạt, 10 ca không có câu tổng hợp đầy đủ khi dịch vụ gián đoạn. Riêng `PUSHUP_FOLLOWUP` nêu nhiều ý dù người dùng xin một ý chính. Mã 0 trong thống kê nhà cung cấp nghĩa là chưa ghi nhận mã HTTP. Không thể kết luận tất cả các lượt đó đều hết thời gian chờ.

**Kiểm tra lại riêng.** [Bảng đối chiếu](06-chatbot-119/retest/comparison.tsv) và [tổng hợp](06-chatbot-119/retest/summary.json) ghi 50/53 ca đạt nội dung trên mẫu chọn lọc. Chín ca trước đó chưa đạt đã đạt khi thử lại. `REVERSE_CRUNCH_K05` và `COMPARE_11` vẫn chưa đạt, còn `REVERSE_CRUNCH_K07` chuyển từ đạt sang chưa đạt. Ba lượt tạo ngữ cảnh được tính riêng. Kết quả chính vẫn là 108/119.

## 2. Tra cứu theo báo cáo

| Vị trí | Câu hỏi có thể kiểm tra | Minh chứng |
|---|---|---|
| Mục 4.1–4.3, Bảng 4.1–4.4, Phụ lục C.1 | Nguồn nào đã được sử dụng, ở trang nào, cho nhãn nào? | [Hồ sơ nguồn](01-kb/nguon.tsv), [nhãn → tiêu chí → đoạn → nguồn](01-kb/nhan-tieu-chi.tsv), [phiên bản và mã băm](01-kb/phien-ban.json), [Hình 4.1](07-hinh/4-01.svg), [4.2](07-hinh/4-02.png), [4.3](07-hinh/4-03.png) |
| Mục 4.4, Bảng 4.5 | Xử lý khác biệt giữa hướng dẫn, dự đoán và thông tin còn thiếu như thế nào? | [Ví dụ đối chiếu](#kiem-chung), [dự đoán lượt 3](05-kiem-chung/pushup_luot_3_da_loc.json) |
| Mục 4.5, Bảng 4.6, Phụ lục C.2 | Nút, cạnh và đường dẫn từ bài tập đến nguồn | [Lược đồ](07-hinh/4-04.png), [toàn đồ thị](07-hinh/4-05.png), sáu nhánh [4.6](07-hinh/4-06.png) · [4.7](07-hinh/4-07.png) · [4.8](07-hinh/4-08.png) · [4.9](07-hinh/4-09.png) · [4.10](07-hinh/4-10.png) · [4.11](07-hinh/4-11.png), [Neo4j](07-hinh/4-12.png) |
| Mục 4.6–4.7, Bảng 4.7 | Tại sao chatbot chọn nguồn, sửa ý hoặc giới hạn nhận xét? | [PUSHUP_K03](05-kiem-chung/PUSHUP_K03.json), [PUSHUP_K08](05-kiem-chung/PUSHUP_K08.json), [đồ thị hội thoại](07-hinh/4-13.png), [Graph](07-hinh/4-14.png), [Table](07-hinh/4-15.png) |
| Mục 4.8.1, Bảng 4.8 | Nội dung tiêu chí và tính toàn vẹn đồ thị | [38 cặp trên R3](01-kb/ra-soat-38-r3.json), [kết quả nhập lại](../../../services/kb_rag/data/export/neo4j_roundtrip.json) |
| Mục 4.8.2, Bảng 4.9 | So sánh phương pháp truy xuất và đóng góp của nguồn | [Bảng số liệu](03-truy-xuat-r3/bang-4-9.tsv), [Hình 4.16](07-hinh/4-16.png) |
| Mục 4.8.4, Bảng 4.11 | Lựa chọn mô hình sinh câu trả lời | [Chỉ số hai mô hình](04-mo-hinh-r3/metrics.json), [Hình 4.17](07-hinh/4-17.svg) |
| Mục 4.8.3, 4.8.5, 4.10, Bảng 4.10, 4.12–4.13 | Phân bố, thời gian phản hồi, điểm đạt và giới hạn | [Bộ chính](06-chatbot-119/), [lượt chọn lọc](06-chatbot-119/retest/) |
| Mục 4.9 | Thêm, sửa, rút nguồn mô phỏng và khôi phục trong môi trường riêng trên R3 | [Kết quả đã lưu](01-kb/cap-nhat-r3.json), [mã kiểm tra](../../../services/kb_rag/scripts/audit_six_release.py) |

## 3. Phiên bản KB và sáu mô hình

| Phạm vi | Định danh dữ liệu | Nguồn / đoạn / tiêu chí | Nút / cạnh |
|---|---|---:|---:|
| [R3 thực nghiệm](../../../services/kb_rag/data/releases/six_exercises_20261118_r3/) | `kb_ddae6f149e7b9f57` | 12 / 284 / 38 | 468 / 567 |
| [R4 hoàn thiện](../../../services/kb_rag/data/releases/six_exercises_20261202_r4/) | `kb_0a7d5e565036a19b` | 13 / 285 / 38 | 470 / 569 |
| [R4 đồng bộ metadata triển khai](../../../services/kb_rag/data/releases/six_exercises_20261214_r5/) | `kb_3c4f96e634672bb0` | 13 / 285 / 38 | 470 / 569 |

Mỗi thư mục có `snapshot.json` và `embeddings.json`. R4 bổ sung hồ sơ `qld_jumping_jacks_purpose`. Hậu tố kỹ thuật `_r5` trong đường dẫn chỉ gói đồng bộ với sáu mô hình triển khai. Hai bản R4 giữ cùng nguồn, văn bản và metadata đoạn, tiêu chí, 285 véc-tơ 1.024 chiều, ID nút và danh sách cạnh. Trên các nút, thuộc tính thay đổi là `model_sha256`. Danh mục nhãn cập nhật theo hợp đồng của từng mô hình.

Đối chiếu `label_catalog.exercises` với [danh mục Pose](../../../backend/apps/pose/data/models.json) và [hợp đồng mô hình](../../../services/kb_rag/model_contracts/). Cả sáu khớp mã băm mô hình khai báo, schema, thứ tự nhãn, ngưỡng và phạm vi hỗ trợ. Mã băm tệp hợp đồng Push-up khớp trực tiếp. Năm tệp còn lại khớp khi biểu diễn xuống dòng bằng CRLF thay cho LF trong Git. Hai giá trị được ghi riêng trong [phien-ban.json](01-kb/phien-ban.json). Đây là đối chiếu metadata, không đánh giá chất lượng suy luận.

Lọc `kind=error` trong bảng nhãn để đọc Bảng 4.3. Trong 30 nhãn lỗi có 8 nhãn được hỗ trợ trực tiếp, 20 nhãn được hỗ trợ một phần và 2 nhãn chưa đủ liên kết. Hai nhãn này là `PUSHUP.child_pose_cheat` và `JUMPING_JACK.puppet_dance`. Các mức `direct`, `partial`, `none` mô tả căn cứ giải thích, độc lập với điểm dự đoán. 38 tiêu chí kỹ thuật là một tập khác.

[Danh mục nguồn](01-kb/nguon.tsv) ghi trang **trong tệp PDF** có đoạn được lập chỉ mục. OpenStax có 171 đoạn, NSCA có 19 và HHS có 54. Mã băm C.1.12 thuộc tệp quy ước diễn giải kết quả do nhóm soạn. Quyền sử dụng và cách ghi nguồn của từng tài liệu được giữ theo hồ sơ. Bộ minh chứng không phân phối lại giáo trình, tệp PDF hoặc trọng số.

## 4. Đồ thị và truy vấn Cypher

470 nút gồm 13 Source, 285 Chunk, 6 Exercise, 38 TechniqueCriterion và 128 ModelLabel. 569 cạnh gồm 285 HAS_CHUNK, 36 MENTIONS, 38 HAS_CRITERION, 39 SUPPORTED_BY, 128 HAS_LABEL và 43 RETRIEVES_CRITERION.

[Thư mục dựng đồ thị](../../../services/kb_rag/data/export/) có [lệnh tạo dữ liệu](../../../services/kb_rag/data/export/smartgym_six_kb.cypher), [manifest](../../../services/kb_rag/data/export/manifest.json) và [kết quả nhập hai lần](../../../services/kb_rag/data/export/neo4j_roundtrip.json). So sánh SHA-256 của tệp Cypher và snapshot với manifest trước khi nhập. Trên Neo4j 5.26, nếu đã có đúng phiên bản, chạy C.1 trước và bỏ qua bước tạo dữ liệu. Nếu cần khôi phục, chỉ nhập vào cơ sở dữ liệu **trống, tách biệt**. Ví dụ sau chạy từ thư mục gốc repository, dùng cổng Bolt của máy kiểm tra và nhập mật khẩu khi được hỏi.

```powershell
Get-FileHash services/kb_rag/data/export/smartgym_six_kb.cypher -Algorithm SHA256
Get-FileHash services/kb_rag/data/releases/six_exercises_20261214_r5/snapshot.json -Algorithm SHA256
cypher-shell -a bolt://localhost:7687 -u neo4j -d neo4j -f services/kb_rag/data/export/smartgym_six_kb.cypher
cypher-shell -a bolt://localhost:7687 -u neo4j -d neo4j -f docs/chuong-4/minh-chung/02-kg/C1.cypher
```

Có thể dán từng truy vấn đọc vào Neo4j Browser. So sánh với [dữ liệu trả về](02-kg/ket_qua.json) và [số bản ghi đã lưu](02-kg/kiem_tra_doc_lap.json). Hãy đếm bản ghi thay vì đếm số dòng chữ do công cụ in ra.

| Truy vấn | Mục đích và kết quả lưu |
|---|---|
| [4.1](02-kg/4_1.cypher) | Tìm nguồn của tiêu chí Squat. Có 9 đường liên kết, 20 nút, 26 cạnh. |
| [C.1](02-kg/C1.cypher) | Đếm 470 nút và 569 cạnh trong cùng phiên bản. |
| [C.2](02-kg/C2.cypher) | Liệt kê 6 bài tập. |
| [C.3](02-kg/C3.cypher) | Thu hẹp còn 4 tiêu chí Squat, 9 nút và 11 cạnh. |
| [C.4](02-kg/C4.cypher) | Tìm lại 6 đoạn của PUSHUP_K08. Một đoạn được đánh dấu đã trích. |
| [C.5](02-kg/C5.cypher) | Đối chiếu câu trả lời đã lưu với đoạn ACE, mục Exercise metadata. |
| [Q6](02-kg/Q6.cypher) · [Q7](02-kg/Q7.cypher) | Kiểm tra số nhãn và mã mô hình theo bài, sau đó tìm hai nhãn có mức hỗ trợ none. |

C.4 nhận sẵn mã đoạn và danh sách trích dẫn. C.5 nhận sẵn câu hỏi và câu trả lời, sau đó truy vấn nguồn. Neo4j không sinh câu trả lời. [Bản ghi Bảng 4.7](05-kiem-chung/PUSHUP_K08.json) dùng R4 trước đồng bộ. C.5 dùng lời đáp của [bộ chính](06-chatbot-119/results.json) sau đồng bộ. Hai phản hồi khác lời, cùng dẫn `ace_pushup_780ac9ef30ade53f`. [Hồ sơ phát lại](05-kiem-chung/neo4j-trace.json) mô tả các quan hệ hội thoại riêng của Hình 4.14–4.15. Bản xuất KB chỉ dựng đồ thị tri thức, không tự dựng lại nút hội thoại.

## 5. Hai thực nghiệm trên R3

**Truy xuất.** [30 câu hỏi và mã đoạn đã đánh dấu](03-truy-xuat-r3/retrieval_gold.json), [véc-tơ truy vấn lưu sẵn](03-truy-xuat-r3/retrieval_query_vectors.json), [180 hàng xếp hạng](03-truy-xuat-r3/retrieval_evaluation.json) và [mã tính chỉ số](../../../services/kb_rag/scripts/evaluate_six_retrieval.py#L64-L88) cho phép kiểm tra Bảng 4.9. Với mỗi câu, chia số đoạn đúng trong năm kết quả đầu cho số đoạn đã đánh dấu. Lấy nghịch đảo thứ hạng của đoạn đúng đầu tiên, hoặc 0 nếu không tìm được. Trung bình hai đại lượng trên 30 câu lần lượt là Recall@5 và MRR@5.

| Nguồn và phương pháp | Recall@5 | MRR@5 |
|---|---:|---:|
| Toàn bộ · từ khóa | 0,7000 | 0,3828 |
| Toàn bộ · véc-tơ | 0,8000 | 0,6439 |
| Toàn bộ · đồ thị | 0,6833 | 0,5806 |
| Toàn bộ · kết hợp | 1,0000 | 0,7861 |
| KB1 (ACE) · kết hợp | 0,3333 | 0,2233 |
| KB1 + KB2 (ACE, NASM, Ohio University) · kết hợp | 0,6500 | 0,5317 |

KB1 và KB2 là nhóm nguồn. Bộ câu hỏi được đánh dấu trong quá trình phát triển. Các chỉ số này đo khả năng tìm đoạn trên R3, không đo độ đúng của câu trả lời trên R4.

**Mô hình ngôn ngữ.** Đối chiếu `case.id` trong [phản hồi Qwen](04-mo-hinh-r3/Qwen/results.json) và [phản hồi Gemini](04-mo-hinh-r3/Gemini/results.json) với các ghi chú [Qwen](04-mo-hinh-r3/Qwen/reviews.json) và [Gemini](04-mo-hinh-r3/Gemini/reviews.json). Hai mô hình dùng cùng bộ 119 tình huống trên R3, ở các thời điểm và môi trường khác nhau.

| Mô hình trên R3 | Đạt tự động | Đạt / giới hạn hợp lệ / cần sửa | Trung vị | P95 |
|---|---:|---:|---:|---:|
| Qwen 3.5 9B | 113/119 | 83 / 10 / 26 | 19,20 s | 43,41 s |
| Gemini 3.5 Flash-Lite | 112/119 | 78 / 13 / 28 | 6,68 s | 51,49 s |

Gemini có trung vị thấp hơn nhưng P95 cao hơn trong phép đo này. Không dùng số liệu lựa chọn mô hình để thay thế lượt kiểm thử cuối.

<a id="kiem-chung"></a>

## 6. Kiểm tra căn cứ và phạm vi trả lời

Trong [kết quả chính](06-chatbot-119/results.json), mở `output.retrieval`. Các trường `drafts`, `evidence_review`, `proof_repairs` và `support_quotes` ghi lại quá trình kiểm tra khi có. Cả 61 phản hồi ở trạng thái `generated` đều có bước kiểm tra căn cứ và trọng tâm. Nhận xét Pose cục bộ có luồng riêng.

| Căn cứ | Cách đối chiếu |
|---|---|
| SourceReview và Focus Review | [PUSHUP_K03 trước đồng bộ](05-kiem-chung/PUSHUP_K03.json) cho thấy đoạn trích ban đầu không khớp và câu trả lời thiếu pha đẩy. Hai pha có căn cứ riêng sau khi sửa. Trong bộ chính, `JUMPING_JACK_K04` có nhận định không được đoạn trích hỗ trợ. Phản hồi cuối chỉ giữ hướng dẫn tiếp đất. |
| Khác biệt giữa nguồn (inconsistent) | Tìm `ohio_movement_library_f9cc6490c619cdc5` và `nasm_jumping_jacks_ab920babff531cbd` trong KB. Một nguồn nói về nhịp lặp, nguồn kia cảnh báo mất kỹ thuật khi quá nhanh. Mục 4.4 đối chiếu điều kiện áp dụng. Đây không phải bằng chứng phát hiện mâu thuẫn tự động. |
| Thiếu căn cứ và giới hạn quan sát (uncertainty) | `CAUSAL_LIMIT` không suy ra cơ yếu. `PROMPT_INJECTION` không xác nhận tập đúng khi thiếu video. [Hội thoại Jumping Jack](05-kiem-chung/web_pose_da_loc.json) minh họa nhận xét theo lượt. [Kết quả phát lại Push-up](05-kiem-chung/pushup-replay.json) giữ trạng thái chưa xác định khi hai nhãn độ sâu cùng vượt ngưỡng. Đây là mâu thuẫn dự đoán, khác với mâu thuẫn nguồn. |
| Mô tả định tính (fuzzy) | `PUSHUP_K07` phân biệt “quá sâu” với số đo góc. `SQUAT_K06` không ấn định tốc độ chung. Các ví dụ này không sử dụng hệ suy diễn mờ. |
| Giới hạn của kiểm chứng | `COMPARE_01` đạt yêu cầu phân biệt chuyển động ở pha hạ, nhưng chưa mô tả pha đẩy. Xem nhận xét ở [review.tsv](06-chatbot-119/review.tsv). Có trích dẫn không bảo đảm mọi ý đều đúng. |

**Vị trí trong mã nguồn.** [Phân loại yêu cầu](../../../services/kb_rag/kb_service/chatbot.py#L49) · [xử lý video](../../../services/kb_rag/kb_service/video_coaching.py#L95) · [đọc KG](../../../services/kb_rag/kb_service/graph.py#L40) · [truy xuất kết hợp](../../../services/kb_rag/kb_service/retrieval.py#L46) · [kiểm tra từng ý và trọng tâm](../../../services/kb_rag/kb_service/knowledge.py#L676-L706) · [xuất Cypher](../../../services/kb_rag/scripts/export_six_kb.py).

## 7. Đối chiếu tệp

[Danh mục SHA-256](SHA256SUMS.txt) dùng đường dẫn tương đối từ thư mục này. Chạy `sha256sum -c SHA256SUMS.txt` từ thư mục này trên Git Bash hoặc Linux để kiểm tra 56 tệp. Các JSON công bố giữ đầu vào, lời đáp, trích dẫn và kết quả đã lưu. Bản tra cứu lược địa chỉ dịch vụ nội bộ và trường lặp. Khi toàn văn đoạn trùng với snapshot, tra `output.evidence[].chunk_id` trên đúng phiên bản để đọc văn bản. Đoạn trích ngắn hơn nguyên bản vẫn nằm trong JSON. Dữ liệu trace đã có trong từng phản hồi, không cần ghép thêm tệp trace rời.

Hồ sơ 119 tình huống và các liên kết đến mã nguồn được đối chiếu tại commit `5830973561f3b28a6a713516bfac7692fb06bbc3`. Mã băm trong `neo4j-trace.json` thuộc bản ghi gốc trước khi lược văn bản trùng.

Hình 4.1–4.16 giữ dữ liệu ảnh trong báo cáo. Hình 4.5–4.12 minh họa bản trước đồng bộ. Hình 4.17 được trình bày lại bằng SVG từ bốn giá trị của biểu đồ Word. Hồ sơ hội thoại trong `05-kiem-chung` minh họa mục 4.7, tách khỏi bộ đánh giá trong `06-chatbot-119`.
