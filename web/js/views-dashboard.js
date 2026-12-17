/**
 * SỉPro - Màn hình Tổng quan (Dashboard)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  function renderDashboard(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const now = new Date();

    const validInvoices = (db.invoices || []).filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
    const allReturns = db.salesReturns || [];
    const todayInvoices = validInvoices.filter((i) => U.isSameDay(i.date || i.createdAt, now));
    const monthInvoices = validInvoices.filter((i) => U.isSameMonth(i.date || i.createdAt, now));
    const todayReturns = allReturns.filter((r) => U.isSameDay(r.date || r.createdAt, now));
    const monthReturns = allReturns.filter((r) => U.isSameMonth(r.date || r.createdAt, now));

    const todayGross = todayInvoices.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
    const todayRetAmt = todayReturns.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0);
    const todaySales = todayGross - todayRetAmt;

    const monthGross = monthInvoices.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
    const monthRetAmt = monthReturns.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0);
    const monthSales = monthGross - monthRetAmt;
    const printedCount = validInvoices.filter((i) => i.status === 'printed' || (i.printCount || 0) > 0).length;

    const receivable = S.getTotalReceivable(db);
    const activeProducts = (db.products || []).filter((p) => p.active !== false);
    const prodMap = {};
    const prodByCode = {};
    for (const p of db.products || []) {
      prodMap[p.id] = p;
      prodByCode[String(p.code || '').toUpperCase()] = p;
    }
    let monthCogs = 0;
    let monthRi = 0;
    const missingCostSkus = new Set();
    for (const inv of monthInvoices) {
      for (const it of inv.items || []) {
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
        const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
        const pieces = Number(it.totalPieces) > 0 ? Number(it.totalPieces) : Math.round(ri * ppr * 100) / 100;
        monthRi += ri;
        const matchedProd = prodMap[it.productId] || prodByCode[String(it.productCode || '').toUpperCase()];
        const unitCost =
          it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0
            ? Number(it.costPrice) || 0
            : matchedProd
            ? Number(matchedProd.importPrice) || 0
            : 0;
        if (unitCost <= 0 && pieces > 0) {
          missingCostSkus.add(String(it.productCode || it.productName || 'SKU').toUpperCase());
        }
        monthCogs += Math.round(pieces * unitCost);
      }
    }
    // Trừ phần hàng trả lại trong tháng để khớp 100% với Báo cáo tổng hợp
    for (const ret of monthReturns) {
      for (const it of ret.items || []) {
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
        const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
        const pieces = Number(it.totalPieces) > 0 ? Number(it.totalPieces) : Math.round(ri * ppr * 100) / 100;
        monthRi -= ri;
        const matchedProd = prodMap[it.productId] || prodByCode[String(it.productCode || '').toUpperCase()];
        const unitCost =
          it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0
            ? Number(it.costPrice) || 0
            : matchedProd
            ? Number(matchedProd.importPrice) || 0
            : 0;
        monthCogs -= Math.round(pieces * unitCost);
      }
    }
    const monthProfit = monthSales - monthCogs;
    const totalLevelsCount = (db.customers || []).reduce((sum, c) => sum + ((c.discountLevels || []).length), 0);

    // Doanh thu ròng 7 ngày gần nhất (đã trừ hàng trả trong ngày)
    const chartDays = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const daySales = validInvoices
        .filter((i) => U.isSameDay(i.date || i.createdAt, d))
        .reduce((sum, i) => sum + (Number(i.grandTotal) || 0), 0);
      const dayRet = allReturns
        .filter((r) => U.isSameDay(r.date || r.createdAt, d))
        .reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);
      chartDays.push({
        label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        value: Math.max(0, daySales - dayRet),
      });
    }
    const maxChartVal = Math.max(1, ...chartDays.map((c) => c.value));

    // Top công nợ
    const topDebtors = (db.customers || [])
      .map((c) => ({ customer: c, debt: S.getCustomerDebt(db, c.id) }))
      .filter((x) => x.debt > 0)
      .sort((a, b) => b.debt - a.debt)
      .slice(0, 6);

    // Hóa đơn gần đây
    const recentInvoices = (db.invoices || [])
      .slice()
      .sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt))
      .slice(0, 8);

    const demoBanner = db.isDemoData
      ? `
        <div class="alert-banner alert-teal">
          <div>
            <strong>Chào mừng bạn đến với Sỉ Thời Trang 6.0!</strong> Hiện đang có sẵn dữ liệu mẫu để bạn xem thử.
            Bạn có thể xem <strong>Hướng dẫn sử dụng (4 bước)</strong>, bấm <strong>"📥 Nhập Excel (.xlsm)"</strong> để đưa ngay file kho cũ vào, hoặc xóa dữ liệu mẫu để bắt đầu dùng thật.
          </div>
          <div class="flex gap-2" style="flex-shrink:0; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="btn-dash-xlsm">📥 Nhập Excel (.xlsm)</button>
            <button class="btn btn-outline btn-sm" data-dash-action="guide">📖 Hướng dẫn 4 bước</button>
            <button class="btn btn-outline btn-sm" id="btn-dash-clear-demo">Xóa dữ liệu mẫu</button>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      ${demoBanner}

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Doanh thu tháng này</span>
            <div class="kpi-icon teal">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value">${U.formatVND(monthSales)}</div>
          <div class="kpi-sub">Hôm nay: <strong>${U.formatVND(todaySales)}</strong> (${todayInvoices.length} HĐ) • Tháng này: <strong>${U.formatQty(Math.round(monthRi * 100) / 100)} ri</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tổng công nợ phải thu</span>
            <div class="kpi-icon amber">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
            </div>
          </div>
          <div class="kpi-value text-danger">${U.formatVND(receivable.totalDebt)}</div>
          <div class="kpi-sub"><strong>${receivable.debtorCount}</strong> khách hàng đang còn công nợ</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Hóa đơn đã lưu &amp; đã in</span>
            <div class="kpi-icon blue">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>
            </div>
          </div>
          <div class="kpi-value">${validInvoices.length} hóa đơn</div>
          <div class="kpi-sub">Đã in: <strong>${printedCount}</strong> • Tổng khách sỉ: <strong>${(db.customers || []).length}</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Lợi nhuận gộp tháng này</span>
            <div class="kpi-icon ${monthProfit >= 0 ? 'green' : 'red'}">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
            </div>
          </div>
          <div class="kpi-value ${monthProfit >= 0 ? 'text-success' : 'text-danger'}">${U.formatVND(monthProfit)}</div>
          <div class="kpi-sub">
            <strong>${activeProducts.length.toLocaleString('vi-VN')}</strong> mẫu quần áo • <strong>${totalLevelsCount}</strong> mức CK riêng
            ${missingCostSkus.size > 0 ? `<div class="text-warning" style="font-size:11px; margin-top:2px;">⚠ ${missingCostSkus.size} mẫu chưa nhập Giá chuẩn</div>` : ''}
          </div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-body flex items-center justify-between gap-2" style="flex-wrap:wrap; padding:12px 16px;">
          <span class="font-semibold text-secondary">Thao tác nhanh:</span>
          <div class="toolbar-group">
            <button class="btn btn-primary btn-sm" data-dash-action="pos">+ Lập hóa đơn sỉ</button>
            <button class="btn btn-soft-primary btn-sm" data-dash-action="xlsm-import">📥 Nhập Excel (.xlsm)</button>
            <button class="btn btn-soft-primary btn-sm" data-dash-action="add-product">+ Thêm mẫu quần áo</button>
            <button class="btn btn-soft-warning btn-sm" data-dash-action="discounts">% Bảng giá &amp; Hãng</button>
            <button class="btn btn-soft-blue btn-sm" data-dash-action="reports">📊 Phân tích tổng hợp</button>
            <button class="btn btn-outline btn-sm" data-dash-action="debt-pay">Thu nợ khách</button>
            <button class="btn btn-outline btn-sm" data-dash-action="debt-add">+ Cộng nợ</button>
            <button class="btn btn-outline btn-sm" data-dash-action="export-data">📤 Xuất dữ liệu</button>
            <button class="btn btn-soft-danger btn-sm" data-dash-action="wipe-data">🗑 Xóa dữ liệu</button>
            <button class="btn btn-ghost btn-sm" data-dash-action="guide">📖 Hướng dẫn sử dụng</button>
          </div>
        </div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Doanh thu 7 ngày gần nhất</h3>
            <span class="text-muted" style="font-size:12px;">Đơn vị: VNĐ</span>
          </div>
          <div class="card-body">
            <div class="bar-chart">
              ${chartDays
                .map((d) => {
                  const pct = d.value > 0 ? Math.max(8, Math.round((d.value / maxChartVal) * 100)) : 3;
                  const shortVal =
                    d.value >= 1000000
                      ? (d.value / 1000000).toFixed(1).replace(/\.0$/, '') + 'tr'
                      : d.value >= 1000
                      ? Math.round(d.value / 1000) + 'k'
                      : '0';
                  return `
                    <div class="bar-col" title="${d.label}: ${U.formatVND(d.value)}">
                      <div class="bar-val">${shortVal}</div>
                      <div class="bar-fill" style="height:${pct}%; ${d.value === 0 ? 'background:var(--border-strong); box-shadow:none;' : ''}"></div>
                      <div class="bar-label">${d.label}</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Khách hàng đang có công nợ</h3>
            <button class="btn btn-ghost btn-xs" data-dash-action="goto-debt">Xem tất cả →</button>
          </div>
          <div class="table-wrap">
            ${
              topDebtors.length === 0
                ? '<div class="empty-state"><div class="empty-state-title">Không có công nợ tồn đọng</div><div>Tất cả khách hàng đã thanh toán đủ.</div></div>'
                : `<table class="table table-compact">
                    <thead>
                      <tr>
                        <th>Khách hàng</th>
                        <th class="text-right">Công nợ</th>
                        <th class="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${topDebtors
                        .map(
                          (x) => `
                        <tr>
                          <td>
                            <div class="font-semibold">${U.escapeHtml(x.customer.name)}</div>
                            <div class="text-muted" style="font-size:12px;">${U.escapeHtml(x.customer.phone || x.customer.code)}</div>
                          </td>
                          <td class="text-right num font-bold text-danger">${U.formatVND(x.debt)}</td>
                          <td class="text-right nowrap">
                            <button class="btn btn-soft-primary btn-xs" data-pay-cus="${x.customer.id}">Thu nợ</button>
                            <button class="btn btn-outline btn-xs" data-ledger-cus="${x.customer.id}">Sổ nợ</button>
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
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Hóa đơn bán hàng gần đây</h3>
          <button class="btn btn-ghost btn-xs" data-dash-action="goto-invoices">Xem toàn bộ hóa đơn →</button>
        </div>
        <div class="table-wrap">
          ${
            recentInvoices.length === 0
              ? '<div class="empty-state"><div class="empty-state-title">Chưa có hóa đơn nào</div><button class="btn btn-primary btn-sm mt-2" data-dash-action="pos">+ Tạo hóa đơn đầu tiên</button></div>'
              : `<table class="table">
                  <thead>
                    <tr>
                      <th>Mã HĐ</th>
                      <th>Ngày lập</th>
                      <th>Khách hàng</th>
                      <th class="text-right">Tổng tiền</th>
                      <th class="text-right">Đã trả</th>
                      <th>Trạng thái</th>
                      <th class="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${recentInvoices
                      .map((inv) => {
                        const badge = SiPro.Views.getInvoiceStatusBadge(inv);
                        const invRi = (inv.items || []).reduce((s, it) => s + (Number(it.ri !== undefined ? it.ri : it.qty) || 0), 0);
                        return `
                          <tr>
                            <td class="font-bold font-mono text-primary">${U.escapeHtml(inv.code)}</td>
                            <td class="nowrap text-secondary">${U.formatDateTime(inv.date)}</td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(inv.customerName)}</div>
                              <div class="text-muted" style="font-size:12px;">${(inv.items || []).length} mã hàng • ${U.formatQty(Math.round(invRi * 100) / 100)} ri</div>
                            </td>
                            <td class="text-right num font-bold">${U.formatVND(inv.grandTotal)}</td>
                            <td class="text-right num text-success">${U.formatVND(inv.paidAmount)}</td>
                            <td>${badge}</td>
                            <td class="text-right nowrap">
                              <button class="btn btn-outline btn-xs" data-view-inv="${inv.id}">Xem</button>
                              <button class="btn btn-soft-blue btn-xs" data-print-inv="${inv.id}">In lại</button>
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

    // Bind events
    const dashXlsmBtn = container.querySelector('#btn-dash-xlsm');
    if (dashXlsmBtn) {
      dashXlsmBtn.addEventListener('click', () => SiPro.ExcelImport.openExcelImportModal());
    }

    const clearBtn = container.querySelector('#btn-dash-clear-demo');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        App.confirm(
          'Xóa dữ liệu mẫu để dùng thật?',
          'Toàn bộ sản phẩm, khách hàng, chiết khấu, hóa đơn và công nợ mẫu sẽ bị xóa sạch (vẫn giữ thông tin cửa hàng). Bạn có chắc chắn?',
          async () => {
            App.db = S.createEmptyDb(App.db.settings);
            SiPro.Views.resetPosDraft();
            await App.persist(true);
            App.toast('Đã làm sạch dữ liệu mẫu. Bạn có thể bắt đầu nhập dữ liệu thật!', 'success');
            App.renderCurrentView();
          }
        );
      });
    }

    container.querySelectorAll('[data-dash-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.dataset.dashAction;
        if (act === 'pos') App.navigate('pos');
        else if (act === 'xlsm-import') SiPro.ExcelImport.openExcelImportModal();
        else if (act === 'goto-debt') App.navigate('debt');
        else if (act === 'goto-invoices') App.navigate('invoices');
        else if (act === 'discounts') App.navigate('discounts');
        else if (act === 'reports') App.navigate('reports');
        else if (act === 'guide') App.navigate('guide');
        else if (act === 'add-product') SiPro.Views.openProductModal(null);
        else if (act === 'debt-pay') SiPro.Views.openDebtAdjustModal('payment', null);
        else if (act === 'debt-add') SiPro.Views.openDebtAdjustModal('debt_add', null);
        else if (act === 'export-data') SiPro.DataExport.openExportModal();
        else if (act === 'wipe-data') SiPro.DataExport.openWipeDataModal();
      });
    });

    container.querySelectorAll('[data-pay-cus]').forEach((el) => {
      el.addEventListener('click', () => SiPro.Views.openDebtAdjustModal('payment', el.dataset.payCus));
    });
    container.querySelectorAll('[data-ledger-cus]').forEach((el) => {
      el.addEventListener('click', () => SiPro.Views.openCustomerLedgerModal(el.dataset.ledgerCus));
    });
    container.querySelectorAll('[data-view-inv]').forEach((el) => {
      el.addEventListener('click', () => SiPro.Views.openInvoiceDetailModal(el.dataset.viewInv));
    });
    container.querySelectorAll('[data-print-inv]').forEach((el) => {
      el.addEventListener('click', () => SiPro.Views.printInvoiceById(el.dataset.printInv));
    });
  }

  SiPro.Views.renderDashboard = renderDashboard;
})(window);
