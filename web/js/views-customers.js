/**
 * Sỉ Thời Trang 6.0 - Quản lý Khách Sỉ, Quy Tắc Giá Theo Hãng (WINBO/SUMI/YORI) & Nhiều Mức Chiết Khấu Riêng
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  const BRAND_RULE_KEYS = ['SUMI', 'RONI', 'SURI', 'LSM', 'WINBO', 'WINME', 'YORI', 'KHÁC'];

  const BRAND_PRESETS = [
    { key: 'std', label: 'Giá Chuẩn (+0)', base: 'standard', map: {} },
    { key: 'ta', label: 'Nhóm TA/CH/LH', base: 'standard', map: { SUMI: 2000, RONI: 2000, SURI: 2000, LSM: 0, 'KHÁC': 3000 } },
    { key: 'hn', label: 'Nhóm HN/TT (-1k)', base: 'standard', map: { LSM: 0, 'KHÁC': -1000 } },
    { key: 'tl', label: 'Nhóm TL (+4k/+3k)', base: 'standard', map: { SUMI: 4000, RONI: 4000, SURI: 4000, LSM: 0, 'KHÁC': 3000 } },
    { key: 'cn', label: 'Nhóm CN (+1k/+2k)', base: 'standard', map: { SUMI: 1000, RONI: 1000, SURI: 1000, LSM: 0, 'KHÁC': 2000 } },
    { key: 'ss', label: 'Nhóm SS (+1k/+0)', base: 'standard', map: { SUMI: 1000, RONI: 1000, SURI: 1000, LSM: 0, 'KHÁC': 0 } },
  ];

  const cusState = {
    search: '',
    debtFilter: 'all', // 'all' | 'has_debt'
  };

  const discState = {
    customerId: '',
    productSearch: '',
    brandFilter: 'all',
    onlyConfigured: false,
    page: 1,
  };

  function formatSignedMoney(n) {
    const U = SiPro.Utils;
    const v = Math.round(Number(n) || 0);
    if (v === 0) return '+0đ';
    return (v > 0 ? '+' : '-') + U.formatNum(Math.abs(v)) + 'đ';
  }

  function formatDefaultDiscountText(c) {
    const U = SiPro.Utils;
    const val = Number(c.defaultDiscount) || 0;
    if (val <= 0) {
      return c.pricingBase === 'standard' ? 'Áp Giá Chuẩn' : 'Giá Shop (0đ)';
    }
    return c.defaultDiscountType === 'percent'
      ? `CK ${val}%`
      : `Trừ -${U.formatNum(val)}đ/cái`;
  }

  function renderCustomerPricingBadges(c, db) {
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const levels = D.getCustomerLevels(db, c.id);
    const rules = D.getRulesForCustomer(db, c.id);
    const uniqueProds = new Set(rules.map((r) => r.productId)).size;
    const brandAdj = c.brandAdjustments && typeof c.brandAdjustments === 'object' ? c.brandAdjustments : {};
    const brandEntries = Object.entries(brandAdj).filter(([, v]) => v !== '' && v !== null && v !== undefined);

    const pills = [];
    if (c.pricingBase === 'standard') {
      pills.push('<span class="badge badge-blue">Nền: Giá Chuẩn</span>');
    } else {
      pills.push('<span class="badge badge-gray">Nền: Giá Shop</span>');
    }

    if (brandEntries.length > 0) {
      const compact = brandEntries
        .slice(0, 4)
        .map(([b, v]) => `${b} ${formatSignedMoney(v)}`)
        .join(' · ');
      pills.push(`<span class="badge badge-purple" title="${U.escapeHtml(brandEntries.map(([b, v]) => b + ': ' + formatSignedMoney(v)).join(', '))}">${U.escapeHtml(compact)}${brandEntries.length > 4 ? '…' : ''}</span>`);
    } else {
      pills.push(`<span class="badge ${(Number(c.defaultDiscount) || 0) > 0 ? 'badge-teal' : 'badge-gray'}">${U.escapeHtml(formatDefaultDiscountText(c))}</span>`);
    }

    for (const lv of levels.slice(0, 3)) {
      pills.push(`<span class="badge badge-teal">${U.escapeHtml(D.formatLevelText(lv))}</span>`);
    }
    if (levels.length > 3) {
      pills.push(`<span class="badge badge-gray">+${levels.length - 3} mức</span>`);
    }
    if (uniqueProds > 0) {
      pills.push(`<span class="badge badge-amber">Riêng ${uniqueProds} mẫu</span>`);
    }
    return `<div class="flex gap-1" style="flex-wrap:wrap; max-width:340px;">${pills.join('')}</div>`;
  }

  function renderCustomers(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;

    const q = U.normalizeText(cusState.search);
    const list = (db.customers || []).filter((c) => {
      if (cusState.debtFilter === 'has_debt' && S.getCustomerDebt(db, c.id) <= 0) return false;
      if (q) {
        const hay = U.normalizeText(`${c.code} ${c.name} ${c.phone || ''} ${c.address || ''} ${c.note || ''}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-group">
          <input type="text" class="input input-sm input-search" id="cus-search" placeholder="Tìm mã KH, tên khách, SĐT, địa chỉ..." value="${U.escapeHtml(cusState.search)}" />
          <select class="select select-sm" id="cus-debt-filter">
            <option value="all" ${cusState.debtFilter === 'all' ? 'selected' : ''}>Tất cả khách sỉ (${db.customers.length})</option>
            <option value="has_debt" ${cusState.debtFilter === 'has_debt' ? 'selected' : ''}>Đang còn công nợ</option>
          </select>
        </div>
        <div class="toolbar-group">
          <button class="btn btn-soft-primary btn-sm" id="btn-cus-xlsm-import">📥 Nhập từ Excel (.xlsm)</button>
          <button class="btn btn-outline btn-sm" id="btn-cus-export-xlsx">📊 Xuất Excel</button>
          <button class="btn btn-outline btn-sm" id="btn-cus-goto-disc">% Bảng giá &amp; CK theo khách</button>
          <button class="btn btn-primary btn-sm" id="btn-cus-add">+ Thêm khách hàng mới</button>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          ${
            list.length === 0
              ? `<div class="empty-state">
                  <div class="empty-state-title">Không có khách hàng nào</div>
                  <div>Bấm <strong>"+ Thêm khách hàng mới"</strong> hoặc <strong>"📥 Nhập từ Excel (.xlsm)"</strong> để đưa danh sách khách &amp; công nợ vào phần mềm.</div>
                </div>`
              : `<table class="table">
                  <thead>
                    <tr>
                      <th style="width:86px;">Mã KH</th>
                      <th>Khách hàng / Đại lý</th>
                      <th>Liên hệ &amp; Địa chỉ</th>
                      <th>Chế độ giá • Hãng • Chiết khấu</th>
                      <th class="text-right">Tổng đã mua</th>
                      <th class="text-right">Công nợ hiện tại</th>
                      <th class="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${list
                      .map((c) => {
                        const stats = S.getCustomerStats(db, c.id);
                        const overLimit = c.creditLimit > 0 && stats.debt > c.creditLimit;
                        return `
                          <tr>
                            <td class="font-mono font-bold text-primary">${U.escapeHtml(c.code)}</td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(c.name)}</div>
                              ${c.note ? `<div class="text-muted" style="font-size:12px;">${U.escapeHtml(c.note)}</div>` : ''}
                            </td>
                            <td>
                              <div>${U.escapeHtml(c.phone || '—')}</div>
                              <div class="text-muted" style="font-size:12px;">${U.escapeHtml(c.address || '')}</div>
                            </td>
                            <td>${renderCustomerPricingBadges(c, db)}</td>
                            <td class="text-right num">
                              <div class="font-semibold">${U.formatVND(stats.totalBought)}</div>
                              <div class="text-muted" style="font-size:11.5px;">${stats.invoiceCount} hóa đơn</div>
                            </td>
                            <td class="text-right num">
                              <div class="font-bold ${stats.debt > 0 ? 'text-danger' : stats.debt < 0 ? 'text-success' : 'text-muted'}">
                                ${U.formatVND(stats.debt)}
                              </div>
                              ${overLimit ? `<span class="badge badge-red">Vượt hạn mức</span>` : ''}
                            </td>
                            <td class="text-right nowrap">
                              <button class="btn btn-soft-primary btn-xs" data-cus-disc="${c.id}">% Giá &amp; CK</button>
                              <button class="btn btn-soft-blue btn-xs" data-cus-pos="${c.id}">Lập HĐ</button>
                              <button class="btn btn-outline btn-xs" data-cus-ledger="${c.id}">Công nợ</button>
                              <button class="btn btn-outline btn-xs" data-cus-edit="${c.id}">Sửa</button>
                              <button class="btn btn-soft-danger btn-xs" data-cus-del="${c.id}">Xóa</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>
    `;

    const searchEl = container.querySelector('#cus-search');
    U.bindImeSearch(searchEl, (val, meta) => {
      cusState.search = val;
      renderCustomers(container);
      U.restoreInputFocus(container, '#cus-search', meta);
    });
    container.querySelector('#cus-debt-filter').addEventListener('change', (e) => {
      cusState.debtFilter = e.target.value;
      renderCustomers(container);
    });
    container.querySelector('#btn-cus-add').addEventListener('click', () => openCustomerModal(null));
    container.querySelector('#btn-cus-xlsm-import').addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
    container.querySelector('#btn-cus-export-xlsx').addEventListener('click', () => SiPro.DataExport.exportSingleExcel(db, 'customers'));
    container.querySelector('#btn-cus-goto-disc').addEventListener('click', () => App.navigate('discounts'));

    container.querySelectorAll('[data-cus-disc]').forEach((b) => {
      b.addEventListener('click', () => openDiscountsForCustomer(b.dataset.cusDisc));
    });
    container.querySelectorAll('[data-cus-pos]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.startPosWithCustomer(b.dataset.cusPos));
    });
    container.querySelectorAll('[data-cus-ledger]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.openCustomerLedgerModal(b.dataset.cusLedger));
    });
    container.querySelectorAll('[data-cus-edit]').forEach((b) => {
      b.addEventListener('click', () => openCustomerModal(b.dataset.cusEdit));
    });
    container.querySelectorAll('[data-cus-del]').forEach((b) => {
      b.addEventListener('click', () => deleteCustomer(b.dataset.cusDel));
    });
  }

  function openCustomerModal(customerId, onSaved) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;

    const editing = customerId ? db.customers.find((c) => c.id === customerId) : null;
    const defaultCode = editing ? editing.code : U.nextCode('KH', db.customers, 'code', 3);
    const defaultBase = db.settings && db.settings.defaultPricingBase === 'shop' ? 'shop' : 'standard';
    const initBase = editing ? (editing.pricingBase === 'standard' ? 'standard' : 'shop') : defaultBase;
    const initDefType = editing && editing.defaultDiscountType === 'percent' ? 'percent' : 'amount';
    const initDefVal = editing ? Number(editing.defaultDiscount) || 0 : 0;
    const initBrandAdj = Object.assign({}, (editing && editing.brandAdjustments) || {});

    const draftLevels = editing
      ? (editing.discountLevels || []).map((l) => Object.assign({}, l))
      : [
          { id: U.uid('lvl'), name: 'Mức 1 (Giảm 10k)', discountType: 'amount', value: 10000 },
          { id: U.uid('lvl'), name: 'Mức 2 (Giảm 12k)', discountType: 'amount', value: 12000 },
        ];

    const bodyHtml = `
      <form id="form-customer" class="form-grid">
        <div class="form-field">
          <label class="form-label">Mã khách hàng <span class="req">*</span></label>
          <input type="text" class="input font-mono font-bold" name="code" required value="${U.escapeHtml(defaultCode)}" placeholder="VD: KHTD, KHBH, KHTA..." />
        </div>
        <div class="form-field">
          <label class="form-label">Số điện thoại</label>
          <input type="text" class="input" name="phone" value="${U.escapeHtml(editing ? editing.phone || '' : '')}" placeholder="VD: 0912 345 678" />
        </div>

        <div class="form-field form-full">
          <label class="form-label">Tên khách sỉ / Tên shop <span class="req">*</span></label>
          <input type="text" class="input" name="name" required value="${U.escapeHtml(editing ? editing.name : '')}" placeholder="VD: Bích Hường, Thùy Dương, Trâm Anh..." />
        </div>

        <div class="form-field form-full">
          <label class="form-label">Địa chỉ giao hàng</label>
          <input type="text" class="input" name="address" value="${U.escapeHtml(editing ? editing.address || '' : '')}" placeholder="Số nhà, tỉnh/thành, nhà xe gửi hàng..." />
        </div>

        <div class="form-field form-full">
          <label class="form-label">Nền giá áp dụng cho khách hàng này</label>
          <select class="select font-semibold" name="pricingBase" id="cm-pricing-base">
            <option value="shop" ${initBase === 'shop' ? 'selected' : ''}>Tính từ Giá Shop (Trừ VNĐ/cái hoặc % — kiểu YORI)</option>
            <option value="standard" ${initBase === 'standard' ? 'selected' : ''}>Tính từ Giá Chuẩn (Cộng/Trừ VNĐ theo Hãng — kiểu WINBO / SUMI)</option>
          </select>
        </div>

        <div class="form-field">
          <label class="form-label">Chiết khấu mặc định</label>
          <div class="flex gap-1">
            <select class="select" name="defaultDiscountType" id="cm-def-type" style="width:120px;">
              <option value="amount" ${initDefType === 'amount' ? 'selected' : ''}>-VNĐ / cái</option>
              <option value="percent" ${initDefType === 'percent' ? 'selected' : ''}>% CK</option>
            </select>
            <input type="text" class="input num text-right font-bold flex-1" name="defaultDiscount" id="cm-def-val" value="${initDefType === 'percent' ? initDefVal : U.formatNum(initDefVal)}" placeholder="VD: 12.000" />
          </div>
          <span class="form-hint">Dùng khi mẫu chưa có quy tắc riêng theo Hãng hoặc theo SP.</span>
        </div>

        <div class="form-field">
          <label class="form-label">Hạn mức công nợ cảnh báo (VNĐ)</label>
          <input type="text" class="input num" name="creditLimit" value="${editing && editing.creditLimit ? U.formatNum(editing.creditLimit) : '0'}" placeholder="0 = Không giới hạn" />
        </div>

        <!-- Điều chỉnh giá riêng theo Hãng (thu gọn khi khách dùng Giá Shop bình thường) -->
        <div class="form-field form-full">
          <div class="flex items-center justify-between mb-1" style="flex-wrap:wrap; gap:6px;">
            <label class="form-label" style="margin:0;">Điều chỉnh giá theo từng Hãng (SUMI, WINBO, YORI...)</label>
            <button type="button" class="btn btn-outline btn-xs" id="btn-cm-toggle-brands">
              ${initBase === 'standard' || Object.keys(initBrandAdj).length > 0 ? '▾ Thu gọn bảng Hãng' : '▸ Tùy chỉnh cộng/trừ theo từng Hãng'}
            </button>
          </div>
          <div id="cm-brand-panel" class="${initBase === 'standard' || Object.keys(initBrandAdj).length > 0 ? '' : 'hidden'}">
            <div class="flex gap-1 mb-2" style="flex-wrap:wrap;">
              ${BRAND_PRESETS.map((pr) => `<button type="button" class="btn btn-outline btn-xs" data-cm-preset="${pr.key}">${U.escapeHtml(pr.label)}</button>`).join('')}
            </div>
            <div class="summary-box" style="margin-top:0; padding:10px; display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:8px;" id="cm-brand-grid">
              ${BRAND_RULE_KEYS.map((bk) => {
                const rawV = initBrandAdj[bk];
                const disp = rawV !== undefined && rawV !== null && rawV !== '' ? String(rawV) : '';
                return `
                  <div class="form-field" style="gap:3px;">
                    <label class="form-label" style="font-size:11.5px;">${bk}</label>
                    <input type="text" class="input input-sm num text-right" data-cm-brand="${bk}" value="${U.escapeHtml(disp)}" placeholder="VD: +2000, -1000" />
                  </div>
                `;
              }).join('')}
            </div>
            <span class="form-hint">Nhập số dương để cộng thêm (VD: <code>2000</code>), số âm để giảm thêm (VD: <code>-1000</code>), nhập <code>0</code> để giữ đúng giá nền, để trống để bỏ qua.</span>
          </div>
        </div>

        <!-- Quản lý nhiều mức chiết khấu của khách hàng này -->
        <div class="form-field form-full">
          <div class="flex items-center justify-between mb-1">
            <label class="form-label" style="margin:0;">Các mức chiết khấu đặt tên riêng của khách này</label>
            <button type="button" class="btn btn-soft-primary btn-xs" id="btn-cm-add-lvl">+ Thêm mức CK</button>
          </div>
          <div class="summary-box" style="margin-top:0; padding:10px;" id="cm-levels-host"></div>
        </div>

        ${
          !editing
            ? `<div class="form-field form-full">
                <label class="form-label">Công nợ cũ đầu kỳ (nếu có — VNĐ)</label>
                <input type="text" class="input num" name="openingDebt" value="0" placeholder="VD: 2.500.000" />
              </div>`
            : ''
        }

        <div class="form-field form-full">
          <label class="form-label">Ghi chú</label>
          <input type="text" class="input" name="note" value="${U.escapeHtml(editing ? editing.note || '' : '')}" placeholder="Nhà xe, quy ước riêng, lịch thanh toán..." />
        </div>
      </form>
    `;

    App.openModal({
      title: editing ? `Sửa khách hàng — ${editing.code}` : 'Thêm khách hàng sỉ mới',
      size: 'lg',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="submit" form="form-customer" class="btn btn-primary">${editing ? 'Lưu thay đổi' : 'Lưu khách hàng'}</button>
      `,
      onOpen: (modalEl) => {
        const levelsHost = modalEl.querySelector('#cm-levels-host');
        const baseSel = modalEl.querySelector('#cm-pricing-base');
        const brandPanel = modalEl.querySelector('#cm-brand-panel');
        const toggleBrandBtn = modalEl.querySelector('#btn-cm-toggle-brands');

        if (toggleBrandBtn && brandPanel) {
          toggleBrandBtn.addEventListener('click', () => {
            const willOpen = brandPanel.classList.contains('hidden');
            brandPanel.classList.toggle('hidden', !willOpen);
            toggleBrandBtn.textContent = willOpen ? '▾ Thu gọn bảng Hãng' : '▸ Tùy chỉnh cộng/trừ theo từng Hãng';
          });
        }
        baseSel.addEventListener('change', () => {
          if (baseSel.value === 'standard' && brandPanel && brandPanel.classList.contains('hidden')) {
            brandPanel.classList.remove('hidden');
            if (toggleBrandBtn) toggleBrandBtn.textContent = '▾ Thu gọn bảng Hãng';
          }
        });

        // Preset buttons cho quy tắc theo Hãng
        modalEl.querySelectorAll('[data-cm-preset]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const preset = BRAND_PRESETS.find((x) => x.key === btn.dataset.cmPreset);
            if (!preset) return;
            baseSel.value = preset.base;
            modalEl.querySelectorAll('[data-cm-brand]').forEach((inp) => {
              const bk = inp.dataset.cmBrand;
              inp.value = preset.map[bk] !== undefined ? String(preset.map[bk]) : '';
            });
          });
        });

        const renderLevelsEditor = () => {
          if (draftLevels.length === 0) {
            levelsHost.innerHTML = '<div class="text-muted text-center" style="font-size:12.5px; padding:6px;">Chưa có mức chiết khấu riêng. Bấm "+ Thêm mức CK" ở trên nếu cần chọn nhanh nhiều mức cho khách này.</div>';
            return;
          }
          levelsHost.innerHTML = draftLevels
            .map(
              (lv, idx) => `
              <div class="flex gap-2 items-center" style="margin-bottom:${idx === draftLevels.length - 1 ? 0 : 6}px;">
                <input type="text" class="input input-sm flex-1" data-lvl-name="${idx}" value="${U.escapeHtml(lv.name)}" placeholder="Tên mức (VD: Hàng mới, Hàng sale, VIP...)" />
                <select class="select select-sm" style="width:118px;" data-lvl-type="${idx}">
                  <option value="amount" ${lv.discountType === 'amount' ? 'selected' : ''}>-VNĐ / cái</option>
                  <option value="percent" ${lv.discountType === 'percent' ? 'selected' : ''}>% CK</option>
                  <option value="markup" ${lv.discountType === 'markup' ? 'selected' : ''}>+/-VNĐ / cái</option>
                </select>
                <input type="text" class="input input-sm num text-right" style="width:105px;" data-lvl-val="${idx}" value="${lv.discountType === 'percent' ? lv.value : lv.discountType === 'markup' ? String(lv.value) : U.formatNum(lv.value)}" />
                <button type="button" class="btn btn-ghost btn-xs text-danger" data-lvl-rm="${idx}" title="Xóa mức này">✕</button>
              </div>
            `
            )
            .join('');

          levelsHost.querySelectorAll('[data-lvl-name]').forEach((inp) => {
            inp.addEventListener('input', (e) => {
              draftLevels[parseInt(e.target.dataset.lvlName, 10)].name = e.target.value;
            });
          });
          levelsHost.querySelectorAll('[data-lvl-type]').forEach((sel) => {
            sel.addEventListener('change', (e) => {
              const idx = parseInt(e.target.dataset.lvlType, 10);
              const lv = draftLevels[idx];
              const nextType = e.target.value;
              lv.discountType = nextType;
              if (nextType === 'percent' && lv.value > 100) {
                lv.value = 10;
              } else if (nextType !== 'percent' && lv.value > 0 && lv.value <= 100) {
                lv.value = lv.value * 1000;
              }
              const valInp = levelsHost.querySelector(`[data-lvl-val="${idx}"]`);
              if (valInp) {
                valInp.value = nextType === 'percent' ? lv.value : nextType === 'markup' ? String(lv.value) : U.formatNum(lv.value);
              }
            });
          });
          levelsHost.querySelectorAll('[data-lvl-val]').forEach((inp) => {
            inp.addEventListener('input', (e) => {
              const i = parseInt(e.target.dataset.lvlVal, 10);
              const lv = draftLevels[i];
              if (lv.discountType === 'percent') {
                lv.value = Math.max(0, Math.min(100, U.parseFloatSafe(e.target.value, 0)));
              } else if (lv.discountType === 'markup') {
                lv.value = U.parseMoney(e.target.value);
              } else {
                lv.value = Math.max(0, U.parseMoney(e.target.value));
              }
            });
          });
          levelsHost.querySelectorAll('[data-lvl-rm]').forEach((btn) => {
            btn.addEventListener('click', () => {
              draftLevels.splice(parseInt(btn.dataset.lvlRm, 10), 1);
              renderLevelsEditor();
            });
          });
        };

        modalEl.querySelector('#btn-cm-add-lvl').addEventListener('click', () => {
          draftLevels.push({
            id: U.uid('lvl'),
            name: `Mức ${draftLevels.length + 1}`,
            discountType: 'amount',
            value: 10000,
          });
          renderLevelsEditor();
        });

        renderLevelsEditor();

        const form = modalEl.querySelector('#form-customer');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const code = String(fd.get('code') || '').trim().toUpperCase();
          const name = String(fd.get('name') || '').trim();
          if (!code || !name) {
            App.toast('Vui lòng nhập Mã khách hàng và Tên khách hàng', 'error');
            return;
          }
          const dup = db.customers.find(
            (c) => c.code.toUpperCase() === code && (!editing || c.id !== editing.id)
          );
          if (dup) {
            App.toast(`Mã khách hàng "${code}" đã tồn tại (${dup.name})`, 'error');
            return;
          }

          const defType = fd.get('defaultDiscountType') === 'percent' ? 'percent' : 'amount';
          const defVal =
            defType === 'percent'
              ? Math.max(0, Math.min(100, U.parseFloatSafe(fd.get('defaultDiscount'), 0)))
              : Math.max(0, U.parseMoney(fd.get('defaultDiscount')));

          const brandAdjustments = {};
          modalEl.querySelectorAll('[data-cm-brand]').forEach((inp) => {
            const raw = inp.value.trim();
            if (raw !== '') {
              brandAdjustments[inp.dataset.cmBrand] = U.parseMoney(raw);
            }
          });

          const cleanLevels = draftLevels.map((lv, idx) => ({
            id: lv.id || U.uid('lvl'),
            name: String(lv.name || '').trim() || `Mức ${idx + 1}`,
            discountType: ['amount', 'percent', 'markup'].includes(lv.discountType) ? lv.discountType : 'amount',
            value:
              lv.discountType === 'percent'
                ? Math.max(0, Math.min(100, Number(lv.value) || 0))
                : lv.discountType === 'markup'
                ? Math.round(Number(lv.value) || 0)
                : Math.max(0, Math.round(Number(lv.value) || 0)),
          }));

          const payload = {
            code,
            name,
            phone: String(fd.get('phone') || '').trim(),
            address: String(fd.get('address') || '').trim(),
            pricingBase: fd.get('pricingBase') === 'standard' ? 'standard' : 'shop',
            defaultDiscountType: defType,
            defaultDiscount: defVal,
            brandAdjustments,
            discountLevels: cleanLevels,
            creditLimit: Math.max(0, U.parseMoney(fd.get('creditLimit'))),
            note: String(fd.get('note') || '').trim(),
          };

          let savedCus;
          if (editing) {
            Object.assign(editing, payload, { updatedAt: new Date().toISOString() });
            const lvMap = {};
            for (const lv of cleanLevels) lvMap[lv.id] = lv;
            for (const r of db.customerDiscounts || []) {
              if (r.customerId === editing.id && r.levelId) {
                if (lvMap[r.levelId]) {
                  r.discountType = lvMap[r.levelId].discountType;
                  r.value = lvMap[r.levelId].value;
                } else {
                  r.levelId = null;
                }
              }
            }
            savedCus = editing;
            App.toast(`Đã cập nhật khách hàng ${code}`, 'success');
          } else {
            savedCus = Object.assign({ id: U.uid('cus'), createdAt: new Date().toISOString() }, payload);
            db.customers.push(savedCus);

            const openingDebt = Math.max(0, U.parseMoney(fd.get('openingDebt')));
            if (openingDebt > 0) {
              const nowIso = new Date().toISOString();
              db.debtTransactions.push({
                id: U.uid('dt'),
                code: U.nextCode('CN', db.debtTransactions, 'code', 4),
                customerId: savedCus.id,
                type: 'opening',
                amount: openingDebt,
                date: nowIso,
                paymentMethod: '',
                refId: null,
                refCode: '',
                note: 'Công nợ đầu kỳ khi tạo hồ sơ khách hàng',
                createdAt: nowIso,
                seq: S.nextDebtSeq(db),
              });
            }
            App.toast(`Đã thêm khách hàng ${code} — ${name}`, 'success');
          }

          await App.persist();
          App.closeModal();
          if (typeof onSaved === 'function') onSaved(savedCus);
          else App.renderCurrentView();
        });
      },
    });
  }

  function deleteCustomer(customerId) {
    const App = SiPro.App;
    const S = SiPro.Storage;
    const U = SiPro.Utils;
    const cus = App.db.customers.find((c) => c.id === customerId);
    if (!cus) return;
    const debt = S.getCustomerDebt(App.db, customerId);
    const warnExtra = debt !== 0 ? ` Lưu ý: Khách hàng này đang có số dư công nợ ${U.formatVND(debt)}!` : '';

    App.confirm(
      `Xóa khách hàng ${cus.name}?`,
      `Khách hàng và toàn bộ bảng chiết khấu riêng của khách này sẽ bị xóa.${warnExtra} Các hóa đơn cũ đã lưu vẫn giữ nguyên tên khách.`,
      async () => {
        App.db.customers = App.db.customers.filter((c) => c.id !== customerId);
        App.db.customerDiscounts = (App.db.customerDiscounts || []).filter((r) => r.customerId !== customerId);
        await App.persist();
        App.toast(`Đã xóa khách hàng ${cus.code}`, 'success');
        App.renderCurrentView();
      }
    );
  }

  // =========================================================================
  // Màn hình Bảng Giá & Chiết Khấu Theo Khách: Nền giá & Hãng + Nhiều mức CK + Từng mẫu (có phân trang)
  // =========================================================================
  function renderDiscounts(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const db = App.db;

    if (!db.customers.length) {
      container.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <div class="empty-state-title">Chưa có khách hàng nào để thiết lập chiết khấu</div>
            <div class="mb-3">Hãy thêm ít nhất 1 khách hàng hoặc nhập trực tiếp từ file Excel (.xlsm).</div>
            <div class="flex gap-2 justify-center">
              <button class="btn btn-soft-primary btn-sm" id="btn-disc-xlsm">📥 Nhập Excel (.xlsm)</button>
              <button class="btn btn-primary btn-sm" id="btn-disc-add-cus">+ Thêm khách hàng ngay</button>
            </div>
          </div>
        </div>
      `;
      container.querySelector('#btn-disc-add-cus').addEventListener('click', () => openCustomerModal(null));
      container.querySelector('#btn-disc-xlsm').addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
      return;
    }

    if (!discState.customerId || !db.customers.some((c) => c.id === discState.customerId)) {
      discState.customerId = db.customers[0].id;
    }
    const customer = db.customers.find((c) => c.id === discState.customerId);
    const customerLevels = D.getCustomerLevels(db, customer.id);
    const customerRules = D.getRulesForCustomer(db, customer.id);
    const brandAdj = customer.brandAdjustments && typeof customer.brandAdjustments === 'object' ? customer.brandAdjustments : {};

    const allProducts = db.products || [];
    const brands = Array.from(new Set([...U.KNOWN_BRANDS, ...allProducts.map((p) => String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').toUpperCase())]));

    const q = U.normalizeText(discState.productSearch);
    const products = allProducts.filter((p) => {
      const b = String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').toUpperCase();
      if (discState.brandFilter !== 'all' && b !== discState.brandFilter) return false;
      const tiers = D.getRulesForCustomerProduct(db, customer.id, p.id);
      if (discState.onlyConfigured && tiers.length === 0) return false;
      if (q) {
        const hay = U.normalizeText(`${p.code} ${p.name} ${b}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const pageSize = 50;
    const totalPages = Math.max(1, Math.ceil(products.length / pageSize));
    if (discState.page > totalPages) discState.page = totalPages;
    if (discState.page < 1) discState.page = 1;
    const pageProducts = products.slice((discState.page - 1) * pageSize, discState.page * pageSize);

    const buildDiscPager = () => {
      if (totalPages <= 1) return '';
      const start = (discState.page - 1) * pageSize + 1;
      const end = Math.min(products.length, discState.page * pageSize);
      const btns = [];
      const mk = (p, lbl, act = false, dis = false) =>
        `<button type="button" class="btn ${act ? 'btn-primary' : 'btn-outline'} btn-xs" data-disc-page="${p}" ${dis ? 'disabled' : ''}>${lbl}</button>`;
      btns.push(mk(1, '«', false, discState.page <= 1));
      btns.push(mk(Math.max(1, discState.page - 1), '‹ Trước', false, discState.page <= 1));
      for (let p = Math.max(1, discState.page - 2); p <= Math.min(totalPages, discState.page + 2); p++) {
        btns.push(mk(p, String(p), p === discState.page, false));
      }
      btns.push(mk(Math.min(totalPages, discState.page + 1), 'Sau ›', false, discState.page >= totalPages));
      btns.push(mk(totalPages, '»', false, discState.page >= totalPages));
      return `
        <div class="flex items-center justify-between gap-2" style="padding:10px 16px; border-top:1px solid var(--border); flex-wrap:wrap; font-size:12.5px;">
          <div class="text-secondary">Hiển thị <strong>${start.toLocaleString('vi-VN')}–${end.toLocaleString('vi-VN')}</strong> / <strong>${products.length.toLocaleString('vi-VN')}</strong> mẫu (Trang ${discState.page}/${totalPages})</div>
          <div class="flex gap-1">${btns.join('')}</div>
        </div>
      `;
    };

    container.innerHTML = `
      <!-- Chọn khách hàng & thao tác -->
      <div class="card mb-3">
        <div class="card-body flex items-center justify-between gap-3" style="flex-wrap:wrap;">
          <div class="flex items-center gap-3 flex-1" style="min-width:280px;">
            <label class="form-label nowrap" style="margin:0;">Chọn khách sỉ:</label>
            <select class="select flex-1" id="disc-cus-select" style="max-width:440px; font-weight:600;">
              ${db.customers
                .map((c) => {
                  const lvCnt = D.getCustomerLevels(db, c.id).length;
                  const cnt = D.getRulesForCustomer(db, c.id).length;
                  const baseTag = c.pricingBase === 'standard' ? 'Giá chuẩn' : formatDefaultDiscountText(c);
                  return `<option value="${c.id}" ${c.id === customer.id ? 'selected' : ''}>[${U.escapeHtml(c.code)}] ${U.escapeHtml(c.name)} — ${U.escapeHtml(baseTag)}${lvCnt ? ' • ' + lvCnt + ' mức' : ''}${cnt ? ' • ' + cnt + ' SP riêng' : ''}</option>`;
                })
                .join('')}
            </select>
            <button class="btn btn-outline btn-xs" id="btn-disc-edit-cus">Sửa hồ sơ</button>
          </div>
          <div class="toolbar-group">
            <button class="btn btn-soft-blue btn-sm" id="btn-disc-copy">Sao chép từ khách khác</button>
            <button class="btn btn-outline btn-sm" id="btn-disc-print-quote">In báo giá riêng (A4)</button>
            <button class="btn btn-primary btn-sm" id="btn-disc-go-pos">Lập hóa đơn cho khách này</button>
          </div>
        </div>
      </div>

      <!-- Khung 1: Chế độ nền giá & Điều chỉnh theo Hãng (WINBO/SUMI/YORI) -->
      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title">1. Quy tắc Nền giá &amp; Điều chỉnh theo Hãng cho ${U.escapeHtml(customer.name)}</h3>
            <div class="text-muted" style="font-size:12px;">Áp dụng tự động cho toàn bộ ${allProducts.length.toLocaleString('vi-VN')} mẫu quần áo (trừ các mẫu có gắn mức riêng ở mục 3 bên dưới).</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-save-brand-rules">Lưu quy tắc giá này</button>
        </div>
        <div class="card-body">
          <div class="form-grid mb-3">
            <div class="form-field">
              <label class="form-label">Chế độ tính giá nền</label>
              <select class="select font-semibold" id="dr-cus-base">
                <option value="shop" ${customer.pricingBase !== 'standard' ? 'selected' : ''}>Giá Shop trừ Chiết khấu (Kiểu YORI)</option>
                <option value="standard" ${customer.pricingBase === 'standard' ? 'selected' : ''}>Giá Chuẩn cộng/trừ theo Hãng (Kiểu WINBO / SUMI)</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label">Chiết khấu mặc định (khi không khớp Hãng)</label>
              <div class="flex gap-2">
                <select class="select" id="dr-cus-deftype" style="width:128px;">
                  <option value="amount" ${customer.defaultDiscountType !== 'percent' ? 'selected' : ''}>-VNĐ / cái</option>
                  <option value="percent" ${customer.defaultDiscountType === 'percent' ? 'selected' : ''}>% CK</option>
                </select>
                <input type="text" class="input num text-right font-bold flex-1" id="dr-cus-defval" value="${customer.defaultDiscountType === 'percent' ? Number(customer.defaultDiscount) || 0 : U.formatNum(Number(customer.defaultDiscount) || 0)}" />
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between mb-2" style="flex-wrap:wrap; gap:6px;">
            <span class="form-label" style="margin:0;">Điều chỉnh riêng theo Hãng (+ cộng / − giảm VNĐ mỗi cái):</span>
            <div class="flex gap-1" style="flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-xs" id="btn-dr-toggle-brands">${customer.pricingBase === 'standard' || Object.keys(brandAdj).length > 0 ? '▾ Thu gọn bảng Hãng' : '▸ Mở bảng chỉnh theo từng Hãng'}</button>
            </div>
          </div>

          <div id="dr-brand-panel" class="${customer.pricingBase === 'standard' || Object.keys(brandAdj).length > 0 ? '' : 'hidden'}">
            <div class="flex gap-1 mb-2" style="flex-wrap:wrap;">
              ${BRAND_PRESETS.map((pr) => `<button type="button" class="btn btn-outline btn-xs" data-dr-preset="${pr.key}">${U.escapeHtml(pr.label)}</button>`).join('')}
              <button type="button" class="btn btn-ghost btn-xs text-danger" id="btn-dr-clear-brands">Xóa hết quy tắc Hãng</button>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(126px, 1fr)); gap:8px;">
              ${BRAND_RULE_KEYS.map((bk) => {
                const rawV = brandAdj[bk];
                const disp = rawV !== undefined && rawV !== null && rawV !== '' ? String(rawV) : '';
                return `
                  <div class="summary-box" style="margin-top:0; padding:8px 10px;">
                    <label class="form-label" style="font-size:11.5px; display:block; margin-bottom:4px;">Hãng ${bk}</label>
                    <input type="text" class="input input-sm num text-right font-bold" data-dr-brand="${bk}" value="${U.escapeHtml(disp)}" placeholder="Trống" />
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>

      <!-- Khung 2: Quản lý NHIỀU MỨC CHIẾT KHẤU đặt tên riêng -->
      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title">2. Các mức chiết khấu riêng của ${U.escapeHtml(customer.name)} (${customerLevels.length} mức)</h3>
            <div class="text-muted" style="font-size:12px;">Tạo sẵn nhiều mức (VD: Giảm 10k/cái, Giảm 15k/cái, Sale 10%...) để gắn nhanh cho từng mẫu hoặc chọn ngay lúc lập hóa đơn.</div>
          </div>
          <button class="btn btn-soft-primary btn-sm" id="btn-add-cus-level">+ Thêm mức chiết khấu</button>
        </div>
        <div class="card-body">
          ${
            customerLevels.length === 0
              ? '<div class="text-muted" style="font-size:13px;">Chưa có mức chiết khấu đặt tên riêng. Bấm <strong>"+ Thêm mức chiết khấu"</strong> nếu muốn tạo nhiều mức để chọn nhanh.</div>'
              : `<div class="flex gap-2" style="flex-wrap:wrap;">
                  ${customerLevels
                    .map((lv) => {
                      const usedCount = customerRules.filter((r) => r.levelId === lv.id).length;
                      const valStr =
                        lv.discountType === 'amount'
                          ? `Giảm -${U.formatNum(lv.value)}đ/cái`
                          : lv.discountType === 'markup'
                          ? `Điều chỉnh ${formatSignedMoney(lv.value)}/cái`
                          : `Chiết khấu ${lv.value}%`;
                      return `
                        <div style="border:1px solid rgba(236,72,153,0.34); background:var(--primary-soft); border-radius:11px; padding:10px 13px; min-width:210px; display:flex; flex-direction:column; gap:5px;">
                          <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-main">${U.escapeHtml(lv.name)}</span>
                            <div class="flex gap-1">
                              <button class="btn btn-outline btn-xs" data-edit-level="${lv.id}">Sửa</button>
                              <button class="btn btn-soft-danger btn-xs" data-del-level="${lv.id}">✕</button>
                            </div>
                          </div>
                          <div class="font-bold text-primary" style="font-size:14.5px;">${valStr}</div>
                          <div class="text-muted" style="font-size:11.5px;">Đang gắn cho <strong>${usedCount}</strong> mẫu quần áo</div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>
      </div>

      <!-- Khung 3: Gắn mức chiết khấu / Đặt giá riêng cho từng mẫu quần áo -->
      <div class="card">
        <div class="card-header">
          <div class="toolbar-group">
            <h3 class="card-title" style="margin-right:6px;">3. Giá thực tế &amp; Chiết khấu riêng từng mẫu</h3>
            <input type="text" class="input input-sm input-search" id="disc-prod-search" placeholder="Tìm mã hàng (1BTWB...), tên mẫu..." value="${U.escapeHtml(discState.productSearch)}" />
            <select class="select select-sm" id="disc-brand-filter">
              <option value="all">Tất cả hãng</option>
              ${brands.map((b) => `<option value="${U.escapeHtml(b)}" ${discState.brandFilter === b ? 'selected' : ''}>Hãng ${U.escapeHtml(b)}</option>`).join('')}
            </select>
            <label class="flex items-center gap-2" style="cursor:pointer; font-size:12.5px;">
              <input type="checkbox" id="disc-only-cfg" ${discState.onlyConfigured ? 'checked' : ''} />
              <span>Chỉ hiện mẫu có CK riêng (${new Set(customerRules.map((r) => r.productId)).size}/${allProducts.length})</span>
            </label>
          </div>
          <span class="text-muted" style="font-size:12px;">Đổi ô chọn nhanh là tự lưu ngay</span>
        </div>

        <div class="table-wrap">
          ${
            products.length === 0
              ? '<div class="empty-state"><div class="empty-state-title">Không có mẫu quần áo phù hợp</div><div>Bỏ chọn lọc hoặc nhập thêm mẫu mới.</div></div>'
              : `<table class="table table-compact">
                  <thead>
                    <tr>
                      <th style="width:98px;">Mã hàng</th>
                      <th>Tên quần áo • Hãng • Cái/ri</th>
                      <th class="text-right" style="width:116px;">Giá Chuẩn / Shop</th>
                      <th style="width:205px;">Chọn nhanh mức CK (≥ 1 ri)</th>
                      <th>Giá bán thực tế cho ${U.escapeHtml(customer.code)}</th>
                      <th class="text-right" style="width:128px;">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${pageProducts
                      .map((p) => {
                        const tiers = D.getRulesForCustomerProduct(db, customer.id, p.id);
                        const baseRule = tiers.find((t) => (Number(t.minQty) || 1) === 1);
                        const selectedLevelId = baseRule && baseRule.levelId ? baseRule.levelId : '';
                        const resolved = D.resolveProductDiscount(db, customer.id, p, 1);
                        const brand = String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').toUpperCase();
                        const ppr = Number(p.piecesPerRi) > 0 ? p.piecesPerRi : U.inferPiecesPerRi(p.code, db.settings, false);

                        const tiersHtml =
                          tiers.length === 0
                            ? `<div style="font-size:12.5px;">
                                <span class="badge ${resolved.source === 'customer_brand' ? 'badge-purple' : 'badge-gray'}">${U.escapeHtml(resolved.label)}</span>
                                <span class="text-secondary" style="margin-left:5px;">→ <strong class="text-primary num" style="font-size:14px;">${U.formatVND(resolved.finalUnitPrice)}</strong>/cái</span>
                              </div>`
                            : `<div style="display:flex; flex-direction:column; gap:4px;">
                                ${tiers
                                  .map((r) => {
                                    const eff = D.getEffectiveRuleValues(db, r);
                                    const baseInfo = D.getEffectiveBasePrice(customer, p);
                                    const pr = D.computeUnitPricing(baseInfo.price, eff.discountType, eff.value);
                                    const desc =
                                      eff.discountType === 'percent'
                                        ? `${eff.levelName ? U.escapeHtml(eff.levelName) + ': ' : ''}<strong>${eff.value}%</strong>`
                                        : eff.discountType === 'amount'
                                        ? `${eff.levelName ? U.escapeHtml(eff.levelName) + ': ' : ''}Giảm <strong>${U.formatNum(eff.value)}đ</strong>`
                                        : eff.discountType === 'markup'
                                        ? `${eff.levelName ? U.escapeHtml(eff.levelName) + ': ' : ''}<strong>${formatSignedMoney(eff.value)}</strong>`
                                        : `Giá riêng <strong>${U.formatVND(eff.value)}</strong>`;
                                    return `
                                      <div class="flex items-center justify-between gap-2" style="background:var(--primary-soft); border:1px solid rgba(236,72,153,0.28); border-radius:8px; padding:4px 8px;">
                                        <div style="font-size:12.5px;">
                                          <span class="badge badge-teal">≥ ${U.formatQty(r.minQty)} ri</span>
                                          <span style="margin-left:4px;">${desc}</span>
                                          <span class="text-secondary">→ <strong class="text-primary num">${U.formatVND(pr.finalUnitPrice)}</strong>/cái</span>
                                        </div>
                                        <div class="flex gap-1 nowrap">
                                          <button class="btn btn-outline btn-xs" data-edit-rule="${r.id}" data-prod-id="${p.id}">Sửa</button>
                                          <button class="btn btn-soft-danger btn-xs" data-del-rule="${r.id}">✕</button>
                                        </div>
                                      </div>
                                    `;
                                  })
                                  .join('')}
                              </div>`;

                        return `
                          <tr>
                            <td class="font-mono font-bold text-primary">${U.escapeHtml(p.code)}</td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(p.name)}</div>
                              <div class="text-muted flex gap-1 items-center" style="font-size:11.5px; margin-top:2px;">
                                <span class="fashion-tag size">${ppr} cái/ri</span>
                                <span class="fashion-tag color">${U.escapeHtml(brand)}</span>
                              </div>
                            </td>
                            <td class="text-right num">
                              <div class="font-semibold">${U.formatNum(p.wholesalePrice)}đ</div>
                              ${Number(p.importPrice) > 0 ? `<div class="text-muted" style="font-size:11px;">Chuẩn: ${U.formatNum(p.importPrice)}đ</div>` : ''}
                            </td>
                            <td>
                              <select class="select select-sm" style="width:100%;" data-quick-level-prod="${p.id}">
                                <option value="">— Theo quy tắc khách / Hãng —</option>
                                ${customerLevels
                                  .map(
                                    (lv) => `<option value="${lv.id}" ${selectedLevelId === lv.id ? 'selected' : ''}>${U.escapeHtml(D.formatLevelText(lv))}</option>`
                                  )
                                  .join('')}
                                ${baseRule && !baseRule.levelId ? '<option value="__custom__" selected>(Đang dùng giá/CK riêng)</option>' : ''}
                              </select>
                            </td>
                            <td>${tiersHtml}</td>
                            <td class="text-right nowrap">
                              <button class="btn btn-soft-primary btn-xs" data-add-rule="${p.id}">+ Giá / Bậc riêng</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
        ${buildDiscPager()}
      </div>
    `;

    // Bind Customer & Pricing Rules Section
    container.querySelector('#disc-cus-select').addEventListener('change', (e) => {
      discState.customerId = e.target.value;
      discState.page = 1;
      renderDiscounts(container);
    });
    container.querySelector('#btn-disc-edit-cus').addEventListener('click', () => openCustomerModal(customer.id));

    const drBaseSel = container.querySelector('#dr-cus-base');
    const drDefType = container.querySelector('#dr-cus-deftype');
    const drDefVal = container.querySelector('#dr-cus-defval');
    const drBrandPanel = container.querySelector('#dr-brand-panel');
    const drToggleBrands = container.querySelector('#btn-dr-toggle-brands');

    if (drToggleBrands && drBrandPanel) {
      drToggleBrands.addEventListener('click', () => {
        const willOpen = drBrandPanel.classList.contains('hidden');
        drBrandPanel.classList.toggle('hidden', !willOpen);
        drToggleBrands.textContent = willOpen ? '▾ Thu gọn bảng Hãng' : '▸ Mở bảng chỉnh theo từng Hãng';
      });
    }
    drBaseSel.addEventListener('change', () => {
      if (drBaseSel.value === 'standard' && drBrandPanel && drBrandPanel.classList.contains('hidden')) {
        drBrandPanel.classList.remove('hidden');
        if (drToggleBrands) drToggleBrands.textContent = '▾ Thu gọn bảng Hãng';
      }
    });

    container.querySelectorAll('[data-dr-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = BRAND_PRESETS.find((x) => x.key === btn.dataset.drPreset);
        if (!preset) return;
        drBaseSel.value = preset.base;
        container.querySelectorAll('[data-dr-brand]').forEach((inp) => {
          const bk = inp.dataset.drBrand;
          inp.value = preset.map[bk] !== undefined ? String(preset.map[bk]) : '';
        });
      });
    });

    container.querySelector('#btn-dr-clear-brands').addEventListener('click', () => {
      container.querySelectorAll('[data-dr-brand]').forEach((inp) => (inp.value = ''));
    });

    container.querySelector('#btn-save-brand-rules').addEventListener('click', async () => {
      customer.pricingBase = drBaseSel.value === 'standard' ? 'standard' : 'shop';
      customer.defaultDiscountType = drDefType.value === 'percent' ? 'percent' : 'amount';
      customer.defaultDiscount =
        customer.defaultDiscountType === 'percent'
          ? Math.max(0, Math.min(100, U.parseFloatSafe(drDefVal.value, 0)))
          : Math.max(0, U.parseMoney(drDefVal.value));

      const nextMap = {};
      container.querySelectorAll('[data-dr-brand]').forEach((inp) => {
        const raw = inp.value.trim();
        if (raw !== '') nextMap[inp.dataset.drBrand] = U.parseMoney(raw);
      });
      customer.brandAdjustments = nextMap;
      customer.updatedAt = new Date().toISOString();
      await App.persist();
      App.toast(`Đã lưu quy tắc giá & chiết khấu theo Hãng cho ${customer.name}!`, 'success');
      renderDiscounts(container);
    });

    // Bind Product Filter & Pagination
    const searchEl = container.querySelector('#disc-prod-search');
    U.bindImeSearch(searchEl, (val, meta) => {
      discState.productSearch = val;
      discState.page = 1;
      renderDiscounts(container);
      U.restoreInputFocus(container, '#disc-prod-search', meta);
    });
    container.querySelector('#disc-brand-filter').addEventListener('change', (e) => {
      discState.brandFilter = e.target.value;
      discState.page = 1;
      renderDiscounts(container);
    });
    container.querySelector('#disc-only-cfg').addEventListener('change', (e) => {
      discState.onlyConfigured = e.target.checked;
      discState.page = 1;
      renderDiscounts(container);
    });
    container.querySelectorAll('[data-disc-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        discState.page = parseInt(btn.dataset.discPage, 10) || 1;
        renderDiscounts(container);
      });
    });

    // Levels
    container.querySelector('#btn-add-cus-level').addEventListener('click', () => openLevelModal(customer.id, null));
    container.querySelectorAll('[data-edit-level]').forEach((btn) => {
      btn.addEventListener('click', () => openLevelModal(customer.id, btn.dataset.editLevel));
    });
    container.querySelectorAll('[data-del-level]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        D.deleteCustomerLevel(App.db, customer.id, btn.dataset.delLevel);
        await App.persist();
        App.toast('Đã xóa mức chiết khấu', 'info');
        renderDiscounts(container);
      });
    });

    // Quick level assign
    container.querySelectorAll('[data-quick-level-prod]').forEach((sel) => {
      sel.addEventListener('change', async (e) => {
        const val = e.target.value;
        if (val === '__custom__') return;
        D.assignQuickLevelToProduct(App.db, customer.id, sel.dataset.quickLevelProd, val);
        await App.persist();
        App.toast('Đã cập nhật mức chiết khấu cho mẫu này!', 'success');
        renderDiscounts(container);
      });
    });

    container.querySelector('#btn-disc-copy').addEventListener('click', () => openCopyDiscountsModal(customer.id));
    container.querySelector('#btn-disc-print-quote').addEventListener('click', () => {
      const printList = products.length > 300 ? products.slice(0, 300) : products;
      if (products.length > 300) {
        App.toast(`Đang lọc ${products.length} mẫu — bảng in lấy 300 mẫu đầu tiên (hãy lọc theo Hãng để in gọn hơn).`, 'info');
      }
      const html = SiPro.Print.buildCustomerPriceListHtml(customer, printList, db, { showImages: printList.length <= 80 });
      SiPro.Print.openSimplePrintModal(`Bảng báo giá riêng — ${customer.name}`, html, 'a4');
    });
    container.querySelector('#btn-disc-go-pos').addEventListener('click', () => SiPro.Views.startPosWithCustomer(customer.id));

    container.querySelectorAll('[data-add-rule]').forEach((btn) => {
      btn.addEventListener('click', () => openDiscountRuleModal(customer.id, btn.dataset.addRule, null));
    });
    container.querySelectorAll('[data-edit-rule]').forEach((btn) => {
      btn.addEventListener('click', () => openDiscountRuleModal(customer.id, btn.dataset.prodId, btn.dataset.editRule));
    });
    container.querySelectorAll('[data-del-rule]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        D.deleteRule(App.db, btn.dataset.delRule);
        await App.persist();
        App.toast('Đã xóa mức chiết khấu riêng', 'info');
        renderDiscounts(container);
      });
    });
  }

  function openLevelModal(customerId, levelId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const cus = App.db.customers.find((c) => c.id === customerId);
    if (!cus) return;
    const existing = levelId ? D.findCustomerLevel(App.db, customerId, levelId) : null;
    const nextIdx = D.getCustomerLevels(App.db, customerId).length + 1;

    const bodyHtml = `
      <form id="form-cus-level" class="form-grid">
        <div class="form-field form-full">
          <label class="form-label">Tên mức chiết khấu <span class="req">*</span></label>
          <input type="text" class="input" name="name" required value="${U.escapeHtml(existing ? existing.name : 'Mức ' + nextIdx)}" placeholder="VD: Giảm 10k, Hàng mới -12k, Cộng +2k..." />
        </div>
        <div class="form-field">
          <label class="form-label">Loại chiết khấu / điều chỉnh</label>
          <select class="select" name="discountType" id="lv-type">
            <option value="amount" ${!existing || existing.discountType === 'amount' ? 'selected' : ''}>Giảm tiền cố định (-VNĐ / cái)</option>
            <option value="percent" ${existing && existing.discountType === 'percent' ? 'selected' : ''}>Phần trăm (%)</option>
            <option value="markup" ${existing && existing.discountType === 'markup' ? 'selected' : ''}>Cộng / Trừ từ giá nền (+/-VNĐ / cái)</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">Giá trị <span class="req">*</span></label>
          <input type="text" class="input num font-bold" name="value" required value="${existing ? (existing.discountType === 'percent' ? existing.value : existing.discountType === 'markup' ? String(existing.value) : U.formatNum(existing.value)) : '10.000'}" />
        </div>
      </form>
      ${existing ? '<div class="form-hint mt-2">Khi bạn sửa mức này, tất cả các mẫu đang gắn với mức này sẽ tự động cập nhật theo giá trị mới.</div>' : ''}
    `;

    App.openModal({
      title: existing ? `Sửa mức chiết khấu — ${cus.name}` : `Thêm mức chiết khấu cho ${cus.name}`,
      size: 'sm',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="submit" form="form-cus-level" class="btn btn-primary">Lưu mức chiết khấu</button>
      `,
      onOpen: (modalEl) => {
        modalEl.querySelector('#form-cus-level').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const type = fd.get('discountType');
          const val = type === 'percent' ? U.parseFloatSafe(fd.get('value'), 0) : U.parseMoney(fd.get('value'));
          D.upsertCustomerLevel(App.db, customerId, {
            id: existing ? existing.id : null,
            name: fd.get('name'),
            discountType: type,
            value: val,
          });
          await App.persist();
          App.closeModal();
          App.toast('Đã lưu mức chiết khấu cho khách hàng!', 'success');
          App.renderCurrentView();
        });
      },
    });
  }

  function openDiscountRuleModal(customerId, productId, ruleId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const db = App.db;

    const customer = db.customers.find((c) => c.id === customerId);
    const product = db.products.find((p) => p.id === productId);
    if (!customer || !product) return;

    const baseInfo = D.getEffectiveBasePrice(customer, product);
    const customerLevels = D.getCustomerLevels(db, customerId);
    const editing = ruleId ? db.customerDiscounts.find((r) => r.id === ruleId) : null;
    const existingTiers = D.getRulesForCustomerProduct(db, customerId, productId);

    let suggestedMinQty = 1;
    if (!editing && existingTiers.length > 0) {
      const maxExisting = Math.max(...existingTiers.map((t) => Number(t.minQty) || 1));
      suggestedMinQty = maxExisting < 5 ? 5 : maxExisting + 5;
    }

    const effEdit = editing ? D.getEffectiveRuleValues(db, editing) : null;
    const initLevelId = editing && editing.levelId ? editing.levelId : '';
    const initType = effEdit ? effEdit.discountType : 'amount';
    const initVal = effEdit ? effEdit.value : 10000;
    const initMinQty = editing ? editing.minQty : suggestedMinQty;

    const bodyHtml = `
      <div class="summary-box mb-3" style="margin-top:0;">
        <div class="flex items-center gap-3">
          ${U.productThumbHtml(product)}
          <div class="flex-1">
            <div class="font-bold">${U.escapeHtml(product.name)} <span class="font-mono text-muted">(${U.escapeHtml(product.code)})</span></div>
            <div style="font-size:13px;">
              Khách: <strong>${U.escapeHtml(customer.name)}</strong> •
              ${U.escapeHtml(baseInfo.baseLabel)}: <strong class="text-primary num">${U.formatVND(baseInfo.price)}/cái</strong>
              ${baseInfo.baseType === 'standard' ? ` (Giá Shop: ${U.formatNum(baseInfo.shopPrice)}đ)` : ''}
            </div>
          </div>
        </div>
      </div>

      <form id="form-disc-rule" class="form-grid">
        ${
          customerLevels.length > 0
            ? `<div class="form-field form-full">
                <label class="form-label">Chọn từ các mức chiết khấu của khách (hoặc nhập tùy chỉnh bên dưới)</label>
                <select class="select" name="levelId" id="dr-level">
                  <option value="">— Tự nhập mức chiết khấu / giá riêng —</option>
                  ${customerLevels
                    .map((lv) => `<option value="${lv.id}" ${initLevelId === lv.id ? 'selected' : ''}>${U.escapeHtml(D.formatLevelText(lv))}</option>`)
                    .join('')}
                </select>
              </div>`
            : ''
        }

        <div class="form-field">
          <label class="form-label">Hình thức tính giá riêng <span class="req">*</span></label>
          <select class="select" name="discountType" id="dr-type">
            <option value="amount" ${initType === 'amount' ? 'selected' : ''}>Giảm tiền cố định (-VNĐ / cái)</option>
            <option value="fixed_price" ${initType === 'fixed_price' ? 'selected' : ''}>Đặt đơn giá riêng (VNĐ / cái)</option>
            <option value="markup" ${initType === 'markup' ? 'selected' : ''}>Cộng / Trừ từ ${U.escapeHtml(baseInfo.baseLabel)} (+/-VNĐ)</option>
            <option value="percent" ${initType === 'percent' ? 'selected' : ''}>Chiết khấu theo phần trăm (%)</option>
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" id="dr-val-label">Giá trị <span class="req">*</span></label>
          <input type="text" class="input num font-bold" name="value" id="dr-value" required value="${initType === 'percent' ? initVal : initType === 'markup' ? String(initVal) : U.formatNum(initVal)}" />
        </div>

        <div class="form-field">
          <label class="form-label">Áp dụng từ số ri tối thiểu (≥ Số ri)</label>
          <input type="number" step="any" min="1" class="input num" name="minQty" value="${initMinQty}" required />
          <span class="form-hint">Để <strong>1</strong> nếu áp dụng mọi đơn; nhập <strong>3, 5, 10...</strong> nếu mua nhiều ri giá tốt hơn.</span>
        </div>

        <div class="form-field">
          <label class="form-label">Ghi chú (tùy chọn)</label>
          <input type="text" class="input" name="note" value="${U.escapeHtml(editing ? editing.note || '' : '')}" placeholder="VD: Lấy từ 5 ri trở lên..." />
        </div>

        <div class="form-field form-full">
          <div class="alert-banner alert-teal" style="margin-bottom:0;" id="dr-live-preview"></div>
        </div>
      </form>
    `;

    App.openModal({
      title: editing ? 'Sửa quy tắc giá riêng cho mẫu' : 'Thêm giá / chiết khấu riêng cho mẫu',
      size: 'md',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="submit" form="form-disc-rule" class="btn btn-primary">Lưu mức chiết khấu</button>
      `,
      onOpen: (modalEl) => {
        const levelEl = modalEl.querySelector('#dr-level');
        const typeEl = modalEl.querySelector('#dr-type');
        const valEl = modalEl.querySelector('#dr-value');
        const valLabel = modalEl.querySelector('#dr-val-label');
        const previewEl = modalEl.querySelector('#dr-live-preview');

        const updatePreview = () => {
          const t = typeEl.value;
          if (t === 'percent') valLabel.innerHTML = 'Phần trăm chiết khấu (%) <span class="req">*</span>';
          else if (t === 'amount') valLabel.innerHTML = 'Số tiền giảm mỗi cái (VNĐ) <span class="req">*</span>';
          else if (t === 'markup') valLabel.innerHTML = `Cộng / Trừ mỗi cái (+/-VNĐ) <span class="req">*</span>`;
          else valLabel.innerHTML = 'Đơn giá bán riêng mỗi cái (VNĐ) <span class="req">*</span>';

          const numVal = t === 'percent' ? U.parseFloatSafe(valEl.value, 0) : U.parseMoney(valEl.value);
          const pr = D.computeUnitPricing(baseInfo.price, t, numVal);
          previewEl.innerHTML = `
            <div>
              ${U.escapeHtml(baseInfo.baseLabel)}: <strong>${U.formatVND(baseInfo.price)}</strong> →
              Đơn giá bán cho khách này: <strong style="font-size:15px;">${U.formatVND(pr.finalUnitPrice)}/cái</strong>
            </div>
          `;
        };

        if (levelEl) {
          levelEl.addEventListener('change', () => {
            const lv = D.findCustomerLevel(db, customerId, levelEl.value);
            if (lv) {
              typeEl.value = lv.discountType;
              valEl.value = lv.discountType === 'percent' ? lv.value : lv.discountType === 'markup' ? String(lv.value) : U.formatNum(lv.value);
              updatePreview();
            }
          });
        }

        typeEl.addEventListener('change', () => {
          if (levelEl) levelEl.value = '';
          if (typeEl.value === 'fixed_price' && !editing) {
            valEl.value = U.formatNum(baseInfo.price);
          }
          updatePreview();
        });
        valEl.addEventListener('input', () => {
          if (levelEl) levelEl.value = '';
          updatePreview();
        });
        updatePreview();

        modalEl.querySelector('#form-disc-rule').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const lvlId = levelEl ? levelEl.value : '';
          const t = fd.get('discountType');
          const v = t === 'percent' ? U.parseFloatSafe(fd.get('value'), 0) : U.parseMoney(fd.get('value'));
          const mq = Math.max(1, U.parseFloatSafe(fd.get('minQty'), 1));
          const note = String(fd.get('note') || '').trim();

          D.upsertRule(App.db, {
            id: editing ? editing.id : null,
            customerId,
            productId,
            minQty: mq,
            levelId: lvlId || null,
            discountType: t,
            value: v,
            note,
          });
          await App.persist();
          App.closeModal();
          App.toast('Đã lưu mức chiết khấu riêng!', 'success');
          App.renderCurrentView();
        });
      },
    });
  }

  function openCopyDiscountsModal(targetCustomerId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const db = App.db;

    const target = db.customers.find((c) => c.id === targetCustomerId);
    const others = db.customers.filter((c) => c.id !== targetCustomerId);
    if (!target || others.length === 0) {
      App.toast('Cần có ít nhất 2 khách hàng để sao chép bảng chiết khấu', 'info');
      return;
    }

    const bodyHtml = `
      <div class="mb-3">
        Sao chép chế độ giá nền, điều chỉnh theo Hãng, các mức chiết khấu và bảng chiết khấu sản phẩm sang: <strong>${U.escapeHtml(target.name)}</strong>
      </div>
      <div class="form-field mb-3">
        <label class="form-label">Chọn khách hàng nguồn để sao chép</label>
        <select class="select" id="copy-disc-from">
          ${others
            .map((c) => {
              const lv = D.getCustomerLevels(db, c.id).length;
              const cnt = D.getRulesForCustomer(db, c.id).length;
              return `<option value="${c.id}">[${U.escapeHtml(c.code)}] ${U.escapeHtml(c.name)} (${lv} mức • ${cnt} SP)</option>`;
            })
            .join('')}
        </select>
      </div>
      <label class="flex items-center gap-2" style="cursor:pointer;">
        <input type="checkbox" id="copy-disc-replace" checked />
        <span>Thay thế quy tắc cũ của ${U.escapeHtml(target.name)} bằng khách nguồn</span>
      </label>
    `;

    App.openModal({
      title: 'Sao chép bảng giá & chiết khấu từ khách khác',
      size: 'sm',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="button" class="btn btn-primary" id="btn-do-copy-disc">Sao chép ngay</button>
      `,
      onOpen: (modalEl) => {
        modalEl.querySelector('#btn-do-copy-disc').addEventListener('click', async () => {
          const fromId = modalEl.querySelector('#copy-disc-from').value;
          const replace = modalEl.querySelector('#copy-disc-replace').checked;
          const count = D.copyRulesBetweenCustomers(App.db, fromId, targetCustomerId, replace);
          await App.persist();
          App.closeModal();
          App.toast(`Đã sao chép quy tắc giá, hãng & ${count} dòng sản phẩm sang ${target.name}!`, 'success');
          App.renderCurrentView();
        });
      },
    });
  }

  function openDiscountsForCustomer(customerId) {
    if (customerId) {
      discState.customerId = customerId;
      discState.page = 1;
    }
    SiPro.App.navigate('discounts');
  }

  SiPro.Views.renderCustomers = renderCustomers;
  SiPro.Views.renderDiscounts = renderDiscounts;
  SiPro.Views.openCustomerModal = openCustomerModal;
  SiPro.Views.openDiscountsForCustomer = openDiscountsForCustomer;
})(window);
