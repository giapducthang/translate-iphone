# Translate iPhone

Dịch video trong Safari trên iPhone. Script nghe lời thoại ngay trên máy, dịch rồi hiện phụ đề trên video.
Chạy bằng app miễn phí [Userscripts](https://apps.apple.com/app/userscripts/id1463298887).

*On-device speech recognition and translated subtitles for videos in Safari on iPhone. The interface is in Vietnamese.*

- Dịch được video chưa có phụ đề, kể cả YouTube và video nhúng trong trang khác
- Tự nhận ra ngôn ngữ trong video, hoặc chọn sẵn
- Dịch bằng Google hoặc dịch ngay trên máy (Anh → Việt, tiếng khác tự dùng Google)
- Phụ đề đổi màu theo lời đang nói, nhiều kiểu dựng sẵn và phông chữ, lưu được kiểu riêng
- Xem toàn màn hình vẫn có phụ đề
- Tự cập nhật từ repo này

## Cài đặt

[![Video hướng dẫn cài đặt](https://img.youtube.com/vi/nzTo798oJFY/hqdefault.jpg)](https://www.youtube.com/watch?v=nzTo798oJFY)

[Xem video hướng dẫn](https://www.youtube.com/watch?v=nzTo798oJFY), hoặc làm theo các bước:

1. Cài app Userscripts, chọn thư mục lưu script, rồi bật app trong **Cài đặt → Ứng dụng → Safari → Tiện ích mở rộng** và cho phép mọi trang web.
2. Mở [translate-iphone.user.js](https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js) trong Safari.
3. Chạm nút menu cạnh thanh địa chỉ → **Userscripts** → **Install**. Script có tên **Translate Video iPhone**.
4. Mở một trang bất kỳ, chờ dòng "Đã kết nối GitHub", rồi tải lại trang.

## Cách dùng

1. Phát video, chạm nút **Dịch**, bấm **Bắt đầu dịch**. Mục **Video nói** để **Tự động**, hoặc chọn sẵn ngôn ngữ nếu bạn biết: nhanh hơn và chắc chắn hơn.
2. Chạm **bánh răng** để chỉnh phụ đề, nút nổi, cách dịch và kiểm tra cập nhật.

Lần đầu trên mỗi trang web cần tải khoảng 30–40 MB, thêm 27 MB nếu dịch trên máy. Nên dùng Wi-Fi.

## Giới hạn

- Không dịch được video có khoá bản quyền (như Netflix), luồng HLS phát trực tiếp và trang chỉ có âm thanh Opus.
- Dịch trên máy hiện chỉ có Anh → Việt.
- Tự nhận ngôn ngữ có thể nhầm giữa các tiếng gần nhau (như Nga và Belarus), hoặc khi video trộn nhiều thứ tiếng.
- Dịch bằng Google dùng cổng web không chính thức, nên có thể bị từ chối hoặc ngừng hoạt động bất cứ lúc nào.

## Dữ liệu và bảo mật

- Âm thanh không rời khỏi máy. Lời thoại dạng chữ được gửi tới Google Dịch, trừ khi dịch Anh → Việt với lựa chọn **Ưu tiên máy**.
- Script chạy trên mọi trang bạn mở trong Safari và tự cập nhật từ repo này. Cài nó nghĩa là bạn tin chủ repo. Muốn tự kiểm soát, hãy fork rồi cài từ bản fork, cách làm có trong [CONTRIBUTING.md](CONTRIBUTING.md).
- Phát hiện lỗ hổng? Xem [SECURITY.md](SECURITY.md).

## Đóng góp

Báo lỗi và góp ý ở mục [Issues](https://github.com/giapducthang/translate-iphone/issues). Muốn gửi mã, đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước.

## Nguồn và giấy phép

Mã nguồn mở theo giấy phép [MIT](LICENSE): ai cũng được dùng, sửa, chia sẻ và dùng cho mục đích thương mại, miễn là giữ dòng bản quyền.

Các phần của bên khác giữ giấy phép riêng:

- Nhận dạng giọng nói: [tinyasr](https://github.com/dkaraush/tinyasr) (Apache-2.0)
- Mô hình dịch trên máy: [Firefox Translations](https://github.com/mozilla/translations) (MPL-2.0), xem [`offline/`](offline/README.md)
- Phông chữ: Google Fonts (OFL), xem [`fonts/`](fonts/README.md)
- Icon: [Lucide](https://lucide.dev) (ISC, một phần MIT), xem [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

Dự án cá nhân, không liên quan tới Apple, Google, Mozilla hay YouTube.
