# Quy tắc Triển khai Code - VideoResize Chrome Extension

## 1. Nguyên tắc Cốt lõi & Tương thích
- **Bảo tồn YouTube 100%**: Mọi thay đổi hỗ trợ các web khác (Video.js, Plyr, HLS, iframe...) tuyệt đối không được phá vỡ hoặc làm giật lag player YouTube (`#movie_player`, `#cinematics`, layout sizing).
- **Tránh vòng lặp phân tích**: Đọc mã nguồn có trọng tâm 1 lần, tìm đúng nguyên nhân và triển khai dứt điểm, không gọi lặp tool đọc code.
- **Tương thích mọi player HTML5**:
  - Không giả định class/id của player luôn cố định.
  - Phải luôn có fallback an toàn về `video.parentElement` hoặc chính `video` nếu selector đặc thù không khớp hoặc bị ẩn.
  - Các element UI của extension (`.vr-handle`, `.vr-drag-zone`, `.vr-resize-zone`) luôn phải có `z-index: 2147483647 !important` và `pointer-events: auto` khi hover để không bị các lớp overlay của player khác che khuất.

## 2. Quy trình Thực thi
1. Sửa code trong `src/content.js` / `src/content.css`.
2. Kiểm tra cú pháp bằng lệnh `node -c src/content.js`.
3. Tăng patch version trong `manifest.json`.
4. Báo cáo ngắn gọn, rõ ràng kết quả cho người dùng.

