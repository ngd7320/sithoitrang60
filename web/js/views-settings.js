/**
 * SỉPro - Cài đặt cửa hàng, Ngân hàng VietQR, Mẫu in mặc định, Sao lưu & Khôi phục dữ liệu
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  async function renderSettings(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const P = SiPro.Print;
    const db = App.db;
    const st = db.settings;

    const isServer = S.isServerMode();
    const serverInfo = S.getServerInfo();
    const backups = isServer ? await S.listServerBackups() : [];
    const localVer = SiPro.Updater ? await SiPro.Updater.loadLocalVersion() : { version: '6.1.0', buildDate: '' };
    const effectiveManifestUrl = SiPro.Updater ? SiPro.Updater.getEffectiveManifestUrl() : st.updateManifestUrl || '';

    let currentQrImg = st.bankQrImage || '';
    let pendingQrDataUrl = null;

    container.innerHTML = `
      <div class="grid-2">
        <!-- Cài đặt thông tin cửa hàng, VietQR & in ấn -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Thông tin cửa hàng &amp; Mã QR chuyển khoản (in lên hóa đơn)</h3>
          </div>
          <div class="card-body">
            <form id="form-settings" class="form-grid">
              <div class="form-field form-full">
                <label class="form-label">Tên cửa hàng / Kho sỉ <span class="req">*</span></label>
                <input type="text" class="input" name="shopName" required value="${U.escapeHtml(st.shopName || '')}" />
              </div>

              <div class="form-field form-full">
                <label class="form-label">Địa chỉ</label>
                <input type="text" class="input" name="shopAddress" value="${U.escapeHtml(st.shopAddress || '')}" />
              </div>

              <div class="form-field">
                <label class="form-label">Số điện thoại</label>
                <input type="text" class="input" name="shopPhone" value="${U.escapeHtml(st.shopPhone || '')}" />
              </div>

              <div class="form-field">
                <label class="form-label">Người giao hàng (chữ ký cuối HĐ)</label>
                <input type="text" class="input font-bold" name="delivererName" value="${U.escapeHtml(st.delivererName || 'HOA')}" placeholder="VD: HOA" />
              </div>

              <div class="form-field form-full">
                <label class="form-label">Khổ giấy in hóa đơn mặc định</label>
                <select class="select" name="defaultPrintFormat">
                  <option value="a5_landscape" ${(st.defaultPrintFormat || 'a5_landscape') === 'a5_landscape' ? 'selected' : ''}>Khổ A5 Ngang (Chuẩn kho sỉ theo Ri — khuyên dùng)</option>
                  <option value="a4" ${st.defaultPrintFormat === 'a4' ? 'selected' : ''}>Khổ A4 (máy in văn phòng)</option>
                  <option value="a5" ${st.defaultPrintFormat === 'a5' ? 'selected' : ''}>Khổ A5 Dọc (nửa trang A4)</option>
                  <option value="k80" ${st.defaultPrintFormat === 'k80' ? 'selected' : ''}>Khổ K80 (máy in bill nhiệt 80mm)</option>
                </select>
              </div>

              <!-- Bảng quy ước Đầu mã -> Số Cái/ri -->
              <div class="form-field form-full">
                <label class="form-label">Quy ước tự suy Số Cái / Ri theo chữ số đầu của Mã hàng</label>
                <div class="summary-box" style="margin-top:0; padding:10px; display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); gap:6px;">
                  ${['1', '2', '3', '4', '5', '6', '7']
                    .map((d) => {
                      const val = (st.riPrefixRules && st.riPrefixRules[d]) || U.DEFAULT_RI_PREFIX_MAP[d];
                      return `
                        <div class="text-center">
                          <div style="font-size:11px; color:var(--text-muted); font-weight:700; margin-bottom:3px;">Đầu ${d}</div>
                          <input type="number" min="1" max="100" step="1" class="input input-sm num text-center font-bold" name="riRule_${d}" value="${val}" />
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <span class="form-hint">Mặc định đúng chuẩn file Excel kho: 1→8, 2→6, 3→5, 4→4, 5→7, 6→10, 7→3 cái/ri.</span>
              </div>

              <div class="form-field">
                <label class="form-label">Ngân hàng nhận chuyển khoản (VietQR)</label>
                <select class="select" name="bankId" id="set-bank-id">
                  <option value="">— Không dùng VietQR động —</option>
                  ${P.VIET_BANKS.map(
                    (b) => `<option value="${b.id}" ${st.bankId === b.id ? 'selected' : ''}>${U.escapeHtml(b.name)} (${b.id})</option>`
                  ).join('')}
                </select>
              </div>

              <div class="form-field">
                <label class="form-label">Số tài khoản ngân hàng</label>
                <input type="text" class="input font-mono" name="bankAccount" id="set-bank-acc" value="${U.escapeHtml(st.bankAccount || '')}" placeholder="VD: 0071001234567" />
              </div>

              <div class="form-field form-full">
                <label class="form-label">Tên chủ tài khoản (không dấu, in hoa)</label>
                <input type="text" class="input" name="bankAccountName" id="set-bank-name" value="${U.escapeHtml(st.bankAccountName || '')}" placeholder="VD: NGUYEN MINH PHAT" />
              </div>

              <div class="form-field form-full">
                <label class="form-label">Ảnh mã QR ngân hàng dự phòng (dùng cả khi mất mạng internet)</label>
                <div class="image-upload-box" style="padding:10px 12px;">
                  <div class="prod-thumb" id="set-qr-preview" style="width:74px; height:74px;">
                    ${currentQrImg ? `<img src="${U.escapeHtml(currentQrImg)}" alt="QR" />` : '<span class="text-muted" style="font-size:10.5px; text-align:center;">QR tĩnh</span>'}
                  </div>
                  <div class="flex-1">
                    <div class="flex gap-2 mb-1">
                      <label class="btn btn-outline btn-xs" style="cursor:pointer;">
                        <span>Tải ảnh mã QR lên</span>
                        <input type="file" id="set-qr-file" accept="image/*" class="hidden" />
                      </label>
                      <button type="button" class="btn btn-soft-danger btn-xs ${currentQrImg ? '' : 'hidden'}" id="btn-set-qr-clear">Xóa ảnh QR</button>
                    </div>
                    <div class="form-hint">Khi có mạng, hóa đơn tự tạo mã VietQR điền sẵn đúng số tiền &amp; mã HĐ. Khi không có mạng, phần mềm tự dùng ảnh QR tĩnh này!</div>
                  </div>
                </div>
              </div>

              <div class="form-field form-full">
                <label class="form-label">Lời cảm ơn / Ghi chú cuối hóa đơn</label>
                <textarea class="textarea" rows="2" name="invoiceNote">${U.escapeHtml(st.invoiceNote || '')}</textarea>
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
                  <span>Mặc định hiển thị cột <strong>Giá Shop</strong> cạnh cột Đơn giá trên hóa đơn in</span>
                </label>
                <label class="flex items-center gap-2 mb-2" style="cursor:pointer;">
                  <input type="checkbox" name="showDebtOnInvoice" ${st.showDebtOnInvoice !== false ? 'checked' : ''} />
                  <span>Mặc định hiển thị <strong>Nợ cũ + Tổng tiền − Thanh toán = Nợ còn</strong> khi in hóa đơn</span>
                </label>
                <label class="flex items-center gap-2" style="cursor:pointer;">
                  <input type="checkbox" name="showQrOnInvoice" ${st.showQrOnInvoice !== false ? 'checked' : ''} />
                  <span>Mặc định in <strong>Mã QR chuyển khoản VietQR</strong> trên hóa đơn &amp; đối chiếu công nợ</span>
                </label>
              </div>

              <div class="form-field form-full mt-2">
                <button type="submit" class="btn btn-primary">Lưu cài đặt cửa hàng</button>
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

    // Upload static fallback QR image
    const qrFileEl = container.querySelector('#set-qr-file');
    const qrPreviewEl = container.querySelector('#set-qr-preview');
    const qrClearBtn = container.querySelector('#btn-set-qr-clear');

    qrFileEl.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const dataUrl = await U.compressImageFile(f, 520, 0.9);
        pendingQrDataUrl = dataUrl;
        currentQrImg = dataUrl;
        qrPreviewEl.innerHTML = `<img src="${dataUrl}" alt="QR" />`;
        qrClearBtn.classList.remove('hidden');
      } catch (err) {
        App.toast(err.message, 'error');
      }
    });
    qrClearBtn.addEventListener('click', () => {
      currentQrImg = '';
      pendingQrDataUrl = null;
      qrFileEl.value = '';
      qrPreviewEl.innerHTML = '<span class="text-muted" style="font-size:10.5px; text-align:center;">QR tĩnh</span>';
      qrClearBtn.classList.add('hidden');
    });

    // Bind Settings form
    container.querySelector('#form-settings').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const bankId = String(fd.get('bankId') || '').trim();
      const bankAccount = String(fd.get('bankAccount') || '').trim();
      const bankAccountName = String(fd.get('bankAccountName') || '').trim().toUpperCase();
      const shopBank = bankAccount
        ? `${P.getBankName(bankId)} - ${bankAccount}${bankAccountName ? ' - ' + bankAccountName : ''}`
        : '';

      let finalQr = currentQrImg;
      if (pendingQrDataUrl) {
        finalQr = await S.uploadImage(pendingQrDataUrl, 'bank_qr');
        pendingQrDataUrl = null;
      }

      const riPrefixRules = Object.assign({}, U.DEFAULT_RI_PREFIX_MAP);
      ['1', '2', '3', '4', '5', '6', '7'].forEach((d) => {
        const parsed = parseInt(fd.get('riRule_' + d), 10);
        if (parsed > 0) riPrefixRules[d] = parsed;
      });

      db.settings = Object.assign({}, db.settings, {
        shopName: String(fd.get('shopName') || '').trim() || 'WINBOKIDS - SUMIKIDS',
        shopAddress: String(fd.get('shopAddress') || '').trim(),
        shopPhone: String(fd.get('shopPhone') || '').trim(),
        delivererName: String(fd.get('delivererName') || '').trim(),
        bankId,
        bankAccount,
        bankAccountName,
        shopBank,
        bankQrImage: finalQr,
        invoiceNote: String(fd.get('invoiceNote') || '').trim(),
        defaultPrintFormat: fd.get('defaultPrintFormat') || 'a5_landscape',
        riPrefixRules,
        invoicePrefix: String(fd.get('invoicePrefix') || 'HD').trim().toUpperCase() || 'HD',
        returnPrefix: String(fd.get('returnPrefix') || 'TH').trim().toUpperCase() || 'TH',
        receiptPrefix: String(fd.get('receiptPrefix') || 'PT').trim().toUpperCase() || 'PT',
        stockInPrefix: String(fd.get('stockInPrefix') || 'PN').trim().toUpperCase() || 'PN',
        showShopPriceOnInvoice: e.target.querySelector('[name="showShopPriceOnInvoice"]').checked,
        showDebtOnInvoice: e.target.querySelector('[name="showDebtOnInvoice"]').checked,
        showQrOnInvoice: e.target.querySelector('[name="showQrOnInvoice"]').checked,
      });
      await App.persist(true);
      App.refreshChrome();
      App.toast('Đã lưu thông tin kho sỉ, quy ước Cái/ri, VietQR và mẫu in!', 'success');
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
        SiPro.Updater.openUpdateModal();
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
