Đã đọc [hoithoai.md](D:/Projects_Code/Web_App_Software/MovieRecommendation/hoithoai.md) và [requirements.md](D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/spec/requirements.md), **không đọc `.env.md`**.

**Hướng phù hợp là lấy khả năng duyệt phim trực quan của Netflix làm lớp ngoài, rồi mở dần vào thư viện và nhật ký cá nhân.** Người dùng chỉ muốn lưu một phim vẫn nhận được giá trị; người muốn hệ thống hóa có thể đi sâu vào canvas. AI tự tạo cấu trúc ban đầu, còn người dùng giữ quyền quyết định và sửa mọi thứ.

Các kích thước, màu và thời gian chuyển động dưới đây là **đề xuất cho MovieRecommendation**, không phải thông số nội bộ Netflix. Giao diện Netflix cũng thay đổi theo thiết bị và thử nghiệm.

**1. Những pattern nên học và cách điều chỉnh**

| Pattern | Tham khảo và ý nghĩa | Áp dụng cho MovieRecommendation |
|---|---|---|
| **Dark cinema palette** | Nền tối giúp artwork trở thành trọng tâm; bố cục Netflix dùng hình ảnh và CTA nổi bật. [Phân tích giao diện](https://www.designmd.supply/guides/netflix.com) | Nền gần đen, panel có phân tầng rõ; đỏ chỉ dành cho hành động chính hoặc trạng thái cần chú ý. Nhật ký vẫn phải dễ đọc lâu. |
| **Typography sans-serif** | Netflix Sans được thiết kế cho nhiều kích thước, có Vietnamese Extension nhưng độc quyền Netflix. [Dalton Maag](https://www.daltonmaag.com/portfolio/custom-fonts/netflix-sans.html) | Dùng **Noto Sans có bộ ký tự tiếng Việt**, body 16px/1.6; tiêu đề rõ, tránh font quá condensed và viết hoa dài. |
| **Hero billboard / spotlight** | Portfolio của nhà thiết kế từng làm Netflix mô tả billboard đầu trang, nội dung và metadata nhằm hỗ trợ chọn phim. [i4design](https://www.i4design.com/work) | Spotlight nhỏ có ích: “Tối nay xem gì?” hoặc một thư mục đáng quay lại. Không chiếm toàn màn hình và không tự đổi khi đang đọc. |
| **Horizontal rails** | Netflix cá nhân hóa cả hàng nội dung lẫn phim trong mỗi hàng. [Netflix TechBlog](https://netflixtechblog.com/artwork-personalization-c589f074ad76) | Mỗi thư mục là một rail có tên, số phim, lý do nhóm và nút “Xem tất cả”. Thứ tự thư mục người dùng ghim không tự đảo. |
| **Hover-expand preview** | Tương tác mở rộng khi hover đã được phân tích với rủi ro làm mất vị trí hoặc che nội dung. [UX Stack Exchange, nguồn lịch sử](https://ux.stackexchange.com/questions/81014/does-the-hover-functionality-on-netflixs-website-break-ui-best-practice) | Preview tĩnh, có trì hoãn ngắn, không đẩy các poster khác. Có nút mở tương đương cho bàn phím và cảm ứng. |
| **Match / reason badges** | Netflix giải thích `% Match` là dự đoán hợp gu cá nhân, không phải điểm cộng đồng. Đây là công bố lịch sử năm 2017. [Netflix](https://about.netflix.com/en/news/goodbye-stars-hello-thumbs) | Tách “Hợp gu”, “Điểm bạn chấm”, “Đã xem”. Ưu tiên lý do có dẫn chứng; không dựng phần trăm chính xác giả khi chưa hiệu chỉnh điểm. |
| **Sticky translucent nav** | Thanh điều hướng gọn và lớp phủ là ngôn ngữ thị giác có thể tham khảo từ các phân tích Netflix. [Tham khảo giao diện](https://www.designmd.supply/guides/netflix.com) | Nav luôn tìm được, nền tối bán trong suốt có nền dự phòng đủ đậm; không phụ thuộc blur để bảo đảm tương phản. |
| **Quick-action modal / drawer** | Phân tích frontend mô tả chi tiết phim mở trên trang duyệt, giữ ngữ cảnh bên dưới. [CompleteFrontend, nguồn thứ cấp](https://completefrontend.com/system-design/problems/netflix) | Drawer để lưu, ghi nhanh, xem lý do; nút riêng mở Movie Detail Canvas đầy đủ. Giữ vị trí cuộn khi đóng. |
| **Micro-interactions** | Netflix dùng preview để hỗ trợ khám phá và cho phép tắt autoplay. [Netflix Help](https://help.netflix.com/en/node/2102) | Phản hồi nhẹ khi lưu, đổi trạng thái, hoàn tác; **không autoplay video hoặc âm thanh**. |

**2. Không gian Thư viện: Netflix Rail ↔ Library Canvas**

Phục vụ trực tiếp **FR-02, FR-03 và FR-05**.

Bố cục ban đầu:

```text
Thư viện     Tối nay xem gì?          Tìm phim…     + Thêm phim
[Hàng phim | Bản đồ]    Bộ lọc…                     Nhờ AI sắp xếp

Spotlight gọn: “Chọn một phim cho tối nay”       [Chọn giúp tôi]

Muốn xem · 24 phim                              Xem tất cả
[Poster] [Poster] [Poster] [Poster] …

Vương Gia Vệ · 5 phim     [Cùng đạo diễn]         Xem trên bản đồ
[Poster] [Poster] [Poster] …

Mưa & Cô đơn · 8 phim     [Nhóm AI đề xuất]       Vì sao nhóm này?
[Poster] [Poster] [Poster] …
```

- **Poster 2:3**, tên phim thật nằm dưới ảnh, không phụ thuộc chữ trên poster. Có năm để phân biệt remake.
- “Đã xem” và “Muốn xem” là thao tác trực tiếp, không bắt mở chi tiết hoặc nhập điểm/ngày xem.
- Rail có nút trước/sau luôn nhận biết được, hỗ trợ vuốt và “Xem tất cả” dạng lưới. Không bắt cuộn ngang vô tận.
- Thư viện trống hiển thị “Dán danh sách phim” và “Nhập CSV”; dòng chưa nhận diện được có poster, năm, đạo diễn để chọn.
- Preview desktop chỉ bổ sung tóm tắt, lý do và hành động; các thao tác chính vẫn truy cập được khi không hover. Đề xuất chờ khoảng 300ms, chuyển động 160–220ms, không mở lúc người dùng đang cuộn.

**Chuyển sang `@xyflow/react` phải giữ ngữ cảnh, không dựng lại một thư viện khác:**

| Khi ở Rail | Khi sang Canvas |
|---|---|
| Đang mở thư mục “Mưa & Cô đơn” | Camera đưa tới vùng tương ứng |
| Đã chọn một phim | Chọn đúng node của phim trong thư mục đó |
| Đang lọc “Muốn xem” | Giữ nguyên bộ lọc |
| Một phim xuất hiện ở nhiều thư mục | Mỗi node có ID riêng, cùng tham chiếu bản ghi phim |
| Quay lại Rail | Khôi phục hàng, vị trí cuộn và focus |

Dùng fade ngắn và di chuyển camera vừa phải; với reduced motion, đổi tức thì. Không cần tạo hiệu ứng hàng trăm poster bay thành node.

Canvas mặc định hiện vùng thư mục và vài poster đại diện. Khi chọn phim mới hiện cạnh liên quan:

- **Dữ kiện:** “Cùng đạo diễn”.
- **Nhật ký của bạn:** “Bạn từng liên hệ hai phim này” → mở câu gốc.
- **AI đề xuất:** “Có thể cùng không khí” → xem lý do hoặc ẩn.

Màu đi kèm nhãn và kiểu nét, không làm phương tiện phân biệt duy nhất. Menu node phải có “Chuyển/thêm vào thư mục”, “Ghim vị trí”, “Ẩn liên kết” để người dùng không phải kéo thả.

Thanh **“Nhờ AI sắp xếp”** mở preview gồm các thay đổi bằng chữ và phần tô sáng trên canvas. Chỉ thực hiện sau nút **Áp dụng**, có **Hủy** và **Hoàn tác**; giữ nguyên `pinned`, tên sửa tay, phim đã loại khỏi nhóm và cạnh đã ẩn.

**3. Không gian Movie Detail Canvas & Nhật ký cảm xúc**

Phục vụ **FR-04 và FR-05**. Học cách Netflix tiết lộ thông tin theo từng lớp, nhưng đặt ký ức cá nhân lên trước nội dung quảng bá.

**Lớp xem nhanh — drawer từ poster:**

- Poster, tên tiếng Việt/tên gốc, năm, thời lượng.
- “Đã xem”, “Muốn xem”, điểm cá nhân tùy chọn.
- Ô **“Bạn nhớ gì về phim này?”** cho một câu cảm nhận.
- Hai mục tách biệt: **“Nguồn khiến bạn muốn xem”** và **“Link xem đã lưu”**.
- Nút **“Mở canvas phim”** rõ ràng.

Drawer không tự tạo nút “Phát”. Mở link ngoài cũng **không tự đánh dấu đã xem**.

**Lớp đầy đủ — trang chi tiết có canvas dựng sẵn:**

```text
Tên phim · năm                 Đã xem / Muốn xem
[Ghi cảm nhận] [Thêm thẻ] [Nhờ AI chỉnh] [Các link đã lưu]

[Thông tin phim] ── [Nhật ký / cảm xúc]
                         │
                  [Phân cảnh đáng nhớ]
                         │
                  [Phim được liên hệ]
```

- Thông tin phim và ô ghi nhanh xuất hiện ngay, không yêu cầu tự thiết kế canvas.
- Nhật ký dài có chế độ đọc/editor bình thường; không ép người dùng đọc văn bản nhỏ qua zoom.
- Thẻ liên kết phim mở được phim bên kia và dẫn về câu gốc; quan hệ đồng bộ lên Library Canvas.
- Tín hiệu AI hiện **sau khi lưu**, dạng “AI hiểu rằng bạn thích… / muốn tránh…”, có sửa/xóa. Không ngắt mạch viết để bắt duyệt từng tag.
- Thẻ suy luận mới được ghi nhãn đề xuất; câu gốc của người dùng luôn giữ nguyên.

Drawer modal cần quản lý focus, hỗ trợ Escape, khóa tương tác nền và trả focus về poster khi đóng theo [WAI-ARIA Dialog Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Nhật ký chưa lưu cần được giữ bản nháp khi đóng.

**4. Không gian “Tối nay xem gì?”**

Phục vụ **FR-06**. Dùng spotlight để giảm số quyết định, giới hạn kết quả đúng **3–6 phim** trong requirements.

**Bước nhập nhu cầu:**

- Phạm vi: **Muốn xem / Từ thư mục / Toàn thư viện / Mô tả tự do**.
- Nếu mở từ một thư mục, chọn sẵn thư mục ấy và ghi rõ tên.
- Bộ lọc nhanh: thời lượng, thể loại, quốc gia, năm/thập niên.
- Ô tiếng Việt: “Tối nay bạn muốn xem gì, hoặc muốn tránh điều gì?”
- Một CTA chính: **“Gợi ý cho tối nay”**.

**Bước kết quả:**

Một spotlight cho lựa chọn đầu, bên dưới là 2–5 lựa chọn thay thế. Mobile hiển thị danh sách dọc để so sánh lý do, không giấu tất cả trong rail.

Mỗi phim gồm:

- Poster, tên, năm, thời lượng.
- Badge “Hợp gu” hoặc “Đáng thử”, với cách tính được giải thích.
- **“Vì sao gợi ý?”** dẫn tới phim/đoạn nhật ký thực sự được dùng.
- **“Lưu Muốn xem”**, “Chi tiết”, “Mở link đã lưu” nếu có.
- Hành động phụ **“Không hợp tối nay”**; không mặc nhiên coi đó là ghét phim lâu dài.

Nếu chưa có lịch sử, nói rõ **“Dựa trên yêu cầu tối nay”**, không giả vờ biết gu. Nếu không có phim thỏa bộ lọc cứng, hiển thị tình trạng đó và để người dùng chọn nới điều kiện; không âm thầm trả kết quả sai. Các nhận định nội dung như “không kết buồn” cần căn cứ đáng tin cậy; thiếu căn cứ phải báo chưa xác minh.

**5. Quy chuẩn thị giác, responsive và accessibility**

Palette đề xuất dưới đây đã được tính tương phản cho **cặp màu đặc**:

| Vai trò | Màu chữ / nền | Tương phản |
|---|---|---:|
| Nội dung chính | `#F5F5F7` / `#0B0B0F` | 18.04:1 |
| Nội dung phụ | `#B8BAC4` / `#17171F` | 9.21:1 |
| CTA chính | `#FFFFFF` / `#B91C32` | 6.41:1 |
| Badge tích cực | `#86EFAC` / `#173225` | 9.84:1 |
| Viền control | `#8B8D98` / `#17171F` | 5.40:1 |

Với hero và nav trong suốt, phải đo lại màu **sau compositing trên ảnh thực tế**. Dùng lớp nền tối đủ đậm sau chữ; không xem gradient là bảo đảm tự động đạt AA.

Các điều kiện bàn giao:

- **Tiếng Việt:** `<html lang="vi">`; font có đủ glyph; line-height co giãn và padding dọc, tránh `height` cố định làm cắt dấu. Kiểm thử chuỗi “Những thước phim khiến tôi day dứt — Nguyễn, Ỹ, Ễ, Ặ”. Tên bị rút gọn phải có cách đọc đầy đủ bằng chạm và bàn phím.
- **IME:** không submit hoặc chạy lọc khi `isComposing`; tìm không dấu nhưng giữ nguyên dấu trong dữ liệu và nhãn.
- **Responsive:** desktop rail khoảng 6–7 poster tùy chiều rộng; tablet 3–4; mobile khoảng 2 poster và một phần thẻ tiếp theo. Có “Xem tất cả” dạng lưới và chế độ danh sách cho canvas.
- **Canvas:** localize hướng dẫn qua `ariaLabelConfig`, giữ keyboard accessibility, nhãn node/cạnh có nghĩa. React Flow có sẵn hỗ trợ bàn phím nhưng custom node vẫn phải được kiểm thử. [React Flow Accessibility](https://reactflow.dev/learn/advanced-use/accessibility)
- **WCAG 2.2 AA:** chữ thường ≥4.5:1, chữ lớn ≥3:1; thành phần UI cần nhận biết ≥3:1; target tối thiểu 24×24px theo điều kiện tiêu chí, đề xuất thiết kế 44×44px. Focus không bị sticky nav che. Kéo thả có phương án click/tap thay thế, ngoài hỗ trợ bàn phím. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- **Hover:** preview có thể đóng, trỏ chuột vào và giữ hiển thị khi đang sử dụng; không chứa thao tác chỉ tồn tại trên hover.
- **Chuyển động:** tôn trọng `prefers-reduced-motion`; lưu thành công hiện phản hồi nhẹ, không nhấp nháy hoặc đổi bố cục.

**6. Những anti-pattern cần loại bỏ ngay trong thiết kế**

| Rủi ro | Quyết định áp dụng |
|---|---|
| Autoplay gây giật mình hoặc tiêu tốn dữ liệu | Artwork tĩnh; chỉ phát khi người dùng chủ động yêu cầu |
| Hero quá lớn, đẩy thư viện xuống sâu | Spotlight gọn; Canvas dùng toolbar gọn |
| Nút thao tác chỉ xuất hiện khi hover | Hành động chính và nút “Chi tiết” luôn truy cập được |
| Preview phóng lớn làm mất vị trí | Overlay không đẩy layout, không mở khi cuộn |
| Rails kéo dài làm tăng phân vân | “Xem tất cả”, tìm kiếm, bộ lọc; kết quả tối nay dừng ở 3–6 |
| AI tự sắp lại làm mất công chỉnh | Preview Diff → Áp dụng → Undo; bảo toàn mọi chỉnh sửa đã xác lập |
| Đồng nhất hợp gu với điểm cá nhân | Tách badge, nhãn và cách giải thích |
| Nhầm app nhật ký thành dịch vụ phát phim | Không có tiến độ xem tự suy đoán; trạng thái xem do người dùng hoặc dữ liệu nhập xác nhận |

Nên kiểm chứng thiết kế bằng ba nhiệm vụ từ chính yêu cầu: **lưu phim trong ≤2 thao tác; đổi Rail ↔ Canvas vẫn tìm được đúng phim; chọn phim tối nay và hiểu được lý do gợi ý**. Chỉ nghiệm thu khi các nhiệm vụ này cũng thực hiện được bằng bàn phím, trên mobile và khi tắt chuyển động.