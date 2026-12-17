/**
 * Sỉ Thời Trang 6.0 - Màn hình Lập Hóa Đơn Bán Sỉ Quần Áo Theo RI
 * Công thức chuẩn thực tế: Thành tiền = Số ri × Cái/ri × Đơn giá (kèm cột Giá Shop, CK theo khách/hãng/mẫu, CK thêm/cái, Tổng ri & Công nợ tức thời)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  function createFreshDraft() {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const prefix = (db && db.settings && db.settings.invoicePrefix) || 'HD';
    return {
      editingDraftId: null,
      code: db ? U.nextCode(prefix, db.invoices || [], 'code', 4) : 'HD0001',
      date: U.toDateTimeLocalValue(new Date()),
      customerId: db && db.customers && db.customers[0] ? db.customers[0].id : '',
      items: [],
      extraDiscountPerPiece: 0, // Giống ô K12 (Nhập chiết khấu VNĐ/cái) trong YORI24.xlsm
      extraDiscountType: 'amount',
      extraDiscountValue: 0,
      shippingFee: 0,
      paidAmount: 0,
      paidTouched: false,
      paymentMethod: 'cash',
      note: '',
    };
  }

  let draft = null;
  let searchQuery = '';
  let customerSearch = '';
  let showExtraOptions = false;

  function ensureDraft() {
    const db = SiPro.App.db;
    const U = SiPro.Utils;
    if (!draft) {
      draft = createFreshDraft();
    } else {
      if (draft.customerId && !db.customers.some((c) => c.id === draft.customerId)) {
        draft.customerId = db.customers[0] ? db.customers[0].id : '';
      }
      // Nếu đơn mới chưa có dòng nào mà mã phiếu bị trùng (VD: vừa nhập Excel) -> tự cấp mã mới & giờ hiện tại
      if (!draft.editingDraftId && draft.items.length === 0) {
        const exists = (db.invoices || []).some((i) => String(i.code || '').toUpperCase() === String(draft.code || '').toUpperCase());
        if (exists) {
          const prefix = (db && db.settings && db.settings.invoicePrefix) || 'HD';
          draft.code = U.nextCode(prefix, db.invoices || [], 'code', 4);
        }
        draft.date = U.toDateTimeLocalValue(new Date());
      }
    }
    return draft;
  }

  function recalcLineItem(item, db, customerId, reResolveAuto) {
    const D = SiPro.Discounts;
    const prod = db.products.find((p) => p.id === item.productId);
    const ri = Math.max(0, Number(item.ri !== undefined ? item.ri : item.qty) || 0);
    const ppr = Math.max(1, Number(item.piecesPerRi) || 1);
    item.ri = ri;
    item.qty = ri;
    item.piecesPerRi = ppr;
    item.totalPieces = Math.round(ri * ppr * 100) / 100;

    if (reResolveAuto && !item.manualOverride && prod) {
      const resolved = D.resolveProductDiscount(db, customerId, prod, ri);
      item.baseType = resolved.baseType;
      item.unitPrice = resolved.basePrice;
      item.shopPrice = resolved.shopPrice;
      item.levelId = resolved.levelId || null;
      item.discountType = resolved.discountType;
      item.discountValue = resolved.discountValue;
      item.discountSource = resolved.source;
      item.discountLabel = resolved.label;
      item.unitDiscount = resolved.unitDiscount;
      item.finalUnitPrice = resolved.finalUnitPrice;
      item.allTiers = resolved.allTiers;
      item.nextTier = resolved.nextTier;
    } else {
      const pricing = D.computeUnitPricing(item.unitPrice, item.discountType, item.discountValue);
      item.unitDiscount = pricing.unitDiscount;
      item.finalUnitPrice = pricing.finalUnitPrice;
      if (prod) {
        const resolved = D.resolveProductDiscount(db, customerId, prod, ri);
        item.allTiers = resolved.allTiers;
        item.nextTier = resolved.nextTier;
      }
      if (item.manualOverride) {
        const lvl = item.levelId ? D.findCustomerLevel(db, customerId, item.levelId) : null;
        if (lvl) {
          item.discountSource = 'customer_level';
          item.discountLabel = D.formatLevelText(lvl);
        } else {
          item.discountSource = 'manual';
          item.discountLabel = 'Chỉnh tay';
        }
      }
    }
    item.lineTotal = Math.round(item.totalPieces * (Number(item.finalUnitPrice) || 0));
  }

  function recalcAllItems(reResolveAuto) {
    const db = SiPro.App.db;
    for (const item of draft.items) {
      recalcLineItem(item, db, draft.customerId, reResolveAuto);
    }
  }

  function computeTotals() {
    const db = SiPro.App.db;
    const S = SiPro.Storage;
    let totalRi = 0;
    let totalPieces = 0;
    let subtotalBeforeDiscount = 0;
    let afterItemDiscount = 0;

    for (const it of draft.items) {
      const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
      const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
      const pieces = Math.round(ri * ppr * 100) / 100;
      const shopOrBase = Number(it.shopPrice) > 0 ? Number(it.shopPrice) : Number(it.unitPrice) || 0;
      totalRi += ri;
      totalPieces += pieces;
      subtotalBeforeDiscount += Math.round(pieces * shopOrBase);
      afterItemDiscount += Number(it.lineTotal) || 0;
    }
    totalRi = Math.round(totalRi * 100) / 100;
    totalPieces = Math.round(totalPieces * 100) / 100;

    const itemDiscountTotal = Math.max(0, subtotalBeforeDiscount - afterItemDiscount);
    const extraPerPieceVal = Math.max(0, Math.round(Number(draft.extraDiscountPerPiece) || 0));
    const extraPerPieceAmount = Math.min(afterItemDiscount, Math.round(totalPieces * extraPerPieceVal));
    const afterPerPiece = Math.max(0, afterItemDiscount - extraPerPieceAmount);

    let extraOrderAmount = 0;
    if (draft.extraDiscountType === 'percent') {
      const pct = Math.max(0, Math.min(100, Number(draft.extraDiscountValue) || 0));
      extraOrderAmount = Math.round((afterPerPiece * pct) / 100);
    } else {
      extraOrderAmount = Math.min(afterPerPiece, Math.max(0, Math.round(Number(draft.extraDiscountValue) || 0)));
    }
    const extraDiscountAmount = extraPerPieceAmount + extraOrderAmount;

    const shippingFee = Math.max(0, Math.round(Number(draft.shippingFee) || 0));
    const grandTotal = Math.max(0, afterItemDiscount - extraDiscountAmount + shippingFee);
    const previousDebt = draft.customerId ? S.getCustomerDebt(db, draft.customerId) : 0;
    const paidAmount = Math.max(0, Math.round(Number(draft.paidAmount) || 0));
    const remainingInvoiceAmount = Math.max(0, grandTotal - paidAmount);
    const newTotalDebt = previousDebt + grandTotal - paidAmount;

    return {
      totalRi,
      totalPieces,
      subtotalBeforeDiscount,
      itemDiscountTotal,
      afterItemDiscount,
      extraPerPieceVal,
      extraPerPieceAmount,
      extraOrderAmount,
      extraDiscountAmount,
      shippingFee,
      grandTotal,
      previousDebt,
      paidAmount,
      remainingInvoiceAmount,
      newTotalDebt,
    };
  }

  function addProductToDraft(productId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const prod = db.products.find((p) => p.id === productId);
    if (!prod) return;

    const existing = draft.items.find((it) => it.productId === productId);
    if (existing) {
      existing.ri = (Number(existing.ri) || 0) + 1;
      existing.qty = existing.ri;
      recalcLineItem(existing, db, draft.customerId, true);
    } else {
      const ppr =
        Number(prod.piecesPerRi) > 0
          ? Math.round(Number(prod.piecesPerRi))
          : U.inferPiecesPerRi(prod.code, db.settings);
      const item = {
        productId: prod.id,
        productCode: prod.code,
        productName: prod.name,
        brand: prod.brand || prod.category || U.detectBrand(prod.name, prod.code),
        unit: prod.unit || 'Cái',
        image: prod.image || '',
        ri: 1,
        qty: 1,
        piecesPerRi: ppr,
        totalPieces: ppr,
        shopPrice: Math.round(Number(prod.wholesalePrice) || 0),
        unitPrice: Math.round(Number(prod.wholesalePrice) || 0),
        baseType: 'shop',
        discountType: 'amount',
        discountValue: 0,
        discountSource: 'none',
        discountLabel: '',
        unitDiscount: 0,
        finalUnitPrice: Math.round(Number(prod.wholesalePrice) || 0),
        lineTotal: 0,
        variantNote: '',
        manualOverride: false,
      };
      recalcLineItem(item, db, draft.customerId, true);
      draft.items.push(item);
    }

    searchQuery = '';
    App.renderCurrentView();
    const searchEl = document.getElementById('pos-prod-search');
    if (searchEl) searchEl.focus();
  }

  function describeCustomerPricingMode(customer) {
    const U = SiPro.Utils;
    if (!customer) return '';
    if (customer.pricingBase === 'standard') {
      const adjEntries = Object.entries(customer.brandAdjustments || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined);
      if (adjEntries.length === 0) return 'Áp Giá Chuẩn (+0đ)';
      return (
        'Giá Chuẩn (' +
        adjEntries
          .map(([b, v]) => `${b}: ${Number(v) >= 0 ? '+' : '-'}${U.formatNum(Math.abs(Number(v)))}đ`)
          .join(', ') +
        ')'
      );
    }
    const def = Number(customer.defaultDiscount) || 0;
    const defTxt =
      def > 0
        ? customer.defaultDiscountType === 'percent'
          ? `CK ${def}% từ Giá Shop`
          : `Trừ -${U.formatNum(def)}đ/cái từ Giá Shop`
        : 'Theo Giá Shop';
    return defTxt;
  }

  function renderPos(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const D = SiPro.Discounts;
    const db = App.db;

    ensureDraft();
    recalcAllItems(true);
    const totals = computeTotals();
    const customer = db.customers.find((c) => c.id === draft.customerId) || null;
    const customerLevels = customer ? D.getCustomerLevels(db, customer.id) : [];
    const cusRulesCount = customer ? D.getRulesForCustomer(db, customer.id).length : 0;
    const overLimit = customer && customer.creditLimit > 0 && totals.newTotalDebt > customer.creditLimit;
    const hasExtra = (Number(draft.extraDiscountPerPiece) || 0) > 0 || (Number(draft.extraDiscountValue) || 0) > 0 || (Number(draft.shippingFee) || 0) > 0;
    const extraOpen = showExtraOptions || hasExtra;

    const findProductMatches = (rawQ) => {
      const qn = U.normalizeText(rawQ);
      if (!qn) return [];
      const exactOrPrefix = [];
      const contains = [];
      for (let i = 0; i < db.products.length; i++) {
        const p = db.products[i];
        const codeNorm = U.normalizeText(p.code);
        if (codeNorm.startsWith(qn)) {
          exactOrPrefix.push(p);
          if (exactOrPrefix.length >= 15) break;
        } else if (contains.length < 15) {
          const hay = U.normalizeText(`${p.code} ${p.name} ${p.brand || ''} ${p.category || ''} ${p.colors || ''}`);
          if (hay.includes(qn)) contains.push(p);
        }
      }
      return exactOrPrefix.concat(contains).slice(0, 15);
    };

    const buildCustomerOptionsHtml = (filterTxt) => {
      const fq = U.normalizeText(filterTxt);
      const list = (db.customers || []).filter(
        (c) => c.id === draft.customerId || !fq || U.normalizeText(`${c.code} ${c.name} ${c.phone || ''}`).includes(fq)
      );
      return (
        '<option value="">— Chọn khách sỉ / đại lý —</option>' +
        list
          .map((c) => {
            const d = S.getCustomerDebt(db, c.id);
            const modeStr =
              c.pricingBase === 'standard'
                ? 'Giá chuẩn'
                : Number(c.defaultDiscount) > 0
                ? c.defaultDiscountType === 'percent'
                  ? `CK ${c.defaultDiscount}%`
                  : `-${U.formatNum(c.defaultDiscount)}đ`
                : 'Giá shop';
            return `<option value="${c.id}" ${c.id === draft.customerId ? 'selected' : ''}>[${U.escapeHtml(c.code)}] ${U.escapeHtml(c.name)} (${modeStr} | Nợ: ${U.formatNum(d)}đ)</option>`;
          })
          .join('')
      );
    };

    container.innerHTML = `
      ${
        draft.editingDraftId
          ? `<div class="alert-banner alert-warn">
              <div>Đang chỉnh sửa bản nháp hóa đơn <strong>${U.escapeHtml(draft.code)}</strong>. Lưu hoặc In để chốt công nợ.</div>
              <button class="btn btn-outline btn-xs" id="pos-btn-new-blank">Tạo hóa đơn mới khác</button>
            </div>`
          : ''
      }

      <div class="pos-layout">
        <!-- Cột trái: Bước 1 Chọn khách + Bước 2 Chọn hàng -->
        <div style="display:flex; flex-direction:column; gap:14px; min-width:0;">
          <!-- Bước 1: Chọn khách hàng -->
          <div class="card">
            <div class="card-body" style="padding:14px 16px;">
              <div class="flex items-center justify-between gap-2 mb-2" style="flex-wrap:wrap;">
                <label class="form-label" style="margin:0; font-size:13.5px;">Bước 1. Chọn khách hàng <span class="req">*</span></label>
                <div class="flex gap-2">
                  ${customer ? `<button class="btn btn-soft-primary btn-xs" id="pos-btn-cus-disc">% Bảng giá &amp; CK riêng (${customerLevels.length} mức • ${cusRulesCount} mẫu)</button>` : ''}
                  <button class="btn btn-outline btn-xs" id="pos-btn-add-cus">+ Thêm khách mới</button>
                </div>
              </div>

              <div class="flex gap-2" style="flex-wrap:wrap;">
                ${
                  (db.customers || []).length > 6
                    ? `<input type="text" class="input input-sm" id="pos-cus-filter" style="width:190px;" placeholder="Lọc nhanh mã/tên KH..." value="${U.escapeHtml(customerSearch)}" />`
                    : ''
                }
                <select class="select flex-1" id="pos-customer-select" style="min-width:160px; font-weight:600;">
                  ${buildCustomerOptionsHtml(customerSearch)}
                </select>
              </div>

              ${
                customer
                  ? `<div class="mt-2" style="font-size:12.5px; background:var(--bg-subtle); padding:8px 10px; border-radius:8px; border:1px solid var(--border); display:flex; flex-direction:column; gap:6px;">
                      <div class="flex items-center justify-between gap-3" style="flex-wrap:wrap;">
                        <div>
                          <span class="badge ${customer.pricingBase === 'standard' ? 'badge-purple' : 'badge-teal'}">${U.escapeHtml(describeCustomerPricingMode(customer))}</span>
                          ${customer.phone ? ` • <span class="text-secondary">ĐT:</span> <strong>${U.escapeHtml(customer.phone)}</strong>` : ''}
                          ${customer.address ? ` • <span class="text-secondary">${U.escapeHtml(customer.address)}</span>` : ''}
                        </div>
                        <span class="badge ${totals.previousDebt > 0 ? 'badge-red' : 'badge-green'}">Nợ cũ: ${U.formatVND(totals.previousDebt)}</span>
                      </div>
                      ${
                        customerLevels.length > 0
                          ? `<div class="flex items-center gap-1" style="flex-wrap:wrap;">
                              <span class="text-secondary" style="margin-right:3px;">Mức CK chọn nhanh:</span>
                              ${customerLevels.map((lv) => `<span class="badge badge-teal">${U.escapeHtml(D.formatLevelText(lv))}</span>`).join('')}
                            </div>`
                          : ''
                      }
                    </div>`
                  : ''
              }
            </div>
          </div>

          <!-- 2. Bảng mẫu quần áo trên hóa đơn (Số ri × Cái/ri × Đơn giá) -->
          <div class="card">
            <div class="card-header">
              <div class="flex items-center gap-2" style="flex-wrap:wrap;">
                <h3 class="card-title">2. Danh sách hàng trên hóa đơn (${draft.items.length} dòng)</h3>
                ${
                  draft.items.length > 0
                    ? `<span class="badge badge-teal" id="pos-hdr-ri-badge">Tổng: ${U.formatQty(totals.totalRi)} ri (${U.formatQty(totals.totalPieces)} cái)</span>`
                    : ''
                }
              </div>
              <div class="flex gap-2">
                <button class="btn btn-outline btn-xs" id="pos-btn-add-prod">+ Tạo nhanh mã hàng</button>
                <button class="btn btn-soft-danger btn-xs" id="pos-btn-clear-all" title="Xóa trắng lập hóa đơn mới">Xóa trắng đơn</button>
              </div>
            </div>
            <div class="card-body" style="padding:14px 16px;">
              <div class="pos-search-wrap mb-3">
                <div class="flex gap-2">
                  <input
                    type="text"
                    class="input flex-1 font-mono"
                    id="pos-prod-search"
                    autocomplete="off"
                    placeholder="Bước 2: Gõ MÃ HÀNG (VD: 1BTWB401, 1BG2401...) hoặc TÊN QUẦN ÁO rồi bấm Enter..."
                    value="${U.escapeHtml(searchQuery)}"
                  />
                </div>
                <div id="pos-search-host"></div>
              </div>

              <div class="table-wrap" style="border:1px solid var(--border); border-radius:9px;">
                ${
                  draft.items.length === 0
                    ? `<div class="empty-state" style="padding:36px 16px;">
                        <div class="empty-state-title">Chưa có mã hàng nào trên hóa đơn</div>
                        <div>Gõ <strong>Mã hàng</strong> (VD: <code>1BTWB401</code>) ở ô phía trên rồi bấm <strong>Enter</strong>. Phần mềm tự điền <strong>Cái/ri</strong> (1→8, 2→6, 3→5, 4→4, 5→7, 6→10, 7→3), <strong>Giá Shop</strong> và <strong>Đơn giá riêng</strong> của khách!</div>
                      </div>`
                    : `<table class="table table-compact pos-table">
                        <thead>
                          <tr>
                            <th style="width:26px;" class="text-center">#</th>
                            <th>Mã hàng &amp; Tên quần áo</th>
                            <th style="width:70px;" class="text-center">Số ri</th>
                            <th style="width:58px;" class="text-center">Cái/ri</th>
                            <th style="width:174px;">Giá nền &amp; Chiết khấu</th>
                            <th style="width:94px;" class="text-right">Đơn giá</th>
                            <th style="width:102px;" class="text-right">Thành tiền</th>
                            <th style="width:26px;"></th>
                          </tr>
                        </thead>
                        <tbody>
                          ${draft.items
                            .map((it, idx) => {
                              const prod = db.products.find((p) => p.id === it.productId);
                              const imgObj = prod || { image: it.image, name: it.productName };
                              const isStdBase = it.baseType === 'standard';
                              const baseRefHtml = isStdBase
                                ? `<div style="font-size:11px; margin-bottom:3px; display:flex; justify-content:space-between; gap:6px;">
                                    <span class="text-secondary">Chuẩn: <strong>${U.formatNum(it.unitPrice)}đ</strong></span>
                                    ${it.shopPrice > 0 ? `<span class="text-muted">Shop: ${U.formatNum(it.shopPrice)}đ</span>` : ''}
                                  </div>`
                                : `<div style="font-size:11px; margin-bottom:3px;">
                                    <span class="text-secondary">Giá shop: <strong>${it.shopPrice > 0 ? U.formatNum(it.shopPrice) + 'đ' : '—'}</strong></span>
                                  </div>`;

                              const sourceBadge =
                                it.discountSource === 'customer_product' || it.discountSource === 'customer_level'
                                  ? `<span class="badge badge-teal">${U.escapeHtml(it.discountLabel)}</span>`
                                  : it.discountSource === 'customer_brand' || it.discountSource === 'customer_standard'
                                  ? `<span class="badge badge-purple">${U.escapeHtml(it.discountLabel)}</span>`
                                  : it.discountSource === 'customer_default'
                                  ? `<span class="badge badge-blue">${U.escapeHtml(it.discountLabel)}</span>`
                                  : it.discountSource === 'manual'
                                  ? `<span class="badge badge-amber">Chỉnh tay</span>`
                                  : `<span class="badge badge-gray">Giá shop</span>`;

                              const nextHint =
                                it.nextTier && !it.manualOverride
                                  ? `<div style="margin-top:3px;"><button type="button" class="btn-ghost" style="border:none; padding:0; font-size:11px; color:var(--primary); cursor:pointer; text-align:left; text-decoration:underline;" data-apply-tier="${idx}" data-tier-qty="${it.nextTier.minQty}">Gợi ý: ≥ ${U.formatQty(it.nextTier.minQty)} ri → ${U.escapeHtml(D.formatRuleLabel(it.nextTier, it.unit, db))}</button></div>`
                                  : '';

                              const saveRuleBtn =
                                customer && it.manualOverride
                                  ? `<button type="button" class="btn btn-soft-primary btn-xs" style="margin-top:4px;" data-save-rule="${idx}" title="Lưu mức này thành chiết khấu riêng cho khách hàng để lần sau tự áp dụng">Lưu gắn mẫu này</button>`
                                  : '';

                              const levelSelectHtml =
                                customerLevels.length > 0
                                  ? `<select class="select select-sm mb-1" style="width:100%; font-size:11.5px; padding:3px 6px; background:var(--primary-soft); border-color:rgba(219,39,119,0.28);" data-item-level="${idx}">
                                      <option value="">— Chọn nhanh mức CK —</option>
                                      ${customerLevels
                                        .map(
                                          (lv) => `<option value="${lv.id}" ${it.levelId === lv.id ? 'selected' : ''}>${U.escapeHtml(D.formatLevelText(lv))}</option>`
                                        )
                                        .join('')}
                                    </select>`
                                  : '';

                              return `
                                <tr>
                                  <td class="text-center text-muted font-mono">${idx + 1}</td>
                                  <td>
                                    <div class="flex items-center gap-2">
                                      ${U.productThumbHtml(imgObj, 'prod-thumb-sm')}
                                      <div class="flex-1" style="min-width:130px;">
                                        <div class="font-mono font-bold text-primary" style="font-size:12px;">
                                          ${U.escapeHtml(it.productCode)}
                                          ${it.brand ? `<span class="fashion-tag color" style="margin-left:4px;">${U.escapeHtml(it.brand)}</span>` : ''}
                                        </div>
                                        <div class="font-semibold" style="line-height:1.25; font-size:12.5px;">${U.escapeHtml(it.productName)}</div>
                                        <input
                                          type="text"
                                          class="input input-sm"
                                          style="margin-top:3px; font-size:11px; padding:2px 6px; width:100%;"
                                          data-item-variant="${idx}"
                                          value="${U.escapeHtml(it.variantNote || '')}"
                                          placeholder="Ghi chú (màu, size, giao...)..."
                                        />
                                      </div>
                                    </div>
                                  </td>
                                  <td>
                                    <input type="number" step="any" min="0.1" class="input input-sm num text-center font-bold" style="width:100%; padding:5px 4px;" data-item-ri="${idx}" value="${it.ri}" title="Nhập Số ri rồi bấm Enter để thêm mẫu tiếp theo" />
                                    <div class="text-muted text-center num" style="font-size:10.5px; margin-top:2px;" data-item-pieces="${idx}">= ${U.formatQty(it.totalPieces)} cái</div>
                                  </td>
                                  <td>
                                    <input type="number" step="1" min="1" class="input input-sm num text-center" style="width:100%; padding:5px 4px;" data-item-ppr="${idx}" value="${it.piecesPerRi}" title="Số cái trên 1 ri (tự điền theo đầu mã 1=8, 2=6, 3=5, 4=4, 5=7, 6=10, 7=3)" />
                                  </td>
                                  <td>
                                    <div data-item-baseref="${idx}">${baseRefHtml}</div>
                                    ${levelSelectHtml}
                                    <div class="flex gap-1">
                                      <select class="select select-sm" style="width:66px; padding:3px 4px; font-size:11.5px;" data-item-dtype="${idx}">
                                        <option value="amount" ${it.discountType === 'amount' ? 'selected' : ''}>-VNĐ</option>
                                        <option value="markup" ${it.discountType === 'markup' ? 'selected' : ''}>+VNĐ</option>
                                        <option value="percent" ${it.discountType === 'percent' ? 'selected' : ''}>%</option>
                                        <option value="fixed_price" ${it.discountType === 'fixed_price' ? 'selected' : ''}>Giá</option>
                                      </select>
                                      <input type="text" class="input input-sm num text-right flex-1" style="min-width:58px; font-size:12px; padding:3px 6px;" data-item-dval="${idx}" value="${it.discountType === 'percent' ? it.discountValue : U.formatNum(it.discountValue)}" />
                                    </div>
                                    <div style="margin-top:3px;" data-item-badge="${idx}">${sourceBadge}</div>
                                    <div data-item-hint="${idx}">${nextHint}</div>
                                    <div data-item-saverule="${idx}">${saveRuleBtn}</div>
                                  </td>
                                  <td>
                                    <input type="text" class="input input-sm num text-right font-bold" style="width:100%; padding:5px 6px;" data-item-final-inp="${idx}" value="${U.formatNum(it.finalUnitPrice)}" title="Đơn giá thực bán / cái (có thể sửa trực tiếp)" />
                                  </td>
                                  <td class="text-right num font-bold text-primary" data-item-line="${idx}">${U.formatVND(it.lineTotal)}</td>
                                  <td class="text-center">
                                    <button type="button" class="btn btn-ghost btn-xs text-danger" data-item-rm="${idx}" title="Xóa dòng">✕</button>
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
          </div>
        </div>

        <!-- Cột phải: Thông tin hóa đơn, Tổng ri, Chiết khấu thêm/cái & Công nợ -->
        <div class="card pos-summary-card">
          <div class="card-header">
            <h3 class="card-title">3. Tổng kết &amp; Công nợ</h3>
            <span class="font-mono font-bold text-primary">${U.escapeHtml(draft.code)}</span>
          </div>
          <div class="card-body">
            <div class="form-grid mb-3" style="gap:10px;">
              <div class="form-field">
                <label class="form-label">Mã phiếu / Hóa đơn</label>
                <input type="text" class="input input-sm font-mono font-bold" id="pos-code" value="${U.escapeHtml(draft.code)}" />
              </div>
              <div class="form-field">
                <label class="form-label">Ngày lập</label>
                <input type="datetime-local" class="input input-sm" id="pos-date" value="${U.escapeHtml(draft.date)}" />
              </div>
            </div>

            <div class="summary-row">
              <span class="text-secondary">Tổng số ri / Tổng cái:</span>
              <span class="num font-bold" id="pos-sum-ri">${U.formatQty(totals.totalRi)} ri (${U.formatQty(totals.totalPieces)} cái)</span>
            </div>
            <div class="summary-row">
              <span class="text-secondary">Tiền hàng theo dòng:</span>
              <span class="num font-semibold" id="pos-sum-afteritem">${U.formatVND(totals.afterItemDiscount)}</span>
            </div>

            <div style="margin:6px 0;">
              <button type="button" class="btn btn-ghost btn-xs" id="pos-btn-toggle-extra" style="padding:2px 0; color:var(--primary-text);">
                ${extraOpen ? '▾ Ẩn tùy chọn Chiết khấu thêm / Phí ship' : '▸ + Chiết khấu thêm / Phí chành xe (tùy chọn)'}
              </button>
            </div>

            <div id="pos-extra-panel" class="${extraOpen ? '' : 'hidden'}" style="padding:8px 10px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:8px; margin-bottom:6px;">
              <div class="summary-row gap-2">
                <span class="text-secondary nowrap" title="Giống ô Nhập chiết khấu trên hóa đơn YORI: trừ thêm VNĐ trên mỗi cái">CK thêm / cái (đ):</span>
                <input type="text" class="input input-sm num text-right" id="pos-extra-per-piece" style="width:120px;" value="${U.formatNum(draft.extraDiscountPerPiece)}" placeholder="0" />
              </div>
              <div class="text-right text-success num" style="font-size:11.5px; margin-top:-2px; margin-bottom:4px;" id="pos-sum-extrapp">
                ${totals.extraPerPieceAmount > 0 ? `(-${U.formatVND(totals.extraPerPieceAmount)} cho ${U.formatQty(totals.totalPieces)} cái)` : ''}
              </div>

              <div class="summary-row gap-2">
                <span class="text-secondary nowrap">CK thêm tổng đơn:</span>
                <div class="flex gap-1" style="width:146px;">
                  <select class="select select-sm" id="pos-extra-type" style="width:52px; padding:4px;">
                    <option value="amount" ${draft.extraDiscountType === 'amount' ? 'selected' : ''}>đ</option>
                    <option value="percent" ${draft.extraDiscountType === 'percent' ? 'selected' : ''}>%</option>
                  </select>
                  <input type="text" class="input input-sm num text-right flex-1" id="pos-extra-val" value="${draft.extraDiscountType === 'percent' ? draft.extraDiscountValue : U.formatNum(draft.extraDiscountValue)}" />
                </div>
              </div>

              <div class="summary-row gap-2">
                <span class="text-secondary nowrap">Phí vận chuyển:</span>
                <input type="text" class="input input-sm num text-right" id="pos-shipping" style="width:120px;" value="${U.formatNum(draft.shippingFee)}" />
              </div>
            </div>

            <div class="summary-row total">
              <span>TỔNG TIỀN HÓA ĐƠN:</span>
              <span class="num" id="pos-sum-grand">${U.formatVND(totals.grandTotal)}</span>
            </div>

            <div class="summary-box">
              <div class="summary-row" style="padding:3px 0;">
                <span class="text-secondary">Nợ cũ:</span>
                <span class="num font-semibold ${totals.previousDebt > 0 ? 'text-danger' : ''}" id="pos-sum-prevdebt">${U.formatVND(totals.previousDebt)}</span>
              </div>
              <div class="summary-row" style="padding:3px 0;">
                <span class="text-secondary">Tổng cộng (Nợ cũ + HĐ):</span>
                <span class="num font-bold" id="pos-sum-totaldue">${U.formatVND(totals.previousDebt + totals.grandTotal)}</span>
              </div>

              <div class="form-field mt-2">
                <label class="form-label">Thanh toán ngay (VNĐ)</label>
                <input type="text" class="input num font-bold text-right" id="pos-paid" style="font-size:15px;" value="${U.formatNum(draft.paidAmount)}" />
                <div class="flex gap-1 mt-1" style="flex-wrap:wrap;">
                  <button type="button" class="btn btn-outline btn-xs" id="pos-pay-exact">Trả đủ HĐ</button>
                  <button type="button" class="btn btn-outline btn-xs" id="pos-pay-all">Trả cả nợ cũ</button>
                  <button type="button" class="btn btn-outline btn-xs" id="pos-pay-zero">Ghi nợ (0đ)</button>
                </div>
              </div>

              <div class="form-field mt-2">
                <label class="form-label">Hình thức thanh toán</label>
                <select class="select select-sm" id="pos-pay-method">
                  <option value="cash" ${draft.paymentMethod === 'cash' ? 'selected' : ''}>Tiền mặt</option>
                  <option value="transfer" ${draft.paymentMethod === 'transfer' ? 'selected' : ''}>Chuyển khoản</option>
                  <option value="other" ${draft.paymentMethod === 'other' ? 'selected' : ''}>Khác</option>
                </select>
              </div>

              <div class="summary-row mt-2" style="border-top:1px dashed var(--border-strong); padding-top:8px;">
                <span class="font-bold" id="pos-sum-newdebt-label">${totals.newTotalDebt < 0 ? 'KHÁCH TRẢ DƯ (GỬI TRƯỚC):' : 'NỢ CÒN LẠI:'}</span>
                <span class="num font-bold ${totals.newTotalDebt > 0 ? 'text-danger' : 'text-success'}" id="pos-sum-newdebt" style="font-size:16px;">${U.formatVND(Math.abs(totals.newTotalDebt))}</span>
              </div>
              <div class="text-muted mt-1" style="font-size:11.5px; font-style:italic;" id="pos-sum-words">
                Bằng chữ${totals.newTotalDebt < 0 ? ' (tiền dư)' : ''}: ${U.escapeHtml(U.docSoTienViet(Math.abs(totals.newTotalDebt)))}
              </div>

              <div class="text-danger mt-1 ${overLimit ? '' : 'hidden'}" id="pos-overlimit-warn" style="font-size:12px; font-weight:600;">
                ${customer && customer.creditLimit > 0 ? `⚠ Cảnh báo: Công nợ mới vượt hạn mức (${U.formatVND(customer.creditLimit)})!` : ''}
              </div>
            </div>

            <div class="form-field mt-3">
              <label class="form-label">Ghi chú hóa đơn</label>
              <textarea class="textarea" rows="2" id="pos-note" placeholder="Gửi nhà xe, chành xe, người nhận, hẹn thanh toán...">${U.escapeHtml(draft.note)}</textarea>
            </div>

            <div style="display:flex; flex-direction:column; gap:8px; margin-top:14px;">
              <button type="button" class="btn btn-primary btn-lg btn-block" id="pos-btn-save-print">
                <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                <span>Lưu &amp; In hóa đơn (Chốt công nợ)</span>
              </button>
              <div class="flex gap-2">
                <button type="button" class="btn btn-blue flex-1" id="pos-btn-save">Lưu hóa đơn</button>
                <button type="button" class="btn btn-outline flex-1" id="pos-btn-draft">Lưu nháp</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // ---------- Bind POS Events ----------
    const newBlankBtn = container.querySelector('#pos-btn-new-blank');
    if (newBlankBtn) {
      newBlankBtn.addEventListener('click', () => {
        draft = createFreshDraft();
        customerSearch = '';
        renderPos(container);
      });
    }

    // Lọc nhanh danh sách khách hàng ngay tại chỗ (không làm mất tiêu điểm)
    const cusFilterEl = container.querySelector('#pos-cus-filter');
    const cusSelectEl = container.querySelector('#pos-customer-select');
    if (cusFilterEl && cusSelectEl) {
      cusFilterEl.addEventListener('input', (e) => {
        customerSearch = e.target.value;
        cusSelectEl.innerHTML = buildCustomerOptionsHtml(customerSearch);
      });
    }

    cusSelectEl.addEventListener('change', (e) => {
      draft.customerId = e.target.value;
      // Đổi khách hàng -> tự động tính lại toàn bộ đơn giá theo khách mới
      for (const it of draft.items) it.manualOverride = false;
      recalcAllItems(true);
      renderPos(container);
    });

    const toggleExtraBtn = container.querySelector('#pos-btn-toggle-extra');
    const extraPanelEl = container.querySelector('#pos-extra-panel');
    if (toggleExtraBtn && extraPanelEl) {
      toggleExtraBtn.addEventListener('click', () => {
        showExtraOptions = extraPanelEl.classList.contains('hidden');
        extraPanelEl.classList.toggle('hidden', !showExtraOptions);
        toggleExtraBtn.textContent = showExtraOptions
          ? '▾ Ẩn tùy chọn Chiết khấu thêm / Phí ship'
          : '▸ + Chiết khấu thêm / Phí chành xe (tùy chọn)';
      });
    }

    const cusDiscBtn = container.querySelector('#pos-btn-cus-disc');
    if (cusDiscBtn && customer) {
      cusDiscBtn.addEventListener('click', () => SiPro.Views.openDiscountsForCustomer(customer.id));
    }

    container.querySelector('#pos-btn-add-cus').addEventListener('click', () => {
      SiPro.Views.openCustomerModal(null, (created) => {
        draft.customerId = created.id;
        customerSearch = '';
        recalcAllItems(true);
        App.renderCurrentView();
      });
    });

    container.querySelector('#pos-btn-add-prod').addEventListener('click', () => {
      SiPro.Views.openProductModal(null, (created) => addProductToDraft(created.id));
    });

    container.querySelector('#pos-btn-clear-all').addEventListener('click', () => {
      const doClear = () => {
        draft = createFreshDraft();
        searchQuery = '';
        customerSearch = '';
        showExtraOptions = false;
        renderPos(container);
      };
      if (draft.items.length > 0) {
        App.confirm(
          'Xóa trắng hóa đơn đang lập?',
          `Hóa đơn đang có ${draft.items.length} dòng hàng. Bạn có chắc muốn xóa trắng để lập đơn mới?`,
          doClear
        );
      } else {
        doClear();
      }
    });

    // Tìm mã hàng mượt mà (không vẽ lại toàn trang nên không bao giờ bị lỗi gõ dấu tiếng Việt!)
    const searchInput = container.querySelector('#pos-prod-search');
    const searchHost = container.querySelector('#pos-search-host');
    let currentMatches = [];
    let highlightIdx = 0;

    const renderSearchDropdown = () => {
      const raw = searchQuery.trim();
      if (!raw) {
        currentMatches = [];
        highlightIdx = 0;
        if (searchHost) searchHost.innerHTML = '';
        return;
      }
      currentMatches = findProductMatches(raw);
      if (highlightIdx >= currentMatches.length) highlightIdx = 0;

      if (!searchHost) return;
      if (currentMatches.length > 0) {
        searchHost.innerHTML = `
          <div class="pos-search-results">
            ${currentMatches
              .map((p, i) => {
                const res = D.resolveProductDiscount(db, draft.customerId, p, 1);
                const ppr = Number(p.piecesPerRi) > 0 ? p.piecesPerRi : U.inferPiecesPerRi(p.code, db.settings, false);
                const brand = String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').toUpperCase();
                return `
                  <div class="pos-search-item ${i === highlightIdx ? 'active' : ''}" data-pick-prod="${p.id}" style="${i === highlightIdx ? 'background:var(--primary-soft);' : ''}">
                    ${U.productThumbHtml(p, 'sm')}
                    <div class="flex-1" style="min-width:0;">
                      <div class="font-semibold">
                        <span class="font-mono text-primary">${U.escapeHtml(p.code)}</span> — ${U.escapeHtml(p.name)}
                      </div>
                      <div class="text-muted" style="font-size:11.5px;">
                        <span class="fashion-tag size">${ppr} cái/ri</span>
                        <span class="fashion-tag color">${U.escapeHtml(brand)}</span>
                        • Giá shop: ${U.formatVND(p.wholesalePrice)}
                        ${res.label && res.source !== 'none' ? ` • <span class="text-primary font-semibold">${U.escapeHtml(res.label)}</span>` : ''}
                      </div>
                    </div>
                    <div class="text-right nowrap">
                      <div class="font-bold text-primary num">${U.formatVND(res.finalUnitPrice)}/cái</div>
                      <div class="text-muted num" style="font-size:11px;">1 ri = ${U.formatVND(res.finalUnitPrice * ppr)}</div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        `;
        searchHost.querySelectorAll('[data-pick-prod]').forEach((el) => {
          el.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            addProductToDraft(el.dataset.pickProd);
          });
        });
      } else {
        searchHost.innerHTML = `
          <div class="pos-search-results">
            <div style="padding:12px 14px;" class="flex items-center justify-between gap-2">
              <div class="text-secondary" style="font-size:13px;">Không tìm thấy mã hàng "<strong>${U.escapeHtml(raw)}</strong>".</div>
              <button type="button" class="btn btn-primary btn-xs" id="pos-btn-create-from-search">+ Tạo nhanh "${U.escapeHtml(raw)}"</button>
            </div>
          </div>
        `;
        const createBtn = searchHost.querySelector('#pos-btn-create-from-search');
        if (createBtn) {
          createBtn.addEventListener('click', () => {
            const looksLikeCode = /^[0-9A-Za-z_-]{3,16}$/.test(raw);
            SiPro.Views.openProductModal(
              null,
              (created) => addProductToDraft(created.id),
              looksLikeCode ? { code: raw.toUpperCase() } : { name: raw }
            );
          });
        }
      }
    };

    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      highlightIdx = 0;
      renderSearchDropdown();
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && currentMatches.length > 0) {
        e.preventDefault();
        highlightIdx = (highlightIdx + 1) % currentMatches.length;
        renderSearchDropdown();
      } else if (e.key === 'ArrowUp' && currentMatches.length > 0) {
        e.preventDefault();
        highlightIdx = (highlightIdx - 1 + currentMatches.length) % currentMatches.length;
        renderSearchDropdown();
      } else if (e.key === 'Enter' && currentMatches.length > 0) {
        e.preventDefault();
        const picked = currentMatches[highlightIdx] || currentMatches[0];
        if (picked) addProductToDraft(picked.id);
      } else if (e.key === 'Escape') {
        searchQuery = '';
        searchInput.value = '';
        renderSearchDropdown();
      }
    });
    if (searchQuery.trim()) {
      renderSearchDropdown();
    }

    // Cập nhật tức thời không phá hủy DOM (tránh mất cú click đầu tiên vào Lưu/In)
    const syncSummaryOnly = () => {
      const t = computeTotals();
      const setTxt = (id, txt) => {
        const el = container.querySelector(id);
        if (el) el.textContent = txt;
      };
      setTxt('#pos-sum-ri', `${U.formatQty(t.totalRi)} ri (${U.formatQty(t.totalPieces)} cái)`);
      setTxt('#pos-hdr-ri-badge', `Tổng: ${U.formatQty(t.totalRi)} ri (${U.formatQty(t.totalPieces)} cái)`);
      setTxt('#pos-sum-afteritem', U.formatVND(t.afterItemDiscount));
      setTxt(
        '#pos-sum-extrapp',
        t.extraPerPieceAmount > 0 ? `(-${U.formatVND(t.extraPerPieceAmount)} cho ${U.formatQty(t.totalPieces)} cái)` : ''
      );
      setTxt('#pos-sum-grand', U.formatVND(t.grandTotal));
      setTxt('#pos-sum-totaldue', U.formatVND(t.previousDebt + t.grandTotal));
      setTxt('#pos-sum-words', `Bằng chữ${t.newTotalDebt < 0 ? ' (tiền dư)' : ''}: ` + U.docSoTienViet(Math.abs(t.newTotalDebt)));

      const elNewDebtLbl = container.querySelector('#pos-sum-newdebt-label');
      if (elNewDebtLbl) {
        elNewDebtLbl.textContent = t.newTotalDebt < 0 ? 'KHÁCH TRẢ DƯ (GỬI TRƯỚC):' : 'NỢ CÒN LẠI:';
      }
      const elNewDebt = container.querySelector('#pos-sum-newdebt');
      if (elNewDebt) {
        elNewDebt.textContent = U.formatVND(Math.abs(t.newTotalDebt));
        elNewDebt.classList.toggle('text-danger', t.newTotalDebt > 0);
        elNewDebt.classList.toggle('text-success', t.newTotalDebt <= 0);
      }
      const elWarn = container.querySelector('#pos-overlimit-warn');
      if (elWarn && customer && customer.creditLimit > 0) {
        const isOver = t.newTotalDebt > customer.creditLimit;
        elWarn.classList.toggle('hidden', !isOver);
        elWarn.textContent = `⚠ Cảnh báo: Công nợ mới vượt hạn mức (${U.formatVND(customer.creditLimit)})!`;
      }
    };

    const syncRowDom = (i, updateDiscountInputs, updateFinalInput = true) => {
      const it = draft.items[i];
      if (!it) return;
      const piecesEl = container.querySelector(`[data-item-pieces="${i}"]`);
      if (piecesEl) piecesEl.textContent = `= ${U.formatQty(it.totalPieces)} cái`;

      const lvSel = container.querySelector(`[data-item-level="${i}"]`);
      if (lvSel) lvSel.value = it.levelId || '';
      if (updateDiscountInputs) {
        const dtSel = container.querySelector(`[data-item-dtype="${i}"]`);
        const dvInp = container.querySelector(`[data-item-dval="${i}"]`);
        if (dtSel) dtSel.value = it.discountType;
        if (dvInp) dvInp.value = it.discountType === 'percent' ? it.discountValue : U.formatNum(it.discountValue);
      }
      if (updateFinalInput) {
        const fnInp = container.querySelector(`[data-item-final-inp="${i}"]`);
        if (fnInp) fnInp.value = U.formatNum(it.finalUnitPrice);
      }

      const badgeHost = container.querySelector(`[data-item-badge="${i}"]`);
      if (badgeHost) {
        badgeHost.innerHTML =
          it.discountSource === 'customer_product' || it.discountSource === 'customer_level'
            ? `<span class="badge badge-teal">${U.escapeHtml(it.discountLabel)}</span>`
            : it.discountSource === 'customer_brand' || it.discountSource === 'customer_standard'
            ? `<span class="badge badge-purple">${U.escapeHtml(it.discountLabel)}</span>`
            : it.discountSource === 'customer_default'
            ? `<span class="badge badge-blue">${U.escapeHtml(it.discountLabel)}</span>`
            : it.discountSource === 'manual'
            ? `<span class="badge badge-amber">Chỉnh tay</span>`
            : `<span class="badge badge-gray">Giá shop</span>`;
      }

      const hintHost = container.querySelector(`[data-item-hint="${i}"]`);
      if (hintHost) {
        hintHost.innerHTML =
          it.nextTier && !it.manualOverride
            ? `<div style="margin-top:3px;"><button type="button" class="btn-ghost" style="border:none; padding:0; font-size:11px; color:var(--primary); cursor:pointer; text-align:left; text-decoration:underline;" data-apply-tier="${i}" data-tier-qty="${it.nextTier.minQty}">Gợi ý: ≥ ${U.formatQty(it.nextTier.minQty)} ri → ${U.escapeHtml(D.formatRuleLabel(it.nextTier, it.unit, db))}</button></div>`
            : '';
        const tierBtn = hintHost.querySelector('[data-apply-tier]');
        if (tierBtn) {
          tierBtn.addEventListener('click', () => {
            it.ri = Number(tierBtn.dataset.tierQty) || it.ri;
            it.qty = it.ri;
            recalcLineItem(it, db, draft.customerId, true);
            renderPos(container);
          });
        }
      }

      const saveHost = container.querySelector(`[data-item-saverule="${i}"]`);
      if (saveHost) {
        saveHost.innerHTML =
          customer && it.manualOverride
            ? `<button type="button" class="btn btn-soft-primary btn-xs" style="margin-top:4px;" data-save-rule="${i}">Lưu gắn mẫu này</button>`
            : '';
        const srBtn = saveHost.querySelector('[data-save-rule]');
        if (srBtn) srBtn.addEventListener('click', () => saveLineRuleAsCustom(i));
      }

      const lineCell = container.querySelector(`[data-item-line="${i}"]`);
      if (lineCell) lineCell.textContent = U.formatVND(it.lineTotal);
      syncSummaryOnly();
    };

    const saveLineRuleAsCustom = async (i) => {
      if (!customer) return;
      const item = draft.items[i];
      if (!item) return;
      const existingTiers = D.getRulesForCustomerProduct(App.db, customer.id, item.productId);
      let targetMinQty = 1;
      for (const t of existingTiers) {
        if ((Number(item.ri) || 1) >= (Number(t.minQty) || 1)) {
          targetMinQty = Number(t.minQty) || 1;
        }
      }
      D.upsertRule(App.db, {
        customerId: customer.id,
        productId: item.productId,
        minQty: targetMinQty,
        levelId: item.levelId || null,
        discountType: item.discountType,
        value: item.discountValue,
        note: 'Lưu nhanh từ hóa đơn ' + draft.code,
      });
      item.manualOverride = false;
      recalcLineItem(item, App.db, customer.id, true);
      await App.persist();
      App.toast(`Đã lưu mức giá riêng cho ${customer.name} — ${item.productCode}!`, 'success');
      renderPos(container);
    };

    container.querySelectorAll('[data-item-level]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const i = parseInt(e.target.dataset.itemLevel, 10);
        const item = draft.items[i];
        const lvlId = e.target.value;
        if (!lvlId) {
          item.levelId = null;
          item.manualOverride = false;
          recalcLineItem(item, db, draft.customerId, true);
          syncRowDom(i, true, true);
          return;
        }
        const lvl = D.findCustomerLevel(db, draft.customerId, lvlId);
        if (lvl) {
          item.levelId = lvl.id;
          item.discountType = lvl.discountType;
          item.discountValue = Number(lvl.value) || 0;
          item.manualOverride = true;
          recalcLineItem(item, db, draft.customerId, false);
          syncRowDom(i, true, true);
        }
      });
    });

    container.querySelectorAll('[data-item-variant]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = parseInt(e.target.dataset.itemVariant, 10);
        if (draft.items[i]) draft.items[i].variantNote = e.target.value;
      });
    });

    container.querySelectorAll('[data-item-ri]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = parseInt(e.target.dataset.itemRi, 10);
        const item = draft.items[i];
        item.ri = Math.max(0, U.parseFloatSafe(e.target.value, 0));
        item.qty = item.ri;
        recalcLineItem(item, db, draft.customerId, !item.manualOverride);
        syncRowDom(i, !item.manualOverride, true);
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      });
    });

    container.querySelectorAll('[data-item-ppr]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = parseInt(e.target.dataset.itemPpr, 10);
        const item = draft.items[i];
        item.piecesPerRi = Math.max(1, Math.round(U.parseFloatSafe(e.target.value, 1)));
        recalcLineItem(item, db, draft.customerId, false);
        syncRowDom(i, false, false);
      });
    });

    container.querySelectorAll('[data-item-dtype]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const i = parseInt(e.target.dataset.itemDtype, 10);
        const item = draft.items[i];
        item.levelId = null;
        item.discountType = e.target.value;
        if (item.discountType === 'fixed_price' && item.discountValue <= 100) {
          item.discountValue = item.finalUnitPrice;
        }
        item.manualOverride = true;
        recalcLineItem(item, db, draft.customerId, false);
        syncRowDom(i, true, true);
      });
    });

    container.querySelectorAll('[data-item-dval]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = parseInt(e.target.dataset.itemDval, 10);
        const item = draft.items[i];
        item.levelId = null;
        item.discountValue =
          item.discountType === 'percent'
            ? Math.max(0, Math.min(100, U.parseFloatSafe(e.target.value, 0)))
            : item.discountType === 'markup'
            ? U.parseMoney(e.target.value)
            : Math.max(0, U.parseMoney(e.target.value));
        item.manualOverride = true;
        recalcLineItem(item, db, draft.customerId, false);
        syncRowDom(i, false, true);
      });
      inp.addEventListener('blur', (e) => {
        const i = parseInt(e.target.dataset.itemDval, 10);
        const item = draft.items[i];
        if (item && item.discountType !== 'percent') {
          e.target.value = U.formatNum(item.discountValue);
        }
      });
    });

    // Sửa trực tiếp Đơn giá thực bán/cái ngay trên dòng
    container.querySelectorAll('[data-item-final-inp]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const i = parseInt(e.target.dataset.itemFinalInp, 10);
        const item = draft.items[i];
        const newPrice = Math.max(0, U.parseMoney(e.target.value));
        item.levelId = null;
        item.discountType = 'fixed_price';
        item.discountValue = newPrice;
        item.manualOverride = true;
        recalcLineItem(item, db, draft.customerId, false);
        syncRowDom(i, true, false);
      });
      inp.addEventListener('blur', (e) => {
        const i = parseInt(e.target.dataset.itemFinalInp, 10);
        const item = draft.items[i];
        if (item) e.target.value = U.formatNum(item.finalUnitPrice);
      });
    });

    container.querySelectorAll('[data-apply-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.dataset.applyTier, 10);
        draft.items[i].ri = Number(btn.dataset.tierQty) || draft.items[i].ri;
        draft.items[i].qty = draft.items[i].ri;
        recalcLineItem(draft.items[i], db, draft.customerId, true);
        renderPos(container);
      });
    });

    container.querySelectorAll('[data-item-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.items.splice(parseInt(btn.dataset.itemRm, 10), 1);
        renderPos(container);
      });
    });

    container.querySelectorAll('[data-save-rule]').forEach((btn) => {
      btn.addEventListener('click', () => saveLineRuleAsCustom(parseInt(btn.dataset.saveRule, 10)));
    });

    // Right panel inputs
    container.querySelector('#pos-code').addEventListener('input', (e) => {
      draft.code = e.target.value.trim().toUpperCase() || draft.code;
    });
    container.querySelector('#pos-date').addEventListener('change', (e) => {
      draft.date = e.target.value;
    });
    container.querySelector('#pos-extra-per-piece').addEventListener('input', (e) => {
      draft.extraDiscountPerPiece = Math.max(0, U.parseMoney(e.target.value));
      syncSummaryOnly();
    });
    container.querySelector('#pos-extra-type').addEventListener('change', (e) => {
      draft.extraDiscountType = e.target.value;
      syncSummaryOnly();
    });
    container.querySelector('#pos-extra-val').addEventListener('input', (e) => {
      draft.extraDiscountValue =
        draft.extraDiscountType === 'percent'
          ? Math.max(0, Math.min(100, U.parseFloatSafe(e.target.value, 0)))
          : Math.max(0, U.parseMoney(e.target.value));
      syncSummaryOnly();
    });
    container.querySelector('#pos-shipping').addEventListener('input', (e) => {
      draft.shippingFee = Math.max(0, U.parseMoney(e.target.value));
      syncSummaryOnly();
    });
    container.querySelector('#pos-paid').addEventListener('input', (e) => {
      draft.paidAmount = Math.max(0, U.parseMoney(e.target.value));
      draft.paidTouched = true;
      syncSummaryOnly();
    });
    container.querySelector('#pos-paid').addEventListener('blur', (e) => {
      e.target.value = U.formatNum(draft.paidAmount);
    });
    container.querySelector('#pos-pay-exact').addEventListener('click', () => {
      const t = computeTotals();
      draft.paidAmount = t.grandTotal;
      draft.paidTouched = true;
      container.querySelector('#pos-paid').value = U.formatNum(draft.paidAmount);
      syncSummaryOnly();
    });
    container.querySelector('#pos-pay-all').addEventListener('click', () => {
      const t = computeTotals();
      draft.paidAmount = Math.max(0, t.previousDebt + t.grandTotal);
      draft.paidTouched = true;
      container.querySelector('#pos-paid').value = U.formatNum(draft.paidAmount);
      syncSummaryOnly();
    });
    container.querySelector('#pos-pay-zero').addEventListener('click', () => {
      draft.paidAmount = 0;
      draft.paidTouched = true;
      container.querySelector('#pos-paid').value = '0';
      syncSummaryOnly();
    });
    container.querySelector('#pos-pay-method').addEventListener('change', (e) => {
      draft.paymentMethod = e.target.value;
    });
    container.querySelector('#pos-note').addEventListener('input', (e) => {
      draft.note = e.target.value;
    });

    container.querySelector('#pos-btn-draft').addEventListener('click', () => saveInvoiceAction('draft'));
    container.querySelector('#pos-btn-save').addEventListener('click', () => saveInvoiceAction('saved'));
    container.querySelector('#pos-btn-save-print').addEventListener('click', () => saveInvoiceAction('print'));
  }

  async function saveInvoiceAction(mode) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;

    const customer = db.customers.find((c) => c.id === draft.customerId);
    if (!customer) {
      App.toast('Vui lòng chọn khách hàng trước khi lưu hóa đơn', 'error');
      return;
    }
    if (draft.items.length === 0) {
      App.toast('Hóa đơn chưa có mã hàng nào!', 'error');
      return;
    }
    if (draft.items.some((it) => (Number(it.ri) || 0) <= 0)) {
      App.toast('Số ri của mọi dòng trên hóa đơn phải lớn hơn 0!', 'error');
      return;
    }

    const code = (draft.code || '').trim().toUpperCase() || U.nextCode(db.settings.invoicePrefix || 'HD', db.invoices, 'code', 4);
    const dupCode = db.invoices.find((inv) => inv.code.toUpperCase() === code && inv.id !== draft.editingDraftId);
    if (dupCode) {
      App.toast(`Mã phiếu "${code}" đã tồn tại! Vui lòng đổi mã khác.`, 'error');
      return;
    }

    const totals = computeTotals();
    const isoDate = draft.date ? new Date(draft.date).toISOString() : new Date().toISOString();
    const nowIso = new Date().toISOString();

    const cleanItems = draft.items.map((it) => {
      const prod = db.products.find((p) => p.id === it.productId);
      const ri = Number(it.ri) || 0;
      const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
      const totalPieces = Math.round(ri * ppr * 100) / 100;
      return {
        productId: it.productId,
        productCode: it.productCode,
        productName: it.productName,
        brand: it.brand || (prod ? prod.brand || '' : ''),
        unit: it.unit || 'Cái',
        ri,
        piecesPerRi: ppr,
        totalPieces,
        qty: ri,
        variantNote: String(it.variantNote || '').trim(),
        shopPrice: prod ? Math.round(Number(prod.wholesalePrice) || 0) : Math.round(Number(it.shopPrice) || 0),
        costPrice: prod ? Math.round(Number(prod.importPrice) || 0) : Math.round(Number(it.costPrice) || 0),
        unitPrice: Math.round(Number(it.unitPrice) || 0),
        levelId: it.levelId || '',
        discountType: it.discountType,
        discountValue: Number(it.discountValue) || 0,
        discountSource: it.discountSource,
        discountLabel: it.discountLabel,
        unitDiscount: Math.round(Number(it.unitDiscount) || 0),
        finalUnitPrice: Math.round(Number(it.finalUnitPrice) || 0),
        lineTotal: Math.round(Number(it.lineTotal) || 0),
      };
    });

    const isFinal = mode === 'saved' || mode === 'print';
    const invoicePayload = {
      code,
      date: isoDate,
      customerId: customer.id,
      customerCode: customer.code,
      customerName: customer.name,
      customerPhone: customer.phone || '',
      customerAddress: customer.address || '',
      items: cleanItems,
      totalRi: totals.totalRi,
      totalPieces: totals.totalPieces,
      subtotalBeforeDiscount: totals.subtotalBeforeDiscount,
      itemDiscountTotal: totals.itemDiscountTotal,
      extraDiscountPerPiece: totals.extraPerPieceVal,
      extraDiscountType: draft.extraDiscountType,
      extraDiscountValue: Number(draft.extraDiscountValue) || 0,
      extraDiscountAmount: totals.extraDiscountAmount,
      shippingFee: totals.shippingFee,
      grandTotal: totals.grandTotal,
      previousDebt: totals.previousDebt,
      paidAmount: totals.paidAmount,
      paymentMethod: draft.paymentMethod,
      remainingInvoiceAmount: totals.remainingInvoiceAmount,
      newTotalDebt: totals.newTotalDebt,
      status: isFinal ? 'saved' : 'draft',
      printCount: 0,
      printedAt: null,
      note: (draft.note || '').trim(),
      updatedAt: nowIso,
    };

    let savedInvoice;
    if (draft.editingDraftId) {
      const idx = db.invoices.findIndex((i) => i.id === draft.editingDraftId);
      if (idx >= 0) {
        savedInvoice = Object.assign(db.invoices[idx], invoicePayload);
      }
    }
    if (!savedInvoice) {
      savedInvoice = Object.assign({ id: U.uid('inv'), createdAt: nowIso }, invoicePayload);
      db.invoices.unshift(savedInvoice);
    }

    if (isFinal) {
      db.debtTransactions.push({
        id: U.uid('dt'),
        code: savedInvoice.code,
        customerId: customer.id,
        type: 'invoice',
        amount: savedInvoice.grandTotal,
        date: isoDate,
        paymentMethod: '',
        refId: savedInvoice.id,
        refCode: savedInvoice.code,
        note: `Hóa đơn bán sỉ ${savedInvoice.code} (${U.formatQty(savedInvoice.totalRi)} ri)`,
        createdAt: nowIso,
        seq: S.nextDebtSeq(db),
      });

      if (savedInvoice.paidAmount > 0) {
        const ptPrefix = (db.settings && db.settings.receiptPrefix) || 'PT';
        db.debtTransactions.push({
          id: U.uid('dt'),
          code: U.nextCode(ptPrefix, db.debtTransactions, 'code', 4),
          customerId: customer.id,
          type: 'payment',
          amount: -savedInvoice.paidAmount,
          date: isoDate,
          paymentMethod: savedInvoice.paymentMethod,
          refId: savedInvoice.id,
          refCode: savedInvoice.code,
          note: `Thanh toán ngay theo hóa đơn ${savedInvoice.code}`,
          createdAt: nowIso,
          seq: S.nextDebtSeq(db),
        });
      }
    }

    await App.persist(isFinal);

    draft = createFreshDraft();
    searchQuery = '';

    if (mode === 'draft') {
      App.toast(`Đã lưu bản nháp ${savedInvoice.code} (chưa chốt công nợ)`, 'info');
      App.navigate('invoices');
    } else if (mode === 'saved') {
      App.toast(`Đã lưu hóa đơn ${savedInvoice.code} & cập nhật công nợ!`, 'success');
      App.renderCurrentView();
    } else if (mode === 'print') {
      App.toast(`Đã lưu hóa đơn ${savedInvoice.code}! Mở mẫu in...`, 'success');
      App.renderCurrentView();
      SiPro.Views.printInvoiceById(savedInvoice.id);
    }
  }

  function startPosWithCustomer(customerId) {
    draft = createFreshDraft();
    draft.customerId = customerId;
    searchQuery = '';
    customerSearch = '';
    SiPro.App.navigate('pos');
  }

  function editDraftInvoice(invoiceId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const inv = App.db.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status !== 'draft') {
      App.toast('Chỉ có thể chỉnh sửa hóa đơn ở trạng thái Nháp', 'warning');
      return;
    }
    draft = {
      editingDraftId: inv.id,
      code: inv.code,
      date: U.toDateTimeLocalValue(inv.date),
      customerId: inv.customerId,
      items: (inv.items || []).map((it) => {
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 1;
        const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
        return Object.assign({}, it, {
          ri,
          qty: ri,
          piecesPerRi: ppr,
          totalPieces: Math.round(ri * ppr * 100) / 100,
          shopPrice: Number(it.shopPrice) || Number(it.unitPrice) || 0,
          manualOverride: it.discountSource === 'manual' || it.discountSource === 'customer_level',
        });
      }),
      extraDiscountPerPiece: Number(inv.extraDiscountPerPiece) || 0,
      extraDiscountType: inv.extraDiscountType || 'amount',
      extraDiscountValue: Number(inv.extraDiscountValue) || 0,
      shippingFee: Number(inv.shippingFee) || 0,
      paidAmount: Number(inv.paidAmount) || 0,
      paidTouched: true,
      paymentMethod: inv.paymentMethod || 'cash',
      note: inv.note || '',
    };
    searchQuery = '';
    customerSearch = '';
    App.navigate('pos');
  }

  function duplicateInvoiceToPos(invoiceId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) return;

    draft = createFreshDraft();
    draft.customerId = db.customers.some((c) => c.id === inv.customerId) ? inv.customerId : draft.customerId;
    draft.note = inv.note || '';
    draft.extraDiscountPerPiece = Number(inv.extraDiscountPerPiece) || 0;
    draft.extraDiscountType = inv.extraDiscountType || 'amount';
    draft.extraDiscountValue = Number(inv.extraDiscountValue) || 0;
    draft.shippingFee = Number(inv.shippingFee) || 0;
    draft.items = (inv.items || []).map((it) => {
      const prod = db.products.find((p) => p.id === it.productId || String(p.code).toUpperCase() === String(it.productCode || '').toUpperCase());
      const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 1;
      const ppr = Math.max(1, Number(it.piecesPerRi) || (prod ? prod.piecesPerRi : U.inferPiecesPerRi(it.productCode, db.settings)));
      const item = {
        productId: prod ? prod.id : it.productId,
        productCode: prod ? prod.code : it.productCode,
        productName: prod ? prod.name : it.productName,
        brand: prod ? prod.brand || '' : it.brand || '',
        unit: prod ? prod.unit : it.unit || 'Cái',
        image: prod ? prod.image : '',
        variantNote: it.variantNote || '',
        ri,
        qty: ri,
        piecesPerRi: ppr,
        totalPieces: Math.round(ri * ppr * 100) / 100,
        shopPrice: prod ? Math.round(Number(prod.wholesalePrice) || 0) : Math.round(Number(it.shopPrice || it.unitPrice) || 0),
        unitPrice: prod ? Math.round(Number(prod.wholesalePrice) || 0) : Math.round(Number(it.unitPrice) || 0),
        levelId: it.levelId || null,
        discountType: it.discountType || 'amount',
        discountValue: Number(it.discountValue) || 0,
        discountSource: it.discountSource || 'none',
        discountLabel: it.discountLabel || '',
        unitDiscount: 0,
        finalUnitPrice: 0,
        lineTotal: 0,
        manualOverride: false,
      };
      recalcLineItem(item, db, draft.customerId, true);
      return item;
    });
    searchQuery = '';
    customerSearch = '';
    App.toast(`Đã sao chép hóa đơn ${inv.code} sang hóa đơn mới ${draft.code}`, 'info');
    App.navigate('pos');
  }

  function resetPosDraft() {
    draft = null;
    searchQuery = '';
    customerSearch = '';
    showExtraOptions = false;
  }

  SiPro.Views.renderPos = renderPos;
  SiPro.Views.startPosWithCustomer = startPosWithCustomer;
  SiPro.Views.editDraftInvoice = editDraftInvoice;
  SiPro.Views.duplicateInvoiceToPos = duplicateInvoiceToPos;
  SiPro.Views.resetPosDraft = resetPosDraft;
})(window);
