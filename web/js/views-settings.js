/**
 * SỉPro - Cài đặt cửa hàng, Logo hóa đơn, Quy ước Cái/ri, Cập nhật từ xa & Sao lưu dữ liệu
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  async function renderSettings(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const st = db.settings;

    const isServer = S.isServerMode();
    const serverInfo = S.getServerInfo();
    const backups = isServer ? await S.listServerBackups() : [];
    const localVer = SiPro.Updater ? await SiPro.Updater.loadLocalVersion() : { version: '6.5.0', buildDate: '' };
    const effectiveManifestUrl = SiPro.Updater ? SiPro.Updater.getEffectiveManifestUrl() : st.updateManifestUrl || '';

    let currentLogoImg = st.shopLogo || '';
    let pendingLogoDataUrl = null;

    container.innerHTML = `
      <div class="grid-2">
        <!-- Cài đặt thông tin cửa hàng, Logo & mẫu hóa đơn in -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Thông tin kho sỉ &amp; Mẫu hóa đơn bán hàng</h3>
          </div>
          <div class="card-body">
            <form id="form-settings" class="form-grid">
              <div class="form-field form-full">
                <label class="form-label">Logo thương hiệu (hiển thị góc trên trái hóa đơn)</label>
                <div class="image-upload-box" id="set-logo-drop" style="padding:10px 12px;">
                  <div class="prod-thumb" id="set-logo-preview" style="width:68px; height:68px; background:#fff; border-radius:10px;">
                    ${currentLogoImg ? `<img src="${U.escapeHtml(currentLogoImg)}" alt="Logo" />` : '<span class="text-muted" style="font-size:10.5px; text-align:center;">Chưa có logo</span>'}
                  </div>
                  <div class="flex-1">
                    <div class="flex gap-2 mb-1" style="flex-wrap:wrap;">
                      <label class="btn btn-outline btn-xs" style="cursor:pointer;">
                        <span>Chọn ảnh Logo</span>
                        <input type="file" id="set-logo-file" accept="image/*" class="hidden" />
                      </label>
                      <button type="button" class="btn btn-soft-danger btn-xs ${currentLogoImg ? '' : 'hidden'}" id="btn-set-logo-clear">Xóa logo</button>
                    </div>
                    <div class="form-hint">Hỗ trợ chọn ảnh từ máy hoặc kéo-thả logo (VD: logo gấu YORI KIDS). Ảnh tự động nén gọn để in sắc nét.</div>
                  </div>
                </div>
              </div>

              <div class="form-field">
                <label class="form-label">Tên thương hiệu / Kho sỉ <span class="req">*</span></label>
                <input type="text" class="input font-bold" name="shopName" required value="${U.escapeHtml(st.shopName || '')}" placeholder="VD: YORI KIDS" />
              </div>

              <div class="form-field">
                <label class="form-label">Khẩu hiệu dưới tên (tùy chọn)</label>
                <input type="text" class="input" name="shopTagline" value="${U.escapeHtml(st.shopTagline || '')}" placeholder="VD: Love and joy" />
              </div>

              <div class="form-field">
                <label class="form-label">Số điện thoại kho sỉ</label>
                <input type="text" class="input" name="shopPhone" value="${U.escapeHtml(st.shopPhone || '')}" placeholder="VD: 0909 123 456" />
              </div>

              <div class="form-field">
                <label class="form-label">Tên người giao hàng (chữ ký cuối HĐ)</label>
                <input type="text" class="input font-bold" name="delivererName" value="${U.escapeHtml(st.delivererName || 'Hoa')}" placeholder="VD: Hoa" />
              </div>

              <div class="form-field form-full">
                <label class="form-label">Địa chỉ kho (tùy chọn)</label>
                <input type="text" class="input" name="shopAddress" value="${U.escapeHtml(st.shopAddress || '')}" placeholder="Để trống nếu muốn đầu hóa đơn gọn tối giản" />
              </div>

              <div class="form-field form-full">
                <label class="form-label">Khổ giấy in hóa đơn mặc định</label>
                <select class="select" name="defaultPrintFormat">
                  <option value="a5_landscape" ${(st.defaultPrintFormat || 'a5_landscape') === 'a5_landscape' ? 'selected' : ''}>Khổ A5 Ngang (Chuẩn mẫu hóa đơn YORI KIDS — khuyên dùng)</option>
                  <option value="a4" ${st.defaultPrintFormat === 'a4' ? 'selected' : ''}>Khổ A4 Dọc (máy in văn phòng)</option>
                  <option value="a5" ${st.defaultPrintFormat === 'a5' ? 'selected' : ''}>Khổ A5 Dọc (nửa trang A4)</option>
                  <option value="k80" ${st.defaultPrintFormat === 'k80' ? 'selected' : ''}>Khổ K80 (máy in bill nhiệt 80mm)</option>
                </select>
              </div>

              <div class="form-field form-full">
                <label class="form-label">Giá gốc mặc định khi nhập sản phẩm &amp; tính +/- cho khách</label>
                <select class="select font-semibold" name="defaultPricingBase">
                  <option value="standard" ${(st.defaultPricingBase || 'standard') === 'standard' ? 'selected' : ''}>Giá Chuẩn làm gốc — Nhập Giá Chuẩn trước, các khách +/- tiền từ Giá Chuẩn (Giá Shop tự tính thêm)</option>
                  <option value="shop" ${st.defaultPricingBase === 'shop' ? 'selected' : ''}>Giá Shop làm gốc — Nhập Giá Shop trước, các khách trừ chiết khấu từ Giá Shop (kiểu YORI)</option>
                </select>
                <span class="form-hint">Bạn cũng có thể đổi trực tiếp ngay trong lúc thêm sản phẩm mới. Khách hàng đã cài riêng chế độ giá vẫn giữ nguyên chế độ riêng.</span>
              </div>

              <!-- Bảng quy ước Đầu mã -> Số Cái/ri -->
              <div class="form-field form-full">
                <label class="form-label">Quy ước tự điền Số Cái / Ri theo chữ số đầu của Mã hàng</label>
                <div class="summary-box" style="margin-top:0; padding:10px; display:grid; grid-template-columns:repeat(auto-fit, minmax(76px, 1fr)); gap:6px;">
                  ${['1', '2', '3', '4', '5', '6', '7']
                    .map((d) => {
                      const val = (st.riPrefixRules && st.riPrefixRules[d]) || U.DEFAULT_RI_PREFIX_MAP[d];
                      return `
                        <div class="text-center" style="min-width:0;">
                          <div style="font-size:11px; color:var(--text-muted); font-weight:700; margin-bottom:3px;">Đầu ${d}</div>
                          <input type="number" min="1" max="100" step="1" class="input input-sm num text-center font-bold" style="width:100%;" name="riRule_${d}" value="${val}" />
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <span class="form-hint">Mặc định đúng chuẩn file Excel kho: 1→8, 2→6, 3→5, 4→4, 5→7, 6→10, 7→3 cái/ri.</span>
              </div>

              <div class="form-field form-full">
                <label class="form-label">Ghi chú cuối hóa đơn (để trống nếu muốn hóa đơn sạch gọn)</label>
                <textarea class="textarea" rows="2" name="invoiceNote" placeholder="VD: Hàng lỗi đổi trả trong vòng 7 ngày...">${U.escapeHtml(st.invoiceNote || '')}</textarea>
              </div>

              <div class="form-field">
                <label class="form-label">Tiền tố mã Hóa đơn / Phiếu trả</label>
                <div class="flex gap-2">
                  <input type="text" class="input font-mono flex-1" name="invoicePrefix" value="${U.escapeHtml(st.invoicePrefix || 'HD')}" title="Tiền tố Hóa đơn" />
                  <input type="text" class="input font-mono flex-1" name="returnPrefix" value="${U.escapeHtml(st.returnPrefix || 'TH')}" title="Tiền tố Phiếu trả hàng" />
                </div>
              </div>
              <div class="form-field">
                <label class="form-label">Tiền tố Phiếu thu công nợ</label>
                <input type="text" class="input font-mono" name="receiptPrefix" value="${U.escapeHtml(st.receiptPrefix || 'PT')}" title="Tiền tố Phiếu thu" />
              </div>

              <div class="form-field form-full">
                <label class="flex items-center gap-2 mb-2" style="cursor:pointer;">
                  <input type="checkbox" name="showShopPriceOnInvoice" ${st.showShopPriceOnInvoice !== false ? 'checked' : ''} />
                  <span>Hiển thị cột <strong>Giá shop</strong> sau cột Thành tiền trên hóa đơn in</span>
                </label>
                <label class="flex items-center gap-2 mb-2" style="cursor:pointer;">
                  <input type="checkbox" name="showDebtOnInvoice" ${st.showDebtOnInvoice !== false ? 'checked' : ''} />
                  <span>Hiển thị <strong>Tổng tiền / Nợ cũ / Thanh toán / Nợ còn</strong> trên hóa đơn in</span>
                </label>
                <div class="summary-box" style="margin-top:6px; padding:9px 11px; font-size:12px;">
                  <strong>Quy chuẩn mẫu in:</strong> Hóa đơn bán hàng được in gọn đúng 9 cột chuẩn (<code>STT | Mã hàng | Tên quần áo | Số ri | Cái/ri | Đơn giá | Thành tiền | Giá shop | Ghi chú</code>), <strong>không chèn mã QR chuyển khoản</strong> và <strong>để trống hoàn toàn nội dung chuyển khoản</strong>.
                </div>
              </div>

              <div class="form-field form-full mt-2">
                <button type="submit" class="btn btn-primary">Lưu cài đặt kho sỉ</button>
              </div>
            </form>
          </div>
        </div>

        <!-- Nhập Excel (.xlsm), Cập nhật phần mềm từ xa, Sao lưu & An toàn dữ liệu -->
        <div style="display:flex; flex-direction:column; gap:16px;">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">🔄 Cập nhật &amp; Nâng cấp phần mềm từ xa (OTA)</h3>
              <span class="badge badge-teal">v${U.escapeHtml(localVer.version)}</span>
            </div>
            <div class="card-body">
              <div class="text-secondary mb-3" style="font-size:12.5px; line-height:1.55;">
                Khách hàng đang dùng phần mềm chỉ cần bấm <strong>"Kiểm tra &amp; Cập nhật"</strong> là tự động tải bản mới nhất về máy (từ GitHub Releases / Web Hosting) hoặc nạp file <code>.zip</code> gửi qua Zalo — <strong>tự động sao lưu trước khi nâng cấp và giữ nguyên 100% dữ liệu <code>data\</code></strong>.
              </div>
              <div class="form-field mb-2">
                <label class="form-label">Link máy chủ cập nhật từ xa (<code>latest.json</code>)</label>
                <input type="url" class="input input-sm font-mono" id="set-update-url" value="${U.escapeHtml(effectiveManifestUrl)}" placeholder="VD: https://github.com/tenban/sithoitrang60/releases/latest/download/latest.json" />
              </div>
              <label class="flex items-center gap-2 mb-3" style="cursor:pointer; font-size:12.5px;">
                <input type="checkbox" id="set-auto-check-upd" ${st.autoCheckUpdates !== false ? 'checked' : ''} />
                <span>Tự động kiểm tra bản cập nhật mới khi mở phần mềm</span>
              </label>
              <div class="flex gap-2" style="flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-set-check-update">🔍 Kiểm tra &amp; Cập nhật ngay</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-set-save-update-cfg">Lưu link cập nhật</button>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">📥 Nhập dữ liệu trực tiếp từ file Excel (.xlsm / .xlsx)</h3>
            </div>
            <div class="card-body">
              <p class="text-secondary" style="margin-top:0; font-size:13px;">
                Hỗ trợ đọc trực tiếp các file kho thực tế như <code>hoadon24.xlsm</code>, <code>YORI24.xlsm</code>, <code>luudo.xlsm</code>, <code>YORI23.xlsm</code>.
                Tự động lấy <strong>List Hàng</strong> (mã, tên, Giá Shop, Giá Chuẩn, Hãng, Cái/ri), <strong>Khách Hàng</strong> (chiết khấu, quy tắc theo Hãng, Tiền nợ) và <strong>TONGHOADON</strong> — có thể gộp nhiều file liên tiếp!
              </p>
              <button type="button" class="btn btn-primary btn-sm" id="btn-set-import-xlsm">📥 Chọn file Excel (.xlsm / .xlsx) để nhập ngay</button>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Lưu trữ &amp; Sao lưu dữ liệu</h3>
            </div>
            <div class="card-body">
              <div class="summary-box mb-3" style="margin-top:0; font-size:13px;">
                <div><strong>Chế độ lưu trữ hiện tại:</strong> ${
                  isServer
                    ? `<span class="badge badge-green">Lưu trực tiếp vào ổ cứng (${U.escapeHtml(S.getMode())})</span>`
                    : `<span class="badge badge-amber">Lưu cục bộ trình duyệt (IndexedDB)</span>`
                }</div>
                ${
                  isServer && serverInfo && serverInfo.dataDir
                    ? `<div class="mt-2 text-secondary">Thư mục dữ liệu: <code class="font-mono" style="word-break:break-all;">${U.escapeHtml(serverInfo.dataDir)}</code></div>`
                    : `<div class="mt-2 text-secondary">Mẹo: Mở phần mềm bằng file <strong>MoPhanMemBanSi.bat</strong> để tự động lưu trực tiếp vào thư mục <code>data/</code> và tạo bản sao lưu định kỳ trên ổ cứng.</div>`
                }
                <div class="mt-2 text-secondary">
                  Thống kê dữ liệu: <strong>${db.products.length}</strong> SP • <strong>${db.customers.length}</strong> KH •
                  <strong>${db.customerDiscounts.length}</strong> mức CK • <strong>${db.invoices.length}</strong> HĐ •
                  <strong>${(db.salesReturns || []).length}</strong> phiếu trả • <strong>${db.debtTransactions.length}</strong> bút toán nợ.
                </div>
              </div>

              <div class="flex gap-2 mb-3" style="flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-set-export-json">Tải file sao lưu (.json)</button>
                <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                  <span>Khôi phục từ file sao lưu (.json)</span>
                  <input type="file" id="inp-set-import-json" accept=".json,application/json" class="hidden" />
                </label>
              </div>

              ${
                isServer && backups.length > 0
                  ? `<div class="mt-3">
                      <div class="form-label mb-2">Bản sao lưu tự động gần đây trên ổ cứng (tối đa 30 bản trong data/backups/):</div>
                      <div style="max-height:150px; overflow-y:auto; border:1px solid var(--border); border-radius:8px; padding:6px 10px; font-size:12px;">
                        ${backups
                          .slice(0, 10)
                          .map((b) => `<div class="flex justify-between" style="padding:3px 0; border-bottom:1px solid var(--border);"><span class="font-mono">${U.escapeHtml(b.name)}</span><span class="text-muted">${Math.round(b.size / 1024)} KB</span></div>`)
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Quản lý dữ liệu mẫu &amp; Khởi tạo lại</h3>
            </div>
            <div class="card-body">
              <p class="text-secondary" style="margin-top:0; font-size:13px;">
                Dùng nút bên dưới nếu bạn muốn nạp lại dữ liệu mẫu để thử nghiệm, hoặc xóa sạch toàn bộ dữ liệu để bắt đầu sử dụng thực tế cho cửa hàng.
              </p>
              <div class="flex gap-2" style="flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" id="btn-set-load-demo">Nạp lại dữ liệu mẫu</button>
                <button type="button" class="btn btn-soft-danger btn-sm" id="btn-set-wipe-all">Xóa sạch dữ liệu (Dùng thật)</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Upload / Drag-drop Shop Logo
    const logoFileEl = container.querySelector('#set-logo-file');
    const logoPreviewEl = container.querySelector('#set-logo-preview');
    const logoClearBtn = container.querySelector('#btn-set-logo-clear');
    const logoDropEl = container.querySelector('#set-logo-drop');

    const handleLogoFile = async (f) => {
      if (!f || !String(f.type || '').startsWith('image/')) return;
      try {
        const dataUrl = await U.compressImageFile(f, 360, 0.9);
        pendingLogoDataUrl = dataUrl;
        currentLogoImg = dataUrl;
        logoPreviewEl.innerHTML = `<img src="${dataUrl}" alt="Logo" />`;
        logoClearBtn.classList.remove('hidden');
      } catch (err) {
        App.toast(err.message, 'error');
      }
    };

    logoFileEl.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleLogoFile(f);
    });
    if (logoDropEl) {
      logoDropEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        logoDropEl.style.borderColor = 'var(--primary)';
      });
      logoDropEl.addEventListener('dragleave', () => {
        logoDropEl.style.borderColor = '';
      });
      logoDropEl.addEventListener('drop', (e) => {
        e.preventDefault();
        logoDropEl.style.borderColor = '';
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleLogoFile(f);
      });
    }
    logoClearBtn.addEventListener('click', () => {
      currentLogoImg = '';
      pendingLogoDataUrl = null;
      logoFileEl.value = '';
      logoPreviewEl.innerHTML = '<span class="text-muted" style="font-size:10.5px; text-align:center;">Chưa có logo</span>';
      logoClearBtn.classList.add('hidden');
    });

    // Bind Settings form
    container.querySelector('#form-settings').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);

      let finalLogo = currentLogoImg;
      if (pendingLogoDataUrl) {
        finalLogo = await S.uploadImage(pendingLogoDataUrl, 'shop_logo');
        pendingLogoDataUrl = null;
      }

      const riPrefixRules = Object.assign({}, U.DEFAULT_RI_PREFIX_MAP);
      ['1', '2', '3', '4', '5', '6', '7'].forEach((d) => {
        const parsed = parseInt(fd.get('riRule_' + d), 10);
        if (parsed > 0) riPrefixRules[d] = parsed;
      });

      db.settings = Object.assign({}, db.settings, {
        shopName: String(fd.get('shopName') || '').trim() || 'YORI KIDS',
        shopTagline: String(fd.get('shopTagline') || '').trim(),
        shopLogo: finalLogo,
        shopAddress: String(fd.get('shopAddress') || '').trim(),
        shopPhone: String(fd.get('shopPhone') || '').trim(),
        delivererName: String(fd.get('delivererName') || '').trim(),
        // Luôn để trống thông tin chuyển khoản & không chèn QR trên hóa đơn
        bankId: '',
        bankAccount: '',
        bankAccountName: '',
        shopBank: '',
        bankQrImage: '',
        showQrOnInvoice: false,
        invoiceNote: String(fd.get('invoiceNote') || '').trim(),
        defaultPrintFormat: fd.get('defaultPrintFormat') || 'a5_landscape',
        defaultPricingBase: fd.get('defaultPricingBase') === 'shop' ? 'shop' : 'standard',
        riPrefixRules,
        invoicePrefix: String(fd.get('invoicePrefix') || 'HD').trim().toUpperCase() || 'HD',
        returnPrefix: String(fd.get('returnPrefix') || 'TH').trim().toUpperCase() || 'TH',
        receiptPrefix: String(fd.get('receiptPrefix') || 'PT').trim().toUpperCase() || 'PT',
        stockInPrefix: String((db.settings && db.settings.stockInPrefix) || 'PN').trim().toUpperCase() || 'PN',
        showShopPriceOnInvoice: e.target.querySelector('[name="showShopPriceOnInvoice"]').checked,
        showDebtOnInvoice: e.target.querySelector('[name="showDebtOnInvoice"]').checked,
      });
      await App.persist(true);
      App.refreshChrome();
      App.toast('Đã lưu thông tin kho sỉ, Logo thương hiệu và mẫu hóa đơn!', 'success');
    });

    // Remote OTA Update bindings
    container.querySelector('#btn-set-save-update-cfg').addEventListener('click', async () => {
      db.settings.updateManifestUrl = container.querySelector('#set-update-url').value.trim();
      db.settings.autoCheckUpdates = container.querySelector('#set-auto-check-upd').checked;
      await App.persist();
      App.toast('Đã lưu cấu hình máy chủ cập nhật từ xa!', 'success');
    });

    container.querySelector('#btn-set-check-update').addEventListener('click', async () => {
      db.settings.updateManifestUrl = container.querySelector('#set-update-url').value.trim();
      db.settings.autoCheckUpdates = container.querySelector('#set-auto-check-upd').checked;
      await App.persist();
      if (SiPro.Updater) {
        SiPro.Updater.openUpdateModal(null, true);
      }
    });

    // Direct Excel (.xlsm / .xlsx) Import
    container.querySelector('#btn-set-import-xlsm').addEventListener('click', () => {
      SiPro.ExcelImport.openExcelImportModal();
    });

    // Export JSON backup
    container.querySelector('#btn-set-export-json').addEventListener('click', () => {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      U.downloadTextFile(`sipro-backup-${stamp}.json`, JSON.stringify(App.db, null, 2), 'application/json;charset=utf-8');
      App.toast('Đã tải xuống file sao lưu dữ liệu (.json)!', 'success');
    });

    // Import JSON backup
    container.querySelector('#inp-set-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.products) || !Array.isArray(parsed.customers)) {
            throw new Error('File không đúng định dạng sao lưu của phần mềm SỉPro');
          }
          App.confirm(
            'Khôi phục dữ liệu từ file sao lưu?',
            `File chứa ${parsed.products.length} sản phẩm, ${parsed.customers.length} khách hàng, ${(parsed.invoices || []).length} hóa đơn. Dữ liệu hiện tại sẽ được thay thế hoàn toàn.`,
            async () => {
              App.db = S.normalizeDbStructure(parsed);
              SiPro.Views.resetPosDraft();
              await App.persist(true);
              App.refreshChrome();
              App.toast('Khôi phục dữ liệu thành công!', 'success');
              App.renderCurrentView();
            }
          );
        } catch (err) {
          App.toast('Lỗi đọc file sao lưu: ' + err.message, 'error');
        }
        e.target.value = '';
      };
      reader.readAsText(file, 'UTF-8');
    });

    // Load demo data
    container.querySelector('#btn-set-load-demo').addEventListener('click', () => {
      App.confirm(
        'Nạp lại dữ liệu mẫu?',
        'Dữ liệu hiện tại sẽ bị thay thế bằng bộ dữ liệu mẫu bán sỉ.',
        async () => {
          App.db = S.createSampleDb();
          SiPro.Views.resetPosDraft();
          await App.persist(true);
          App.refreshChrome();
          App.toast('Đã nạp dữ liệu mẫu thành công!', 'success');
          App.renderCurrentView();
        }
      );
    });

    // Wipe all
    container.querySelector('#btn-set-wipe-all').addEventListener('click', () => {
      App.confirm(
        'Xóa sạch toàn bộ dữ liệu?',
        'Toàn bộ sản phẩm, khách hàng, chiết khấu, hóa đơn, phiếu trả và công nợ sẽ bị xóa (giữ lại thông tin cửa hàng). Nên tải file sao lưu trước nếu cần!',
        async () => {
          App.db = S.createEmptyDb(App.db.settings);
          SiPro.Views.resetPosDraft();
          await App.persist(true);
          App.refreshChrome();
          App.toast('Đã xóa sạch dữ liệu. Sẵn sàng bắt đầu dùng thật!', 'success');
          App.renderCurrentView();
        }
      );
    });
  }

  SiPro.Views.renderSettings = renderSettings;
})(window);
