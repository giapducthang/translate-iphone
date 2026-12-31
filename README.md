# Translate iPhone

Dịch video trong Safari trên iPhone. Script nghe lời thoại ngay trên máy, dịch rồi hiện phụ đề trên video.
Chạy bằng app miễn phí [Userscripts](https://apps.apple.com/app/userscripts/id1463298887).

- Dịch được video chưa có phụ đề, kể cả YouTube và video nhúng trong trang khác
- Dịch bằng Google hoặc dịch ngay trên máy (Anh → Việt)
- Phụ đề đổi màu theo lời đang nói, nhiều kiểu dựng sẵn và phông chữ, lưu được kiểu riêng
- Xem toàn màn hình vẫn có phụ đề
- Tự cập nhật từ repo này

## Cài đặt

1. Cài app Userscripts, chọn thư mục lưu script, rồi bật app trong **Cài đặt → Ứng dụng → Safari → Tiện ích mở rộng** và cho phép mọi trang web.
2. Mở [translate-iphone.user.js](https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js) trong Safari.
3. Chạm nút menu cạnh thanh địa chỉ → **Userscripts** → **Install**.
4. Mở một trang bất kỳ, chờ dòng "Đã kết nối GitHub", rồi tải lại trang.

## Cách dùng

1. Phát video, chạm nút **Dịch**, chọn ngôn ngữ, bấm **Bắt đầu dịch**.
2. Chạm **bánh răng** để chỉnh phụ đề, nút nổi, cách dịch và kiểm tra cập nhật.

Lần đầu trên mỗi trang web cần tải khoảng 30–40 MB, thêm 27 MB nếu dịch trên máy. Nên dùng Wi-Fi.

## Giới hạn

- Không dịch được video có khoá bản quyền (như Netflix), luồng HLS phát trực tiếp và trang chỉ có âm thanh Opus.
- Dịch trên máy hiện chỉ có Anh → Việt.

## Dữ liệu và bảo mật

- Âm thanh không rời khỏi máy. Lời thoại dạng chữ được gửi tới Google Dịch, trừ khi chọn dịch **Trên máy**.
- `main.js` chạy trên mọi trang bạn mở trong Safari, nên ai sửa được repo này cũng chạy được mã trên iPhone của bạn. Hãy bật xác thực hai lớp cho GitHub.

## Nguồn và giấy phép

Ai cũng được dùng, sửa và chia sẻ mã của repo này, **trừ mục đích thương mại**, theo giấy phép [PolyForm Noncommercial 1.0.0](LICENSE).

Các phần của bên khác giữ giấy phép riêng:

- Nhận dạng giọng nói: [tinyasr](https://github.com/dkaraush/tinyasr) (Apache-2.0)
- Mô hình dịch trên máy: [Firefox Translations](https://github.com/mozilla/translations) (MPL-2.0), xem [`offline/`](offline/README.md)
- Phông chữ: Google Fonts (OFL), xem [`fonts/`](fonts/README.md)
- Icon: [Lucide](https://lucide.dev) (ISC)
