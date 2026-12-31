# Đóng góp

## Báo lỗi

Mở [issue](https://github.com/giapducthang/translate-iphone/issues/new/choose) và ghi: trang web bị lỗi, dòng chữ báo lỗi trong bảng Dịch, phiên bản iOS và phiên bản script (**Cài đặt → Chung**). Lỗi bảo mật thì làm theo [SECURITY.md](SECURITY.md), đừng mở issue công khai.

## Các file chính

| File | Nội dung |
|---|---|
| `translate-iphone.user.js` | File kết nối, cài vào Userscripts. Tải `main.js` theo tag cao nhất của repo. |
| `main.js` | Toàn bộ phần dịch và giao diện. Không cần bước build. |
| `offline/` | Bộ dịch chạy trên máy và mô hình Anh → Việt. |
| `fonts/` | Phông chữ phụ đề. |

## Chạy thử bản của bạn

1. Fork repo này.
2. Trong `translate-iphone.user.js`, đổi `REPO`, `@updateURL` và `@downloadURL` sang repo của bạn.
3. Trên bản fork, tạo một tag dạng `vX.Y.Z` cao hơn mọi tag đang có. Script chỉ nhận `main.js` từ tag, không lấy từ nhánh `main`.
4. Trong Userscripts, tắt bản gốc rồi cài file kết nối của bạn.

## Gửi mã

- Mỗi pull request chỉ sửa một việc, ghi rõ đã thử trên iPhone và iOS nào.
- Đọc [CLAUDE.md](CLAUDE.md) trước khi sửa: trong đó có các quy tắc bảo mật phải giữ. Đừng tự đổi số phiên bản, chủ repo sẽ đánh số khi phát hành.
- Không thêm mã theo dõi, quảng cáo, hay cách vượt khoá bản quyền (DRM).
- Khi gửi mã, bạn đồng ý phát hành phần đó theo [giấy phép của repo](LICENSE).
