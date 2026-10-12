# VideoResize - Chrome Extension

Tiện ích mở rộng Chrome hỗ trợ thay đổi kích thước và làm nổi (Float / PiP) bất kỳ video nào trên mọi website bằng thao tác kéo chuột.

## 🌟 Tính năng chính

1. **Tay nắm góc & Viền phát sáng thông minh:**
   - Khi hover vào video hoặc mép ngoài, 4 cạnh video tự động sáng nhẹ (Cyan glow).
   - Tay nắm góc dưới bên phải hiện hình mũi tên chéo kép tinh tế, tự ẩn sau 2.5s khi chuột dừng.
2. **Kéo đa chiều (Góc & 4 cạnh biên):**
   - Hỗ trợ kéo góc dưới hoặc kéo trực tiếp 4 cạnh biên để thay đổi kích cỡ theo ý muốn.
3. **Kéo để làm nổi (Drag to Float & Resize):**
   - Khi kéo, video lập tức chuyển thành cửa sổ nổi mượt mà, ép co giãn khít 100% kích thước bên trong, triệt tiêu viền đen letterbox.
4. **Mặc định bám trang (Scrollable Floating):**
   - Video cuộn trôi theo trang web tự nhiên khi chưa bấm ghim, không làm che khuất nội dung bình luận bên dưới.
5. **Nút Ghim linh hoạt (Pin / Unpin 📌):**
   - Bấm nút **Ghim** ở góc trên: Video cố định trên màn hình (PiP), đứng yên khi cuộn trang.
6. **Kéo di chuyển tự do (Drag-to-move):**
   - Rê chuột vào vùng đỉnh video (hiện con trỏ bàn tay mở `grab`) để dời video đến bất kỳ vị trí nào trên màn hình.
7. **Khôi phục thông minh (Smart Restore ↩):**
   - Nút "Trả lại" (↩) tự động ẩn và **chỉ hiện khi thực sự cần thiết**: khi video đang nổi và đã bị thay đổi (đã kéo dời vị trí, đã co giãn kích thước, hoặc đã ghim). Khi video ở nguyên trạng hoặc được đưa về ban đầu, nút sẽ tự động ẩn đi để giao diện luôn tinh gọn tối giản.
8. **Tương thích toàn diện:**
   - Chạy trên mọi frame (`all_frames: true`), hỗ trợ YouTube, Facebook, web xem phim, iframe embed và Shadow DOM.

---

## 🚀 Hướng dẫn cài đặt vào Google Chrome

1. Mở trình duyệt Chrome, truy cập: `chrome://extensions/`
2. Bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm nút **Load unpacked** (Tải tiện ích đã giải nén).
4. Chọn thư mục dự án: `e:\WORKING\Chrome Ext\VideoResize`.
5. Mở file [test.html](file:///e:/WORKING/Chrome%20Ext/VideoResize/test.html) hoặc bất kỳ trang web nào có video (YouTube, Facebook, web xem phim) để trải nghiệm!

