# Quy tắc làm việc trong repo này

## Đánh số phiên bản (bắt buộc)

Phiên bản nằm ở tag của repo, dạng `vX.Y.Z`.

- **`vX.Y.0` là bản cập nhật lớn**: thêm tính năng, đổi giao diện, đổi cách hoạt động. Tăng `Y`, đưa `Z` về 0. Ví dụ: `v0.1.0` → `v0.2.0`.
- **`vX.Y.Z` với `Z` từ 1 trở lên là bản sửa lỗi của `vX.Y.0`**: chỉ sửa lỗi, không thêm tính năng. Tăng `Z`. Ví dụ: `v0.2.1`, `v0.2.2` là các bản sửa của `v0.2.0`.
- Một đợt vừa có tính năng mới vừa có sửa lỗi thì tính là bản cập nhật lớn.
- Không tự tăng `X`. Chỉ chủ repo quyết định khi nào lên `v1.0.0`.
- Không nhảy số, không dùng lại số cũ, không dời tag đã phát hành.

Trước khi đề xuất số mới: xem tag cao nhất đang có trên repo, xác định thay đổi là cập nhật lớn hay sửa lỗi, rồi nêu số kèm lý do.

## Phát hành

- iPhone chỉ nhận `main.js` khi có tag mới cao hơn. Đẩy lên `main` thôi thì chưa phát hành.
- Tạo tag trên web: **Releases → Draft a new release → Choose a tag**, gõ số mới, **Create new tag**, **Publish release**. Bằng lệnh: `git tag vX.Y.Z && git push origin vX.Y.Z`.
- Tag không đúng dạng số (như `v0.2.0-beta`) bị bỏ qua, có thể dùng cho bản nháp.
- Giữ nguyên dòng cuối `// end of main.js`: file kết nối dựa vào đó để biết đã tải đủ.
- `@version` trong `translate-iphone.user.js` phải trùng với tag cao nhất. Mỗi lần phát hành, đổi số này thành số của tag mới **trước khi** tạo tag, kể cả khi file không có gì khác thay đổi.
- File này cập nhật qua Userscripts, không tự cập nhật theo tag như `main.js`. Trong file chỉ giữ comment thật cần, không ghi lịch sử thay đổi.
- `main.js` tải `offline/` và `fonts/` theo mã commit cố định. Đổi file trong đó thì phải đổi mã commit trong `main.js`.

- Đổi mã commit ghim (`BASE`, `LITE_BASE`, `OFFLINE_BASE`) thì phải tính lại bảng `SUMS` trong `main.js`: `kích thước:32 ký tự đầu của SHA-256`. Sai bảng này thì máy người dùng từ chối file.
- `main.js` phải gọi `LOADER.ready()` khi giao diện đã hiện và `LOADER.fail(lỗi)` khi không dựng được. File kết nối dựa vào đó để quay về bản trước.

## Bảo mật (giữ nguyên khi sửa mã)

- Tin nhắn giữa các khung phải đi qua `link.pack` / `link.open` (có chữ ký). Không xử lý `postMessage` chưa kiểm tra.
- Giao diện gắn qua `sealed()`: shadow root đóng, chỉ nhận thao tác thật của người dùng.
- Địa chỉ do trang đưa ra phải qua `gmGet` (chặn mạng nội bộ).

## README

- README chỉ ghi thông tin chính của repo: công dụng, cài đặt, cách dùng, giới hạn, bảo mật, giấy phép.
- Không đưa vào README: quy tắc đánh số phiên bản, cách phát hành, chi tiết kỹ thuật bên trong, số liệu đo đạc. Những thứ đó để ở file này hoặc README của thư mục con.
