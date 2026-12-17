/**
 * Sỉ Thời Trang 6.0 - Quản lý & Xem lại Hóa Đơn Đã Lưu - Đã In (Hỗ trợ RI, Phân trang, Xuất TONGHOADON, Phiếu Trả Hàng)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  const invState = {
    tab: 'invoices', // 'invoices' | 'returns'
    search: '',
    status: 'all', // 'all' | 'printed' | 'saved' | 'draft' | 'cancelled'
    payFilter: 'all', // 'all' | 'unpaid' | 'paid'
    dateFrom: '',
    dateTo: '',
    page: 1,
  };

  function getItemRiMetrics(it) {
    const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
    const piecesPerRi = Math.max(1, Number(it.piecesPerRi) || 1);
    const totalPieces = Number(it.totalPieces) > 0 ? Number(it.totalPieces) : Math.round(ri * piecesPerRi * 100) / 100;
    return { ri, piecesPerRi, totalPieces };
  }

  function getInvoiceRiSummary(inv) {
    let totalRi = 0;
    let totalPieces = 0;
    for (const it of inv.items || []) {
      const m = getItemRiMetrics(it);
      totalRi += m.ri;
      totalPieces += m.totalPieces;
    }
    return {
      totalRi: Math.round(totalRi * 100) / 100,
      totalPieces: Math.round(totalPieces * 100) / 100,
    };
  }

  function getInvoiceStatusBadge(inv) {
    if (inv.status === 'cancelled') {
      return '<span class="badge badge-red">Đã hủy</span>';
    }
    if (inv.status === 'draft') {
      return '<span class="badge badge-amber">Bản nháp</span>';
    }
    if (inv.status === 'printed' || (inv.printCount || 0) > 0) {
      const cnt = inv.printCount || 1;
      return `<span class="badge badge-teal">Đã in (${cnt} lần)</span>`;
    }
    return '<span class="badge badge-blue">Đã lưu</span>';
  }

  function getReturnedRiMapForInvoice(db, invoiceId) {
    const map = {};
    for (const ret of db.salesReturns || []) {
      if (ret.invoiceId !== invoiceId) continue;
      for (const it of ret.items || []) {
        const key = it.productId || String(it.productCode || '').toUpperCase();
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
        map[key] = (map[key] || 0) + ri;
      }
    }
    return map;
  }

  function exportTongHoaDonCsv(invoices) {
    const U = SiPro.Utils;
    const App = SiPro.App;
    const valid = invoices.filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
    if (!valid.length) {
      App.toast('Không có hóa đơn hợp lệ nào trong danh sách lọc để xuất!', 'warning');
      return;
    }
    const headers = [
      'Ngày',
      'Mã phiếu',
      'Khách Hàng',
      'Mã hàng',
      'Tên quần áo',
      'Số ri',
      'Cái/ri',
      'Đơn giá',
      'Thành tiền',
      'Tổng tiền',
      'Nợ cũ',
      'Thanh toán',
      'Nợ còn',
    ];
    const rows = [headers.map(U.escapeCsvCell).join(',')];

    for (const inv of valid) {
      const items = inv.items || [];
      items.forEach((it, idx) => {
        const m = getItemRiMetrics(it);
        const isFirst = idx === 0;
        rows.push(
          [
            isFirst ? U.formatDate(inv.date) : '',
            isFirst ? inv.code : '',
            isFirst ? inv.customerName : '',
            it.productCode || '',
            it.productName || '',
            m.ri,
            m.piecesPerRi,
            Math.round(Number(it.finalUnitPrice) || 0),
            Math.round(Number(it.lineTotal) || 0),
            isFirst ? Math.round(Number(inv.grandTotal) || 0) : '',
            isFirst ? Math.round(Number(inv.previousDebt) || 0) : '',
            isFirst ? Math.round(Number(inv.paidAmount) || 0) : '',
            isFirst ? Math.round(Number(inv.newTotalDebt) || 0) : '',
          ]
            .map(U.escapeCsvCell)
            .join(',')
        );
      });
    }

    const stamp = U.toDateInputValue(new Date());
    U.downloadTextFile(`TONGHOADON-${stamp}.csv`, rows.join('\r\n'), 'text/csv;charset=utf-8', true);
    App.toast(`Đã xuất ${valid.length} hóa đơn theo chuẩn TONGHOADON (.csv mở trực tiếp bằng Excel)!`, 'success');
  }

  function renderInvoices(container) {
    const App = SiPro.App;
    const db = App.db;
    const returnsCount = (db.salesReturns || []).length;

    container.innerHTML = `
      <div class="toolbar">
        <div class="tabs" id="inv-main-tabs">
          <button class="tab-btn ${invState.tab === 'invoices' ? 'active' : ''}" data-tab="invoices">Hóa đơn bán hàng (${(db.invoices || []).length})</button>
          <button class="tab-btn ${invState.tab === 'returns' ? 'active' : ''}" data-tab="returns">Phiếu trả hàng (${returnsCount})</button>
        </div>
        <div class="toolbar-group">
          <button class="btn btn-outline btn-sm" id="inv-top-xlsm">📥 Nhập Excel (.xlsm)</button>
          <button class="btn btn-outline btn-sm" id="inv-top-xlsx">📊 Xuất Excel (.xlsx)</button>
          <button class="btn btn-primary btn-sm" id="inv-top-new">+ Lập hóa đơn mới</button>
        </div>
      </div>
      <div id="inv-tab-body"></div>
    `;

    container.querySelectorAll('#inv-main-tabs .tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        invState.tab = b.dataset.tab;
        renderInvoices(container);
      });
    });
    container.querySelector('#inv-top-new').addEventListener('click', () => App.navigate('pos'));
    container.querySelector('#inv-top-xlsm').addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
    container.querySelector('#inv-top-xlsx').addEventListener('click', () => SiPro.DataExport.exportSingleExcel(db, 'invoices'));

    const bodyHost = container.querySelector('#inv-tab-body');
    if (invState.tab === 'returns') {
      renderReturnsTab(bodyHost);
    } else {
      renderInvoiceListTab(bodyHost);
    }
  }

  function renderInvoiceListTab(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;

    const q = U.normalizeText(invState.search);
    const fromTime = invState.dateFrom ? new Date(invState.dateFrom + 'T00:00:00').getTime() : null;
    const toTime = invState.dateTo ? new Date(invState.dateTo + 'T23:59:59.999').getTime() : null;

    const filtered = (db.invoices || [])
      .filter((inv) => {
        if (invState.status === 'printed' && !(inv.status === 'printed' || (inv.printCount || 0) > 0)) return false;
        if (invState.status === 'saved' && !(inv.status === 'saved' && !(inv.printCount > 0))) return false;
        if (invState.status === 'draft' && inv.status !== 'draft') return false;
        if (invState.status === 'cancelled' && inv.status !== 'cancelled') return false;

        if (invState.payFilter === 'unpaid' && (inv.remainingInvoiceAmount || 0) <= 0) return false;
        if (invState.payFilter === 'paid' && (inv.remainingInvoiceAmount || 0) > 0) return false;

        const t = new Date(inv.date || inv.createdAt).getTime();
        if (fromTime && t < fromTime) return false;
        if (toTime && t > toTime) return false;

        if (q) {
          const itemText = (inv.items || []).map((it) => `${it.productCode} ${it.productName}`).join(' ');
          const hay = U.normalizeText(`${inv.code} ${inv.customerName} ${inv.customerPhone || ''} ${inv.note || ''} ${itemText}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));

    const validFiltered = filtered.filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
    const sumRevenue = validFiltered.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
    const sumRi = validFiltered.reduce((s, i) => s + getInvoiceRiSummary(i).totalRi, 0);
    const sumPaid = validFiltered.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);

    const pageSize = 50;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (invState.page > totalPages) invState.page = totalPages;
    if (invState.page < 1) invState.page = 1;
    const pageSlice = filtered.slice((invState.page - 1) * pageSize, invState.page * pageSize);

    const buildPager = () => {
      if (totalPages <= 1) return '';
      const start = (invState.page - 1) * pageSize + 1;
      const end = Math.min(filtered.length, invState.page * pageSize);
      const btns = [];
      const mk = (p, lbl, act = false, dis = false) =>
        `<button type="button" class="btn ${act ? 'btn-primary' : 'btn-outline'} btn-xs" data-inv-page="${p}" ${dis ? 'disabled' : ''}>${lbl}</button>`;
      btns.push(mk(1, '«', false, invState.page <= 1));
      btns.push(mk(Math.max(1, invState.page - 1), '‹ Trước', false, invState.page <= 1));
      for (let p = Math.max(1, invState.page - 2); p <= Math.min(totalPages, invState.page + 2); p++) {
        btns.push(mk(p, String(p), p === invState.page, false));
      }
      btns.push(mk(Math.min(totalPages, invState.page + 1), 'Sau ›', false, invState.page >= totalPages));
      btns.push(mk(totalPages, '»', false, invState.page >= totalPages));
      return `
        <div class="flex items-center justify-between gap-2" style="padding:10px 16px; border-top:1px solid var(--border); flex-wrap:wrap; font-size:12.5px;">
          <div class="text-secondary">Hiển thị <strong>${start.toLocaleString('vi-VN')}–${end.toLocaleString('vi-VN')}</strong> / <strong>${filtered.length.toLocaleString('vi-VN')}</strong> hóa đơn (Trang ${invState.page}/${totalPages})</div>
          <div class="flex gap-1">${btns.join('')}</div>
        </div>
      `;
    };

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-group">
          <input type="text" class="input input-sm input-search" id="inv-search" placeholder="Tìm mã phiếu, khách hàng, mã hàng (1BTWB...)..." value="${U.escapeHtml(invState.search)}" />
          <select class="select select-sm" id="inv-status">
            <option value="all" ${invState.status === 'all' ? 'selected' : ''}>Mọi trạng thái lưu/in</option>
            <option value="printed" ${invState.status === 'printed' ? 'selected' : ''}>Đã in</option>
            <option value="saved" ${invState.status === 'saved' ? 'selected' : ''}>Đã lưu (chưa in)</option>
            <option value="draft" ${invState.status === 'draft' ? 'selected' : ''}>Bản nháp</option>
            <option value="cancelled" ${invState.status === 'cancelled' ? 'selected' : ''}>Đã hủy</option>
          </select>
          <select class="select select-sm" id="inv-pay">
            <option value="all" ${invState.payFilter === 'all' ? 'selected' : ''}>Mọi thanh toán</option>
            <option value="unpaid" ${invState.payFilter === 'unpaid' ? 'selected' : ''}>Chưa trả đủ HĐ</option>
            <option value="paid" ${invState.payFilter === 'paid' ? 'selected' : ''}>Đã trả đủ HĐ</option>
          </select>
        </div>
        <div class="toolbar-group">
          <input type="date" class="input input-sm" id="inv-from" value="${U.escapeHtml(invState.dateFrom)}" title="Từ ngày" />
          <span class="text-muted">→</span>
          <input type="date" class="input input-sm" id="inv-to" value="${U.escapeHtml(invState.dateTo)}" title="Đến ngày" />
          <button class="btn btn-outline btn-xs" id="inv-preset-today">Hôm nay</button>
          <button class="btn btn-outline btn-xs" id="inv-preset-month">Tháng này</button>
          <button class="btn btn-ghost btn-xs" id="inv-preset-clear">Tất cả</button>
          <button class="btn btn-soft-primary btn-xs" id="inv-export-thd" title="Xuất ra file CSV đúng 13 cột TONGHOADON mở bằng Excel">Xuất TONGHOADON</button>
        </div>
      </div>

      <div class="card mb-3">
        <div class="card-body flex items-center justify-between gap-4" style="flex-wrap:wrap; padding:11px 16px;">
          <div style="font-size:13px;">Tìm thấy <strong>${filtered.length.toLocaleString('vi-VN')}</strong> hóa đơn (hợp lệ: <strong>${validFiltered.length.toLocaleString('vi-VN')}</strong>)</div>
          <div class="flex items-center gap-4" style="flex-wrap:wrap; font-size:13px;">
            <div>Tổng số ri: <strong class="text-primary num">${U.formatQty(Math.round(sumRi * 100) / 100)} ri</strong></div>
            <div>Tổng tiền hàng: <strong class="text-primary num">${U.formatVND(sumRevenue)}</strong></div>
            <div>Đã thu tại HĐ: <strong class="text-success num">${U.formatVND(sumPaid)}</strong></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          ${
            filtered.length === 0
              ? `<div class="empty-state">
                  <div class="empty-state-title">Không tìm thấy hóa đơn nào</div>
                  <button class="btn btn-primary btn-sm mt-2" id="inv-btn-new">+ Tạo hóa đơn bán sỉ mới</button>
                </div>`
              : `<table class="table table-compact">
                  <thead>
                    <tr>
                      <th>Mã phiếu</th>
                      <th>Ngày lập</th>
                      <th>Khách hàng</th>
                      <th class="text-center">Tổng ri / cái</th>
                      <th class="text-right">Tổng tiền HĐ</th>
                      <th class="text-right">Thanh toán / Nợ còn</th>
                      <th>Trạng thái</th>
                      <th class="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${pageSlice
                      .map((inv) => {
                        const riSum = getInvoiceRiSummary(inv);
                        const hasReturn = (db.salesReturns || []).some((r) => r.invoiceId === inv.id);
                        return `
                          <tr style="${inv.status === 'cancelled' ? 'opacity:0.62;' : ''}">
                            <td class="font-mono font-bold text-primary">
                              ${U.escapeHtml(inv.code)}
                              ${hasReturn ? '<div><span class="badge badge-purple" style="margin-top:3px;">Có trả hàng</span></div>' : ''}
                            </td>
                            <td class="nowrap text-secondary">${U.formatDateTime(inv.date)}</td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(inv.customerName)}</div>
                              <div class="text-muted" style="font-size:11.5px;">
                                ${(inv.items || []).length} mã hàng${inv.note ? ' • ' + U.escapeHtml(inv.note) : ''}
                              </div>
                            </td>
                            <td class="text-center num">
                              <div class="font-bold">${U.formatQty(riSum.totalRi)} ri</div>
                              <div class="text-muted" style="font-size:11px;">${U.formatQty(riSum.totalPieces)} cái</div>
                            </td>
                            <td class="text-right num">
                              <div class="font-bold">${U.formatVND(inv.grandTotal)}</div>
                              ${Number(inv.previousDebt) > 0 ? `<div class="text-muted" style="font-size:11px;">Nợ cũ: ${U.formatNum(inv.previousDebt)}đ</div>` : ''}
                            </td>
                            <td class="text-right num">
                              <div class="text-success font-semibold">${U.formatVND(inv.paidAmount)}</div>
                              ${
                                Number(inv.newTotalDebt) > 0
                                  ? `<div class="text-danger" style="font-size:11px;">Nợ còn: ${U.formatNum(inv.newTotalDebt)}đ</div>`
                                  : `<div class="text-muted" style="font-size:11px;">Hết nợ</div>`
                              }
                            </td>
                            <td>
                              <div>${getInvoiceStatusBadge(inv)}</div>
                              ${inv.printedAt ? `<div class="text-muted" style="font-size:11px;">In: ${U.formatDate(inv.printedAt)}</div>` : ''}
                            </td>
                            <td class="text-right nowrap">
                              <button class="btn btn-outline btn-xs" data-inv-view="${inv.id}">Xem</button>
                              <button class="btn btn-soft-blue btn-xs" data-inv-print="${inv.id}">${inv.printCount > 0 ? 'In lại' : 'In HĐ'}</button>
                              ${
                                (inv.status === 'saved' || inv.status === 'printed') &&
                                inv.customerId &&
                                (Number(inv.remainingInvoiceAmount) > 0 || Number(inv.newTotalDebt) > 0)
                                  ? `<button class="btn btn-soft-primary btn-xs" data-inv-pay="${inv.customerId}" title="Ghi nhận khách thanh toán công nợ">Thu tiền</button>`
                                  : ''
                              }
                              <button class="btn btn-outline btn-xs" data-inv-dup="${inv.id}" title="Tạo nhanh hóa đơn mới giống đơn này">Lặp lại</button>
                              ${inv.status === 'draft' ? `<button class="btn btn-soft-primary btn-xs" data-inv-edit="${inv.id}">Sửa nháp</button>` : ''}
                              ${
                                inv.status === 'saved' || inv.status === 'printed'
                                  ? `<button class="btn btn-soft-warning btn-xs" data-inv-return="${inv.id}">Trả hàng</button>`
                                  : ''
                              }
                              ${
                                inv.status === 'draft'
                                  ? `<button class="btn btn-soft-danger btn-xs" data-inv-deldraft="${inv.id}">Xóa</button>`
                                  : inv.status !== 'cancelled'
                                  ? `<button class="btn btn-soft-danger btn-xs" data-inv-cancel="${inv.id}">Hủy</button>`
                                  : ''
                              }
                            </td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
        ${buildPager()}
      </div>
    `;

    // Bind filters & pagination
    const searchEl = container.querySelector('#inv-search');
    U.bindImeSearch(searchEl, (val, meta) => {
      invState.search = val;
      invState.page = 1;
      renderInvoiceListTab(container);
      U.restoreInputFocus(container, '#inv-search', meta);
    });
    container.querySelector('#inv-status').addEventListener('change', (e) => {
      invState.status = e.target.value;
      invState.page = 1;
      renderInvoiceListTab(container);
    });
    container.querySelector('#inv-pay').addEventListener('change', (e) => {
      invState.payFilter = e.target.value;
      invState.page = 1;
      renderInvoiceListTab(container);
    });
    container.querySelector('#inv-from').addEventListener('change', (e) => {
      invState.dateFrom = e.target.value;
      invState.page = 1;
      renderInvoiceListTab(container);
    });
    container.querySelector('#inv-to').addEventListener('change', (e) => {
      invState.dateTo = e.target.value;
      invState.page = 1;
      renderInvoiceListTab(container);
    });

    container.querySelector('#inv-preset-today').addEventListener('click', () => {
      const today = U.toDateInputValue(new Date());
      invState.dateFrom = today;
      invState.dateTo = today;
      invState.page = 1;
      renderInvoiceListTab(container);
    });
    container.querySelector('#inv-preset-month').addEventListener('click', () => {
      const now = new Date();
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      invState.dateFrom = U.toDateInputValue(first);
      invState.dateTo = U.toDateInputValue(now);
      invState.page = 1;
      renderInvoiceListTab(container);
    });
    container.querySelector('#inv-preset-clear').addEventListener('click', () => {
      invState.search = '';
      invState.status = 'all';
      invState.payFilter = 'all';
      invState.dateFrom = '';
      invState.dateTo = '';
      invState.page = 1;
      renderInvoiceListTab(container);
    });

    container.querySelector('#inv-export-thd').addEventListener('click', () => exportTongHoaDonCsv(filtered));

    container.querySelectorAll('[data-inv-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        invState.page = parseInt(btn.dataset.invPage, 10) || 1;
        renderInvoiceListTab(container);
      });
    });

    const newBtn = container.querySelector('#inv-btn-new');
    if (newBtn) newBtn.addEventListener('click', () => App.navigate('pos'));

    // Row actions
    container.querySelectorAll('[data-inv-view]').forEach((b) => {
      b.addEventListener('click', () => openInvoiceDetailModal(b.dataset.invView));
    });
    container.querySelectorAll('[data-inv-print]').forEach((b) => {
      b.addEventListener('click', () => printInvoiceById(b.dataset.invPrint));
    });
    container.querySelectorAll('[data-inv-pay]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.openDebtAdjustModal('payment', b.dataset.invPay));
    });
    container.querySelectorAll('[data-inv-dup]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.duplicateInvoiceToPos(b.dataset.invDup));
    });
    container.querySelectorAll('[data-inv-edit]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.editDraftInvoice(b.dataset.invEdit));
    });
    container.querySelectorAll('[data-inv-return]').forEach((b) => {
      b.addEventListener('click', () => openSalesReturnModal(b.dataset.invReturn));
    });
    container.querySelectorAll('[data-inv-deldraft]').forEach((b) => {
      b.addEventListener('click', () => {
        const inv = db.invoices.find((i) => i.id === b.dataset.invDeldraft);
        if (!inv) return;
        App.confirm(`Xóa bản nháp ${inv.code}?`, 'Bản nháp này sẽ bị xóa vĩnh viễn.', async () => {
          db.invoices = db.invoices.filter((i) => i.id !== inv.id);
          await App.persist();
          App.toast(`Đã xóa bản nháp ${inv.code}`, 'info');
          App.renderCurrentView();
        });
      });
    });
    container.querySelectorAll('[data-inv-cancel]').forEach((b) => {
      b.addEventListener('click', () => openCancelInvoiceModal(b.dataset.invCancel));
    });
  }

  function renderReturnsTab(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const returns = (App.db.salesReturns || [])
      .slice()
      .sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Lịch sử phiếu nhận trả hàng khách sỉ</h3>
          <span class="text-muted" style="font-size:12.5px;">Tạo phiếu trả hàng bằng cách bấm nút "Trả hàng" trên từng hóa đơn đã lưu/in</span>
        </div>
        <div class="table-wrap">
          ${
            returns.length === 0
              ? '<div class="empty-state"><div class="empty-state-title">Chưa có phiếu trả hàng nào</div><div>Khi khách sỉ trả lại hàng, hãy mở tab Hóa đơn bán hàng và bấm nút <strong>Trả hàng</strong>.</div></div>'
              : `<table class="table">
                  <thead>
                    <tr>
                      <th>Mã phiếu trả</th>
                      <th>Ngày trả</th>
                      <th>Hóa đơn gốc</th>
                      <th>Khách hàng</th>
                      <th>Hàng trả lại (Số ri × Cái/ri)</th>
                      <th class="text-right">Giá trị trả</th>
                      <th>Xử lý tiền</th>
                      <th class="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${returns
                      .map(
                        (r) => `
                        <tr>
                          <td class="font-mono font-bold">${U.escapeHtml(r.code)}</td>
                          <td class="nowrap text-secondary">${U.formatDateTime(r.date)}</td>
                          <td class="font-mono">${U.escapeHtml(r.invoiceCode || '—')}</td>
                          <td class="font-semibold">${U.escapeHtml(r.customerName)}</td>
                          <td>
                            ${(r.items || [])
                              .map((it) => {
                                const m = getItemRiMetrics(it);
                                return `<div>• <strong>${U.escapeHtml(it.productCode)}</strong> ${U.escapeHtml(it.productName)}: <strong>${U.formatQty(m.ri)} ri</strong> (${m.piecesPerRi} cái/ri = ${U.formatQty(m.totalPieces)} cái)</div>`;
                              })
                              .join('')}
                            ${r.note ? `<div class="text-muted" style="font-size:12px;">Lý do: ${U.escapeHtml(r.note)}</div>` : ''}
                          </td>
                          <td class="text-right num font-bold text-danger">${U.formatVND(r.totalAmount)}</td>
                          <td>
                            ${
                              r.refundMode === 'cash'
                                ? `<span class="badge badge-amber">Hoàn ${SiPro.Print.paymentMethodLabel(r.refundMethod)}</span>`
                                : `<span class="badge badge-green">Trừ công nợ</span>`
                            }
                          </td>
                          <td class="text-right nowrap">
                            <button class="btn btn-outline btn-xs" data-print-ret="${r.id}">In phiếu trả</button>
                          </td>
                        </tr>
                      `
                      )
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>
    `;

    container.querySelectorAll('[data-print-ret]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ret = (App.db.salesReturns || []).find((r) => r.id === btn.dataset.printRet);
        if (ret) {
          const html = SiPro.Print.buildSalesReturnHtml(ret, App.db.settings);
          SiPro.Print.openSimplePrintModal(`Phiếu nhận trả hàng ${ret.code}`, html, 'a4');
        }
      });
    });
  }

  function openSalesReturnModal(invoiceId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'draft' || inv.status === 'cancelled') return;

    const alreadyReturned = getReturnedRiMapForInvoice(db, inv.id);
    const returnLines = (inv.items || [])
      .map((it) => {
        const key = it.productId || String(it.productCode || '').toUpperCase();
        const m = getItemRiMetrics(it);
        const prevRet = alreadyReturned[key] || 0;
        const maxRi = Math.max(0, Math.round((m.ri - prevRet) * 100) / 100);
        return {
          productId: it.productId,
          productCode: it.productCode,
          productName: it.productName,
          unit: it.unit || 'Cái',
          variantNote: it.variantNote || '',
          boughtRi: m.ri,
          piecesPerRi: m.piecesPerRi,
          prevRet,
          maxRi,
          costPrice: Number(it.costPrice) || 0,
          finalUnitPrice: Math.round(Number(it.finalUnitPrice) || 0),
          returnRi: 0,
        };
      })
      .filter((x) => x.maxRi > 0);

    if (returnLines.length === 0) {
      App.toast(`Hóa đơn ${inv.code} đã được trả đủ toàn bộ số ri!`, 'info');
      return;
    }

    const retCode = U.nextCode(db.settings.returnPrefix || 'TH', db.salesReturns || [], 'code', 4);

    const bodyHtml = `
      <div class="alert-banner alert-info">
        <div>
          Khách hàng: <strong>${U.escapeHtml(inv.customerName)}</strong> • Hóa đơn gốc: <strong class="font-mono">${U.escapeHtml(inv.code)}</strong>.
          Nhập <strong>Số ri</strong> khách trả lại (có thể nhập số lẻ như <code>0.5</code> ri) — tiền trả tính tự động theo <code>Số ri × Cái/ri × Đơn giá mua</code> và tự trừ vào công nợ.
        </div>
      </div>

      <div class="table-wrap mb-3" style="border:1px solid var(--border); border-radius:8px;">
        <table class="table table-compact">
          <thead>
            <tr>
              <th>Mã &amp; Tên quần áo</th>
              <th class="text-center">Đã mua</th>
              <th class="text-center">Cái/ri</th>
              <th class="text-center">Có thể trả</th>
              <th style="width:105px;" class="text-center">Số ri trả</th>
              <th class="text-right">Đơn giá mua</th>
              <th class="text-right">Tiền trả</th>
            </tr>
          </thead>
          <tbody>
            ${returnLines
              .map(
                (ln, idx) => `
              <tr>
                <td>
                  <div class="font-semibold">${U.escapeHtml(ln.productName)}</div>
                  <div class="text-muted font-mono" style="font-size:11.5px;">${U.escapeHtml(ln.productCode)}</div>
                  ${ln.variantNote ? `<div class="text-secondary" style="font-size:11.5px;">Ghi chú: ${U.escapeHtml(ln.variantNote)}</div>` : ''}
                </td>
                <td class="text-center num">${U.formatQty(ln.boughtRi)} ri</td>
                <td class="text-center num font-semibold">${ln.piecesPerRi}</td>
                <td class="text-center num font-semibold">${U.formatQty(ln.maxRi)} ri</td>
                <td>
                  <input type="number" step="any" min="0" max="${ln.maxRi}" class="input input-sm num text-center font-bold" style="width:100%;" data-ret-ri="${idx}" value="0" />
                </td>
                <td class="text-right num">${U.formatNum(ln.finalUnitPrice)}đ</td>
                <td class="text-right num font-bold text-danger" data-ret-line="${idx}">0 ₫</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="form-grid">
        <div class="form-field">
          <label class="form-label">Mã phiếu trả hàng</label>
          <input type="text" class="input font-mono" id="ret-code" value="${U.escapeHtml(retCode)}" />
        </div>
        <div class="form-field">
          <label class="form-label">Ngày giờ nhận trả</label>
          <input type="datetime-local" class="input" id="ret-date" value="${U.toDateTimeLocalValue(new Date())}" />
        </div>
        <div class="form-field">
          <label class="form-label">Cách xử lý tiền hàng trả</label>
          <select class="select" id="ret-refund-mode">
            <option value="debt">Trừ trực tiếp vào công nợ khách hàng</option>
            <option value="cash">Hoàn tiền mặt / chuyển khoản ngay cho khách</option>
          </select>
        </div>
        <div class="form-field hidden" id="ret-method-wrap">
          <label class="form-label">Hình thức hoàn tiền</label>
          <select class="select" id="ret-refund-method">
            <option value="cash">Tiền mặt</option>
            <option value="transfer">Chuyển khoản</option>
          </select>
        </div>
        <div class="form-field form-full">
          <label class="form-label">Lý do trả hàng</label>
          <input type="text" class="input" id="ret-note" placeholder="VD: Hàng lỗi đường may, đổi ri size, khách đổi mẫu..." />
        </div>
      </div>

      <div class="summary-box flex items-center justify-between">
        <span class="font-bold">TỔNG GIÁ TRỊ HÀNG TRẢ LẠI:</span>
        <span class="num font-bold text-danger" style="font-size:18px;" id="ret-grand-total">0 ₫</span>
      </div>
    `;

    App.openModal({
      title: `Nhận trả hàng từ hóa đơn ${inv.code}`,
      size: 'lg',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="button" class="btn btn-primary" id="btn-save-return">Xác nhận nhận trả hàng</button>
      `,
      onOpen: (modalEl) => {
        const totalEl = modalEl.querySelector('#ret-grand-total');
        const modeSel = modalEl.querySelector('#ret-refund-mode');
        const methodWrap = modalEl.querySelector('#ret-method-wrap');

        modeSel.addEventListener('change', () => {
          methodWrap.classList.toggle('hidden', modeSel.value !== 'cash');
        });

        const syncTotals = () => {
          let sum = 0;
          returnLines.forEach((ln, idx) => {
            const line = Math.round(ln.returnRi * ln.piecesPerRi * ln.finalUnitPrice);
            sum += line;
            const cell = modalEl.querySelector(`[data-ret-line="${idx}"]`);
            if (cell) cell.textContent = U.formatVND(line);
          });
          totalEl.textContent = U.formatVND(sum);
        };

        modalEl.querySelectorAll('[data-ret-ri]').forEach((inp) => {
          inp.addEventListener('input', (e) => {
            const i = parseInt(e.target.dataset.retRi, 10);
            const raw = U.parseFloatSafe(e.target.value, 0);
            const clamped = Math.max(0, Math.min(returnLines[i].maxRi, raw));
            returnLines[i].returnRi = clamped;
            if (raw > returnLines[i].maxRi || raw < 0) {
              e.target.value = clamped;
            }
            syncTotals();
          });
        });

        modalEl.querySelector('#btn-save-return').addEventListener('click', async () => {
          const picked = returnLines.filter((ln) => ln.returnRi > 0);
          if (picked.length === 0) {
            App.toast('Vui lòng nhập số ri trả lớn hơn 0 cho ít nhất 1 mặt hàng', 'error');
            return;
          }

          const code = modalEl.querySelector('#ret-code').value.trim().toUpperCase() || retCode;
          if ((db.salesReturns || []).some((r) => String(r.code || '').toUpperCase() === code)) {
            App.toast(`Mã phiếu trả hàng "${code}" đã tồn tại! Vui lòng đổi mã khác.`, 'error');
            return;
          }
          const dateVal = modalEl.querySelector('#ret-date').value;
          const isoDate = dateVal ? new Date(dateVal).toISOString() : new Date().toISOString();
          const nowIso = new Date().toISOString();
          const refundMode = modeSel.value;
          const refundMethod = modalEl.querySelector('#ret-refund-method').value;
          const note = modalEl.querySelector('#ret-note').value.trim();

          const retItems = picked.map((ln) => {
            const prod = (db.products || []).find((p) => p.id === ln.productId);
            const totalPieces = Math.round(ln.returnRi * ln.piecesPerRi * 100) / 100;
            return {
              productId: ln.productId,
              productCode: ln.productCode,
              productName: ln.productName,
              brand: (prod && (prod.brand || prod.category)) || U.detectBrand(ln.productName, ln.productCode),
              unit: ln.unit,
              variantNote: ln.variantNote || '',
              ri: ln.returnRi,
              piecesPerRi: ln.piecesPerRi,
              totalPieces,
              qty: ln.returnRi,
              costPrice: ln.costPrice,
              finalUnitPrice: ln.finalUnitPrice,
              lineTotal: Math.round(totalPieces * ln.finalUnitPrice),
            };
          });
          const totalAmount = retItems.reduce((s, it) => s + it.lineTotal, 0);

          const retRecord = {
            id: U.uid('ret'),
            code,
            date: isoDate,
            invoiceId: inv.id,
            invoiceCode: inv.code,
            customerId: inv.customerId,
            customerName: inv.customerName,
            items: retItems,
            totalAmount,
            refundMode,
            refundMethod: refundMode === 'cash' ? refundMethod : '',
            note,
            createdAt: nowIso,
          };
          db.salesReturns = db.salesReturns || [];
          db.salesReturns.unshift(retRecord);

          if (inv.customerId) {
            db.debtTransactions.push({
              id: U.uid('dt'),
              code,
              customerId: inv.customerId,
              type: 'sales_return',
              amount: -totalAmount,
              date: isoDate,
              paymentMethod: '',
              refId: retRecord.id,
              refCode: inv.code,
              note: `Trả hàng từ HĐ ${inv.code}${note ? ' — ' + note : ''}`,
              createdAt: nowIso,
              seq: S.nextDebtSeq(db),
            });

            if (refundMode === 'cash') {
              db.debtTransactions.push({
                id: U.uid('dt'),
                code: 'HT-' + code,
                customerId: inv.customerId,
                type: 'return_refund',
                amount: totalAmount,
                date: isoDate,
                paymentMethod: refundMethod,
                refId: retRecord.id,
                refCode: code,
                note: `Hoàn tiền trả hàng ngay theo phiếu ${code}`,
                createdAt: nowIso,
                seq: S.nextDebtSeq(db),
              });
            }
          }

          await App.persist(true);
          App.closeModal();
          App.toast(`Đã lập phiếu trả hàng ${code} và cập nhật công nợ!`, 'success');
          App.renderCurrentView();

          const html = SiPro.Print.buildSalesReturnHtml(retRecord, db.settings);
          SiPro.Print.openSimplePrintModal(`Phiếu nhận trả hàng ${code}`, html, 'a4');
        });
      },
    });
  }

  function openInvoiceDetailModal(invoiceId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) return;

    const riSum = getInvoiceRiSummary(inv);

    const rowsHtml = (inv.items || [])
      .map((it, idx) => {
        const m = getItemRiMetrics(it);
        const shopPrice = Number(it.shopPrice || it.unitPrice) || 0;
        const unitPrice = Number(it.finalUnitPrice) || 0;
        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td class="font-mono font-bold text-primary">${U.escapeHtml(it.productCode)}</td>
            <td>
              <div class="font-semibold">${U.escapeHtml(it.productName)}</div>
              ${it.discountLabel ? `<span class="badge badge-teal" style="margin-top:2px;">${U.escapeHtml(it.discountLabel)}</span>` : ''}
              ${it.variantNote ? `<span class="fashion-tag size" style="margin-left:4px;">${U.escapeHtml(it.variantNote)}</span>` : ''}
            </td>
            <td class="text-center num font-bold">${U.formatQty(m.ri)}</td>
            <td class="text-center num">${m.piecesPerRi}</td>
            <td class="text-right num font-semibold">${U.formatNum(unitPrice)}đ</td>
            <td class="text-right num font-bold text-primary">${U.formatVND(it.lineTotal)}</td>
            <td class="text-right num text-muted">${shopPrice > 0 ? U.formatNum(shopPrice) + 'đ' : '—'}</td>
            <td style="font-size:12px;">${U.escapeHtml(it.variantNote || '')}</td>
          </tr>
        `;
      })
      .join('');

    const bodyHtml = `
      <div class="flex items-center justify-between gap-2 mb-3" style="flex-wrap:wrap;">
        <div class="flex items-center gap-2">
          ${getInvoiceStatusBadge(inv)}
          <span class="text-secondary" style="font-size:13px;">Ngày lập: <strong>${U.formatDateTime(inv.date)}</strong></span>
          ${inv.printedAt ? `<span class="text-muted" style="font-size:12.5px;">• In gần nhất: ${U.formatDateTime(inv.printedAt)}</span>` : ''}
        </div>
        ${inv.cancelledAt ? `<span class="text-danger" style="font-size:12.5px;">Hủy lúc: ${U.formatDateTime(inv.cancelledAt)}</span>` : ''}
      </div>

      <div class="summary-box mb-3" style="margin-top:0;">
        <div class="grid-2" style="gap:6px 14px; font-size:13px;">
          <div><span class="text-secondary">Khách hàng:</span> <strong>${U.escapeHtml(inv.customerName)}</strong></div>
          <div><span class="text-secondary">Điện thoại:</span> <strong>${U.escapeHtml(inv.customerPhone || '—')}</strong></div>
          <div><span class="text-secondary">Địa chỉ:</span> ${U.escapeHtml(inv.customerAddress || '—')}</div>
          <div><span class="text-secondary">Tổng số lượng:</span> <strong class="text-primary">${U.formatQty(riSum.totalRi)} ri (${U.formatQty(riSum.totalPieces)} cái)</strong></div>
          ${inv.note ? `<div style="grid-column:1/-1;"><span class="text-secondary">Ghi chú:</span> ${U.escapeHtml(inv.note)}</div>` : ''}
        </div>
      </div>

      <div class="table-wrap mb-3" style="border:1px solid var(--border); border-radius:8px;">
        <table class="table table-compact">
          <thead>
            <tr>
              <th style="width:34px;">#</th>
              <th style="width:98px;">Mã hàng</th>
              <th>Tên quần áo • Quy tắc giá / Ghi chú</th>
              <th class="text-center" style="width:62px;">Số ri</th>
              <th class="text-center" style="width:58px;">Cái/ri</th>
              <th class="text-right" style="width:94px;">Đơn giá</th>
              <th class="text-right" style="width:112px;">Thành tiền</th>
              <th class="text-right" style="width:88px;">Giá shop</th>
              <th style="width:110px;">Ghi chú</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>

      <div class="grid-2">
        <div class="summary-box" style="margin-top:0;">
          <div class="font-bold mb-2" style="font-size:13px;">Công nợ tại thời điểm lập hóa đơn</div>
          <div class="summary-row"><span>Nợ cũ trước hóa đơn:</span><span class="num">${U.formatVND(inv.previousDebt)}</span></div>
          <div class="summary-row"><span>Tổng tiền hóa đơn này:</span><span class="num font-semibold">+${U.formatVND(inv.grandTotal)}</span></div>
          <div class="summary-row"><span>Thanh toán tại HĐ:</span><span class="num text-success font-semibold">-${U.formatVND(inv.paidAmount)}</span></div>
          <div class="summary-row" style="border-top:1px solid var(--border); padding-top:6px;">
            <span class="font-bold">Nợ còn sau hóa đơn:</span>
            <span class="num font-bold ${inv.newTotalDebt > 0 ? 'text-danger' : 'text-success'}">${U.formatVND(inv.newTotalDebt)}</span>
          </div>
        </div>

        <div class="summary-box" style="margin-top:0;">
          <div class="font-bold mb-2" style="font-size:13px;">Tổng hợp tiền hàng</div>
          <div class="summary-row"><span>Tổng số ri / cái:</span><span class="num font-semibold">${U.formatQty(riSum.totalRi)} ri (${U.formatQty(riSum.totalPieces)} cái)</span></div>
          ${Number(inv.extraDiscountPerPiece) > 0 ? `<div class="summary-row"><span>CK thêm / cái:</span><span class="num text-success">-${U.formatNum(inv.extraDiscountPerPiece)}đ × ${U.formatQty(riSum.totalPieces)} cái</span></div>` : ''}
          ${Number(inv.extraDiscountAmount) > 0 ? `<div class="summary-row"><span>Tổng CK thêm đơn:</span><span class="num text-success">-${U.formatVND(inv.extraDiscountAmount)}</span></div>` : ''}
          ${Number(inv.shippingFee) > 0 ? `<div class="summary-row"><span>Phí vận chuyển:</span><span class="num">+${U.formatVND(inv.shippingFee)}</span></div>` : ''}
          <div class="summary-row total" style="font-size:16px;"><span>TỔNG TIỀN:</span><span class="num">${U.formatVND(inv.grandTotal)}</span></div>
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" id="btn-invd-dup">Lặp lại đơn này</button>
      ${
        inv.status === 'saved' || inv.status === 'printed'
          ? `<button type="button" class="btn btn-soft-warning" id="btn-invd-return">Trả hàng</button>`
          : ''
      }
      ${
        inv.status !== 'draft' && inv.status !== 'cancelled' && inv.customerId
          ? `<button type="button" class="btn btn-soft-primary" id="btn-invd-pay">Thu nợ khách này</button>`
          : ''
      }
      <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
      <button type="button" class="btn btn-primary" id="btn-invd-print">
        <span>In / In lại hóa đơn</span>
      </button>
    `;

    App.openModal({
      title: `Chi tiết hóa đơn ${inv.code}`,
      size: 'xl',
      bodyHtml,
      footerHtml,
      onOpen: (modalEl) => {
        modalEl.querySelector('#btn-invd-print').addEventListener('click', () => {
          App.closeModal();
          printInvoiceById(inv.id);
        });
        modalEl.querySelector('#btn-invd-dup').addEventListener('click', () => {
          App.closeModal();
          SiPro.Views.duplicateInvoiceToPos(inv.id);
        });
        const retBtn = modalEl.querySelector('#btn-invd-return');
        if (retBtn) {
          retBtn.addEventListener('click', () => {
            App.closeModal();
            openSalesReturnModal(inv.id);
          });
        }
        const payBtn = modalEl.querySelector('#btn-invd-pay');
        if (payBtn) {
          payBtn.addEventListener('click', () => {
            App.closeModal();
            SiPro.Views.openDebtAdjustModal('payment', inv.customerId);
          });
        }
      },
    });
  }

  function printInvoiceById(invoiceId) {
    const App = SiPro.App;
    const inv = App.db.invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    SiPro.Print.openInvoicePrintModal(inv, async () => {
      inv.printCount = (Number(inv.printCount) || 0) + 1;
      inv.printedAt = new Date().toISOString();
      if (inv.status === 'saved') {
        inv.status = 'printed';
      }
      await App.persist();
      App.renderCurrentView();
    });
  }

  function openCancelInvoiceModal(invoiceId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'cancelled' || inv.status === 'draft') return;

    const hasPaid = (Number(inv.paidAmount) || 0) > 0;
    const retSum = S.getInvoiceReturnSummary(db, inv.id);
    const reverseAmount = Math.max(0, Math.round(Number(inv.grandTotal) || 0) - retSum.returnedAmountDebt);

    const bodyHtml = `
      <div class="mb-3">
        Bạn có chắc chắn muốn <strong>hủy hóa đơn ${U.escapeHtml(inv.code)}</strong> của khách hàng <strong>${U.escapeHtml(inv.customerName)}</strong>?
      </div>
      <div class="alert-banner alert-warn" style="display:block;">
        <div>Khi hủy hóa đơn, phần mềm sẽ tự động hoàn tác công nợ phát sinh còn lại của hóa đơn (<strong>-${U.formatVND(reverseAmount)}</strong>) vào sổ công nợ.</div>
        ${
          retSum.returnedAmountDebt > 0
            ? `<div class="mt-1" style="font-size:12px;">Lưu ý: Hóa đơn này đã từng trả hàng trừ nợ <strong>${U.formatVND(retSum.returnedAmountDebt)}</strong>, phần mềm tự động khấu trừ để tránh trừ công nợ 2 lần!</div>`
            : ''
        }
      </div>
      ${
        hasPaid
          ? `<label class="flex items-center gap-2 mb-3" style="cursor:pointer;">
              <input type="checkbox" id="cancel-refund-paid" checked />
              <span>Đồng thời hoàn trả / hủy khoản khách đã thanh toán ngay theo HĐ này (<strong>${U.formatVND(inv.paidAmount)}</strong>)</span>
            </label>`
          : ''
      }
      <div class="form-field">
        <label class="form-label">Lý do hủy hóa đơn</label>
        <input type="text" class="input" id="cancel-reason" placeholder="VD: Khách đổi đơn, lập nhầm sản phẩm..." />
      </div>
    `;

    App.openModal({
      title: `Hủy hóa đơn ${inv.code}`,
      size: 'sm',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Không hủy</button>
        <button type="button" class="btn btn-danger" id="btn-confirm-cancel-inv">Xác nhận hủy hóa đơn</button>
      `,
      onOpen: (modalEl) => {
        modalEl.querySelector('#btn-confirm-cancel-inv').addEventListener('click', async () => {
          const reason = modalEl.querySelector('#cancel-reason').value.trim();
          const refundPaid = hasPaid ? modalEl.querySelector('#cancel-refund-paid').checked : false;
          const nowIso = new Date().toISOString();

          if (inv.customerId) {
            if (reverseAmount > 0) {
              db.debtTransactions.push({
                id: U.uid('dt'),
                code: 'HUY-' + inv.code,
                customerId: inv.customerId,
                type: 'invoice_cancel',
                amount: -reverseAmount,
                date: nowIso,
                paymentMethod: '',
                refId: inv.id,
                refCode: inv.code,
                note: `Hủy hóa đơn ${inv.code}${retSum.returnedAmountDebt > 0 ? ' (đã trừ phần trả hàng)' : ''}${reason ? ' (' + reason + ')' : ''}`,
                createdAt: nowIso,
                seq: S.nextDebtSeq(db),
              });
            }

            if (refundPaid && inv.paidAmount > 0) {
              db.debtTransactions.push({
                id: U.uid('dt'),
                code: 'HT-' + inv.code,
                customerId: inv.customerId,
                type: 'payment_refund',
                amount: Math.round(Number(inv.paidAmount) || 0),
                date: nowIso,
                paymentMethod: inv.paymentMethod || 'cash',
                refId: inv.id,
                refCode: inv.code,
                note: `Hoàn lại tiền đã thu khi hủy HĐ ${inv.code}`,
                createdAt: nowIso,
                seq: S.nextDebtSeq(db),
              });
            }
          }

          inv.status = 'cancelled';
          inv.cancelledAt = nowIso;
          inv.cancelReason = reason;
          inv.updatedAt = nowIso;

          await App.persist(true);
          App.closeModal();
          App.toast(`Đã hủy hóa đơn ${inv.code} và điều chỉnh công nợ!`, 'warning');
          App.renderCurrentView();
        });
      },
    });
  }

  SiPro.Views.getInvoiceStatusBadge = getInvoiceStatusBadge;
  SiPro.Views.renderInvoices = renderInvoices;
  SiPro.Views.openInvoiceDetailModal = openInvoiceDetailModal;
  SiPro.Views.printInvoiceById = printInvoiceById;
  SiPro.Views.openSalesReturnModal = openSalesReturnModal;
})(window);
