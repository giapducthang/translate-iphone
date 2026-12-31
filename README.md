# Translate iPhone

Dịch video trong Safari trên iPhone, chạy bằng app [Userscripts](https://apps.apple.com/app/userscripts/id1463298887).
Giọng nói được nhận dạng ngay trên máy, sau đó phần chữ được dịch và hiện thành phụ đề.

| File | Vai trò |
|---|---|
| `translate-iphone.user.js` | File kết nối. Cài **một lần** vào Userscripts. |
| `main.js` | Toàn bộ phần dịch. iPhone tự tải và tự cập nhật file này. |
| `offline/` | Bộ dịch và mô hình Anh → Việt để dịch ngay trên máy. |

## Cài đặt

1. Repo phải để **công khai (Public)**.
2. Nếu đã cài bản trước (tên **Translate iPhone** hoặc **Dich video**), tắt nó trong Userscripts hoặc xoá file của nó.
3. Mở link này trong Safari, chạm nút menu trang cạnh thanh địa chỉ, chọn **Userscripts**, rồi bấm **Install** cho script **Dich Video iPhone**:

   https://raw.githubusercontent.com/giapducthang/translate-iphone/main/translate-iphone.user.js
4. Mở một trang bất kỳ. Khi thấy "Đã kết nối GitHub", tải lại trang là dùng được.

## Cách dùng

1. Phát video, chạm nút **Dịch**, chọn ngôn ngữ rồi bấm **Bắt đầu dịch**.
2. Chạm **bánh răng** để mở cài đặt:
   - **Phụ đề:** kiểu dựng sẵn, màu từng loại chữ, tô màu theo lời nói, cỡ chữ, phông, nền, vị trí.
   - **Nút nổi:** icon, ảnh, chữ, hình dáng, kích thước, màu.
   - **Chung:** ngôn ngữ, cập nhật, đặt lại mặc định.
3. Giữ và kéo nút **Dịch** để đổi chỗ.

### Cách dịch

Chọn ở **Cài đặt → Chung → Cách dịch**:

| Lựa chọn | Cách hoạt động |
|---|---|
| Google | Mặc định. Câu dịch tự nhiên nhất, phần chữ được gửi tới Google. |
| Trên máy | Không gửi gì đi. Hiện chỉ có Anh → Việt. Tải 28 MB lần đầu trên mỗi trang web, dùng khoảng 450 MB bộ nhớ. |
| Tự động | Dùng Google. Khi Google từ chối hoặc không kết nối được thì dịch trên máy trong 5 phút rồi thử lại. |

Nếu trang tự tải lại khi đang dịch trên máy, iPhone có thể đang thiếu bộ nhớ. Hãy chuyển về Google.

### Toàn màn hình

iPhone không cho chữ của trang web hiện trên trình phát toàn màn hình của máy. Vì vậy khi đang dịch, bấm toàn màn hình
sẽ mở **màn hình riêng** của script: video kín trang, có phụ đề màu, nút phát, tua và xoay ngang.
Thanh địa chỉ của Safari vẫn còn. Muốn dùng trình phát gốc của iPhone thì tắt ở **Cài đặt → Chung → Toàn màn hình**.

### Video nằm trong khung nhúng

Nút **Dịch** luôn ở trang chính và điều khiển được video trong khung nhúng (iframe).

## Phát hành bản mới

1. Sửa `main.js` và đưa lên nhánh `main`. Lúc này iPhone **chưa** nhận gì.
2. Khi muốn phát hành, tạo tag mới có số cao hơn tag trước:
   - Trên web: **Releases** → **Draft a new release** → **Choose a tag**, gõ ví dụ `v0.1.1`, chọn **Create new tag**, rồi **Publish release**.
   - Bằng lệnh: `git tag v0.1.1 && git push origin v0.1.1`

Cách đánh số:

| Loại | Cách tăng | Ví dụ |
|---|---|---|
| Cập nhật lớn (tính năng, giao diện mới) | Tăng số giữa, số cuối về 0 | `v0.1.0` → `v0.2.0` |
| Sửa lỗi của bản đó | Tăng số cuối | `v0.2.0` → `v0.2.1` |

Lưu ý khi đặt tag:

- Tag phải có dạng `v0.1.0` hoặc `0.1.0`. Tag khác, như `v0.2.0-beta`, được bỏ qua, nên có thể dùng để đánh dấu bản nháp.
- Đừng dời tag cũ sang mã mới: iPhone đã có số đó sẽ không tải lại. Hãy tạo số mới.
- Giữ nguyên dòng cuối `// end of main.js` trong `main.js`. File kết nối dựa vào dòng này để biết đã tải đủ.

## Cơ chế cập nhật

- Mỗi lần mở trang, bản đã lưu trong máy chạy ngay, không phải chờ mạng.
- Tối đa 15 phút một lần, script đọc danh sách tag của repo. Có tag cao hơn thì tải `main.js` tại đúng tag đó và dùng từ lần mở trang sau.
- Muốn cập nhật ngay: chạm nút **Dịch** → bánh răng → **Chung** → **Kiểm tra**.
- Bản mới sai cú pháp hoặc tải thiếu sẽ không được dùng. Bản lỗi ngay khi khởi động sẽ tự quay về bản trước.
- Riêng file kết nối `translate-iphone.user.js` cập nhật qua mục cập nhật có sẵn của Userscripts, không theo tag.

## Bảo mật

Mã trong `main.js` chạy trên mọi trang bạn mở trong Safari. Ai sửa được repo này cũng chạy được mã trên iPhone của bạn,
nên hãy bật xác thực hai lớp cho GitHub và xem kỹ trước khi nhận thay đổi từ người khác.

## Dữ liệu

- Âm thanh được xử lý trên máy, không gửi đi.
- Lời thoại dạng chữ được gửi tới Google Dịch qua một cổng không chính thức, có thể bị giới hạn hoặc ngừng hoạt động. Chọn **Trên máy** thì không gửi gì.
- Dịch trên máy dùng [Bergamot](https://github.com/browsermt/bergamot-translator) và mô hình của Firefox Translations (MPL-2.0), xem `offline/README.md`.
- Icon nét trong giao diện: [Lucide](https://lucide.dev) (ISC License).
- Nhận dạng giọng nói dùng [tinyasr](https://github.com/dkaraush/tinyasr) (Apache-2.0), tải khoảng 30–40 MB lần đầu trên mỗi trang web.

## Giới hạn

Không dịch được video có khoá bản quyền (như Netflix), luồng HLS phát trực tiếp và trang chỉ có âm thanh Opus.
