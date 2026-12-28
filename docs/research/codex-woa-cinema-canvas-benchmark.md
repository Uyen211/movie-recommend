**Cần đổi cấu trúc trải nghiệm, không chỉ thêm glow và animation.** Đã đọc các tệp yêu cầu, đặc biệt dòng 46–94; không đọc `.env` hay `.env.md`. Đây là kế hoạch thiết kế, chưa sửa mã.

Hiện tại: sidebar dùng `sticky` trong khi `html/body` có `overflow-x:hidden`; hero và poster đều có nền, viền, khung riêng; Movie Detail Canvas cao **420px**, node trung tâm chỉ chứa chữ, còn nhật ký/link/AI nằm ngoài canvas. Các dây nối hiện chỉ nối phim trung tâm với từng block, chưa thể hiện nguồn và trích dẫn.

**A — Sửa layout triệt để**

- Đổi sidebar desktop sang **`position:fixed`**, cách mép 12px, cao `calc(100dvh - 24px)`. Dùng một biến chiều rộng chung cho sidebar và khoảng chừa nội dung, đồng bộ khi thu gọn 252 → 78px.
- Bỏ `overflow-x:hidden` toàn cục; xử lý tràn tại đúng rail hoặc lớp trang trí. Nó có thể tạo scroll container ngoài ý muốn, khiến sticky không bám theo cuộn trang như dự kiến.
- Tách sidebar khỏi ancestor có `transform/filter`; đặc biệt không đặt nó trong vùng chuyển động của `m.div`. Header, dock, modal có thứ tự lớp rõ ràng.
- Trang thư viện cuộn dọc bình thường. Chế độ canvas chiếm phần viewport còn lại, pan/zoom bên trong; bỏ giới hạn `max-width:1400px`, padding và footer chiếm chỗ trong chế độ này.
- Mobile dùng drawer có backdrop, Escape, quản lý focus; dock chừa safe area.

**Nghiệm thu:** cuộn đến cuối thư viện dài sidebar vẫn giữ nguyên vị trí; thu gọn không đè nội dung; zoom trình duyệt 200% vẫn truy cập đủ điều hướng.

**B — Tạo cảm giác điện ảnh và thoáng**

Các hướng tham khảo đã tra cứu, cùng cách áp dụng đề xuất:

| Tham khảo | Áp dụng cho NOCTARA |
|---|---|
| [Apple TV](https://tv.apple.com/) · [MUBI](https://mubi.com/en/us/showing) | Ảnh phim làm điểm nhấn; hero điện ảnh và nhóm phim có chủ đề, chữ ít nhưng có chủ đích. |
| [Cosmos](https://www.cosmos.so/) · [mymind](https://mymind.com/) | Đặt hình ảnh lên trước, giảm chrome; lưu nhanh rồi hệ thống hỗ trợ tổ chức. |
| [Heptabase](https://heptabase.com/) · [Milanote](https://milanote.com/) · [Obsidian Canvas](https://obsidian.md/canvas) | Thẻ nội dung thật, sắp xếp tự do, kết nối có ý nghĩa, ảnh và ghi chú cùng sống trong một không gian. |

Thiết kế cụ thể:

- **Hero full-bleed trong vùng nội dung**, cao khoảng 55–65dvh: backdrop thật, gradient hòa vào nền, tiêu đề lớn, một câu nhật ký và hai hành động chính. Bỏ viền và khung bo bao quanh.
- **Poster borderless:** bỏ nền `.poster-body` và nút luôn hiện. Tiêu đề ngắn bên dưới; hover/focus mới hé điểm, ghi chú và thao tác trên gradient phủ ảnh. Thiết bị cảm ứng vẫn có nút thao tác rõ ràng.
- **Ambient color bleed theo phim:** màu chủ đạo được chuẩn bị/cache từ ảnh, tỏa nhẹ phía sau poster và backdrop; không phủ tím giống nhau lên mọi phim.
- **Floating glass dock:** gom chuyển chế độ, thêm phim, tìm kiếm và AI theo ngữ cảnh; giảm số nút lặp lại ở banner/header.
- Motion có thứ bậc: hover 160–220ms, chuyển cảnh 300–450ms; poster chuyển thành tâm điểm khi mở canvas. Chỉ animate `transform/opacity`, hạn chế blur diện rộng, hỗ trợ reduced motion cả trong Motion.

**C — Movie Detail Canvas là màn hình chính**

Bỏ form phía trên và ô canvas nhỏ phía dưới. Mở phim sẽ vào **canvas phủ toàn vùng làm việc**, nền backdrop tối mờ, với bố cục dựng sẵn:

| Vị trí khởi tạo | Thẻ |
|---|---|
| Trung tâm | Poster lớn, tên phim, năm/đạo diễn, trạng thái và điểm sửa trực tiếp. |
| Bên trái | Nhật ký chỉnh tại chỗ; giữ bản nháp, báo trạng thái lưu, thêm cảm nhận cho lần xem lại. |
| Dưới trái | Hai thẻ riêng: **Nguồn khiến muốn xem** và **Link mở xem**, có preview và sửa URL. |
| Trên phải | **AI hiểu gì từ nhật ký:** thích, không thích, muốn tránh, tâm trạng; sửa/xóa được và mở lại đoạn nguồn. |
| Bên phải | Poster các phim được liên hệ; dây có nhãn, nguồn và trích dẫn. |
| Phía dưới | Cảnh, ảnh vé, ảnh kỷ niệm, trích dẫn và link phân tích đã lưu. |

Ví dụ *Past Lives → In the Mood for Love*: dây ghi **“Bạn từng liên hệ”**; bấm nhãn mở đúng câu nhật ký, bấm poster mở canvas phim kia. Quay lại giữ nguyên vị trí và mức zoom.

- **Dock nổi ngay trên canvas:** thêm cảnh / ảnh vé / trích dẫn / link / phim; undo/redo, căn lại bố cục, fit view và ô lệnh AI.
- **AI thao tác theo vùng chọn:** “Gom các cảnh này”, “Tìm phim gợi nhớ từ nhật ký”, “Sắp lại nhưng giữ thẻ ghim”. Hiện bản xem trước thay đổi, cho áp dụng hoặc hủy và hoàn tác.
- **Phân biệt ba nguồn dây:** dữ kiện, người dùng liên hệ, AI suy đoán; dùng cả nhãn và kiểu nét. AI phải dẫn về nguồn, không tự bịa ký ức.
- Chưa có dữ liệu vẫn dựng poster và các thẻ chức năng với lời mời nhập ngắn; không để màn hình trắng hoặc tạo nội dung giả.
- Library Canvas giữ đúng dòng 69–76: thư mục thành vùng, một phim có thể thuộc nhiều vùng nhưng dùng chung nhật ký; chỉ mở dây chi tiết khi chọn. Tự sắp xếp phải giữ vị trí ghim, tên đã sửa và liên kết đã ẩn.

**Thứ tự triển khai:** sửa shell trong `theme.css` và `App.tsx` → thay hero/poster → viết lại `MovieDetailCanvas.tsx` bằng custom node React Flow → bổ sung lưu bố cục, ảnh, nguồn trích dẫn và thao tác AI. Canvas cần state node cập nhật khi kéo, lưu viewport theo phim; chỉ tự fit lần đầu hoặc khi người dùng yêu cầu.

Tiêu chí hoàn thành quan trọng nhất: **mở một phim đã có nhật ký/link/liên hệ là thấy ngay toàn bộ trên canvas, sửa được tại chỗ và lần theo được lý do nối sang phim khác.**