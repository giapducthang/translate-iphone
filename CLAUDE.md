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

- `main.js` chỉ tới iPhone khi có tag mới. Đẩy lên `main` thôi thì chưa phát hành.
- Giữ nguyên dòng cuối `// end of main.js`.
