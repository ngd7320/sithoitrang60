/**
 * Sỉ Thời Trang 6.0 - Hướng dẫn sử dụng trực quan dành cho người mới bắt đầu
 * Gồm: Lộ trình 4 bước kiểm tra tự động, 6 hướng dẫn thao tác hằng ngày, Phím tắt & Hỏi đáp nhanh
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  function renderGuide(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const st = db.settings || {};

    const validInvoices = (db.invoices || []).filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
    const step1Done = Boolean(String(st.shopName || '').trim()) && Boolean(String(st.delivererName || '').trim());
    const step2Done = (db.products || []).length > 0 && !db.isDemoData;
    const step3Done = (db.customers || []).length > 0 && !db.isDemoData;
    const step4Done = validInvoices.length > 0 && !db.isDemoData;
    const doneCount = [step1Done, step2Done, step3Done, step4Done].filter(Boolean).length;
    const progressPct = Math.round((doneCount / 4) * 100);

    const riRules = (st && st.riPrefixRules) || U.DEFAULT_RI_PREFIX_MAP;

    container.innerHTML = `
      <!-- Lộ trình 4 bước cho người mới -->
      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title">🚀 Bắt đầu nhanh trong 4 bước (Dành cho người mới dùng)</h3>
            <div class="text-muted" style="font-size:12.5px; margin-top:2px;">
              Làm theo đúng 4 bước dưới đây là bạn có thể bán hàng, tính chiết khấu riêng từng khách và in hóa đơn ngay — <strong>không cần nhập kho phức tạp</strong>.
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="badge ${doneCount === 4 ? 'badge-green' : 'badge-teal'}">Hoàn thành ${doneCount}/4 bước (${progressPct}%)</span>
            ${db.isDemoData ? '<button class="btn btn-soft-danger btn-xs" id="guide-btn-clear-demo">Xóa dữ liệu mẫu để dùng thật</button>' : ''}
          </div>
        </div>
        <div class="card-body">
          <div style="height:8px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:999px; overflow:hidden; margin-bottom:16px;">
            <div style="height:100%; width:${Math.max(6, progressPct)}%; background:linear-gradient(90deg, var(--primary), #8b5cf6); border-radius:999px; transition:width 0.3s ease;"></div>
          </div>

          <div class="grid-2" style="gap:12px;">
            <div class="summary-box" style="margin-top:0; border-left:4px solid ${step1Done ? '#10b981' : 'var(--primary)'};">
              <div class="flex items-center justify-between gap-2 mb-1">
                <strong style="font-size:14px;">Bước 1. Cài đặt tên thương hiệu, Logo &amp; Người giao hàng</strong>
                <span class="badge ${step1Done ? 'badge-green' : 'badge-amber'}">${step1Done ? '✓ Đã thiết lập' : 'Chưa làm'}</span>
              </div>
              <div class="text-secondary mb-2" style="font-size:12.5px; line-height:1.5;">
                Nhập tên kho (VD: <strong>${U.escapeHtml(st.shopName || 'YORI KIDS')}</strong>), tải ảnh Logo và tên người giao hàng (VD: <strong>${U.escapeHtml(st.delivererName || 'Hoa')}</strong>) để tự động in đẹp trên mọi tờ hóa đơn.
              </div>
              <button type="button" class="btn btn-outline btn-xs" data-guide-nav="settings">Mở Cài đặt &amp; Logo →</button>
            </div>

            <div class="summary-box" style="margin-top:0; border-left:4px solid ${step2Done ? '#10b981' : 'var(--primary)'};">
              <div class="flex items-center justify-between gap-2 mb-1">
                <strong style="font-size:14px;">Bước 2. Đưa Danh sách quần áo vào phần mềm</strong>
                <span class="badge ${step2Done ? 'badge-green' : 'badge-amber'}">${step2Done ? `✓ ${(db.products || []).length.toLocaleString('vi-VN')} mẫu` : db.isDemoData ? 'Đang dùng mẫu thử' : 'Chưa có hàng'}</span>
              </div>
              <div class="text-secondary mb-2" style="font-size:12.5px; line-height:1.5;">
                Nếu bạn đã có file Excel cũ (<code>hoadon24.xlsm</code>, <code>YORI24.xlsm</code>...), chỉ cần bấm <strong>Nhập Excel</strong> 1 lần là lấy toàn bộ hàng, khách và công nợ. Hoặc tự gõ nhanh từng mẫu mới.
              </div>
              <div class="flex gap-2" style="flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-xs" id="guide-btn-xlsm">📥 Nhập từ file Excel (.xlsm)</button>
                <button type="button" class="btn btn-outline btn-xs" data-guide-nav="products">Mở Danh sách quần áo →</button>
              </div>
            </div>

            <div class="summary-box" style="margin-top:0; border-left:4px solid ${step3Done ? '#10b981' : 'var(--primary)'};">
              <div class="flex items-center justify-between gap-2 mb-1">
                <strong style="font-size:14px;">Bước 3. Tạo Khách hàng &amp; Chiết khấu riêng</strong>
                <span class="badge ${step3Done ? 'badge-green' : 'badge-amber'}">${step3Done ? `✓ ${(db.customers || []).length} khách` : db.isDemoData ? 'Đang dùng mẫu thử' : 'Chưa có khách'}</span>
              </div>
              <div class="text-secondary mb-2" style="font-size:12.5px; line-height:1.5;">
                Mỗi khách có thể có nhiều mức chiết khấu khác nhau (giảm theo VNĐ/cái, theo %, cộng/trừ từ Giá Chuẩn theo từng Hãng, hoặc giá riêng theo từng mẫu quần áo).
              </div>
              <div class="flex gap-2" style="flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-xs" data-guide-nav="customers">Mở Khách hàng →</button>
                <button type="button" class="btn btn-outline btn-xs" data-guide-nav="discounts">Bảng giá &amp; Chiết khấu →</button>
              </div>
            </div>

            <div class="summary-box" style="margin-top:0; border-left:4px solid ${step4Done ? '#10b981' : 'var(--primary)'};">
              <div class="flex items-center justify-between gap-2 mb-1">
                <strong style="font-size:14px;">Bước 4. Lập &amp; In hóa đơn đầu tiên</strong>
                <span class="badge ${step4Done ? 'badge-green' : 'badge-amber'}">${step4Done ? `✓ ${validInvoices.length} hóa đơn` : 'Sẵn sàng'}</span>
              </div>
              <div class="text-secondary mb-2" style="font-size:12.5px; line-height:1.5;">
                Chọn khách → Gõ mã hàng + bấm <strong>Enter</strong> → Nhập <strong>Số ri</strong> → Bấm <strong>Lưu &amp; In hóa đơn</strong>. Tự tính Nợ cũ + Tổng tiền − Thanh toán = Nợ còn.
              </div>
              <button type="button" class="btn btn-primary btn-xs" data-guide-nav="pos">+ Lập hóa đơn ngay (F2)</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 6 Hướng dẫn chi tiết thao tác hằng ngày -->
      <div class="grid-2 mb-4" style="gap:16px;">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">1. Cách thêm mẫu quần áo &amp; Quy ước Cái/ri</h3>
            <button class="btn btn-ghost btn-xs" data-guide-nav="products">Mở mục này →</button>
          </div>
          <div class="card-body" style="font-size:13px; line-height:1.65;">
            <p style="margin-top:0;">Phần mềm được thiết kế riêng cho <strong>bán sỉ lấy hàng sang tay (không cần nhập kho)</strong>:</p>
            <ul style="margin:6px 0 10px 18px; padding:0;">
              <li>Gõ <strong>Mã hàng</strong> bắt đầu bằng số <code>1</code> đến <code>7</code> → phần mềm <strong>tự điền Số cái/ri</strong>:
                <div class="flex gap-1 mt-1 mb-1" style="flex-wrap:wrap;">
                  ${['1', '2', '3', '4', '5', '6', '7']
                    .map((d) => `<span class="badge badge-teal">Đầu ${d} = ${riRules[d] || U.DEFAULT_RI_PREFIX_MAP[d]} cái/ri</span>`)
                    .join('')}
                </div>
              </li>
              <li>Nhập <strong>Giá chuẩn / giá lấy</strong> → phần mềm <strong>tự điền Giá shop</strong> (hoặc ngược lại) theo công thức cài sẵn.</li>
              <li>Có thể bấm <strong>⚡ Tạo nhanh bộ Size</strong> để tạo cùng lúc 3–4 mã (Nhí đầu 1, Đại đầu 2, Mẹ đầu 3...) chỉ trong 1 lần nhập.</li>
              <li>Muốn gắn ảnh quần áo nhanh: <strong>Sao chép ảnh từ Zalo</strong> rồi bấm <strong>Ctrl + V</strong> ngay trong cửa sổ thêm/sửa sản phẩm!</li>
            </ul>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">2. Cách lập hóa đơn &amp; In đúng mẫu chuẩn</h3>
            <button class="btn btn-ghost btn-xs" data-guide-nav="pos">Lập đơn ngay →</button>
          </div>
          <div class="card-body" style="font-size:13px; line-height:1.65;">
            <ol style="margin:0 0 10px 18px; padding:0;">
              <li><strong>Bước 1:</strong> Chọn khách hàng (nếu đông khách, gõ vài chữ vào ô <em>Lọc nhanh mã/tên KH</em> bên trái).</li>
              <li><strong>Bước 2:</strong> Gõ <strong>Mã hàng</strong> hoặc <strong>Tên quần áo</strong> vào ô tìm kiếm → dùng phím mũi tên / bấm <strong>Enter</strong> để đưa vào bảng.</li>
              <li><strong>Bước 3:</strong> Nhập <strong>Số ri</strong> (có thể nhập số lẻ như <code>0.5</code> hoặc <code>1.5</code> ri). Đơn giá tự áp theo khách; bạn vẫn có thể chọn nhanh Mức CK hoặc sửa tay đơn giá ngay trên dòng.</li>
              <li><strong>Bước 4:</strong> Nhập số tiền khách <strong>Thanh toán ngay</strong> (hoặc bấm <em>Ghi nợ 0đ</em> / <em>Trả đủ HĐ</em> / <em>Trả cả nợ cũ</em>) rồi bấm <strong>Lưu &amp; In hóa đơn</strong>.</li>
            </ol>
            <div class="summary-box" style="margin-top:0; padding:8px 10px; font-size:12px;">
              <strong>Mẫu hóa đơn in:</strong> Đúng 9 cột (<code>STT | Mã hàng | Tên quần áo | Số ri | Cái/ri | Đơn giá | Thành tiền | Giá shop | Ghi chú</code>), tối thiểu 10 dòng, có <code>Tổng ri</code>, <code>Tổng tiền / Nợ cũ / Thanh toán / Nợ còn</code>, <code>Bằng chữ</code>, chữ ký <code>Bên nhận hàng / Bên giao hàng</code> — <strong>không chèn mã QR chuyển khoản &amp; để trống nội dung chuyển khoản</strong>.
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">3. Thiết lập nhiều mức chiết khấu riêng cho từng khách</h3>
            <button class="btn btn-ghost btn-xs" data-guide-nav="discounts">Mở bảng giá →</button>
          </div>
          <div class="card-body" style="font-size:13px; line-height:1.65;">
            <p style="margin-top:0;">Vào mục <strong>Bảng giá &amp; Chiết khấu</strong> rồi chọn 1 khách hàng, bạn có 3 công cụ mạnh:</p>
            <ul style="margin:6px 0 0 18px; padding:0;">
              <li><strong>Cách tính nền của khách:</strong> Chọn tính từ <em>Giá Shop trừ tiền/%</em> (VD: giảm 5.000đ/cái) HOẶC tính từ <em>Giá Chuẩn cộng/trừ theo từng Hãng</em> (VD: SUMI +5.000đ, WINBO +3.000đ).</li>
              <li><strong>Nhiều mức chiết khấu chọn nhanh:</strong> Tạo sẵn cho khách nhiều mức (VD: <em>Mức 1 giảm 5k</em>, <em>Mức 2 giảm 8k</em>, <em>Mức VIP 10%</em>) để gắn riêng từng mẫu hoặc bấm chọn 1 chạm khi lập hóa đơn.</li>
              <li><strong>Sao chép bảng chiết khấu:</strong> Khách mới cùng nhóm giá → bấm <em>Sao chép từ khách khác</em> chỉ mất 2 giây!</li>
            </ul>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">4. Quản lý Công nợ, Thu tiền &amp; Nhận trả hàng</h3>
            <button class="btn btn-ghost btn-xs" data-guide-nav="debt">Mở công nợ →</button>
          </div>
          <div class="card-body" style="font-size:13px; line-height:1.65;">
            <ul style="margin:0 0 0 18px; padding:0;">
              <li><strong>Khách trả tiền sau (không mua đơn mới):</strong> Bấm nút <strong>Thu / Cộng nợ</strong> ở góc trên cùng (hoặc nút <strong>Thu tiền</strong> cạnh khách/hóa đơn) → chọn khách → nhập số tiền trả → tự trừ công nợ &amp; in được Phiếu thu.</li>
              <li><strong>Thêm cộng nợ ngoài hóa đơn:</strong> Chuyển sang tab <em>+ Thêm cộng nợ</em> để cộng nợ cũ đầu kỳ, tiền cước xe ứng hộ...</li>
              <li><strong>Xem sổ nợ &amp; In đối chiếu:</strong> Bấm <strong>Sổ nợ</strong> của khách để xem rõ từng ngày tăng/giảm nợ, copy tin nhắn báo nợ gửi Zalo hoặc in <strong>Bảng đối chiếu công nợ A4</strong>.</li>
              <li><strong>Khách trả lại hàng lỗi/đổi size:</strong> Vào mục <strong>Hóa đơn đã lưu</strong> → bấm <strong>Trả hàng</strong> trên đúng hóa đơn đó → nhập số ri trả → tự trừ nợ hoặc hoàn tiền.</li>
            </ul>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">5. Xem lại Hóa đơn cũ &amp; Bảng Phân tích tổng hợp</h3>
            <button class="btn btn-ghost btn-xs" data-guide-nav="reports">Xem phân tích →</button>
          </div>
          <div class="card-body" style="font-size:13px; line-height:1.65;">
            <ul style="margin:0 0 0 18px; padding:0;">
              <li><strong>Hóa đơn đã lưu:</strong> Tìm nhanh theo tên khách, mã phiếu, mã quần áo hoặc khoảng ngày. Có thể bấm <strong>In lại</strong>, <strong>Lặp lại</strong> (tạo đơn mới giống hệt đơn cũ), <strong>Thu tiền</strong> hoặc <strong>Xuất TONGHOADON</strong> mở bằng Excel.</li>
              <li><strong>Phân tích tổng hợp:</strong> Tự động thống kê Doanh thu, Số ri bán ra, Tỷ trọng từng Hãng, Cơ cấu đầu mã Size <code>1..7</code>, Xếp hạng khách VIP (A/B/C), Ma trận Khách × Hãng và Top mẫu bán chạy nhất. Hỗ trợ in báo cáo tổng hợp A4.</li>
            </ul>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">6. An toàn dữ liệu &amp; Cập nhật phần mềm từ xa</h3>
            <button class="btn btn-ghost btn-xs" data-guide-nav="settings">Mở cài đặt →</button>
          </div>
          <div class="card-body" style="font-size:13px; line-height:1.65;">
            <ul style="margin:0 0 0 18px; padding:0;">
              <li><strong>Tự động lưu trên máy tính:</strong> Mọi thao tác lưu trực tiếp vào thư mục <code>data\\</code> trên ổ cứng (tự động giữ 30 bản sao lưu gần nhất trong <code>data\\backups\\</code>), hoạt động <strong>100% không cần mạng Internet</strong>.</li>
              <li><strong>Sao lưu dự phòng:</strong> Định kỳ mỗi tuần nên vào <strong>Cài đặt &amp; Sao lưu</strong> → bấm <strong>Tải file sao lưu (.json)</strong> gửi lên Zalo Cloud / Google Drive để phòng hỏng ổ cứng máy tính.</li>
              <li><strong>Cập nhật phiên bản mới:</strong> Khi có bản nâng cấp mới, phần mềm hiện nút <strong>⬆ Bản mới</strong> trên góc phải — chỉ cần bấm cập nhật là tự nâng cấp và <strong>giữ nguyên 100% dữ liệu bán hàng</strong>.</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Phím tắt & Câu hỏi thường gặp -->
      <div class="grid-2" style="gap:16px;">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">⌨ Phím tắt giúp bán hàng siêu nhanh</h3>
          </div>
          <div class="table-wrap">
            <table class="table table-compact">
              <thead>
                <tr>
                  <th style="width:130px;">Phím tắt</th>
                  <th>Chức năng</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><span class="cmd-kbd">F2</span></td>
                  <td>Mở nhanh màn hình <strong>Lập hóa đơn</strong> từ bất kỳ đâu</td>
                </tr>
                <tr>
                  <td><span class="cmd-kbd">Ctrl</span> + <span class="cmd-kbd">K</span></td>
                  <td>Mở ô <strong>Tìm nhanh toàn phần mềm</strong> (tìm mẫu quần áo, khách hàng, hóa đơn)</td>
                </tr>
                <tr>
                  <td><span class="cmd-kbd">↑</span> / <span class="cmd-kbd">↓</span> + <span class="cmd-kbd">Enter</span></td>
                  <td>Chọn nhanh mã quần áo trong danh sách gợi ý khi lập hóa đơn</td>
                </tr>
                <tr>
                  <td><span class="cmd-kbd">Ctrl</span> + <span class="cmd-kbd">V</span></td>
                  <td>Dán trực tiếp hình ảnh quần áo vừa copy từ Zalo/Facebook vào form sản phẩm</td>
                </tr>
                <tr>
                  <td><span class="cmd-kbd">Esc</span></td>
                  <td>Đóng nhanh cửa sổ đang mở hoặc tắt danh sách gợi ý tìm kiếm</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">❓ Hỏi đáp &amp; Xử lý sự cố nhanh</h3>
          </div>
          <div class="card-body" style="display:flex; flex-direction:column; gap:10px; font-size:13px;">
            <details open style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:8px; padding:10px 12px;">
              <summary style="cursor:pointer; font-weight:700;">1. Làm sao in hóa đơn đúng khổ A5 Ngang không bị cắt lề?</summary>
              <div class="text-secondary mt-2" style="line-height:1.55;">
                Khi hộp thoại in hiện ra, chọn đúng máy in → Khổ giấy chọn <strong>A5</strong> → Hướng giấy chọn <strong>Ngang (Landscape)</strong> → Lề (Margins) chọn <strong>Mặc định / Tối thiểu</strong> → Tỷ lệ (Scale) để <strong>100%</strong> hoặc <strong>Vừa trang (Fit to page)</strong>. Bỏ tick <em>Đầu trang và chân trang (Headers &amp; footers)</em> để tờ giấy sạch đẹp nhất!
              </div>
            </details>

            <details style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:8px; padding:10px 12px;">
              <summary style="cursor:pointer; font-weight:700;">2. Lỡ lưu sai số lượng hoặc nhầm khách trên hóa đơn đã chốt thì làm sao?</summary>
              <div class="text-secondary mt-2" style="line-height:1.55;">
                Để đảm bảo sổ công nợ không bao giờ sai lệch, hóa đơn đã chốt không sửa trực tiếp. Bạn chỉ cần vào <strong>Hóa đơn đã lưu</strong> → bấm <strong>Lặp lại</strong> (tạo nhanh đơn mới y hệt rồi sửa đúng số lượng) → quay lại bấm <strong>Hủy</strong> ở hóa đơn cũ (phần mềm tự hoàn tác sạch công nợ của đơn cũ!).
              </div>
            </details>

            <details style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:8px; padding:10px 12px;">
              <summary style="cursor:pointer; font-weight:700;">3. Muốn chuyển phần mềm sang máy tính khác mà không mất dữ liệu?</summary>
              <div class="text-secondary mt-2" style="line-height:1.55;">
                Trên máy cũ: vào <strong>Cài đặt &amp; Sao lưu</strong> → bấm <strong>Tải file sao lưu (.json)</strong>. Sang máy mới: cài phần mềm → mở <strong>Cài đặt &amp; Sao lưu</strong> → bấm <strong>Khôi phục từ file sao lưu (.json)</strong> và chọn file đó là toàn bộ hàng hóa, khách sỉ, chiết khấu, hóa đơn &amp; công nợ sang đủ 100%!
              </div>
            </details>

            <details style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:8px; padding:10px 12px;">
              <summary style="cursor:pointer; font-weight:700;">4. Phần mềm dùng cho khách mua số lượng lẻ (0.5 ri hoặc bán cái) được không?</summary>
              <div class="text-secondary mt-2" style="line-height:1.55;">
                Được hoàn toàn! Ô <strong>Số ri</strong> hỗ trợ số thập phân (VD: <code>0.5</code> ri của mẫu 8 cái/ri = 4 cái). Ngoài ra ngay trên dòng hóa đơn, bạn cũng có thể sửa trực tiếp ô <strong>Cái/ri</strong> về <code>1</code> nếu muốn nhập theo số lượng cái lẻ.
              </div>
            </details>
          </div>
        </div>
      </div>
    `;

    // Bind navigation buttons
    container.querySelectorAll('[data-guide-nav]').forEach((btn) => {
      btn.addEventListener('click', () => App.navigate(btn.dataset.guideNav));
    });

    const xlsmBtn = container.querySelector('#guide-btn-xlsm');
    if (xlsmBtn) {
      xlsmBtn.addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
    }

    const clearDemoBtn = container.querySelector('#guide-btn-clear-demo');
    if (clearDemoBtn) {
      clearDemoBtn.addEventListener('click', () => {
        App.confirm(
          'Xóa dữ liệu mẫu để bắt đầu dùng thật?',
          'Toàn bộ mẫu hàng, khách hàng, chiết khấu, hóa đơn và công nợ mẫu sẽ được xóa sạch (giữ lại thông tin kho sỉ).',
          async () => {
            App.db = SiPro.Storage.createEmptyDb(App.db.settings);
            SiPro.Views.resetPosDraft();
            await App.persist(true);
            App.refreshChrome();
            App.toast('Đã làm sạch dữ liệu mẫu! Bạn có thể bắt đầu nhập dữ liệu thật.', 'success');
            renderGuide(container);
          }
        );
      });
    }
  }

  SiPro.Views.renderGuide = renderGuide;
})(window);
