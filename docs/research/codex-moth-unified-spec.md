## 1. Giải phẫu nhận diện từ ảnh

Đây là **bướm đêm nhìn chính diện, đối xứng gần đúng qua trục dọc**, với cánh mở rộng nhưng buông xuống. Khi chuyển sang vector, cần giữ những đặc điểm sau:

- **Đầu:** một vòm bán nguyệt màu sáng, đỉnh tròn, đáy gần ngang; nằm như chiếc mũ trên thân. **Không có mắt hay miệng trên đầu.**
- **Râu:** hai nét tối mọc sát sau đầu, cong ra ngoài qua một đoạn lượn thấp rồi vút lên ở đầu mút. Không phải râu thẳng, râu xoắn ốc hay râu có đầu bi.
- **Hai lá lông vũ ở vai:** hình lá nhọn, có gân giữa và gân chéo, hướng lên ngoài khoảng 35–40°. Đây là hai chi tiết riêng phía sau cánh, không gộp vào râu.
- **Thân:** dài, thuôn nhọn xuống dưới. Phần ngực tối có một đốm oval tím dọc. Phần bụng có **năm vạch sáng võng xuống giữa**, gần hình chữ V bo tròn hoặc chữ U nhọn. Trong hệ tọa độ màn hình, điểm giữa vạch nằm thấp hơn hai đầu.
- **Cánh:** mỗi bên là một khối tam giác rộng, góc bo mềm, kéo từ vai xuống ngoài. Mép dưới uốn thành các thùy tròn; cánh trên và cánh dưới được phân chia bằng họa tiết, không tách thành bốn cánh rời kiểu bướm hoạt hình.
- **Hai đốm mắt mỗi bên:** đốm phía trong, gần thân, cao hơn; đốm phía ngoài thấp hơn. Đây là họa tiết trên cánh, không phải mắt nhân vật.
- **Dải tối:** chạy thành sóng cong qua nửa dưới cánh, có những gân sáng mảnh.
- **Viền ngoài:** mảng tím sáng rộng, rải những chấm hạt sẫm; không phải đường viền chấm đều như nét đứt.
- **Bối cảnh:** trăng khuyết phía trên, phần lõm hướng lên; sao bốn cánh dài và hoa sao tám cánh có tâm tròn. Các yếu tố này là đồ họa phụ trợ, không thuộc cơ thể.

**Giới hạn độ chính xác:** SVG dưới đây là bản dựng hình học theo ảnh để dùng trên web. Nó giữ cấu trúc và các dấu hiệu nhận diện, nhưng không phải bản trace từng điểm ảnh của đường biên gốc.

## 2. Logo và Hero NOCTARA

**Logo chính:** dùng nguyên con bướm, giữ cả hai lá vai, bốn đốm mắt, năm vạch bụng và dải sóng. Đặt trăng phía trên; chữ `NOCTARA` đặt bên phải, chữ hoa, tracking khoảng `0.16em`, màu `#F5F3FF`. Khoảng cách biểu tượng–chữ bằng khoảng một chiều rộng đầu bướm.

| Vai trò | Màu |
|---|---|
| Nền chính | `#0F1020` |
| Thân, râu, dải sóng | `#1B1D33` |
| Cánh, lá vai, trăng | `#B8A1FF` |
| Điểm nhấn trạng thái | `#7FE0D6` |
| Đầu, vạch bụng, viền và đốm mắt | `#F5F3FF` |
| Chấm hạt, chữ phụ | `#A7A9BE` |

**Hero:** phóng lớn đúng biểu tượng này, không vẽ lại một con bướm khác. Dùng nền `#0F1020`, quầng lavender mờ phía sau, trăng và hoa sao tách thành các lớp. Texture risograph chỉ phủ trong vùng màu, opacity khoảng 5–8%; không làm nhòe đường biên hoặc che họa tiết nhận diện.

Logo đầy đủ nên hiển thị từ **80 px**; emoji khuyến nghị **64–128 px**. Ở 24–32 px cần bản tối giản riêng vì bốn đốm mắt và hạt sẽ mất độ rõ.

## 3. Đặc tả SVG chung

- Tất cả symbol dùng **`viewBox="0 0 128 128"`**.
- Trục đối xứng cơ thể: `x=64`.
- Dùng một bộ path gốc; cánh phải phản chiếu cánh trái bằng `translate(128 0) scale(-1 1)`.
- Không đổi số đốm mắt, số lá vai, số râu hoặc số vạch bụng theo trạng thái.
- Biểu cảm truyền qua tư thế tổng thể và đồ họa phụ trợ; không thêm mặt người lên đầu.
- `idle` là hình chuẩn; `logo` bổ sung trăng. Các trạng thái còn lại tham chiếu cùng hình chuẩn.

### SVG sprite dùng trực tiếp

Đặt sprite này một lần trong HTML. Các path, đường gân, họa tiết và phụ kiện đều được định nghĩa đầy đủ; không cần thư viện ngoài.

```svg
<svg xmlns="http://www.w3.org/2000/svg"
     width="0" height="0"
     aria-hidden="true"
     style="position:absolute;overflow:hidden">
  <defs>
    <!-- Các hình trang trí chuẩn -->
    <path id="n-star4"
      d="M0-5 Q1-1 4 0 Q1 1 0 5 Q-1 1-4 0 Q-1-1 0-5Z"/>

    <g id="n-flower8">
      <path fill="#B8A1FF"
        d="M0-8 Q2-5 1-2
           Q5-6 6-6 Q6-3 2-1
           Q6-2 8 0 Q5 2 2 1
           Q6 5 6 6 Q3 6 1 2
           Q2 6 0 8 Q-2 5-1 2
           Q-5 6-6 6 Q-6 3-2 1
           Q-6 2-8 0 Q-5-2-2-1
           Q-6-5-6-6 Q-3-6-1-2
           Q-2-6 0-8Z"/>
      <circle r="2.7" fill="#F5F3FF"/>
      <circle r="1.2" fill="#1B1D33"/>
    </g>

    <!-- Trăng: phần lõm mở về phía trên -->
    <path id="n-moon" fill="#B8A1FF"
      d="M58 4
         C45 6 44 23 54 29
         C61 34 71 31 76 24
         C82 14 75 6 69 4
         C77 12 75 23 66 25
         C54 28 49 13 58 4Z"/>

    <!-- Lá vai trái -->
    <g id="n-feather-left">
      <path fill="#B8A1FF"
        d="M54 53
           C43 52 32 44 29 33
           C41 35 51 43 54 53Z"/>
      <path fill="none" stroke="#1B1D33"
        stroke-width=".8" opacity=".65"
        d="M32 36 L52 51
           M36 39 L35 35
           M40 42 L39 37
           M44 45 L43 40
           M48 48 L47 44
           M37 40 L32 40
           M41 43 L35 44
           M45 46 L40 48"/>
    </g>

    <!-- Cánh trái: silhouette liên tục, mép dưới chia thùy -->
    <path id="n-wing-left-shape"
      d="M61 49
         C44 53 18 66 8 83
         C5 90 14 95 26 97
         C32 98 32 106 42 107
         C53 109 59 98 61 87
         C63 73 62 58 61 49Z"/>

    <clipPath id="n-wing-left-clip">
      <use href="#n-wing-left-shape"/>
    </clipPath>

    <g id="n-wing-left">
      <use href="#n-wing-left-shape" fill="#B8A1FF"/>

      <g clip-path="url(#n-wing-left-clip)">
        <!-- Dải sóng tối -->
        <path fill="#1B1D33"
          d="M18 70
             C18 78 26 82 35 78
             C39 88 48 92 58 74
             L63 83
             C57 103 42 102 36 91
             C27 90 16 88 16 81Z"/>

        <!-- Gân trên dải tối -->
        <path fill="none" stroke="#B8A1FF"
          stroke-width=".65" opacity=".65"
          d="M19 77 L23 72
             M22 83 L28 76
             M27 86 L32 79
             M34 88 L36 81
             M39 94 L42 85
             M44 96 L47 87
             M49 94 L52 84
             M54 90 L57 79"/>

        <!-- Mảng cánh trên, hai thùy bo mềm -->
        <path fill="#B8A1FF" stroke="#F5F3FF"
          stroke-width="1.45" stroke-linejoin="round"
          d="M60 50
             C45 55 30 62 23 69
             C20 77 26 83 34 80
             C37 89 45 91 51 84
             C56 76 59 60 60 50Z"/>

        <!-- Gân cánh trên -->
        <path fill="none" stroke="#F5F3FF"
          stroke-width="1.1" opacity=".8"
          d="M60 50 L43 70 L35 81
             M43 70 Q47 74 52 72
             M43 74 L41 87
             M53 62 L48 86"/>

        <!-- Mắt trong: cao hơn -->
        <circle cx="46" cy="64" r="5.5"
          fill="#F5F3FF"/>
        <circle cx="46" cy="64" r="3.5"
          fill="#B8A1FF"/>
        <circle cx="46" cy="64" r="1.8"
          fill="#1B1D33"/>

        <!-- Mắt ngoài: thấp hơn -->
        <circle cx="32" cy="71" r="4.6"
          fill="#F5F3FF" opacity=".85"/>
        <circle cx="32" cy="71" r="3.2"
          fill="#B8A1FF"/>
        <circle cx="32" cy="71" r="1.6"
          fill="#F5F3FF"/>

        <!-- Hạt trên dải viền ngoài -->
        <g fill="#1B1D33" opacity=".35">
          <circle cx="13" cy="86" r="1.2"/>
          <circle cx="18" cy="90" r="1.1"/>
          <circle cx="25" cy="92" r="1.3"/>
          <circle cx="30" cy="96" r="1.1"/>
          <circle cx="36" cy="101" r="1.25"/>
          <circle cx="43" cy="102" r="1.15"/>
          <circle cx="50" cy="99" r="1.2"/>
          <circle cx="55" cy="94" r="1.1"/>
        </g>
      </g>
    </g>

    <!-- Thân và năm vạch bụng -->
    <g id="n-body">
      <path fill="#1B1D33"
        d="M61 49
           C58 55 58 65 60 72
           C57 88 58 107 64 117
           C70 107 71 88 68 72
           C70 65 70 55 67 49Z"/>

      <ellipse cx="64" cy="58" rx="2.7" ry="4.8"
        fill="#B8A1FF"/>

      <g fill="none" stroke="#F5F3FF"
         stroke-width="2.15" stroke-linecap="round"
         stroke-linejoin="round">
        <path d="M60.5 69 Q64 79 67.5 69"/>
        <path d="M60 79 Q64 87 68 79"/>
        <path d="M59.8 89 Q64 95 68.2 89"/>
        <path d="M60 98 Q64 103 68 98"/>
        <path d="M61 106 Q64 110 67 106"/>
      </g>

      <!-- Đầu bán nguyệt, không thêm mặt -->
      <path fill="#F5F3FF"
        d="M58.5 49
           C59 42 69 42 69.5 49
           Q64 51 58.5 49Z"/>
    </g>

    <g id="n-antennae"
       fill="none" stroke="#1B1D33"
       stroke-width="1.65" stroke-linecap="round">
      <path d="M62.5 44
               C59 38 55 38 51 39
               C45 40 44 33 39 31"/>
      <path d="M65.5 44
               C69 38 73 38 77 39
               C83 40 84 33 89 31"/>
    </g>

    <!-- Master: tất cả trạng thái cùng tham chiếu hình này -->
    <g id="n-moth">
      <use href="#n-feather-left"/>
      <use href="#n-feather-left"
        transform="translate(128 0) scale(-1 1)"/>
      <use href="#n-antennae"/>
      <use href="#n-wing-left"/>
      <use href="#n-wing-left"
        transform="translate(128 0) scale(-1 1)"/>
      <use href="#n-body"/>
    </g>

    <!-- Logo -->
    <symbol id="noctara-logo" viewBox="0 0 128 128">
      <use href="#n-moon"/>
      <use href="#n-moth"/>
    </symbol>

    <!-- 1. IDLE -->
    <symbol id="noctara-idle" viewBox="0 0 128 128">
      <use href="#n-moth"/>
      <use href="#n-star4" fill="#B8A1FF"
        transform="translate(64 20) scale(.65)"/>
    </symbol>

    <!-- 2. CURIOUS: nghiêng toàn bộ, không bóp méo cơ thể -->
    <symbol id="noctara-curious" viewBox="0 0 128 128">
      <use href="#n-moth" transform="rotate(-5 64 76)"/>
      <path fill="none" stroke="#7FE0D6"
        stroke-width="2" stroke-linecap="round"
        d="M91 17
           C91 10 101 10 101 17
           C101 21 96 21 96 25"/>
      <circle cx="96" cy="29" r="1.2" fill="#7FE0D6"/>
    </symbol>

    <!-- 3. SPARKLE -->
    <symbol id="noctara-sparkle" viewBox="0 0 128 128">
      <use href="#n-moth"/>
      <g fill="#7FE0D6">
        <use href="#n-star4" transform="translate(22 22)"/>
        <use href="#n-star4"
          transform="translate(105 29) scale(.8)"/>
        <use href="#n-star4"
          transform="translate(94 111) scale(.65)"/>
      </g>
      <use href="#n-flower8"
        transform="translate(64 17) scale(.8)"/>
    </symbol>

    <!-- 4. SLEEPY: trăng và nhịp nghỉ, giữ nguyên cánh -->
    <symbol id="noctara-sleepy" viewBox="0 0 128 128">
      <use href="#n-moon"/>
      <use href="#n-moth"/>
      <path fill="none" stroke="#A7A9BE"
        stroke-width="1.4" stroke-linecap="round"
        stroke-linejoin="round"
        d="M94 16 H102 L94 24 H102
           M106 8 H112 L106 14 H112"/>
    </symbol>

    <!-- 5. ORGANIZING: ba thẻ được xếp gọn phía trên -->
    <symbol id="noctara-organizing" viewBox="0 0 128 128">
      <use href="#n-moth"/>
      <path fill="#1B1D33" stroke="#B8A1FF"
        stroke-width="1.4" stroke-linejoin="round"
        d="M48 11 H73 V24 H48Z
           M52 8 H77 V21 H52Z
           M56 5 H81 V18 H56Z"/>
      <path fill="none" stroke="#7FE0D6"
        stroke-width="1.6" stroke-linecap="round"
        stroke-linejoin="round"
        d="M61 11 L64 14 L70 8"/>
    </symbol>

    <!-- 6. DIARY: sách mở, không tạo thêm tay chân -->
    <symbol id="noctara-diary" viewBox="0 0 128 128">
      <use href="#n-moth"/>
      <path fill="#1B1D33" stroke="#B8A1FF"
        stroke-width="1.4" stroke-linejoin="round"
        d="M49 9 Q57 6 64 10
           Q71 6 79 9 V25
           Q71 22 64 26
           Q57 22 49 25Z"/>
      <path fill="none" stroke="#F5F3FF"
        stroke-width="1" opacity=".8"
        d="M64 10 V26
           M53 13 Q57 12 60 14
           M53 17 Q57 16 60 18
           M68 14 Q72 12 75 13
           M68 18 Q72 16 75 17"/>
      <path fill="#7FE0D6" d="M73 8 H76 V17 L74.5 15 L73 17Z"/>
    </symbol>

    <!-- 7. OOPS -->
    <symbol id="noctara-oops" viewBox="0 0 128 128">
      <use href="#n-moth" transform="rotate(4 64 76)"/>
      <path fill="#7FE0D6"
        d="M97 12
           C96 16 92 20 92 23
           A5 5 0 0 0 102 23
           C102 20 98 16 97 12Z"/>
      <path fill="none" stroke="#F5F3FF"
        stroke-width="1.7" stroke-linecap="round"
        d="M27 15 V22"/>
      <circle cx="27" cy="26" r="1" fill="#F5F3FF"/>
    </symbol>

    <!-- 8. CELEBRATE -->
    <symbol id="noctara-celebrate" viewBox="0 0 128 128">
      <use href="#n-moth"/>
      <use href="#n-flower8"
        transform="translate(64 16) scale(.85)"/>
      <g fill="#7FE0D6">
        <use href="#n-star4" transform="translate(20 27)"/>
        <use href="#n-star4" transform="translate(108 23)"/>
      </g>
      <g fill="none" stroke="#B8A1FF"
         stroke-width="1.8" stroke-linecap="round">
        <path d="M35 13 L38 17
                 M88 10 L85 15
                 M13 42 L17 43
                 M112 42 L116 40"/>
      </g>
      <g fill="#F5F3FF">
        <circle cx="27" cy="7" r="1.3"/>
        <circle cx="100" cy="8" r="1.3"/>
        <circle cx="10" cy="30" r="1"/>
        <circle cx="118" cy="31" r="1"/>
      </g>
    </symbol>
  </defs>
</svg>
```

Cách hiển thị một trạng thái:

```html
<svg xmlns="http://www.w3.org/2000/svg"
     viewBox="0 0 128 128"
     width="128" height="128"
     role="img" aria-labelledby="noctara-diary-title">
  <title id="noctara-diary-title">NOCTARA — Nhật ký</title>
  <use href="#noctara-diary"/>
</svg>
```

Đổi `href` sang `#noctara-logo` hoặc một trong tám ID trạng thái tương ứng. Nếu xuất thành file SVG độc lập, cần đưa các định nghĩa mà trạng thái sử dụng vào chính file đó.

### Quy tắc chuyển động và tính đồng nhất

| Trạng thái | Ý nghĩa | Chuyển động tùy chọn |
|---|---|---|
| `idle` | Đang chờ | Trôi dọc ±1 px, chu kỳ 4 giây |
| `curious` | Khám phá, gợi ý | Nghiêng quanh tư thế −5°, biên độ 1° |
| `sparkle` | Có khám phá mới | Sao đổi opacity, chu kỳ 1,8 giây |
| `sleepy` | Nghỉ, chưa có hoạt động | Trôi dọc ±0,5 px, chu kỳ 6 giây |
| `organizing` | Đang sắp xếp | Dấu kiểm xuất hiện một lần |
| `diary` | Nhật ký, ghi chú | Bookmark sáng nhẹ khi mở |
| `oops` | Lỗi hoặc thao tác chưa hợp lệ | Lắc toàn hình ±2°, một lần |
| `celebrate` | Hoàn thành | Sao và confetti hiện trong 600 ms |

Với `prefers-reduced-motion: reduce`, hiển thị bản tĩnh. Không co giãn riêng cánh, đổi đốm mắt thành mắt mặt, thêm tay chân hoặc thay hình đầu: **cùng một con bướm phải được nhận ra ngay cả khi bỏ toàn bộ phụ kiện trạng thái.**