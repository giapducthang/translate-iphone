# Bộ dịch chạy trên máy

Các file trong thư mục này **không phải** do repo này viết. Chúng theo giấy phép Mozilla Public License 2.0 (xem `LICENSE`).

| File | Nguồn |
|---|---|
| `engine/` | [Bergamot](https://github.com/browsermt/bergamot-translator), bản WebAssembly từ npm `@anylang/bergamot-wasm` 1.0.0. Đã bỏ dòng `export` cuối file JS. |
| `en-vi/` | Mô hình Anh → Việt v2.0 (base-memory) của [Firefox Translations](https://github.com/mozilla/translations), tải từ bản sao [andatsoft/unifium-models](https://github.com/andatsoft/unifium-models/releases/tag/bergamot-en-vi-v1). |

SHA-256 trước khi nén gzip, khớp với bản sao độc lập [VideoSubtitles-translation-models](https://github.com/slaviboy/VideoSubtitles-translation-models/releases/tag/firefox-bergamot-vi-v1):

- `model.bin`: `04fa6044593a404c2aa02b3096f203880852df6f8f41e5eb966ed9f2b4366737`
- `lex.bin`: `18116817fcd3d24dcdfd97cb57e9e60472800dae3b8a007f6f36d61d645f699c`
- `vocab.spm`: `76daa9a49e393e50c865c889290e4dc36e9453e5e1ec9df7b9f3bc39ea782537`

`main.js` tải các file này theo mã commit cố định, nên đừng viết lại lịch sử git của thư mục này.
