# Sỉ Thời Trang 6.0 — Phần Mềm Máy Tính Quản Lý Bán Sỉ Quần Áo (Chuẩn Vận Hành Theo RI)

Phần mềm máy tính thiết kế chuyên sâu theo đúng quy trình vận hành thực tế của kho sỉ quần áo (**WINBOKIDS / SUMIKIDS / YORIKIDS**): bán sỉ theo **Số ri × Cái/ri × Đơn giá**, **không cần nhập kho rườm rà**, hỗ trợ đọc trực tiếp file Excel `.xlsm` / `.xlsx` cũ (`hoadon24.xlsm`, `YORI24.xlsm`, `luudo.xlsm`, `YORI23.xlsm`), giao diện **Haute Fashion-Tech 6.0** hiện đại (Tối Obsidian 6.0 / Sáng Studio 6.0), hoạt động 100% offline trên Windows và có bộ cài đặt đóng gói `.EXE`.

---

## 1. Cài đặt & Đóng gói về máy tính Windows

### Cách 1: Cài bằng file `.EXE` giao diện Windows chuẩn (đã đóng gói sẵn — Offline 100%)
- Mở thư mục **`dist\`**:
  - **`dist\SiThoiTrang60_Setup.exe`** *(trình cài đặt giao diện Windows 6.0: chọn thư mục cài, giữ nguyên dữ liệu `data\` khi nâng cấp, tạo biểu tượng ngoài Desktop & Start Menu, đăng ký trong Windows Installed Apps, tự mở app sau khi cài)*.
  - **`dist\SiThoiTrang60_Portable.zip`** *(bản nén chạy ngay không cần cài đặt — giải nén ra bất kỳ ổ nào và mở `MoPhanMemBanSi.bat`)*.
- Khi muốn tự đóng gói lại sau khi chỉnh sửa, chỉ cần nhấp đúp **`DongGoiFileCaiDat_EXE.bat`**.

### Cách 2: Cài đặt 1-click từ thư mục mã nguồn
- Nhấp đúp **`CaiDatPhanMem.bat`** để cài vào `%LocalAppData%\SiThoiTrang60` và tạo shortcut Desktop / Start Menu (gỡ cài đặt bằng **`GoCaiDatPhanMem.bat`**).
- Hoặc mở chạy trực tiếp tại chỗ bằng **`MoPhanMemBanSi.bat`** (hoặc **`MoPhanMemBanSi_AnCuaSo.vbs`** để mở không hiện cửa sổ đen).

### Cách 3: Đóng gói Electron Desktop NSIS `.EXE` độc lập hoàn toàn
- Nhấp đúp **`DongGoiElectron_EXE.bat`** (cần Node.js trên máy build) để xuất bộ cài tại `dist-electron\SiThoiTrang60_Electron_Setup_6.0.0.exe`.

---

## 2. Chuyển toàn bộ dữ liệu từ file Excel cũ (`.xlsm` / `.xlsx`) chỉ trong 1 bấm

Không cần xuất CSV trung gian! Mở phần mềm → bấm nút **`📥 Nhập Excel (.xlsm)`** (trên Trang chủ, List Hàng, Khách hàng, Hóa đơn hoặc Cài đặt):
1. Chọn file **`hoadon24.xlsm`** (hoặc **`YORI24.xlsm`**, **`luudo.xlsm`**, **`YORI23.xlsm`**).
2. Phần mềm tự động phân tích và hiển thị số lượng **Mẫu quần áo (List Hàng)**, **Khách hàng**, **Công nợ** và **Hóa đơn cũ (TONGHOADON)**.
3. Chọn chế độ:
   - **Thay thế dữ liệu mẫu/cũ** (dùng cho file đầu tiên).
   - **Gộp thêm vào dữ liệu hiện có** (dùng khi nhập nối tiếp file thứ 2 — ví dụ gộp cả `hoadon24.xlsm` và `YORI24.xlsm` vào cùng 1 phần mềm!).
4. Bấm **Tiến hành nhập dữ liệu** — phần mềm tự nhận đúng **Cái/ri**, **Hãng**, **Giá Chuẩn / Giá Shop**, quy tắc cộng/trừ theo Hãng, mức giảm VNĐ/cái và chốt đúng số dư công nợ theo cột **Tiền nợ**.

---

## 3. Tính năng chuẩn hóa theo vận hành kho sỉ quần áo thực tế

- **Tự suy `Cái/ri` từ chữ số đầu của Mã hàng (tùy chỉnh được trong Cài đặt)**:
  - `1 → 8 cái/ri` • `2 → 6 cái/ri` • `3 → 5 cái/ri` • `4 → 4 cái/ri` • `5 → 7 cái/ri` • `6 → 10 cái/ri` • `7 → 3 cái/ri`.
- **Quản lý List Hàng tốc độ cao (chịu tải mượt hàng nghìn mã hàng)**:
  - Tự nhận **Hãng** (`SUMI`, `WINBO`, `RONI`, `SURI`, `YORI`, `WINME`, `LSM`, `WK`, `HERO`, `ATO`), tự điền 2 chiều **Giá Chuẩn ↔ Giá Shop**, sửa trực tiếp Giá / Cái/ri ngay trên bảng, chuyển đổi nhanh giữa **Bảng sửa giá nhanh** và **Lookbook ảnh**.
  - **⚡ Tạo nhanh bộ Size (Đầu 1 / 2 / 3 / 5 / 6 / 7)**: nhập 1 mã gốc → tạo cùng lúc nhiều mã size nhí / đại / mẹ kèm chênh lệch giá (+10k, +20k...).
- **Động cơ tính giá kép & nhiều mức chiết khấu cho từng khách hàng**:
  - **Chế độ Giá Shop trừ VNĐ/cái hoặc % (kiểu YORI)**: trừ tự động `-15.000đ`, `-12.000đ`, `-10.000đ`, `-7.000đ`, `-6.000đ`/cái... + hỗ trợ ô **CK thêm / cái (đ)** trên hóa đơn (như ô `K12` trong YORI24).
  - **Chế độ Giá Chuẩn +/− theo Hãng (kiểu WINBOKIDS / SUMIKIDS)**: cài đặt sẵn các nhóm quy tắc (`Chuẩn +0`, `TA/CH/LH`, `HN/TT`, `TL`, `CN`, `SS`) hoặc tùy chỉnh riêng cho từng Hãng (`SUMI`, `RONI`, `SURI`, `LSM`, `WINBO`, `KHÁC`...).
  - Hỗ trợ **nhiều mức chiết khấu đặt tên riêng** cho từng khách + **bậc số lượng theo số ri** + **đặt giá riêng từng mẫu** + in **Bảng báo giá riêng (A4)**.
- **Lập Hóa Đơn Sỉ & In chuẩn khổ A5 Ngang (Mẫu YORI KIDS)**:
  - Công thức chuẩn: `Thành tiền = Số ri × Cái/ri × Đơn giá`, hiển thị **Tổng ri / Tổng cái**, **Giá shop**, **Nợ cũ + Tổng tiền − Thanh toán = Nợ còn**, tự đọc **Bằng chữ** tiếng Việt, nút **Xóa trắng đơn** (có hộp thoại xác nhận).
  - Mẫu in **A5 Ngang (Chuẩn kho)** (và tùy chọn **A4**, **A5 Dọc**, **Bill nhiệt K80**) nền giấy trắng chữ đen sắc nét với đúng 9 cột: `STT | Mã hàng | Tên quần áo | Số ri | Cái/ri | Đơn giá | Thành tiền | Giá shop | Ghi chú` (tối thiểu 10 dòng có số thứ tự), chữ ký **Bên nhận hàng | Bên giao hàng (Hoa)** — **không chèn mã QR chuyển khoản & để trống nội dung chuyển khoản**.
- **Hướng dẫn sử dụng tích hợp sẵn cho người mới**:
  - Lộ trình 4 bước tự kiểm tra tiến độ cài đặt, hướng dẫn 6 nghiệp vụ bán sỉ hằng ngày, bảng phím tắt và mục hỏi đáp xử lý nhanh ngay trong menu **Hướng dẫn sử dụng** (và nút **? Hướng dẫn** ở thanh trên cùng).
- **Xem lại Hóa đơn đã lưu - đã in, Xuất `TONGHOADON`, Đổi trả & Công nợ**:
  - Phân trang mượt cho hàng nghìn hóa đơn lịch sử, lặp lại đơn cũ 1-click, nhận trả hàng theo **Số ri** (tự trừ công nợ), xuất file **`TONGHOADON.csv`** đúng 13 cột mở trực tiếp bằng Excel.
  - Sổ công nợ từng khách hàng: **+ Thêm cộng nợ**, **+ Khách thanh toán (Thu nợ)**, in phiếu thu A5 & bảng đối chiếu công nợ A4.
  - Báo cáo doanh thu, tổng số ri, giá chuẩn/vốn và lợi nhuận gộp theo mẫu, khách hàng, ngày.
- **Bảng Phân Tích Tổng Hợp Đa Chiều 6.0**:
  - 6 KPI điều hành: Doanh thu thuần & giá trị TB/đơn, Tổng sản lượng Ri/Cái, Lợi nhuận gộp & tỷ suất %, Công nợ phải thu, Tỷ lệ trả hàng, Độ phủ khách & mã hàng.
  - Biểu đồ xu hướng doanh thu & số ri tự động gom theo **Tháng** hoặc **Ngày**.
  - **Phân tích tổng hợp theo Hãng** (`WINBO`, `SUMI`, `YORI`, `RONI`, `WINME`, `LSM`...) kèm tỷ trọng doanh thu và lãi gộp.
  - **Cơ cấu theo Đầu mã Size Ri (`1..7`)** so sánh sức bán Size Nhí / Đại / Size lớn / Ri 7 / Sơ sinh.
  - **Phân hạng Khách hàng VIP (ABC)** & **Ma trận Tổng hợp Khách Hàng × Top Hãng** (xem từng khách lấy bao nhiêu ri từng hãng).
  - Top 10 mẫu bán chạy nhất, phân tích rủi ro công nợ, hỗ trợ lọc theo thời gian + Hãng + Khách hàng, in A4 và xuất Excel (CSV).
- **Phím tắt 6.0**: `Ctrl + K` (tìm nhanh mọi thứ & mở lệnh nhanh), `F2` (lập hóa đơn ngay).

---

## 4. Nâng cấp & Cập nhật phần mềm từ xa cho khách hàng (OTA)

Phần mềm đã tích hợp sẵn bộ **Cập nhật từ xa an toàn (`Cài đặt → Cập nhật & Nâng cấp phần mềm từ xa`)** — luôn tự động sao lưu `data\db.json` trước khi cập nhật và **tuyệt đối không đụng vào thư mục `data\`** của khách hàng.

### Cách 1: Tự động cập nhật 1-click qua Internet (GitHub Releases — Miễn phí 100%)
1. Tạo 1 repository trên GitHub (hoặc dùng Cloudflare Pages / Web Hosting HTTPS bất kỳ).
2. Điền đường dẫn cố định vào file **`release-config.json`** (ví dụ: `"releaseBaseUrl": "https://github.com/TEN-BAN/sithoitrang60/releases/latest/download"`).
3. Mỗi khi có tính năng mới: tăng số `"version"` trong `release-config.json` (VD: `6.1.0` → `6.2.0`), ghi chú thay đổi vào `version.json`, rồi nhấp đúp **`DongGoiFileCaiDat_EXE.bat`**.
4. Script tự sinh ra 3 file trong `dist\`: **`latest.json`** (kèm mã kiểm tra SHA-256), **`SiThoiTrang60_Portable.zip`** và **`SiThoiTrang60_Setup.exe`**. Tải 3 file này lên GitHub Release mới nhất.
5. Khi khách mở phần mềm, góc trên tự hiện thông báo **`⬆ Bản mới v6.2.0`** → khách bấm **1 nút "Tải & Cập nhật tự động ngay"** là xong!

### Cách 2: Gửi file nâng cấp trực tiếp qua Zalo (không cần thuê server/hosting)
- Gửi file **`dist\SiThoiTrang60_Portable.zip`** qua Zalo → khách vào **Cài đặt → Cập nhật từ xa → Chọn file `.zip`** là tự nâng cấp trong 2 giây.
- Hoặc gửi file **`dist\SiThoiTrang60_Setup.exe`** qua Zalo → khách chạy cài đè (bộ cài tự động giữ nguyên 100% thư mục `data\`).

---

## 5. Sao lưu & An toàn dữ liệu

- Dữ liệu được lưu trực tiếp trên ổ cứng tại thư mục `data\db.json` (và ảnh trong `data\images\`), tự động xoay vòng tối đa **30 bản sao lưu** trong `data\backups\`.
- Có thể tải bản sao lưu thủ công bất kỳ lúc nào tại **Cài đặt → Tải file sao lưu (.json)**.
