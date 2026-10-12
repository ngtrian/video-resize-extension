# VideoResize - Chrome Extension

Tiện ích mở rộng Chrome hỗ trợ thay đổi kích thước và làm nổi (Float / PiP) bất kỳ video nào trên mọi website bằng thao tác kéo chuột.

## 🌟 Tính năng chính

1. **Tay nắm tam giác thông minh (Resize Handle):**
   - Tự động xuất hiện ở góc dưới bên phải khi rê chuột vào video hoặc các cạnh biên.
   - Tự động mờ dần và ẩn sau 2.2 giây nếu chuột ngừng di chuyển.
2. **Kéo để làm nổi (Drag to Float & Resize):**
   - Chỉ cần nhấp giữ chuột trái vào tay nắm và kéo: Video lập tức tách lớp thành cửa sổ nổi và thay đổi kích thước mượt mà theo tỉ lệ khung hình.
   - Giữ nguyên bố cục trang web bằng placeholder tự động (không gây giật hay vỡ layout).
3. **Mặc định bám trang (Scrollable Floating):**
   - Sau khi kéo nổi, video vẫn ở tọa độ tương đối của trang web (`position: absolute`).
   - Khi cuộn trang, video vẫn trôi và ẩn đi bình thường để không che khuất nội dung bình luận / bài viết.
4. **Nút Ghim linh hoạt (Pin / Unpin 📌):**
   - Bấm nút **Ghim** trên thanh điều khiển: Video chuyển sang chế độ ghim cố định (`position: fixed` - PiP thực thụ), đứng yên trên màn hình khi cuộn trang.
   - Bấm **Bỏ ghim**: Trả lại chế độ bám trang.
5. **Kéo di chuyển (Drag-to-move):**
   - Giữ thanh tiêu đề ở đỉnh video để di chuyển video đến bất kỳ vị trí nào trên màn hình.
6. **Khôi phục (Restore ↩):**
   - Bấm nút "Trả lại" để đưa video về nguyên trạng ban đầu.
7. **Tương thích toàn diện:**
   - Chạy trên mọi frame (`all_frames: true`), hỗ trợ cả video nhúng `<iframe>`.
   - Hỗ trợ Shadow DOM và video nạp động (MutationObserver).

---

## 🚀 Hướng dẫn cài đặt vào Google Chrome

1. Mở trình duyệt Chrome, truy cập: `chrome://extensions/`
2. Bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm nút **Load unpacked** (Tải tiện ích đã giải nén).
4. Chọn thư mục dự án: `e:\WORKING\Chrome Ext\VideoResize`.
5. Mở file [test.html](file:///e:/WORKING/Chrome%20Ext/VideoResize/test.html) hoặc bất kỳ trang web nào có video (YouTube, Facebook, web xem phim) để trải nghiệm!

