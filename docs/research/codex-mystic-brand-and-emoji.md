Đề xuất hướng **“thiên văn điện ảnh”**: bướm đêm như linh vật dẫn đường qua ký ức phim; cánh mang bản đồ sao, chuyển động chậm và ánh sáng tiết chế. Giữ tinh thần sản phẩm: tự sắp xếp, kết nối và gợi ý; người dùng luôn quyết định.

**1. Năm tên web**

| Tên | Ý tưởng |
|---|---|
| **NOCTARA** | Gợi đêm sâu và một miền ký ức riêng; hợp cả thư viện, nhật ký lẫn khám phá phim. |
| **LUNACINE** | Trăng và điện ảnh; dễ liên tưởng đến những buổi xem phim dưới ánh đêm. |
| **VELORIA** | Gợi màn nhung, những lớp ký ức và vẻ sang trọng mơ màng. |
| **ASTRAVEIL** | “Tấm màn sao”; hợp hình ảnh canvas như một chòm sao phim. |
| **MOTHÉA** | Đưa bướm đêm thành trung tâm nhận diện; mềm, bí ẩn, giàu chất nghệ thuật. |

**Chọn NOCTARA.** Tên có nhịp đọc rõ “Nóc-ta-ra”, đủ huyền bí và có thể bao trùm nhiều tính năng.  
Tagline: **“Mỗi thước phim, một chòm ký ức.”**

*Đây là đề xuất sáng tạo, chưa kiểm tra tên miền và nhãn hiệu.*

**2. Concept logo chính thức — “Cánh đêm giữ ánh phim”**

- **Dáng chính:** bướm đêm đối xứng, cánh trên dài và nhọn nhẹ, cánh dưới thuôn; thân mảnh, râu lông vũ. Đầu nhỏ, không vẽ biểu cảm khuôn mặt.
- **Dấu ấn:** mỗi cánh có một đốm mắt dạng **vòng nhật thực chứa sao bốn cánh**, đối xứng tuyệt đối; đây là hoa văn cánh.
- **Trăng:** trăng khuyết treo giữa hai râu, tạo điểm sáng trên trục thân.
- **Khung phim:** khung ngang tỉ lệ 3:2 phía sau bướm; mỗi cạnh bên có ba ô răng phim. Đầu cánh vượt khung nhẹ, gợi ký ức lan khỏi màn ảnh.
- **Màu:** nền `#0F1020`; cánh `#B8A1FF`; đốm cánh và râu nhấn `#7FE0D6`; trăng `#F5F3FF`. `#1B1D33` dùng cho mảng chìm; `#A7A9BE` cho tagline.
- **Chữ:** `NOCTARA` viết hoa, serif thanh lịch với nét tương phản vừa phải, giãn chữ nhẹ. Khí chất tựa tiêu đề phim nghệ thuật.
- **Biến thể:** bản đầy đủ gồm biểu tượng + tên; bản đơn sắc giữ hình bằng khoảng âm; favicon chỉ giữ dáng bướm và trăng, bỏ răng phim cùng hoa văn nhỏ. Logo gốc dùng mảng phẳng, glow chỉ là hiệu ứng giao diện.

**3. Đặc tả bộ 8 SVG huyền bí**

Dùng chung `viewBox="0 0 128 128"`, lề an toàn 12 đơn vị, nét chính 2 đơn vị. Giữ nguyên dáng bướm, râu lông vũ và hoa văn đối xứng; trạng thái thể hiện qua **độ mở cánh, quỹ đạo và ánh sáng**.

| Trạng thái / ngữ cảnh | Hình SVG đặc trưng | Chuyển động |
|---|---|---|
| **`idle`** — logo/sidebar | Cánh mở vừa; trăng khuyết phía trên; một vòng thiên văn mảnh sau thân. | Cánh khép–mở ±3° trong 6 giây; ánh trăng lên xuống nhẹ. |
| **`curious`** — tìm phim/chờ AI | Cánh nâng; râu phát sáng ngọc; cung quỹ đạo hướng về một sao nhỏ. | Điểm sáng chạy dọc cung trong 2,4 giây. |
| **`sparkle`** — lưu thành công/tìm được phim | Hai hoa văn cánh sáng lên; ba sao bốn cánh và bụi sáng tỏa hẹp. | Một nhịp sáng 900 ms rồi trở về `idle`. |
| **`sleepy`** — thư viện trống/nghỉ | Cánh khép thành hình hạnh nhân dài, nằm trong lòng trăng khuyết; hoa văn chìm nhẹ. | Trôi dọc 2 đơn vị trong 8 giây; không dùng “Zzz”. |
| **`organizing`** — AI gom nhóm | Ba vòng tròn nhỏ như chòm sao dưới cánh; đường hình học nối chúng thành mạng. | Đường nối hiện lần lượt trong 3 giây khi đang xử lý. |
| **`diary`** — canvas phim/ghi chú | Một mảnh khung phim dọc dưới thân, chứa hai nét ghi chép; cung trăng ôm phía sau. | Vệt sáng lướt qua trang một lần khi mở. |
| **`oops`** — lỗi/không có kết quả | Vòng thiên văn đứt một đoạn; sao lệch khỏi quỹ đạo; cánh hơi khép. | Cung sáng ngắt một lần rồi đứng yên; kèm thông báo lỗi rõ ràng. |
| **`celebrate`** — nhập xong/áp dụng thay đổi | Cánh mở rộng; hai vòng quỹ đạo hoàn chỉnh; bốn sao tạo hình kim cương quanh trăng. | Sóng sáng lan một lần trong 1,6 giây rồi về `idle`. |

**Quy tắc triển khai:** tách nhóm SVG `wings`, `antennae`, `moon`, `orbits`, `particles`; chuyển động bằng `transform` và `opacity`. Ở kích thước 24–32 px, bỏ bụi sáng và nét phụ. Hỗ trợ `prefers-reduced-motion`, dùng nhãn chữ cho trạng thái chức năng và `aria-hidden` cho hình trang trí.

Toàn bộ bộ hình tránh má hồng, miệng cười, đầu lớn và động tác nảy tưng. Cảm xúc đến từ **pha trăng, hình học và nhịp sáng**.