/**
 * Sỉ Thời Trang 6.0 - Quản lý Danh Sách Mẫu Quần Áo (Đầu mã → Cái/ri, Hãng, Giá chuẩn ↔ Giá shop tự điền, Tạo bộ Size, Nhập Excel .xlsm)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  const FASHION_UNITS = ['Cái', 'Bộ', 'Ri (Dây)', 'Chục (10 cái)', 'Lố (12 cái)', 'Kiện'];

  const uiState = {
    viewMode: 'table', // 'table' cho kho hàng ngàn mẫu sửa nhanh, 1 bấm đổi sang 'grid' xem thẻ ảnh
    search: '',
    brand: 'all',
    riPrefix: 'all',
    page: 1,
    showAutoFill: false,
    showQuickAdd: false,
  };

  function getProductBrand(p) {
    const U = SiPro.Utils;
    return String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').trim().toUpperCase();
  }

  function getProductPpr(p, settings) {
    const U = SiPro.Utils;
    if (Number(p.piecesPerRi) > 0) return Math.round(Number(p.piecesPerRi));
    return U.inferPiecesPerRi(p.code, settings, false);
  }

  function getDefaultPricingBase(db) {
    return db && db.settings && db.settings.defaultPricingBase === 'shop' ? 'shop' : 'standard';
  }

  function buildCustomerPreviewHtml(db, tempProd, activeBase) {
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const cp = Number(tempProd.importPrice) || 0;
    const sp = Number(tempProd.wholesalePrice) || 0;
    if (cp <= 0 && sp <= 0) return '';

    const customers = Array.isArray(db.customers) ? db.customers : [];
    const sameBase = customers.filter((c) => (c.pricingBase || activeBase) === activeBase);
    const otherBase = customers.filter((c) => (c.pricingBase || activeBase) !== activeBase);
    const sampleCus = [...sameBase.slice(0, 2), ...otherBase.slice(0, 1)];

    if (sampleCus.length > 0 && D && typeof D.resolveProductDiscount === 'function') {
      const chips = sampleCus.map((c) => {
        const res = D.resolveProductDiscount(db, c.id, tempProd, 1);
        const tag = res.baseType === 'standard' ? 'Chuẩn' : 'Shop';
        const diffTxt = res.label && res.label !== 'Giá shop' && res.label !== 'Giá chuẩn' ? ` (${res.label})` : '';
        return `<span class="badge ${res.baseType === 'standard' ? 'badge-blue' : 'badge-teal'}" title="Nền ${tag}${U.escapeHtml(diffTxt)}">${U.escapeHtml(c.code)}: <strong>${U.formatNum(res.finalUnitPrice)}đ</strong></span>`;
      });
      return `<div class="price-cus-preview"><span class="text-muted" style="font-size:11.5px; align-self:center;">Bán thực tế cho khách:</span>${chips.join('')}</div>`;
    }

    if (activeBase === 'standard' && cp > 0) {
      return `<div class="price-cus-preview"><span class="text-muted" style="font-size:11.5px;">VD áp từ Giá chuẩn:</span><span class="badge badge-blue">Khách +0đ: ${U.formatNum(cp)}đ</span><span class="badge badge-purple">Khách +2k: ${U.formatNum(cp + 2000)}đ</span><span class="badge badge-teal">Khách -1k: ${U.formatNum(Math.max(0, cp - 1000))}đ</span></div>`;
    }
    if (sp > 0) {
      return `<div class="price-cus-preview"><span class="text-muted" style="font-size:11.5px;">VD trừ từ Giá shop:</span><span class="badge badge-teal">Khách -10k: ${U.formatNum(Math.max(0, sp - 10000))}đ</span><span class="badge badge-teal">Khách -12k: ${U.formatNum(Math.max(0, sp - 12000))}đ</span></div>`;
    }
    return '';
  }

  function renderFashionTagsHtml(p, settings) {
    const U = SiPro.Utils;
    const parts = [];
    const ppr = getProductPpr(p, settings);
    const brand = getProductBrand(p);
    parts.push(`<span class="fashion-tag size">${ppr} cái/ri</span>`);
    if (brand && brand !== 'KHÁC') parts.push(`<span class="fashion-tag color">${U.escapeHtml(brand)}</span>`);
    if (p.sizes) parts.push(`<span class="fashion-tag">${U.escapeHtml(p.sizes)}</span>`);
    if (p.colors) parts.push(`<span class="fashion-tag">${U.escapeHtml(p.colors)}</span>`);
    if (p.material) parts.push(`<span class="fashion-tag">${U.escapeHtml(p.material)}</span>`);
    return parts.length ? `<div class="fashion-tags">${parts.join('')}</div>` : '';
  }

  function buildPaginationHtml(totalItems, page, pageSize) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (totalPages <= 1) return '';
    const startIdx = (page - 1) * pageSize + 1;
    const endIdx = Math.min(totalItems, page * pageSize);

    const pages = [];
    const addBtn = (p, label, active = false, disabled = false) =>
      `<button type="button" class="btn ${active ? 'btn-primary' : 'btn-outline'} btn-xs" data-prod-page="${p}" ${disabled ? 'disabled' : ''}>${label}</button>`;

    pages.push(addBtn(1, '«', false, page <= 1));
    pages.push(addBtn(Math.max(1, page - 1), '‹ Trước', false, page <= 1));

    const winStart = Math.max(1, page - 2);
    const winEnd = Math.min(totalPages, page + 2);
    for (let p = winStart; p <= winEnd; p++) {
      pages.push(addBtn(p, String(p), p === page, false));
    }

    pages.push(addBtn(Math.min(totalPages, page + 1), 'Sau ›', false, page >= totalPages));
    pages.push(addBtn(totalPages, '»', false, page >= totalPages));

    return `
      <div class="flex items-center justify-between gap-2" style="padding:10px 16px; border-top:1px solid var(--border); flex-wrap:wrap; font-size:12.5px;">
        <div class="text-secondary">Hiển thị <strong>${startIdx.toLocaleString('vi-VN')}–${endIdx.toLocaleString('vi-VN')}</strong> / <strong>${totalItems.toLocaleString('vi-VN')}</strong> mẫu quần áo (Trang ${page}/${totalPages})</div>
        <div class="flex items-center gap-1">${pages.join('')}</div>
      </div>
    `;
  }

  function renderProducts(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const cfg = db.settings.pricingAutoFill || { enabled: true, mode: 'amount', value: 10000, roundStep: 1000, categoryRules: {} };
    const baseMode = getDefaultPricingBase(db);
    const isStdBase = baseMode === 'standard';
    const riRules = (db.settings && db.settings.riPrefixRules) || U.DEFAULT_RI_PREFIX_MAP;

    const allProducts = db.products || [];
    const brands = Array.from(
      new Set([...U.KNOWN_BRANDS, ...allProducts.map((p) => getProductBrand(p)).filter(Boolean)])
    );

    const q = U.normalizeText(uiState.search);
    const filtered = allProducts.filter((p) => {
      const b = getProductBrand(p);
      if (uiState.brand !== 'all' && b !== uiState.brand) return false;
      if (uiState.riPrefix !== 'all') {
        const firstChar = String(p.code || '').trim().charAt(0);
        if (firstChar !== uiState.riPrefix) return false;
      }
      if (q) {
        const hay = U.normalizeText(`${p.code} ${p.name} ${b} ${p.sizes || ''} ${p.colors || ''} ${p.material || ''} ${p.supplier || ''}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const pageSize = uiState.viewMode === 'grid' ? 60 : 100;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (uiState.page > totalPages) uiState.page = totalPages;
    if (uiState.page < 1) uiState.page = 1;
    const pageSlice = filtered.slice((uiState.page - 1) * pageSize, uiState.page * pageSize);

    const catRulesCount = Object.keys(cfg.categoryRules || {}).length;
    const riMapSummary = Object.keys(riRules)
      .sort()
      .map((k) => `${k}→${riRules[k]}`)
      .join(' · ');

    container.innerHTML = `
      <!-- Thanh tìm kiếm, bộ lọc & nút thao tác gọn gàng -->
      <div class="toolbar">
        <div class="toolbar-group">
          <input type="text" class="input input-sm input-search" id="prod-search" placeholder="Tìm mã hàng (1BTWB...), tên, hãng SUMI/YORI..." value="${U.escapeHtml(uiState.search)}" />
          <select class="select select-sm" id="prod-brand-filter">
            <option value="all">Tất cả hãng (${allProducts.length.toLocaleString('vi-VN')} mẫu)</option>
            ${brands.map((b) => `<option value="${U.escapeHtml(b)}" ${uiState.brand === b ? 'selected' : ''}>Hãng ${U.escapeHtml(b)}</option>`).join('')}
          </select>
          <select class="select select-sm" id="prod-ri-filter">
            <option value="all" ${uiState.riPrefix === 'all' ? 'selected' : ''}>Mọi đầu mã ri</option>
            ${Object.keys(riRules)
              .sort()
              .map((k) => `<option value="${k}" ${uiState.riPrefix === k ? 'selected' : ''}>Đầu ${k} (${riRules[k]} cái/ri)</option>`)
              .join('')}
          </select>
        </div>
        <div class="toolbar-group">
          <div class="tabs">
            <button class="tab-btn ${uiState.viewMode === 'table' ? 'active' : ''}" data-viewmode="table">Bảng giá</button>
            <button class="tab-btn ${uiState.viewMode === 'grid' ? 'active' : ''}" data-viewmode="grid">Thẻ ảnh</button>
          </div>
          <button type="button" class="btn ${uiState.showQuickAdd ? 'btn-soft-primary' : 'btn-outline'} btn-sm" id="btn-toggle-quickadd" title="Mở khung gõ nhanh nhiều mẫu liên tiếp ngay trên bảng">⚡ Nhập nhanh</button>
          <button type="button" class="btn ${uiState.showAutoFill ? 'btn-soft-primary' : 'btn-outline'} btn-sm" id="btn-toggle-autofill" title="Cài đặt tự điền Giá shop ↔ Giá chuẩn khi thêm mẫu">⚙ Tự điền giá</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-prod-batch-size" title="Tạo cùng lúc bộ size Đầu 1, 2, 3, 5...">Bộ Size</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-prod-xlsm-import" title="Đọc trực tiếp file hoadon24.xlsm, YORI24.xlsm, luudo.xlsm...">📥 Nhập Excel</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-prod-xlsx-export" title="Xuất danh sách quần áo ra file Excel (.xlsx)">📊 Xuất Excel</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-prod-csv-import">Nhập CSV</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-prod-csv-export">Xuất CSV</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-prod-add">+ Thêm mẫu mới</button>
        </div>
      </div>

      <!-- Thanh cài đặt Tự điền Giá chuẩn <-> Giá shop (ẩn gọn mặc định, mở khi bấm ⚙ Tự điền giá) -->
      <div class="autofill-bar ${uiState.showAutoFill ? '' : 'hidden'}" id="prod-autofill-panel">
        <div class="flex items-center gap-2" style="flex-wrap:wrap;">
          <label class="font-bold" style="font-size:12px;">★ Giá gốc (+/- cho khách):</label>
          <select class="select select-sm font-bold" id="af-base-mode" style="padding:4px 8px;">
            <option value="standard" ${isStdBase ? 'selected' : ''}>Giá Chuẩn làm gốc (WINBO/SUMI)</option>
            <option value="shop" ${!isStdBase ? 'selected' : ''}>Giá Shop làm gốc (YORI)</option>
          </select>
          <label class="flex items-center gap-2 font-bold" style="cursor:pointer;">
            <input type="checkbox" id="af-enabled" ${cfg.enabled !== false ? 'checked' : ''} />
            <span>⚡ Tự điền giá còn lại:</span>
          </label>
          <select class="select select-sm" id="af-mode" style="padding:4px 8px;">
            <option value="amount" ${cfg.mode === 'amount' ? 'selected' : ''}>Chênh lệch (đ/cái)</option>
            <option value="percent" ${cfg.mode === 'percent' ? 'selected' : ''}>Chênh lệch (%)</option>
          </select>
          <input type="text" class="input input-sm num text-right font-bold" id="af-value" style="width:92px; padding:4px 8px;" value="${cfg.mode === 'percent' ? cfg.value : U.formatNum(cfg.value)}" />
          <select class="select select-sm" id="af-round" style="padding:4px 8px;" title="Làm tròn giá tự động">
            <option value="0" ${Number(cfg.roundStep) === 0 ? 'selected' : ''}>Không làm tròn</option>
            <option value="500" ${Number(cfg.roundStep) === 500 ? 'selected' : ''}>Tròn 500đ</option>
            <option value="1000" ${Number(cfg.roundStep) === 1000 ? 'selected' : ''}>Tròn 1.000đ</option>
            <option value="5000" ${Number(cfg.roundStep) === 5000 ? 'selected' : ''}>Tròn 5.000đ</option>
          </select>
        </div>
        <div class="flex items-center gap-2" style="flex-wrap:wrap;">
          <span class="badge badge-blue" title="Tự nhận Cái/ri theo chữ số đầu của Mã hàng">Đầu mã Cái/ri: ${U.escapeHtml(riMapSummary)}</span>
          <button type="button" class="btn btn-outline btn-xs" id="btn-af-cat-rules">Quy tắc theo Hãng (${catRulesCount})</button>
        </div>
      </div>

      <!-- Khung thêm nhanh mẫu quần áo mới (ẩn gọn mặc định, mở khi bấm ⚡ Nhập nhanh) -->
      <div class="quick-add-dock ${uiState.showQuickAdd ? '' : 'hidden'}" id="prod-quickadd-panel">
        <div class="flex items-center justify-between gap-2 mb-2" style="flex-wrap:wrap;">
          <div class="font-bold" style="font-size:13.5px;">
            ⚡ Nhập nhanh mẫu quần áo mới
            <span class="text-muted font-semibold" style="font-size:12px;">(Chỉ cần nhập Mã, Tên &amp; ${isStdBase ? 'Giá chuẩn' : 'Giá shop'} — giá còn lại tự điền)</span>
          </div>
          <div class="flex items-center gap-2" style="flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" id="btn-qa-switch-base" title="Đổi giá gốc dùng để khách +/- đi">
              ★ Gốc: ${isStdBase ? 'Giá Chuẩn' : 'Giá Shop'} ⇄ Đổi
            </button>
            <span class="badge badge-teal" id="qa-rule-pill"></span>
          </div>
        </div>

        <form id="form-quick-add" class="quick-add-grid">
          <div class="form-field">
            <label class="form-label">Mã hàng <span class="req">*</span></label>
            <input type="text" class="input input-sm font-mono font-bold" id="qa-code" placeholder="VD: 1BTWB402..." required />
          </div>
          <div class="form-field" style="position:relative;">
            <label class="form-label">Tên quần áo <span class="req">*</span></label>
            <input type="text" class="input input-sm" id="qa-name" autocomplete="off" placeholder="VD: BT cộc tay cổ tàu WB..." required />
            <div class="pos-search-results hidden" id="qa-suggest-box"></div>
          </div>
          <div class="form-field">
            <label class="form-label">Hãng</label>
            <input type="text" class="input input-sm font-semibold" id="qa-brand" list="dl-qa-brands" placeholder="SUMI, WINBO..." />
            <datalist id="dl-qa-brands">
              ${brands.map((b) => `<option value="${U.escapeHtml(b)}"></option>`).join('')}
            </datalist>
          </div>
          <div class="form-field">
            <label class="form-label">Cái / ri <span id="qa-ppr-tag" class="text-primary"></span></label>
            <input type="number" min="1" max="100" step="1" class="input input-sm num text-center font-bold" id="qa-ppr" value="8" />
          </div>
          ${
            isStdBase
              ? `<div class="form-field price-primary-field">
                  <label class="form-label">★ Giá chuẩn (GỐC) <span id="qa-cost-tag" class="text-primary"></span></label>
                  <input type="text" class="input input-sm num text-right font-bold" id="qa-cost" placeholder="Nhập trước, VD: 87.000" />
                </div>
                <div class="form-field">
                  <label class="form-label">Giá shop (tự tính) <span id="qa-shop-tag" class="text-primary"></span></label>
                  <input type="text" class="input input-sm num text-right" id="qa-shop" placeholder="Tự điền: 98.000" />
                </div>`
              : `<div class="form-field price-primary-field">
                  <label class="form-label">★ Giá shop (GỐC) <span id="qa-shop-tag" class="text-primary"></span></label>
                  <input type="text" class="input input-sm num text-right font-bold" id="qa-shop" placeholder="Nhập trước, VD: 98.000" />
                </div>
                <div class="form-field">
                  <label class="form-label">Giá chuẩn (tự suy) <span id="qa-cost-tag" class="text-primary"></span></label>
                  <input type="text" class="input input-sm num text-right" id="qa-cost" placeholder="Tự điền: 87.000" />
                </div>`
          }
          <div class="form-field">
            <label class="form-label">Size / Ghi chú</label>
            <input type="text" class="input input-sm" id="qa-sizes" placeholder="Ri 8 (1-8), Nhí..." />
          </div>
          <div class="form-field">
            <label class="form-label">&nbsp;</label>
            <div class="flex gap-1">
              <label class="btn btn-outline btn-sm" id="qa-img-label" style="cursor:pointer; padding:5.5px 9px;" title="Chọn nhanh ảnh mẫu quần áo">
                <span id="qa-img-ico">🖼</span>
                <input type="file" id="qa-img-file" accept="image/*" class="hidden" />
              </label>
              <button type="submit" class="btn btn-primary btn-sm flex-1">+ Lưu mẫu</button>
            </div>
          </div>
        </form>
        <div class="mt-2 flex items-center justify-between gap-2" style="font-size:12px; flex-wrap:wrap;">
          <div id="qa-margin-live" class="text-muted">Nhập Mã hàng đầu <strong>1..7</strong> để tự điền số cái/ri. Gõ <strong>${isStdBase ? 'Giá chuẩn' : 'Giá shop'}</strong> để tự điền giá còn lại.</div>
          <button type="button" class="btn btn-ghost btn-xs" id="btn-prod-add-full">Mở form đầy đủ (cài giá gốc, màu, Ctrl+V ảnh...)</button>
        </div>
      </div>

      <div class="card">
        ${
          filtered.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-title">Chưa có mẫu quần áo phù hợp</div>
                <div class="mb-3">Dùng thanh <strong>"Nhập nhanh mẫu quần áo mới"</strong> phía trên hoặc bấm <strong>"📥 Nhập Excel (.xlsm)"</strong> để đưa toàn bộ List Hàng từ file Excel cũ vào chỉ trong 2 giây!</div>
                <button type="button" class="btn btn-primary btn-sm" id="btn-empty-xlsm">📥 Nhập ngay từ file Excel (.xlsm / .xlsx)</button>
              </div>`
            : uiState.viewMode === 'grid'
            ? `<div class="card-body">
                <div class="product-grid">
                  ${pageSlice
                    .map((p) => {
                      const shopPrice = Number(p.wholesalePrice) || 0;
                      const stdPrice = Number(p.importPrice) || 0;
                      const diff = shopPrice - stdPrice;
                      const ppr = getProductPpr(p, db.settings);
                      const brand = getProductBrand(p);
                      return `
                        <div class="product-card">
                          <div class="product-card-img" data-zoom-prod="${p.id}" style="cursor:pointer;" title="Bấm để phóng to ảnh mẫu">
                            <span class="product-card-code font-mono">${U.escapeHtml(p.code)}</span>
                            <span class="product-card-cat-badge">${U.escapeHtml(brand)} • ${ppr}c/ri</span>
                            ${
                              p.image
                                ? `<img src="${U.escapeHtml(p.image)}" alt="${U.escapeHtml(p.name)}" />`
                                : `<div class="text-muted" style="text-align:center; font-size:12px;">
                                    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>
                                    <div>Chưa tải ảnh</div>
                                  </div>`
                            }
                          </div>
                          <div class="product-card-body">
                            <div class="product-card-name" title="${U.escapeHtml(p.name)}">${U.escapeHtml(p.name)}</div>
                            ${renderFashionTagsHtml(p, db.settings)}
                            <div class="flex items-center justify-between mt-2">
                              <div>
                                <div class="text-muted" style="font-size:11px;">Giá Shop / cái</div>
                                <div class="font-bold text-primary num" style="font-size:15.5px;">${U.formatVND(shopPrice)}</div>
                              </div>
                              <div class="text-right">
                                <div class="text-muted" style="font-size:11px;">Giá Chuẩn</div>
                                <div class="text-secondary num font-semibold">${stdPrice > 0 ? U.formatVND(stdPrice) : '—'}</div>
                              </div>
                            </div>
                            ${
                              stdPrice > 0
                                ? `<div style="font-size:11.5px;" class="${diff >= 0 ? 'text-success' : 'text-danger'}">Chênh lệch Shop - Chuẩn: ${diff >= 0 ? '+' : ''}${U.formatNum(diff)}đ/cái</div>`
                                : ''
                            }
                          </div>
                          <div class="product-card-footer">
                            <button class="btn btn-outline btn-xs" data-clone-prod="${p.id}">Nhân bản</button>
                            <div class="flex gap-1">
                              <button class="btn btn-soft-primary btn-xs" data-edit-prod="${p.id}">Sửa</button>
                              <button class="btn btn-soft-danger btn-xs" data-del-prod="${p.id}">Xóa</button>
                            </div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
              ${buildPaginationHtml(filtered.length, uiState.page, pageSize)}`
            : `<div class="table-wrap">
                <table class="table table-compact">
                  <thead>
                    <tr>
                      <th style="width:48px;">Ảnh</th>
                      <th style="width:108px;">Mã hàng</th>
                      <th>Tên quần áo • Thông tin</th>
                      <th style="width:88px;">Hãng</th>
                      <th class="text-center" style="width:78px;">Cái / ri</th>
                      <th class="text-right" style="width:136px;">${isStdBase ? 'Giá chuẩn ★ GỐC' : 'Giá chuẩn'}</th>
                      <th class="text-right" style="width:148px;">${isStdBase ? 'Giá Shop (tự tính)' : 'Giá Shop ★ GỐC'}</th>
                      <th class="text-right" style="width:104px;">Chênh lệch</th>
                      <th class="text-right" style="width:148px;">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${pageSlice
                      .map((p) => {
                        const shopPrice = Number(p.wholesalePrice) || 0;
                        const stdPrice = Number(p.importPrice) || 0;
                        const diff = shopPrice - stdPrice;
                        const ppr = getProductPpr(p, db.settings);
                        const brand = getProductBrand(p);
                        return `
                          <tr data-prod-row="${p.id}">
                            <td data-zoom-prod="${p.id}" style="cursor:pointer;" title="Bấm để xem ảnh lớn">${U.productThumbHtml(p, 'prod-thumb-sm')}</td>
                            <td class="font-mono font-bold text-primary">${U.escapeHtml(p.code)}</td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(p.name)}</div>
                              ${p.sizes || p.colors || p.material || p.note ? `<div class="text-muted" style="font-size:11.5px;">${U.escapeHtml([p.sizes, p.colors, p.material, p.note].filter(Boolean).join(' • '))}</div>` : ''}
                            </td>
                            <td><span class="badge ${brand === 'KHÁC' ? 'badge-gray' : 'badge-teal'}">${U.escapeHtml(brand)}</span></td>
                            <td class="text-center">
                              <input type="number" min="1" max="100" step="1" class="inline-price-input text-center" style="width:56px;" data-inline-ppr="${p.id}" value="${ppr}" title="Số cái mỗi ri (tự suy theo đầu mã, sửa trực tiếp được)" />
                            </td>
                            <td class="text-right">
                              <input type="text" class="inline-price-input" data-inline-cost="${p.id}" value="${U.formatNum(stdPrice)}" title="Sửa trực tiếp Giá chuẩn / Giá lấy rồi nhấn Enter" />
                            </td>
                            <td class="text-right nowrap">
                              <input type="text" class="inline-price-input shop-price" data-inline-shop="${p.id}" value="${U.formatNum(shopPrice)}" title="Sửa trực tiếp Giá shop rồi nhấn Enter" />
                              <button type="button" class="btn btn-ghost btn-xs" style="padding:2px 5px;" data-recalc-shop="${p.id}" title="${isStdBase ? 'Tự tính lại Giá shop từ Giá chuẩn' : 'Tự suy lại Giá chuẩn từ Giá shop'}">⚡</button>
                            </td>
                            <td class="text-right num" data-inline-margin="${p.id}">
                              ${
                                stdPrice > 0
                                  ? `<div class="font-semibold ${diff >= 0 ? 'text-success' : 'text-danger'}">${diff >= 0 ? '+' : ''}${U.formatNum(diff)}đ</div>`
                                  : '<span class="text-muted">—</span>'
                              }
                            </td>
                            <td class="text-right nowrap">
                              <button class="btn btn-outline btn-xs" data-clone-prod="${p.id}" title="Nhân bản mẫu này sang mã size mới">Nhân bản</button>
                              <button class="btn btn-soft-primary btn-xs" data-edit-prod="${p.id}">Sửa</button>
                              <button class="btn btn-soft-danger btn-xs" data-del-prod="${p.id}">Xóa</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>
              ${buildPaginationHtml(filtered.length, uiState.page, pageSize)}`
        }
      </div>
    `;

    // ---------- Bind Auto-Fill Rule Controls ----------
    const saveAutoFillSettings = async () => {
      const enabled = container.querySelector('#af-enabled').checked;
      const mode = container.querySelector('#af-mode').value;
      const rawVal = container.querySelector('#af-value').value;
      const val = mode === 'percent' ? Math.max(0, U.parseFloatSafe(rawVal, 0)) : Math.max(0, U.parseMoney(rawVal));
      const roundStep = parseInt(container.querySelector('#af-round').value, 10) || 0;
      const nextBase = container.querySelector('#af-base-mode').value === 'shop' ? 'shop' : 'standard';
      const baseChanged = nextBase !== getDefaultPricingBase(db);

      db.settings.defaultPricingBase = nextBase;
      db.settings.pricingAutoFill = Object.assign({}, db.settings.pricingAutoFill, { enabled, mode, value: val, roundStep });
      await App.persist();
      if (baseChanged) {
        App.toast(`Đã chuyển giá gốc sang: ${nextBase === 'standard' ? 'Giá Chuẩn làm gốc (+/- theo khách)' : 'Giá Shop làm gốc (trừ CK theo khách)'}`, 'success');
        renderProducts(container);
        return;
      }
      updateQaRulePill();
    };

    container.querySelector('#af-base-mode').addEventListener('change', saveAutoFillSettings);
    container.querySelector('#af-enabled').addEventListener('change', saveAutoFillSettings);
    container.querySelector('#af-mode').addEventListener('change', saveAutoFillSettings);
    container.querySelector('#af-value').addEventListener('change', saveAutoFillSettings);
    container.querySelector('#af-round').addEventListener('change', saveAutoFillSettings);
    container.querySelector('#btn-af-cat-rules').addEventListener('click', () => openCategoryPricingRulesModal(brands));
    const qaSwitchBtn = container.querySelector('#btn-qa-switch-base');
    if (qaSwitchBtn) {
      qaSwitchBtn.addEventListener('click', async () => {
        db.settings.defaultPricingBase = getDefaultPricingBase(db) === 'standard' ? 'shop' : 'standard';
        await App.persist();
        App.toast(`Đã đổi giá gốc sang: ${db.settings.defaultPricingBase === 'standard' ? 'Giá Chuẩn làm gốc' : 'Giá Shop làm gốc'}`, 'info');
        renderProducts(container);
      });
    }

    // ---------- Bind Inline Quick-Add Garment Dock ----------
    const qaCode = container.querySelector('#qa-code');
    const qaName = container.querySelector('#qa-name');
    const qaBrand = container.querySelector('#qa-brand');
    const qaPpr = container.querySelector('#qa-ppr');
    const qaPprTag = container.querySelector('#qa-ppr-tag');
    const qaSizes = container.querySelector('#qa-sizes');
    const qaCost = container.querySelector('#qa-cost');
    const qaShop = container.querySelector('#qa-shop');
    const qaRulePill = container.querySelector('#qa-rule-pill');
    const qaMarginLive = container.querySelector('#qa-margin-live');
    const qaCostTag = container.querySelector('#qa-cost-tag');
    const qaShopTag = container.querySelector('#qa-shop-tag');
    const qaSuggestBox = container.querySelector('#qa-suggest-box');
    const qaImgFile = container.querySelector('#qa-img-file');
    const qaImgIco = container.querySelector('#qa-img-ico');

    let qaImageDataUrl = '';
    let qaLastEdited = 'cost';
    let qaBrandManuallyEdited = false;

    const updateQaRulePill = () => {
      const rule = U.getPricingRule(db.settings, qaBrand.value);
      if (!rule.enabled) {
        qaRulePill.textContent = 'Tự điền giá đang tắt';
        qaRulePill.className = 'badge badge-gray';
      } else {
        const desc = rule.mode === 'amount' ? `+${U.formatNum(rule.value)}đ/cái` : `+${rule.value}%`;
        const catTxt = rule.fromCategory ? ` (${rule.categoryName})` : '';
        qaRulePill.textContent = `⚡ Tự điền${catTxt}: ${desc}`;
        qaRulePill.className = 'badge badge-teal';
      }
      updateQaMarginPreview();
    };

    const updateQaMarginPreview = () => {
      const cp = Math.max(0, U.parseMoney(qaCost.value));
      const sp = Math.max(0, U.parseMoney(qaShop.value));
      const ppr = Math.max(1, parseInt(qaPpr.value, 10) || 1);
      if (sp <= 0 && cp <= 0) {
        qaMarginLive.innerHTML = 'Nhập Mã hàng đầu <strong>1..7</strong> để tự điền số cái/ri. Gõ <strong>Giá chuẩn</strong> hoặc <strong>Giá shop</strong> để tự điền giá còn lại.';
        return;
      }
      if (cp > 0 && sp > 0) {
        const diff = sp - cp;
        qaMarginLive.innerHTML = `1 ri = <strong>${ppr} cái</strong> • Giá chuẩn: <strong>${U.formatVND(cp)}</strong> → Giá shop: <strong class="text-primary">${U.formatVND(sp)}</strong> • Chênh lệch: <strong class="${diff >= 0 ? 'text-success' : 'text-danger'}">${diff >= 0 ? '+' : ''}${U.formatNum(diff)}đ/cái</strong> (1 ri giá shop = <strong>${U.formatVND(sp * ppr)}</strong>)`;
      } else {
        qaMarginLive.innerHTML = `1 ri = <strong>${ppr} cái</strong> • Giá shop: <strong class="text-primary">${U.formatVND(sp)}</strong> (1 ri = <strong>${U.formatVND(sp * ppr)}</strong>)`;
      }
    };

    qaCode.addEventListener('input', () => {
      const code = qaCode.value.trim().toUpperCase();
      const inferredPpr = U.inferPiecesPerRi(code, db.settings, true);
      if (inferredPpr) {
        qaPpr.value = inferredPpr;
        qaPprTag.textContent = '⚡';
      } else {
        qaPprTag.textContent = '';
      }
      if (!qaBrandManuallyEdited) {
        const detected = U.detectBrand(qaName.value, code);
        if (detected !== 'KHÁC') {
          qaBrand.value = detected;
          updateQaRulePill();
        }
      }
      updateQaMarginPreview();
    });

    qaPpr.addEventListener('input', () => {
      qaPprTag.textContent = '';
      updateQaMarginPreview();
    });

    qaBrand.addEventListener('input', () => {
      qaBrandManuallyEdited = true;
      updateQaRulePill();
    });

    qaCost.addEventListener('input', () => {
      qaLastEdited = 'cost';
      qaCostTag.textContent = '';
      const rule = U.getPricingRule(db.settings, qaBrand.value);
      const cp = Math.max(0, U.parseMoney(qaCost.value));
      if (cp <= 0) {
        if (qaShopTag.textContent === '⚡') {
          qaShop.value = '';
          qaShopTag.textContent = '';
        }
      } else if (rule.enabled) {
        qaShop.value = U.formatNum(U.calcShopPriceFromCost(cp, rule));
        qaShopTag.textContent = '⚡';
      }
      updateQaMarginPreview();
    });

    qaShop.addEventListener('input', () => {
      qaLastEdited = 'shop';
      qaShopTag.textContent = '';
      const rule = U.getPricingRule(db.settings, qaBrand.value);
      const sp = Math.max(0, U.parseMoney(qaShop.value));
      if (sp <= 0) {
        if (qaCostTag.textContent === '⚡') {
          qaCost.value = '';
          qaCostTag.textContent = '';
        }
      } else if (rule.enabled) {
        qaCost.value = U.formatNum(U.calcCostPriceFromShop(sp, rule));
        qaCostTag.textContent = '⚡';
      }
      updateQaMarginPreview();
    });

    qaBrand.addEventListener('change', () => {
      const rule = U.getPricingRule(db.settings, qaBrand.value);
      if (rule.enabled) {
        if (qaLastEdited === 'cost' && U.parseMoney(qaCost.value) > 0) {
          qaShop.value = U.formatNum(U.calcShopPriceFromCost(U.parseMoney(qaCost.value), rule));
          qaShopTag.textContent = '⚡';
        } else if (qaLastEdited === 'shop' && U.parseMoney(qaShop.value) > 0) {
          qaCost.value = U.formatNum(U.calcCostPriceFromShop(U.parseMoney(qaShop.value), rule));
          qaCostTag.textContent = '⚡';
        }
      }
      updateQaRulePill();
    });

    qaName.addEventListener('input', () => {
      if (!qaBrandManuallyEdited) {
        const detected = U.detectBrand(qaName.value, qaCode.value);
        if (detected !== 'KHÁC') {
          qaBrand.value = detected;
          updateQaRulePill();
        }
      }
      const qn = U.normalizeText(qaName.value);
      if (!qn || qn.length < 2) {
        qaSuggestBox.classList.add('hidden');
        return;
      }
      const matches = allProducts
        .filter((p) => U.normalizeText(`${p.code} ${p.name}`).includes(qn))
        .slice(0, 6);
      if (matches.length === 0) {
        qaSuggestBox.classList.add('hidden');
        return;
      }
      qaSuggestBox.innerHTML =
        `<div style="padding:6px 10px; font-size:11px; color:var(--text-muted); border-bottom:1px solid var(--border);">⚡ Bấm vào mẫu có sẵn để chép nhanh tên, hãng &amp; giá:</div>` +
        matches
          .map(
            (p) => `
          <div class="pos-search-item" data-qa-pick="${p.id}">
            ${U.productThumbHtml(p, 'prod-thumb-sm')}
            <div class="flex-1" style="min-width:0;">
              <div class="font-semibold" style="font-size:13px;"><span class="font-mono text-primary">${U.escapeHtml(p.code)}</span> — ${U.escapeHtml(p.name)}</div>
              <div class="text-muted" style="font-size:11.5px;">${U.escapeHtml(getProductBrand(p))} • ${getProductPpr(p, db.settings)} cái/ri • Giá chuẩn: ${U.formatNum(p.importPrice)}đ</div>
            </div>
            <div class="text-right font-bold text-primary num" style="font-size:13px;">${U.formatVND(p.wholesalePrice)}</div>
          </div>
        `
          )
          .join('');
      qaSuggestBox.classList.remove('hidden');

      qaSuggestBox.querySelectorAll('[data-qa-pick]').forEach((row) => {
        row.addEventListener('click', () => {
          const picked = allProducts.find((x) => x.id === row.dataset.qaPick);
          if (!picked) return;
          qaName.value = picked.name;
          qaBrand.value = getProductBrand(picked);
          qaSizes.value = picked.sizes || '';
          qaCost.value = U.formatNum(picked.importPrice || 0);
          qaShop.value = U.formatNum(picked.wholesalePrice || 0);
          qaCostTag.textContent = '⚡';
          qaShopTag.textContent = '⚡';
          qaSuggestBox.classList.add('hidden');
          updateQaRulePill();
          qaCode.focus();
        });
      });
    });

    qaName.addEventListener('blur', () => {
      setTimeout(() => qaSuggestBox.classList.add('hidden'), 180);
    });

    qaImgFile.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        qaImageDataUrl = await U.compressImageFile(f, 720, 0.84);
        qaImgIco.textContent = '✓ Ảnh';
      } catch (err) {
        App.toast(err.message, 'error');
      }
    });

    container.querySelector('#form-quick-add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = qaCode.value.trim().toUpperCase();
      const name = qaName.value.trim();
      if (!code || !name) {
        App.toast('Vui lòng nhập Mã hàng và Tên quần áo', 'error');
        return;
      }
      const dup = allProducts.find((p) => p.code.toUpperCase() === code);
      if (dup) {
        App.toast(`Mã hàng "${code}" đã tồn tại (${dup.name})`, 'error');
        return;
      }

      const brand = (qaBrand.value.trim() || U.detectBrand(name, code)).toUpperCase();
      const piecesPerRi = Math.max(1, parseInt(qaPpr.value, 10) || U.inferPiecesPerRi(code, db.settings, false));
      let costPrice = Math.max(0, U.parseMoney(qaCost.value));
      let shopPrice = Math.max(0, U.parseMoney(qaShop.value));
      if (costPrice <= 0 && shopPrice <= 0) {
        App.toast('Vui lòng nhập ít nhất Giá chuẩn hoặc Giá shop (> 0đ)', 'error');
        (isStdBase ? qaCost : qaShop).focus();
        return;
      }
      const rule = U.getPricingRule(db.settings, brand);
      if (shopPrice <= 0 && costPrice > 0 && rule.enabled) {
        shopPrice = U.calcShopPriceFromCost(costPrice, rule);
      } else if (costPrice <= 0 && shopPrice > 0 && rule.enabled) {
        costPrice = U.calcCostPriceFromShop(shopPrice, rule);
      }

      let finalImage = '';
      if (qaImageDataUrl) {
        finalImage = await SiPro.Storage.uploadImage(qaImageDataUrl, code);
      }

      db.products.unshift({
        id: U.uid('prd'),
        code,
        name,
        brand,
        category: brand,
        piecesPerRi,
        sizes: qaSizes.value.trim() || (piecesPerRi > 1 ? `Ri ${piecesPerRi} cái` : ''),
        colors: '',
        material: '',
        unit: 'Cái',
        supplier: brand !== 'KHÁC' ? brand : '',
        importPrice: costPrice,
        wholesalePrice: shopPrice,
        image: finalImage,
        note: '',
        active: true,
        createdAt: new Date().toISOString(),
      });

      uiState.page = 1;
      await App.persist();
      const savedPriceSummary = isStdBase
        ? `Giá chuẩn: ${U.formatVND(costPrice)}${shopPrice > 0 ? ' • Giá shop: ' + U.formatVND(shopPrice) : ''}`
        : `Giá shop: ${U.formatVND(shopPrice)}${costPrice > 0 ? ' • Giá chuẩn: ' + U.formatVND(costPrice) : ''}`;
      App.toast(`⚡ Đã lưu ${code} (${piecesPerRi} cái/ri • ${brand}) — ${savedPriceSummary}`, 'success');
      renderProducts(container);
      const nextCodeEl = container.querySelector('#qa-code');
      if (nextCodeEl) nextCodeEl.focus();
    });

    updateQaRulePill();

    // ---------- Bind Inline Table Editing ----------
    const flashInput = (el) => {
      el.classList.add('saved-flash');
      setTimeout(() => el.classList.remove('saved-flash'), 800);
    };

    const refreshRowMargin = (pid) => {
      const p = allProducts.find((x) => x.id === pid);
      const cell = container.querySelector(`[data-inline-margin="${pid}"]`);
      if (!p || !cell) return;
      const sp = Number(p.wholesalePrice) || 0;
      const cp = Number(p.importPrice) || 0;
      const diff = sp - cp;
      cell.innerHTML =
        cp > 0
          ? `<div class="font-semibold ${diff >= 0 ? 'text-success' : 'text-danger'}">${diff >= 0 ? '+' : ''}${U.formatNum(diff)}đ</div>`
          : '<span class="text-muted">—</span>';
    };

    container.querySelectorAll('[data-inline-ppr]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const pid = inp.dataset.inlinePpr;
        const p = allProducts.find((x) => x.id === pid);
        if (!p) return;
        p.piecesPerRi = Math.max(1, parseInt(e.target.value, 10) || 1);
        p.updatedAt = new Date().toISOString();
        inp.value = p.piecesPerRi;
        await App.persist();
        flashInput(inp);
      });
    });

    container.querySelectorAll('[data-inline-cost]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const pid = inp.dataset.inlineCost;
        const p = allProducts.find((x) => x.id === pid);
        if (!p) return;
        p.importPrice = Math.max(0, U.parseMoney(e.target.value));
        p.updatedAt = new Date().toISOString();
        inp.value = U.formatNum(p.importPrice);
        await App.persist();
        flashInput(inp);
        refreshRowMargin(pid);
      });
    });

    container.querySelectorAll('[data-inline-shop]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const pid = inp.dataset.inlineShop;
        const p = allProducts.find((x) => x.id === pid);
        if (!p) return;
        p.wholesalePrice = Math.max(0, U.parseMoney(e.target.value));
        p.updatedAt = new Date().toISOString();
        inp.value = U.formatNum(p.wholesalePrice);
        await App.persist();
        flashInput(inp);
        refreshRowMargin(pid);
      });
    });

    container.querySelectorAll('[data-recalc-shop]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.recalcShop;
        const p = allProducts.find((x) => x.id === pid);
        if (!p) return;
        const curCost = Number(p.importPrice) || 0;
        const curShop = Number(p.wholesalePrice) || 0;
        if (curCost <= 0 && curShop <= 0) {
          App.toast('Hãy nhập ít nhất Giá chuẩn hoặc Giá shop trước để tính tự động giá còn lại', 'warning');
          return;
        }
        const rule = U.getPricingRule(db.settings, getProductBrand(p));
        const calcFromCost = (isStdBase && curCost > 0) || curShop <= 0;
        if (calcFromCost) {
          p.wholesalePrice = U.calcShopPriceFromCost(curCost, rule);
          p.updatedAt = new Date().toISOString();
          const shopInp = container.querySelector(`[data-inline-shop="${pid}"]`);
          if (shopInp) {
            shopInp.value = U.formatNum(p.wholesalePrice);
            flashInput(shopInp);
          }
          refreshRowMargin(pid);
          await App.persist();
          App.toast(`⚡ Đã tính lại Giá shop ${p.code} từ Giá chuẩn → ${U.formatVND(p.wholesalePrice)}`, 'success');
        } else {
          p.importPrice = U.calcCostPriceFromShop(curShop, rule);
          p.updatedAt = new Date().toISOString();
          const costInp = container.querySelector(`[data-inline-cost="${pid}"]`);
          if (costInp) {
            costInp.value = U.formatNum(p.importPrice);
            flashInput(costInp);
          }
          refreshRowMargin(pid);
          await App.persist();
          App.toast(`⚡ Đã suy lại Giá chuẩn ${p.code} từ Giá shop → ${U.formatVND(p.importPrice)}`, 'success');
        }
      });
    });

    // ---------- Pagination & Filters ----------
    container.querySelectorAll('[data-prod-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.page = parseInt(btn.dataset.prodPage, 10) || 1;
        renderProducts(container);
      });
    });

    const searchEl = container.querySelector('#prod-search');
    U.bindImeSearch(searchEl, (val, meta) => {
      uiState.search = val;
      uiState.page = 1;
      renderProducts(container);
      U.restoreInputFocus(container, '#prod-search', meta);
    });

    container.querySelector('#prod-brand-filter').addEventListener('change', (e) => {
      uiState.brand = e.target.value;
      uiState.page = 1;
      renderProducts(container);
    });
    container.querySelector('#prod-ri-filter').addEventListener('change', (e) => {
      uiState.riPrefix = e.target.value;
      uiState.page = 1;
      renderProducts(container);
    });
    container.querySelectorAll('[data-viewmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.viewMode = btn.dataset.viewmode;
        uiState.page = 1;
        renderProducts(container);
      });
    });

    const qaBtn = container.querySelector('#btn-toggle-quickadd');
    const qaPanel = container.querySelector('#prod-quickadd-panel');
    if (qaBtn && qaPanel) {
      qaBtn.addEventListener('click', () => {
        uiState.showQuickAdd = !uiState.showQuickAdd;
        qaPanel.classList.toggle('hidden', !uiState.showQuickAdd);
        qaBtn.className = `btn ${uiState.showQuickAdd ? 'btn-soft-primary' : 'btn-outline'} btn-sm`;
        if (uiState.showQuickAdd) qaCode.focus();
      });
    }
    const afBtn = container.querySelector('#btn-toggle-autofill');
    const afPanel = container.querySelector('#prod-autofill-panel');
    if (afBtn && afPanel) {
      afBtn.addEventListener('click', () => {
        uiState.showAutoFill = !uiState.showAutoFill;
        afPanel.classList.toggle('hidden', !uiState.showAutoFill);
        afBtn.className = `btn ${uiState.showAutoFill ? 'btn-soft-primary' : 'btn-outline'} btn-sm`;
      });
    }

    container.querySelector('#btn-prod-add').addEventListener('click', () => openProductModal(null));
    container.querySelector('#btn-prod-add-full').addEventListener('click', () => openProductModal(null));
    container.querySelector('#btn-prod-batch-size').addEventListener('click', () => openBatchSizeModal());
    container.querySelector('#btn-prod-xlsm-import').addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
    container.querySelector('#btn-prod-xlsx-export').addEventListener('click', () => SiPro.DataExport.exportSingleExcel(db, 'products'));
    const emptyXlsm = container.querySelector('#btn-empty-xlsm');
    if (emptyXlsm) emptyXlsm.addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
    container.querySelector('#btn-prod-csv-export').addEventListener('click', exportProductsCsv);
    container.querySelector('#btn-prod-csv-import').addEventListener('click', openImportCsvModal);

    container.querySelectorAll('[data-edit-prod]').forEach((btn) => {
      btn.addEventListener('click', () => openProductModal(btn.dataset.editProd));
    });
    container.querySelectorAll('[data-clone-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const src = allProducts.find((x) => x.id === btn.dataset.cloneProd);
        if (!src) return;
        // Gợi ý đổi đầu mã size 1→2 hoặc 2→3 khi nhân bản mẫu quần áo trẻ em!
        let suggestedCode = src.code + '_2';
        if (/^1/.test(src.code)) suggestedCode = '2' + src.code.slice(1);
        else if (/^2/.test(src.code)) suggestedCode = '3' + src.code.slice(1);
        openProductModal(null, null, {
          code: suggestedCode,
          name: src.name,
          brand: getProductBrand(src),
          category: src.category,
          piecesPerRi: U.inferPiecesPerRi(suggestedCode, db.settings, false),
          sizes: src.sizes,
          colors: src.colors,
          material: src.material,
          unit: src.unit,
          supplier: src.supplier,
          importPrice: (Number(src.importPrice) || 0) + (/^[12]/.test(src.code) ? 10000 : 0),
          wholesalePrice: (Number(src.wholesalePrice) || 0) + (/^[12]/.test(src.code) ? 10000 : 0),
          note: src.note,
        });
      });
    });
    container.querySelectorAll('[data-del-prod]').forEach((btn) => {
      btn.addEventListener('click', () => deleteProduct(btn.dataset.delProd));
    });
    container.querySelectorAll('[data-zoom-prod]').forEach((el) => {
      el.addEventListener('click', () => openProductZoomModal(el.dataset.zoomProd));
    });
  }

  // =========================================================================
  // Modal Tạo Nhanh Bộ Size (1-Nhí / 2-Đại / 3-Mẹ / 5-Ri7 / 6-Sơ sinh)
  // =========================================================================
  function openBatchSizeModal() {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const riRules = (db.settings && db.settings.riPrefixRules) || U.DEFAULT_RI_PREFIX_MAP;

    const presets = [
      { prefix: '1', label: 'Đầu 1 — Size Nhí', ppr: riRules['1'] || 8, delta: 0, checked: true },
      { prefix: '2', label: 'Đầu 2 — Size Đại', ppr: riRules['2'] || 6, delta: 10000, checked: true },
      { prefix: '3', label: 'Đầu 3 — Size Lớn / Mẹ', ppr: riRules['3'] || 5, delta: 20000, checked: false },
      { prefix: '5', label: 'Đầu 5 — Ri 7 (1-7)', ppr: riRules['5'] || 7, delta: 0, checked: false },
      { prefix: '6', label: 'Đầu 6 — Sơ sinh / Mũ', ppr: riRules['6'] || 10, delta: 0, checked: false },
      { prefix: '7', label: 'Đầu 7 — Ri 3', ppr: riRules['7'] || 3, delta: 0, checked: false },
    ];

    const bodyHtml = `
      <div class="alert-banner alert-teal mb-3">
        <div>
          Tạo cùng lúc nhiều mã size cho 1 mẫu quần áo (VD: gõ mã gốc <strong>BTWB405</strong> → tự sinh <strong>1BTWB405</strong> [8 cái/ri] và <strong>2BTWB405</strong> [6 cái/ri, +10.000đ]).
        </div>
      </div>

      <div class="form-grid mb-3">
        <div class="form-field">
          <label class="form-label">Mã gốc (không cần số đầu) <span class="req">*</span></label>
          <input type="text" class="input font-mono font-bold" id="bs-base-code" placeholder="VD: BTWB405, BG2410..." />
        </div>
        <div class="form-field">
          <label class="form-label">Hãng</label>
          <input type="text" class="input font-semibold" id="bs-brand" list="dl-bs-brands" placeholder="Tự nhận SUMI, WINBO, YORI..." />
          <datalist id="dl-bs-brands">
            ${U.KNOWN_BRANDS.map((b) => `<option value="${b}"></option>`).join('')}
          </datalist>
        </div>
        <div class="form-field form-full">
          <label class="form-label">Tên quần áo chung <span class="req">*</span></label>
          <input type="text" class="input" id="bs-base-name" placeholder="VD: BT cộc tay cổ tàu phối túi WB" />
        </div>
        ${
          getDefaultPricingBase(db) === 'standard'
            ? `<div class="form-field price-primary-field">
                <label class="form-label">★ 1. Giá chuẩn gốc — GIÁ GỐC (đ/cái)</label>
                <input type="text" class="input num text-right font-bold" id="bs-base-cost" placeholder="Nhập trước, VD: 87.000" />
              </div>
              <div class="form-field">
                <label class="form-label">2. Giá Shop gốc (tự tính từ Giá chuẩn)</label>
                <input type="text" class="input num text-right" id="bs-base-shop" placeholder="Tự điền: 98.000" />
              </div>`
            : `<div class="form-field price-primary-field">
                <label class="form-label">★ 1. Giá Shop gốc — GIÁ GỐC (đ/cái)</label>
                <input type="text" class="input num text-right font-bold" id="bs-base-shop" placeholder="Nhập trước, VD: 98.000" />
              </div>
              <div class="form-field">
                <label class="form-label">2. Giá chuẩn gốc (tự suy từ Giá shop)</label>
                <input type="text" class="input num text-right" id="bs-base-cost" placeholder="Tự điền: 87.000" />
              </div>`
        }
      </div>

      <div class="table-wrap mb-3" style="border:1px solid var(--border); border-radius:10px;">
        <table class="table table-compact">
          <thead>
            <tr>
              <th style="width:40px;" class="text-center">Chọn</th>
              <th>Đầu mã &amp; Phân loại</th>
              <th style="width:86px;" class="text-center">Cái / ri</th>
              <th style="width:128px;" class="text-right">Cộng thêm giá (đ)</th>
              <th>Mã &amp; Giá dự kiến</th>
            </tr>
          </thead>
          <tbody id="bs-rows">
            ${presets
              .map(
                (r, idx) => `
              <tr>
                <td class="text-center"><input type="checkbox" data-bs-chk="${idx}" ${r.checked ? 'checked' : ''} /></td>
                <td class="font-semibold">${U.escapeHtml(r.label)}</td>
                <td><input type="number" min="1" max="100" class="input input-sm num text-center" data-bs-ppr="${idx}" value="${r.ppr}" /></td>
                <td><input type="text" class="input input-sm num text-right" data-bs-delta="${idx}" value="${U.formatNum(r.delta)}" /></td>
                <td class="font-mono" style="font-size:12px;" data-bs-preview="${idx}">—</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    App.openModal({
      title: '⚡ Tạo nhanh bộ Size (Đầu 1 / 2 / 3 / 5 / 6 / 7)',
      size: 'lg',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="button" class="btn btn-primary" id="btn-bs-submit">Tạo các mã đã chọn</button>
      `,
      onOpen: (modalEl) => {
        const baseCodeEl = modalEl.querySelector('#bs-base-code');
        const baseNameEl = modalEl.querySelector('#bs-base-name');
        const brandEl = modalEl.querySelector('#bs-brand');
        const costEl = modalEl.querySelector('#bs-base-cost');
        const shopEl = modalEl.querySelector('#bs-base-shop');
        let brandTouched = false;

        const syncPreview = () => {
          const rawCode = baseCodeEl.value.trim().toUpperCase().replace(/^[1-7]/, '');
          const cost = Math.max(0, U.parseMoney(costEl.value));
          const shop = Math.max(0, U.parseMoney(shopEl.value));
          presets.forEach((r, idx) => {
            const pCell = modalEl.querySelector(`[data-bs-preview="${idx}"]`);
            if (!pCell) return;
            if (!rawCode) {
              pCell.innerHTML = '<span class="text-muted">Nhập mã gốc...</span>';
              return;
            }
            const fullCode = r.prefix + rawCode;
            const cVal = cost > 0 ? cost + r.delta : 0;
            const sVal = shop > 0 ? shop + r.delta : 0;
            const exists = db.products.some((p) => p.code.toUpperCase() === fullCode);
            pCell.innerHTML = `<strong class="${exists ? 'text-danger' : 'text-primary'}">${U.escapeHtml(fullCode)}</strong> ${
              exists ? '(đã có!)' : `• Shop ${U.formatNum(sVal)}đ${cVal > 0 ? ' / Chuẩn ' + U.formatNum(cVal) + 'đ' : ''}`
            }`;
          });
        };

        const autoBrand = () => {
          if (brandTouched) return;
          const b = U.detectBrand(baseNameEl.value, baseCodeEl.value);
          if (b !== 'KHÁC') brandEl.value = b;
        };

        baseCodeEl.addEventListener('input', () => { autoBrand(); syncPreview(); });
        baseNameEl.addEventListener('input', () => { autoBrand(); syncPreview(); });
        brandEl.addEventListener('input', () => { brandTouched = true; });
        costEl.addEventListener('input', () => {
          const cp = Math.max(0, U.parseMoney(costEl.value));
          const rule = U.getPricingRule(db.settings, brandEl.value);
          if (rule.enabled && cp > 0) shopEl.value = U.formatNum(U.calcShopPriceFromCost(cp, rule));
          syncPreview();
        });
        shopEl.addEventListener('input', () => {
          const sp = Math.max(0, U.parseMoney(shopEl.value));
          const rule = U.getPricingRule(db.settings, brandEl.value);
          if (rule.enabled && sp > 0) costEl.value = U.formatNum(U.calcCostPriceFromShop(sp, rule));
          syncPreview();
        });

        presets.forEach((r, idx) => {
          modalEl.querySelector(`[data-bs-chk="${idx}"]`).addEventListener('change', (e) => {
            r.checked = e.target.checked;
          });
          modalEl.querySelector(`[data-bs-ppr="${idx}"]`).addEventListener('input', (e) => {
            r.ppr = Math.max(1, parseInt(e.target.value, 10) || 1);
            syncPreview();
          });
          modalEl.querySelector(`[data-bs-delta="${idx}"]`).addEventListener('input', (e) => {
            r.delta = U.parseMoney(e.target.value);
            syncPreview();
          });
        });

        modalEl.querySelector('#btn-bs-submit').addEventListener('click', async () => {
          const rawCode = baseCodeEl.value.trim().toUpperCase().replace(/^[1-7]/, '');
          const baseName = baseNameEl.value.trim();
          let cost = Math.max(0, U.parseMoney(costEl.value));
          let shop = Math.max(0, U.parseMoney(shopEl.value));
          if (!rawCode || !baseName || (cost <= 0 && shop <= 0)) {
            App.toast('Vui lòng nhập Mã gốc, Tên quần áo và ít nhất Giá chuẩn hoặc Giá shop!', 'error');
            return;
          }
          const picked = presets.filter((r) => r.checked);
          if (!picked.length) {
            App.toast('Hãy tích chọn ít nhất 1 đầu mã size!', 'error');
            return;
          }
          const brand = (brandEl.value.trim() || U.detectBrand(baseName, rawCode)).toUpperCase();
          const rule = U.getPricingRule(db.settings, brand);
          if (shop <= 0 && cost > 0 && rule.enabled) shop = U.calcShopPriceFromCost(cost, rule);
          if (cost <= 0 && shop > 0 && rule.enabled) cost = U.calcCostPriceFromShop(shop, rule);
          let added = 0;
          let skipped = 0;
          for (const r of picked) {
            const fullCode = r.prefix + rawCode;
            if (db.products.some((p) => p.code.toUpperCase() === fullCode)) {
              skipped++;
              continue;
            }
            db.products.unshift({
              id: U.uid('prd'),
              code: fullCode,
              name: baseName,
              brand,
              category: brand,
              piecesPerRi: r.ppr,
              sizes: `Ri ${r.ppr} cái`,
              colors: '',
              material: '',
              unit: 'Cái',
              supplier: brand !== 'KHÁC' ? brand : '',
              importPrice: cost > 0 ? Math.max(0, cost + r.delta) : 0,
              wholesalePrice: shop > 0 ? Math.max(0, shop + r.delta) : 0,
              image: '',
              note: '',
              active: true,
              createdAt: new Date().toISOString(),
            });
            added++;
          }
          if (added === 0) {
            App.toast('Tất cả các mã size này đã tồn tại trong danh sách!', 'warning');
            return;
          }
          uiState.page = 1;
          await App.persist();
          App.closeModal();
          App.toast(`⚡ Đã tạo ${added} mã size cho "${baseName}"${skipped ? ` (bỏ qua ${skipped} mã trùng)` : ''}!`, 'success');
          App.renderCurrentView();
        });

        syncPreview();
        setTimeout(() => baseCodeEl.focus(), 40);
      },
    });
  }

  function openCategoryPricingRulesModal(existingBrands) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const cfg = App.db.settings.pricingAutoFill || { categoryRules: {} };
    const rulesObj = Object.assign({}, cfg.categoryRules || {});
    const rows = Array.from(new Set([...(existingBrands || []), ...Object.keys(rulesObj)])).map((cat) => ({
      category: cat,
      mode: rulesObj[cat] ? rulesObj[cat].mode : 'amount',
      value: rulesObj[cat] ? rulesObj[cat].value : '',
    }));

    const bodyHtml = `
      <div class="alert-banner alert-info">
        <div>
          Đặt mức tự điền <strong>Giá shop từ Giá chuẩn</strong> riêng theo từng Hãng (VD: WINBO +11.000đ, SUMI +10.000đ, YORI +12.000đ...).
          Để trống nếu dùng mức mặc định chung.
        </div>
      </div>
      <div id="cat-rules-list" style="display:flex; flex-direction:column; gap:8px;"></div>
      <button type="button" class="btn btn-soft-primary btn-xs mt-3" id="btn-cat-rule-add">+ Thêm hãng / nhóm hàng</button>
    `;

    App.openModal({
      title: 'Quy tắc tự điền Giá shop theo từng Hãng',
      size: 'md',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="button" class="btn btn-primary" id="btn-save-cat-rules">Lưu quy tắc</button>
      `,
      onOpen: (modalEl) => {
        const listHost = modalEl.querySelector('#cat-rules-list');
        const renderRows = () => {
          listHost.innerHTML = rows
            .map(
              (r, idx) => `
              <div class="flex gap-2 items-center">
                <input type="text" class="input input-sm flex-1 font-semibold" data-cr-cat="${idx}" value="${U.escapeHtml(r.category)}" placeholder="Tên Hãng (SUMI, WINBO, YORI...)" />
                <select class="select select-sm" style="width:124px;" data-cr-mode="${idx}">
                  <option value="amount" ${r.mode === 'amount' ? 'selected' : ''}>+ Tiền (đ/cái)</option>
                  <option value="percent" ${r.mode === 'percent' ? 'selected' : ''}>+ % lãi</option>
                </select>
                <input type="text" class="input input-sm num text-right" style="width:105px;" data-cr-val="${idx}" value="${r.value === '' ? '' : r.mode === 'percent' ? r.value : U.formatNum(r.value)}" placeholder="Mặc định" />
                <button type="button" class="btn btn-ghost btn-xs text-danger" data-cr-rm="${idx}">✕</button>
              </div>
            `
            )
            .join('');

          listHost.querySelectorAll('[data-cr-cat]').forEach((el) => {
            el.addEventListener('input', (e) => (rows[parseInt(e.target.dataset.crCat, 10)].category = e.target.value));
          });
          listHost.querySelectorAll('[data-cr-mode]').forEach((el) => {
            el.addEventListener('change', (e) => (rows[parseInt(e.target.dataset.crMode, 10)].mode = e.target.value));
          });
          listHost.querySelectorAll('[data-cr-val]').forEach((el) => {
            el.addEventListener('input', (e) => (rows[parseInt(e.target.dataset.crVal, 10)].value = e.target.value));
          });
          listHost.querySelectorAll('[data-cr-rm]').forEach((el) => {
            el.addEventListener('click', () => {
              rows.splice(parseInt(el.dataset.crRm, 10), 1);
              renderRows();
            });
          });
        };

        modalEl.querySelector('#btn-cat-rule-add').addEventListener('click', () => {
          rows.push({ category: '', mode: 'amount', value: 10000 });
          renderRows();
        });

        modalEl.querySelector('#btn-save-cat-rules').addEventListener('click', async () => {
          const nextMap = {};
          for (const r of rows) {
            const cat = String(r.category || '').trim().toUpperCase();
            if (!cat || r.value === '' || r.value === null || r.value === undefined) continue;
            const num = r.mode === 'percent' ? U.parseFloatSafe(r.value, -1) : U.parseMoney(r.value);
            if (num >= 0) nextMap[cat] = { mode: r.mode, value: num };
          }
          App.db.settings.pricingAutoFill.categoryRules = nextMap;
          await App.persist();
          App.closeModal();
          App.toast('Đã lưu quy tắc tự điền giá theo Hãng!', 'success');
          App.renderCurrentView();
        });

        renderRows();
      },
    });
  }

  function openProductModal(productId, onSaved, prefill) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;

    const editing = productId ? db.products.find((p) => p.id === productId) : null;
    const seed = editing || prefill || {};
    const defaultCode = editing ? editing.code : (prefill && prefill.code) || '';
    const defaultBrand = seed.brand || seed.category || (defaultCode ? U.detectBrand(seed.name || '', defaultCode) : '');
    const defaultPpr = Number(seed.piecesPerRi) > 0 ? seed.piecesPerRi : (defaultCode ? U.inferPiecesPerRi(defaultCode, db.settings, false) : 8);
    const brands = Array.from(new Set([...U.KNOWN_BRANDS, ...db.products.map((p) => getProductBrand(p)).filter(Boolean)]));
    const suppliers = Array.from(new Set(db.products.map((p) => p.supplier).filter(Boolean)));

    let currentImageUrl = editing ? editing.image || '' : '';
    let pendingDataUrl = null;
    let activeBase = getDefaultPricingBase(db);
    const hasExtraSeed = Boolean(
      editing &&
        (editing.image || editing.sizes || editing.colors || editing.supplier || editing.note || (editing.unit && editing.unit !== 'Cái'))
    );
    const initRule = U.getPricingRule(db.settings, defaultBrand);

    const bodyHtml = `
      <form id="form-product" class="form-grid">
        <!-- 1. Thông tin cốt lõi (4 ô nhanh gọn) -->
        <div class="form-field">
          <label class="form-label">Mã hàng (Đầu 1..7 tự suy Cái/ri) <span class="req">*</span></label>
          <input type="text" class="input font-mono font-bold" id="pm-code" name="code" required value="${U.escapeHtml(defaultCode)}" placeholder="VD: 1BTWB401, 2BG2401, 5BTSM6273..." />
        </div>
        <div class="form-field">
          <label class="form-label">Số Cái / Ri <span id="pm-ppr-auto" class="text-primary"></span></label>
          <input type="number" min="1" max="100" step="1" class="input num font-bold" id="pm-ppr" name="piecesPerRi" value="${defaultPpr}" />
          <span class="form-hint">1→8 · 2→6 · 3→5 · 4→4 · 5→7 · 6→10 · 7→3 cái/ri</span>
        </div>

        <div class="form-field">
          <label class="form-label">Tên quần áo <span class="req">*</span></label>
          <input type="text" class="input" id="pm-name" name="name" required value="${U.escapeHtml(seed.name || '')}" placeholder="VD: BT cộc tay cổ tàu phối túi WB..." />
        </div>

        <div class="form-field">
          <label class="form-label">Hãng / Dòng hàng</label>
          <input type="text" class="input font-semibold" id="pm-brand" name="brand" list="dl-brands" value="${U.escapeHtml(defaultBrand)}" placeholder="Tự nhận SUMI, WINBO, YORI..." />
          <datalist id="dl-brands">
            ${brands.map((b) => `<option value="${U.escapeHtml(b)}"></option>`).join('')}
          </datalist>
        </div>

        <!-- 2. Khối cài đặt & nhập giá thông minh (cài ngay trong lúc thêm sản phẩm mới!) -->
        <div class="form-field form-full">
          <div class="price-box-card">
            <div>
              <div class="form-label mb-1" style="margin-bottom:5px;">Chọn giá nào làm <strong>GIÁ GỐC</strong> để các khách hàng khác cộng (+) hoặc trừ (−) đi:</div>
              <div class="pricing-mode-toggle" id="pm-base-toggle">
                <button type="button" class="pricing-mode-btn ${activeBase === 'standard' ? 'active' : ''}" data-pm-base="standard">
                  <span class="pm-title">★ Giá Chuẩn làm gốc (Khuyên dùng)</span>
                  <span class="pm-sub">Nhập Giá Chuẩn trước → khách sỉ +/− theo Hãng/mức; Giá Shop tự cộng thêm</span>
                </button>
                <button type="button" class="pricing-mode-btn ${activeBase === 'shop' ? 'active' : ''}" data-pm-base="shop">
                  <span class="pm-title">★ Giá Shop làm gốc (Kiểu YORI)</span>
                  <span class="pm-sub">Nhập Giá Shop trước → khách sỉ trừ chiết khấu từ đây; Giá Chuẩn tự suy ngược</span>
                </button>
              </div>
            </div>

            <div class="price-inputs-grid" id="pm-price-inputs">
              <div class="form-field ${activeBase === 'standard' ? 'price-primary-field' : ''}" id="pm-cost-wrap" style="order:${activeBase === 'standard' ? 1 : 2};">
                <label class="form-label" id="pm-cost-label">
                  ${activeBase === 'standard' ? '1. Giá Chuẩn — GIÁ GỐC (đ/cái) <span class="req">*</span>' : '2. Giá Chuẩn / Giá lấy (tự suy)'}
                  <span id="pm-cost-auto" class="text-primary"></span>
                </label>
                <div class="flex gap-1">
                  <input type="text" class="input num text-right flex-1" id="pm-cost-price" name="importPrice" value="${seed.importPrice ? U.formatNum(seed.importPrice) : ''}" placeholder="VD: 87.000" />
                  <button type="button" class="btn btn-outline btn-xs ${activeBase === 'standard' ? 'hidden' : ''}" id="btn-pm-recalc-cost" title="Tự suy lại Giá chuẩn từ Giá shop">⚡</button>
                </div>
              </div>

              <div class="form-field ${activeBase === 'shop' ? 'price-primary-field' : ''}" id="pm-shop-wrap" style="order:${activeBase === 'shop' ? 1 : 2};">
                <label class="form-label" id="pm-shop-label">
                  ${activeBase === 'shop' ? '1. Giá Shop — GIÁ GỐC (đ/cái) <span class="req">*</span>' : '2. Giá Shop (tự tính để in HĐ)'}
                  <span id="pm-shop-auto" class="text-primary"></span>
                </label>
                <div class="flex gap-1">
                  <input type="text" class="input num text-right flex-1" id="pm-shop-price" name="wholesalePrice" value="${seed.wholesalePrice ? U.formatNum(seed.wholesalePrice) : ''}" placeholder="VD: 98.000" />
                  <button type="button" class="btn btn-outline btn-xs ${activeBase === 'shop' ? 'hidden' : ''}" id="btn-pm-recalc-shop" title="Tự tính lại Giá shop từ Giá chuẩn">⚡</button>
                </div>
              </div>
            </div>

            <!-- Cài đặt mức chênh lệch tự điền trực tiếp ngay tại đây -->
            <div class="price-rule-inline">
              <label class="flex items-center gap-1 font-semibold" style="cursor:pointer;">
                <input type="checkbox" id="pm-af-enabled" ${initRule.enabled ? 'checked' : ''} />
                <span>⚡ Tự tính giá còn lại:</span>
              </label>
              <select class="select" id="pm-af-mode" style="width:106px;">
                <option value="amount" ${initRule.mode === 'amount' ? 'selected' : ''}>± VNĐ / cái</option>
                <option value="percent" ${initRule.mode === 'percent' ? 'selected' : ''}>± % lãi</option>
              </select>
              <input type="text" class="input num text-right font-bold" id="pm-af-val" style="width:82px;" value="${initRule.mode === 'percent' ? initRule.value : U.formatNum(initRule.value)}" title="Mức chênh lệch giữa Giá chuẩn và Giá shop" />
              <select class="select" id="pm-af-round" style="width:104px;" title="Làm tròn tự động">
                <option value="0" ${Number(initRule.roundStep) === 0 ? 'selected' : ''}>Không tròn</option>
                <option value="500" ${Number(initRule.roundStep) === 500 ? 'selected' : ''}>Tròn 500đ</option>
                <option value="1000" ${Number(initRule.roundStep) === 1000 ? 'selected' : ''}>Tròn 1.000đ</option>
                <option value="5000" ${Number(initRule.roundStep) === 5000 ? 'selected' : ''}>Tròn 5.000đ</option>
              </select>
              <span class="badge badge-gray" id="pm-af-scope-badge" style="margin-left:auto;"></span>
            </div>

            <div class="alert-banner alert-teal" style="margin-bottom:0; padding:8px 11px; display:block;" id="pm-margin-preview"></div>
          </div>
        </div>

        <!-- 3. Thông tin mở rộng & Ảnh mẫu (thu gọn gọn gàng khi thêm mới để đỡ rối mắt) -->
        <div class="form-field form-full">
          <button type="button" class="btn btn-outline btn-xs" id="btn-pm-more-toggle" style="align-self:flex-start;">
            ${hasExtraSeed ? '▾ Ẩn bớt thông tin phụ & Ảnh mẫu' : '▸ Thêm thông tin phụ (Size, Màu, Xưởng, Ghi chú) & Ảnh mẫu (Ctrl+V dán ảnh bất kỳ lúc nào)'}
          </button>
        </div>

        <div class="form-full ${hasExtraSeed ? '' : 'hidden'}" id="pm-more-section">
          <div class="form-grid">
            <div class="form-field">
              <label class="form-label">Đơn vị tính</label>
              <input type="text" class="input" name="unit" list="dl-units" value="${U.escapeHtml(seed.unit || 'Cái')}" />
              <datalist id="dl-units">
                ${FASHION_UNITS.map((u) => `<option value="${u}"></option>`).join('')}
              </datalist>
            </div>

            <div class="form-field">
              <label class="form-label">Size / Mô tả Ri</label>
              <input type="text" class="input" name="sizes" value="${U.escapeHtml(seed.sizes || '')}" placeholder="VD: Nhí 1-8, Đại 9-14..." />
            </div>

            <div class="form-field">
              <label class="form-label">Màu sắc / Chất liệu</label>
              <input type="text" class="input" name="colors" value="${U.escapeHtml(seed.colors || '')}" placeholder="VD: Đỏ, Vàng, Cotton..." />
            </div>

            <div class="form-field">
              <label class="form-label">Xưởng / Nguồn hàng (tùy chọn)</label>
              <input type="text" class="input" name="supplier" list="dl-suppliers" value="${U.escapeHtml(seed.supplier || '')}" placeholder="Tên xưởng/sạp..." />
              <datalist id="dl-suppliers">
                ${suppliers.map((s) => `<option value="${U.escapeHtml(s)}"></option>`).join('')}
              </datalist>
            </div>

            <div class="form-field form-full">
              <label class="form-label">Ghi chú mẫu hàng</label>
              <input type="text" class="input" name="note" value="${U.escapeHtml(seed.note || '')}" placeholder="Ghi chú riêng..." />
            </div>

            <div class="form-field form-full">
              <label class="form-label">Ảnh mẫu quần áo (nếu có)</label>
              <div class="image-upload-box" id="prod-img-dropzone">
                <div class="prod-thumb prod-thumb-lg" id="prod-img-preview">
                  ${currentImageUrl ? `<img src="${U.escapeHtml(currentImageUrl)}" alt="Preview" />` : `<span class="text-muted" style="font-size:11px; text-align:center;">Chưa có ảnh</span>`}
                </div>
                <div class="flex-1">
                  <div class="flex gap-2 mb-2" style="flex-wrap:wrap;">
                    <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                      <span>Chọn ảnh mẫu từ máy</span>
                      <input type="file" id="prod-img-file" accept="image/*" class="hidden" />
                    </label>
                    <button type="button" class="btn btn-soft-danger btn-sm ${currentImageUrl ? '' : 'hidden'}" id="btn-prod-img-clear">Xóa ảnh</button>
                  </div>
                  <div class="form-hint">Copy ảnh mẫu từ Zalo/Facebook rồi bấm <strong>Ctrl+V</strong> hoặc kéo thả vào khung!</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
      <button type="submit" form="form-product" class="btn btn-primary">${editing ? 'Lưu thay đổi' : 'Lưu mẫu quần áo'}</button>
    `;

    let pasteHandler = null;

    App.openModal({
      title: editing ? `Chỉnh sửa mẫu — ${editing.code}` : 'Thêm mẫu quần áo mới',
      size: 'md',
      bodyHtml,
      footerHtml,
      onClose: () => {
        if (pasteHandler) document.removeEventListener('paste', pasteHandler);
      },
      onOpen: (modalEl) => {
        const codeEl = modalEl.querySelector('#pm-code');
        const nameEl = modalEl.querySelector('#pm-name');
        const pprEl = modalEl.querySelector('#pm-ppr');
        const pprAuto = modalEl.querySelector('#pm-ppr-auto');
        const brandEl = modalEl.querySelector('#pm-brand');
        const shopEl = modalEl.querySelector('#pm-shop-price');
        const costEl = modalEl.querySelector('#pm-cost-price');
        const costWrap = modalEl.querySelector('#pm-cost-wrap');
        const shopWrap = modalEl.querySelector('#pm-shop-wrap');
        const costLabel = modalEl.querySelector('#pm-cost-label');
        const shopLabel = modalEl.querySelector('#pm-shop-label');
        const btnRecalcCost = modalEl.querySelector('#btn-pm-recalc-cost');
        const btnRecalcShop = modalEl.querySelector('#btn-pm-recalc-shop');
        const afEnabledEl = modalEl.querySelector('#pm-af-enabled');
        const afModeEl = modalEl.querySelector('#pm-af-mode');
        const afValEl = modalEl.querySelector('#pm-af-val');
        const afRoundEl = modalEl.querySelector('#pm-af-round');
        const afScopeBadge = modalEl.querySelector('#pm-af-scope-badge');
        const marginEl = modalEl.querySelector('#pm-margin-preview');
        const moreBtn = modalEl.querySelector('#btn-pm-more-toggle');
        const moreSection = modalEl.querySelector('#pm-more-section');

        let brandEdited = Boolean(editing);
        let moreOpen = hasExtraSeed;

        const setMoreOpen = (open) => {
          moreOpen = Boolean(open);
          moreSection.classList.toggle('hidden', !moreOpen);
          moreBtn.textContent = moreOpen
            ? '▾ Ẩn bớt thông tin phụ & Ảnh mẫu'
            : '▸ Thêm thông tin phụ (Size, Màu, Xưởng, Ghi chú) & Ảnh mẫu (Ctrl+V dán ảnh bất kỳ lúc nào)';
        };
        moreBtn.addEventListener('click', () => setMoreOpen(!moreOpen));

        const syncRuleControlsFromBrand = () => {
          const rule = U.getPricingRule(db.settings, brandEl.value);
          afEnabledEl.checked = rule.enabled;
          afModeEl.value = rule.mode;
          afValEl.value = rule.mode === 'percent' ? rule.value : U.formatNum(rule.value);
          afRoundEl.value = String(rule.roundStep || 0);
          afScopeBadge.textContent = rule.fromCategory
            ? `Đang áp mức hãng ${rule.categoryName}`
            : 'Mức chênh lệch chung';
          afScopeBadge.className = `badge ${rule.fromCategory ? 'badge-purple' : 'badge-gray'}`;
        };

        const applyBaseModeUi = () => {
          const isStd = activeBase === 'standard';
          modalEl.querySelectorAll('[data-pm-base]').forEach((b) => {
            b.classList.toggle('active', b.dataset.pmBase === activeBase);
          });
          costWrap.style.order = isStd ? '1' : '2';
          shopWrap.style.order = isStd ? '2' : '1';
          costWrap.classList.toggle('price-primary-field', isStd);
          shopWrap.classList.toggle('price-primary-field', !isStd);
          costLabel.innerHTML = `${isStd ? '1. Giá Chuẩn — GIÁ GỐC (đ/cái) <span class="req">*</span>' : '2. Giá Chuẩn / Giá lấy (tự suy)'} <span id="pm-cost-auto" class="text-primary"></span>`;
          shopLabel.innerHTML = `${!isStd ? '1. Giá Shop — GIÁ GỐC (đ/cái) <span class="req">*</span>' : '2. Giá Shop (tự tính để in HĐ)'} <span id="pm-shop-auto" class="text-primary"></span>`;
          btnRecalcCost.classList.toggle('hidden', isStd);
          btnRecalcShop.classList.toggle('hidden', !isStd);
        };

        const setAutoTag = (which, txt) => {
          const tagEl = modalEl.querySelector(which === 'cost' ? '#pm-cost-auto' : '#pm-shop-auto');
          if (tagEl) tagEl.textContent = txt;
        };

        const updateMargin = () => {
          const sp = Math.max(0, U.parseMoney(shopEl.value));
          const cp = Math.max(0, U.parseMoney(costEl.value));
          const ppr = Math.max(1, parseInt(pprEl.value, 10) || 1);
          const brand = (brandEl.value.trim() || U.detectBrand(nameEl.value, codeEl.value)).toUpperCase();
          const baseLabel = activeBase === 'standard' ? 'Giá Chuẩn' : 'Giá Shop';
          const primaryVal = activeBase === 'standard' ? (cp || sp) : (sp || cp);

          if (cp <= 0 && sp <= 0) {
            marginEl.innerHTML = `<div><strong>Gợi ý:</strong> Gõ <strong>${baseLabel}</strong> (ô 1 bên trên) — phần mềm sẽ tự điền ô còn lại và hiển thị ngay giá bán thực tế cho từng khách sỉ!</div>`;
            return;
          }

          const diff = sp - cp;
          const summaryLine =
            cp > 0 && sp > 0
              ? `1 ri = <strong>${ppr} cái</strong> • Giá chuẩn: <strong>${U.formatVND(cp)}</strong> → Giá shop: <strong>${U.formatVND(sp)}</strong> • Chênh lệch: <strong class="${diff >= 0 ? 'text-success' : 'text-danger'}">${diff >= 0 ? '+' : ''}${U.formatNum(diff)}đ/cái</strong> (1 ri giá gốc = <strong>${U.formatVND(primaryVal * ppr)}</strong>)`
              : `1 ri = <strong>${ppr} cái</strong> • ${baseLabel}: <strong>${U.formatVND(primaryVal)}/cái</strong> (1 ri = <strong>${U.formatVND(primaryVal * ppr)}</strong>)`;

          const tempProd = {
            id: editing ? editing.id : '__preview__',
            code: codeEl.value.trim().toUpperCase() || '1TEST',
            name: nameEl.value.trim() || 'Mẫu mới',
            brand,
            category: brand,
            piecesPerRi: ppr,
            unit: 'Cái',
            importPrice: cp,
            wholesalePrice: sp,
          };
          marginEl.innerHTML = `<div>${summaryLine}</div>${buildCustomerPreviewHtml(db, tempProd, activeBase)}`;
        };

        const recalcSecondaryFromPrimary = (forceEvenWhenEditing = false) => {
          if (editing && !forceEvenWhenEditing) return;
          const rule = U.getPricingRule(db.settings, brandEl.value);
          if (!rule.enabled) return;
          if (activeBase === 'standard') {
            const cp = Math.max(0, U.parseMoney(costEl.value));
            if (cp > 0) {
              shopEl.value = U.formatNum(U.calcShopPriceFromCost(cp, rule));
              setAutoTag('shop', '⚡ tự tính');
            }
          } else {
            const sp = Math.max(0, U.parseMoney(shopEl.value));
            if (sp > 0) {
              costEl.value = U.formatNum(U.calcCostPriceFromShop(sp, rule));
              setAutoTag('cost', '⚡ tự suy');
            }
          }
        };

        modalEl.querySelectorAll('[data-pm-base]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const next = btn.dataset.pmBase === 'shop' ? 'shop' : 'standard';
            if (next === activeBase) return;
            activeBase = next;
            db.settings.defaultPricingBase = activeBase;
            await App.persist();
            applyBaseModeUi();
            updateMargin();
            (activeBase === 'standard' ? costEl : shopEl).focus();
          });
        });

        const saveInlineAutoFillRule = async () => {
          const enabled = afEnabledEl.checked;
          const mode = afModeEl.value === 'percent' ? 'percent' : 'amount';
          const val = mode === 'percent' ? Math.max(0, U.parseFloatSafe(afValEl.value, 0)) : Math.max(0, U.parseMoney(afValEl.value));
          const roundStep = parseInt(afRoundEl.value, 10) || 0;
          const curBrand = brandEl.value.trim().toUpperCase();
          const curRule = U.getPricingRule(db.settings, curBrand);

          const nextAf = Object.assign({}, db.settings.pricingAutoFill, { enabled, roundStep });
          nextAf.categoryRules = Object.assign({}, nextAf.categoryRules || {});
          if (curRule.fromCategory && curBrand) {
            nextAf.categoryRules[curBrand] = { mode, value: val };
          } else {
            nextAf.mode = mode;
            nextAf.value = val;
          }
          db.settings.pricingAutoFill = nextAf;
          await App.persist();
          syncRuleControlsFromBrand();
          recalcSecondaryFromPrimary(true);
          updateMargin();
        };

        afEnabledEl.addEventListener('change', saveInlineAutoFillRule);
        afModeEl.addEventListener('change', saveInlineAutoFillRule);
        afValEl.addEventListener('change', saveInlineAutoFillRule);
        afRoundEl.addEventListener('change', saveInlineAutoFillRule);

        btnRecalcShop.addEventListener('click', () => {
          const cp = Math.max(0, U.parseMoney(costEl.value));
          if (cp <= 0) {
            App.toast('Hãy nhập Giá chuẩn trước để tính Giá shop', 'warning');
            return;
          }
          const rule = U.getPricingRule(db.settings, brandEl.value);
          shopEl.value = U.formatNum(U.calcShopPriceFromCost(cp, rule));
          setAutoTag('shop', '⚡ tự tính');
          updateMargin();
        });

        btnRecalcCost.addEventListener('click', () => {
          const sp = Math.max(0, U.parseMoney(shopEl.value));
          if (sp <= 0) {
            App.toast('Hãy nhập Giá shop trước để suy ra Giá chuẩn', 'warning');
            return;
          }
          const rule = U.getPricingRule(db.settings, brandEl.value);
          costEl.value = U.formatNum(U.calcCostPriceFromShop(sp, rule));
          setAutoTag('cost', '⚡ tự suy');
          updateMargin();
        });

        codeEl.addEventListener('input', () => {
          if (!editing) {
            const inferred = U.inferPiecesPerRi(codeEl.value, db.settings, true);
            if (inferred) {
              pprEl.value = inferred;
              pprAuto.textContent = '⚡ tự điền';
            }
          }
          if (!brandEdited) {
            const b = U.detectBrand(nameEl.value, codeEl.value);
            if (b !== 'KHÁC') {
              brandEl.value = b;
              syncRuleControlsFromBrand();
            }
          }
          updateMargin();
        });

        nameEl.addEventListener('input', () => {
          if (!brandEdited) {
            const b = U.detectBrand(nameEl.value, codeEl.value);
            if (b !== 'KHÁC') {
              brandEl.value = b;
              syncRuleControlsFromBrand();
            }
          }
        });

        pprEl.addEventListener('input', () => {
          pprAuto.textContent = '';
          updateMargin();
        });

        brandEl.addEventListener('input', () => {
          brandEdited = true;
          syncRuleControlsFromBrand();
          updateMargin();
        });

        costEl.addEventListener('input', () => {
          setAutoTag('cost', '');
          const rule = U.getPricingRule(db.settings, brandEl.value);
          const cp = Math.max(0, U.parseMoney(costEl.value));
          if (!editing && rule.enabled && cp > 0) {
            shopEl.value = U.formatNum(U.calcShopPriceFromCost(cp, rule));
            setAutoTag('shop', '⚡ tự tính');
          }
          updateMargin();
        });

        shopEl.addEventListener('input', () => {
          setAutoTag('shop', '');
          const rule = U.getPricingRule(db.settings, brandEl.value);
          const sp = Math.max(0, U.parseMoney(shopEl.value));
          if (!editing && rule.enabled && sp > 0) {
            costEl.value = U.formatNum(U.calcCostPriceFromShop(sp, rule));
            setAutoTag('cost', '⚡ tự suy');
          }
          updateMargin();
        });

        brandEl.addEventListener('change', () => {
          syncRuleControlsFromBrand();
          recalcSecondaryFromPrimary(false);
          updateMargin();
        });
        syncRuleControlsFromBrand();
        updateMargin();

        const previewEl = modalEl.querySelector('#prod-img-preview');
        const clearBtn = modalEl.querySelector('#btn-prod-img-clear');
        const fileInput = modalEl.querySelector('#prod-img-file');
        const dropzone = modalEl.querySelector('#prod-img-dropzone');

        const handleFile = async (file) => {
          try {
            const dataUrl = await U.compressImageFile(file, 720, 0.84);
            pendingDataUrl = dataUrl;
            currentImageUrl = dataUrl;
            previewEl.innerHTML = `<img src="${dataUrl}" alt="Preview" />`;
            clearBtn.classList.remove('hidden');
            setMoreOpen(true);
          } catch (err) {
            App.toast(err.message, 'error');
          }
        };

        fileInput.addEventListener('change', (e) => {
          if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
        });
        dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
        dropzone.addEventListener('drop', (e) => {
          e.preventDefault();
          dropzone.classList.remove('dragover');
          const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) handleFile(f);
        });

        pasteHandler = (e) => {
          const items = e.clipboardData && e.clipboardData.items;
          if (!items) return;
          for (const it of items) {
            if (it.type && it.type.startsWith('image/')) {
              const f = it.getAsFile();
              if (f) handleFile(f);
              break;
            }
          }
        };
        document.addEventListener('paste', pasteHandler);

        clearBtn.addEventListener('click', () => {
          currentImageUrl = '';
          pendingDataUrl = null;
          fileInput.value = '';
          previewEl.innerHTML = '<span class="text-muted" style="font-size:11px; text-align:center;">Chưa có ảnh</span>';
          clearBtn.classList.add('hidden');
        });

        const form = modalEl.querySelector('#form-product');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const code = String(fd.get('code') || '').trim().toUpperCase();
          const name = String(fd.get('name') || '').trim();
          if (!code || !name) {
            App.toast('Vui lòng nhập đầy đủ Mã hàng và Tên quần áo', 'error');
            return;
          }

          const duplicate = db.products.find((p) => p.code.toUpperCase() === code && (!editing || p.id !== editing.id));
          if (duplicate) {
            App.toast(`Mã hàng "${code}" đã tồn tại (${duplicate.name})`, 'error');
            return;
          }

          let finalImage = currentImageUrl;
          if (pendingDataUrl) {
            finalImage = await S.uploadImage(pendingDataUrl, code);
          }

          const brand = (String(fd.get('brand') || '').trim() || U.detectBrand(name, code)).toUpperCase();
          const piecesPerRi = Math.max(1, parseInt(fd.get('piecesPerRi'), 10) || U.inferPiecesPerRi(code, db.settings, false));
          let importPrice = Math.max(0, U.parseMoney(fd.get('importPrice')));
          let wholesalePrice = Math.max(0, U.parseMoney(fd.get('wholesalePrice')));
          if (importPrice <= 0 && wholesalePrice <= 0) {
            App.toast('Vui lòng nhập ít nhất Giá Chuẩn hoặc Giá Shop (> 0đ)', 'error');
            (activeBase === 'standard' ? costEl : shopEl).focus();
            return;
          }
          const rule = U.getPricingRule(db.settings, brand);
          if (wholesalePrice <= 0 && importPrice > 0 && rule.enabled) {
            wholesalePrice = U.calcShopPriceFromCost(importPrice, rule);
          } else if (importPrice <= 0 && wholesalePrice > 0 && rule.enabled) {
            importPrice = U.calcCostPriceFromShop(wholesalePrice, rule);
          }

          const record = {
            code,
            name,
            brand,
            category: brand,
            piecesPerRi,
            unit: String(fd.get('unit') || 'Cái').trim() || 'Cái',
            sizes: String(fd.get('sizes') || '').trim(),
            colors: String(fd.get('colors') || '').trim(),
            material: String(editing ? editing.material || '' : '').trim(),
            supplier: String(fd.get('supplier') || '').trim(),
            wholesalePrice,
            importPrice,
            image: finalImage,
            note: String(fd.get('note') || '').trim(),
            active: true,
          };

          let savedProd;
          if (editing) {
            Object.assign(editing, record, { updatedAt: new Date().toISOString() });
            savedProd = editing;
            App.toast(`Đã cập nhật mẫu ${code}`, 'success');
          } else {
            savedProd = Object.assign({ id: U.uid('prd'), createdAt: new Date().toISOString() }, record);
            db.products.unshift(savedProd);
            App.toast(`Đã thêm mẫu ${code} (${piecesPerRi} cái/ri • ${brand})`, 'success');
          }

          await App.persist();
          App.closeModal();
          if (typeof onSaved === 'function') onSaved(savedProd);
          else App.renderCurrentView();
        });
      },
    });
  }

  function deleteProduct(productId) {
    const App = SiPro.App;
    const prod = App.db.products.find((p) => p.id === productId);
    if (!prod) return;
    App.confirm(
      `Xóa mẫu ${prod.code}?`,
      `Mẫu "${prod.name}" và các thiết lập chiết khấu gắn với mẫu này sẽ bị xóa. Các hóa đơn cũ đã lập vẫn được giữ nguyên lịch sử.`,
      async () => {
        App.db.products = App.db.products.filter((p) => p.id !== productId);
        App.db.customerDiscounts = (App.db.customerDiscounts || []).filter((r) => r.productId !== productId);
        await App.persist();
        App.toast(`Đã xóa mẫu ${prod.code}`, 'success');
        App.renderCurrentView();
      }
    );
  }

  function exportProductsCsv() {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const headers = ['MaHang', 'TenQuanAo', 'Hang', 'CaiMoiRi', 'GiaShop', 'GiaChuan', 'SizeRi', 'MauSac', 'DonViTinh', 'GhiChu'];
    const rows = [headers.join(',')];
    for (const p of App.db.products || []) {
      rows.push(
        [
          p.code,
          p.name,
          getProductBrand(p),
          getProductPpr(p, App.db.settings),
          p.wholesalePrice || 0,
          p.importPrice || 0,
          p.sizes || '',
          p.colors || '',
          p.unit || 'Cái',
          p.note || '',
        ]
          .map(U.escapeCsvCell)
          .join(',')
      );
    }
    const stamp = U.toDateInputValue(new Date());
    U.downloadTextFile(`list-hang-quan-ao-${stamp}.csv`, rows.join('\r\n'), 'text/csv;charset=utf-8', true);
    App.toast('Đã xuất danh sách mẫu quần áo ra file CSV (mở trực tiếp bằng Excel)', 'success');
  }

  function openImportCsvModal() {
    const App = SiPro.App;
    const U = SiPro.Utils;

    const bodyHtml = `
      <div class="alert-banner alert-info">
        <div>
          Mẹo: Nếu bạn đang có file <strong>Excel (.xlsm / .xlsx)</strong> như <code>hoadon24.xlsm</code> hay <code>YORI24.xlsm</code>, hãy dùng nút <strong>"📥 Nhập Excel (.xlsm)"</strong> để nhập trực tiếp không cần đổi sang CSV!<br/>
          File CSV mẫu bên dưới hỗ trợ cột: <code>MaHang, TenQuanAo, Hang, CaiMoiRi, GiaShop, GiaChuan, SizeRi, MauSac, DonViTinh, GhiChu</code>.
        </div>
        <button type="button" class="btn btn-outline btn-xs" id="btn-dl-csv-tpl">Tải file mẫu</button>
      </div>
      <div class="form-field mb-3">
        <label class="form-label">Chọn file CSV danh sách mẫu quần áo</label>
        <input type="file" class="input" id="csv-file-input" accept=".csv,text/csv" />
      </div>
      <div id="csv-preview-area" class="text-muted" style="font-size:13px;">Chưa chọn file nào.</div>
    `;

    let parsedProducts = [];

    App.openModal({
      title: 'Nhập hàng loạt mẫu quần áo từ file CSV',
      size: 'lg',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
        <button type="button" class="btn btn-primary" id="btn-confirm-csv" disabled>Nhập mẫu hàng</button>
      `,
      onOpen: (modalEl) => {
        const previewEl = modalEl.querySelector('#csv-preview-area');
        const confirmBtn = modalEl.querySelector('#btn-confirm-csv');

        modalEl.querySelector('#btn-dl-csv-tpl').addEventListener('click', () => {
          const sample = [
            'MaHang,TenQuanAo,Hang,CaiMoiRi,GiaShop,GiaChuan,SizeRi,MauSac,DonViTinh,GhiChu',
            '1BTWB401,BT cộc tay cổ tàu phối túi WB,WINBO,8,98000,87000,Nhí 1-8,,Cái,',
            '2BTWB401,BT cộc tay cổ tàu phối túi WB,WINBO,6,108000,97000,Đại 9-14,,Cái,',
          ].join('\r\n');
          U.downloadTextFile('mau-list-hang-sipro60.csv', sample, 'text/csv;charset=utf-8', true);
        });

        modalEl.querySelector('#csv-file-input').addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
            const rows = U.parseCsv(ev.target.result);
            if (rows.length < 2) {
              previewEl.innerHTML = '<span class="text-danger">File CSV trống hoặc không đúng định dạng.</span>';
              confirmBtn.disabled = true;
              return;
            }
            const hdr = rows[0].map((h) => U.normalizeText(h));
            const isLegacy = hdr.includes('gialay') && hdr.length >= 10 && hdr.indexOf('gialay') === 8;

            parsedProducts = [];
            for (let i = 1; i < rows.length; i++) {
              const r = rows[i];
              const code = (r[0] || '').trim().toUpperCase();
              const name = (r[1] || '').trim();
              if (!code || !name) continue;
              let brand, piecesPerRi, wholesalePrice, importPrice, sizes, colors, unit, note;
              if (isLegacy) {
                brand = ((r[2] || '').trim() || U.detectBrand(name, code)).toUpperCase();
                piecesPerRi = U.inferPiecesPerRi(code, App.db.settings, false);
                sizes = (r[3] || '').trim();
                colors = (r[4] || '').trim();
                unit = (r[6] || 'Cái').trim() || 'Cái';
                importPrice = Math.max(0, U.parseMoney(r[8]));
                wholesalePrice = Math.max(0, U.parseMoney(r[9]));
                note = (r[10] || '').trim();
              } else {
                brand = ((r[2] || '').trim() || U.detectBrand(name, code)).toUpperCase();
                piecesPerRi = Math.max(1, parseInt(r[3], 10) || U.inferPiecesPerRi(code, App.db.settings, false));
                wholesalePrice = Math.max(0, U.parseMoney(r[4]));
                importPrice = Math.max(0, U.parseMoney(r[5]));
                sizes = (r[6] || '').trim();
                colors = (r[7] || '').trim();
                unit = (r[8] || 'Cái').trim() || 'Cái';
                note = (r[9] || '').trim();
              }
              const rule = U.getPricingRule(App.db.settings, brand);
              if (wholesalePrice <= 0 && importPrice > 0 && rule.enabled) {
                wholesalePrice = U.calcShopPriceFromCost(importPrice, rule);
              }
              parsedProducts.push({
                code,
                name,
                brand,
                category: brand,
                piecesPerRi,
                sizes,
                colors,
                material: '',
                unit,
                supplier: brand !== 'KHÁC' ? brand : '',
                importPrice,
                wholesalePrice,
                note,
              });
            }
            if (parsedProducts.length === 0) {
              previewEl.innerHTML = '<span class="text-danger">Không đọc được dòng sản phẩm hợp lệ nào.</span>';
              confirmBtn.disabled = true;
              return;
            }
            previewEl.innerHTML = `
              <div class="mb-2 text-success font-semibold">Đã đọc hợp lệ ${parsedProducts.length} mẫu (xem trước tối đa 8 dòng):</div>
              <div class="table-wrap" style="border:1px solid var(--border); border-radius:8px;">
                <table class="table table-compact">
                  <thead><tr><th>Mã hàng</th><th>Tên quần áo</th><th>Hãng</th><th class="text-center">Cái/ri</th><th class="text-right">Giá chuẩn</th><th class="text-right">Giá shop</th></tr></thead>
                  <tbody>
                    ${parsedProducts
                      .slice(0, 8)
                      .map(
                        (p) => `<tr>
                          <td class="font-mono font-bold">${U.escapeHtml(p.code)}</td>
                          <td>${U.escapeHtml(p.name)}</td>
                          <td><span class="badge badge-teal">${U.escapeHtml(p.brand)}</span></td>
                          <td class="text-center num">${p.piecesPerRi}</td>
                          <td class="text-right num">${U.formatVND(p.importPrice)}</td>
                          <td class="text-right num font-bold text-primary">${U.formatVND(p.wholesalePrice)}</td>
                        </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            `;
            confirmBtn.disabled = false;
            confirmBtn.textContent = `Nhập ${parsedProducts.length} mẫu quần áo`;
          };
          reader.readAsText(file, 'UTF-8');
        });

        confirmBtn.addEventListener('click', async () => {
          let added = 0;
          let updated = 0;
          for (const item of parsedProducts) {
            const existing = App.db.products.find((p) => p.code.toUpperCase() === item.code);
            if (existing) {
              Object.assign(existing, item, { updatedAt: new Date().toISOString() });
              updated++;
            } else {
              App.db.products.unshift(
                Object.assign({ id: U.uid('prd'), image: '', active: true, createdAt: new Date().toISOString() }, item)
              );
              added++;
            }
          }
          await App.persist();
          App.closeModal();
          App.toast(`Nhập CSV hoàn tất: thêm mới ${added}, cập nhật ${updated} mẫu quần áo!`, 'success');
          App.renderCurrentView();
        });
      },
    });
  }

  function openProductZoomModal(productId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const p = App.db.products.find((x) => x.id === productId);
    if (!p) return;
    const shopPrice = Number(p.wholesalePrice) || 0;
    const cost = Number(p.importPrice) || 0;
    const ppr = getProductPpr(p, App.db.settings);
    App.openModal({
      title: `${p.code} — ${p.name}`,
      size: 'md',
      bodyHtml: `
        <div style="text-align:center; background:var(--bg-subtle); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:14px;">
          ${
            p.image
              ? `<img src="${U.escapeHtml(p.image)}" alt="${U.escapeHtml(p.name)}" style="max-width:100%; max-height:420px; border-radius:10px; object-fit:contain;" />`
              : `<div class="text-muted" style="padding:36px 0;">Mẫu này chưa có ảnh chụp. Bấm "Chỉnh sửa" để tải ảnh lên hoặc dán bằng Ctrl+V.</div>`
          }
        </div>
        ${renderFashionTagsHtml(p, App.db.settings)}
        <div class="grid-3 mt-3" style="font-size:13px;">
          <div class="summary-box" style="margin-top:0;"><div class="text-muted">Giá Shop / cái</div><div class="font-bold text-primary num" style="font-size:16px;">${U.formatVND(shopPrice)}</div></div>
          <div class="summary-box" style="margin-top:0;"><div class="text-muted">Giá Chuẩn / cái</div><div class="font-semibold num" style="font-size:16px;">${cost > 0 ? U.formatVND(cost) : '—'}</div></div>
          <div class="summary-box" style="margin-top:0;"><div class="text-muted">1 Ri (${ppr} cái) Giá Shop</div><div class="font-bold num text-success" style="font-size:16px;">${U.formatVND(shopPrice * ppr)}</div></div>
        </div>
        ${p.supplier ? `<div class="mt-3 text-secondary" style="font-size:13px;"><strong>Hãng / Nguồn lấy:</strong> ${U.escapeHtml(p.supplier)}</div>` : ''}
        ${p.note ? `<div class="mt-2 text-secondary" style="font-size:13px;"><strong>Ghi chú:</strong> ${U.escapeHtml(p.note)}</div>` : ''}
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
        <button type="button" class="btn btn-primary" id="btn-zoom-edit">Chỉnh sửa mẫu này</button>
      `,
      onOpen: (modalEl) => {
        modalEl.querySelector('#btn-zoom-edit').addEventListener('click', () => {
          App.closeModal();
          openProductModal(p.id);
        });
      },
    });
  }

  SiPro.Views.renderProducts = renderProducts;
  SiPro.Views.openProductModal = openProductModal;
  SiPro.Views.openBatchSizeModal = openBatchSizeModal;
})(window);
