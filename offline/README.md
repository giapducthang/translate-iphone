# Bộ dịch chạy trên máy

| Thư mục | Nội dung |
|---|---|
| `lite/` | Bộ chạy nhẹ, viết riêng cho repo này. `lite.c` là mã nguồn, `build.sh` biên dịch ra `lite.wasm` (cần `clang` và `lld`). Giấy phép MIT như phần còn lại của repo. |
| `en-vi/` | Mô hình Anh → Việt v2.0 (base-memory) của [Firefox Translations](https://github.com/mozilla/translations), giấy phép Mozilla Public License 2.0 (xem `LICENSE`). Tải từ bản sao [andatsoft/unifium-models](https://github.com/andatsoft/unifium-models/releases/tag/bergamot-en-vi-v1). |

## So với bộ chạy gốc của Firefox (Bergamot)

Đo trên 1.012 câu FLORES, Node.js, một luồng:

| | Bergamot | `lite/` |
|---|---|---|
| Bộ nhớ WebAssembly | 521 MB | 40 MB |
| Thời gian mỗi câu | 90 ms | 41 ms |
| BLEU | 42,68 | 42,64 |
| Kích thước bộ chạy | 5,2 MB | 26 KB |

`lite/` đọc trọng số 8-bit trực tiếp từ file mô hình thay vì sao chép ra nhiều bản. Nó dùng được cho các mô hình khác của
Firefox có cùng kiến trúc (transformer, giải mã SSRU, từ điển chung cho hai ngôn ngữ).

SHA-256 trước khi nén gzip, khớp với bản sao độc lập [VideoSubtitles-translation-models](https://github.com/slaviboy/VideoSubtitles-translation-models/releases/tag/firefox-bergamot-vi-v1):

- `model.bin`: `04fa6044593a404c2aa02b3096f203880852df6f8f41e5eb966ed9f2b4366737`
- `lex.bin`: `18116817fcd3d24dcdfd97cb57e9e60472800dae3b8a007f6f36d61d645f699c`
- `vocab.spm`: `76daa9a49e393e50c865c889290e4dc36e9453e5e1ec9df7b9f3bc39ea782537`

`main.js` tải các file này theo mã commit cố định, nên đừng viết lại lịch sử git của thư mục này.
