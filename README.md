# Translate iPhone

Dịch video trong Safari trên iPhone, chạy bằng app [Userscripts](https://apps.apple.com/app/userscripts/id1463298887).
Giọng nói được nhận dạng ngay trên máy, sau đó phần chữ được dịch và hiện thành phụ đề.

| File | Vai trò |
|---|---|
| `translate-iphone.user.js` | File kết nối. Cài **một lần** vào Userscripts. |
| `main.js` | Toàn bộ phần dịch. iPhone tự tải và tự cập nhật file này. |

## Cài đặt

1. Repo phải để **công khai (Public)**.
2. Tắt hoặc xoá script dịch video cũ trong Userscripts, nếu có.
3. Mở link này trong Safari, chạm nút menu trang cạnh thanh địa chỉ, chọn **Userscripts**, rồi chọn cài đặt:

   https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js
4. Mở một trang bất kỳ. Khi thấy "Đã kết nối GitHub", tải lại trang là dùng được.

## Phát hành bản mới

1. Sửa `main.js`.
2. Tăng số ở **dòng đầu tiên**, ví dụ `// version: 0.6.0` thành `// version: 0.6.1`.
3. Đưa lên nhánh `main`.

Giữ nguyên dòng cuối `// end of main.js`. File kết nối dựa vào dòng này để biết đã tải đủ.

## Cơ chế cập nhật

- Mỗi lần mở trang, bản đã lưu trong máy chạy ngay, không phải chờ mạng.
- Tối đa 15 phút một lần, script đọc số phiên bản trên repo. Số cao hơn thì tải về và dùng từ lần mở trang sau.
- Muốn cập nhật ngay: chạm nút **Dịch**, rồi chạm dòng **Phiên bản … · Kiểm tra cập nhật**.
- GitHub có thể mất khoảng 5 phút mới trả về file vừa đẩy lên.
- Bản mới sai cú pháp hoặc tải thiếu sẽ không được dùng. Bản lỗi ngay khi khởi động sẽ tự quay về bản trước.

## Bảo mật

Mã trong `main.js` chạy trên mọi trang bạn mở trong Safari. Ai sửa được repo này cũng chạy được mã trên iPhone của bạn,
nên hãy bật xác thực hai lớp cho GitHub và xem kỹ trước khi nhận thay đổi từ người khác.

## Dữ liệu

- Âm thanh được xử lý trên máy, không gửi đi.
- Lời thoại dạng chữ được gửi tới Google Dịch qua một cổng không chính thức, có thể bị giới hạn hoặc ngừng hoạt động.
- Nhận dạng giọng nói dùng [tinyasr](https://github.com/dkaraush/tinyasr) (Apache-2.0), tải khoảng 30–40 MB lần đầu trên mỗi trang web.

## Giới hạn

Không dịch được video có khoá bản quyền (như Netflix), luồng HLS phát trực tiếp và trang chỉ có âm thanh Opus.
