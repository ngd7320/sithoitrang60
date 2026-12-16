/**
 * SỉPro - Quản lý Công nợ Khách hàng (Tổng hợp nợ, Thu nợ / Khách thanh toán, Thêm cộng nợ, Sổ chi tiết & In đối chiếu công nợ)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  const debtState = {
    tab: 'summary', // 'summary' | 'history'
    search: '',
    filterStatus: 'all', // 'all' | 'owing' | 'overlimit' | 'clear'
    historyType: 'all',
    historyCustomer: 'all',
    historyDateFrom: '',
    historyDateTo: '',
  };

  const TX_META = {
    opening: { label: 'Nợ đầu kỳ', badge: 'badge-gray' },
    invoice: { label: 'Hóa đơn bán sỉ', badge: 'badge-blue' },
    debt_add: { label: 'Cộng nợ thêm', badge: 'badge-amber' },
    payment: { label: 'Khách thanh toán', badge: 'badge-green' },
    invoice_cancel: { label: 'Hủy hóa đơn', badge: 'badge-red' },
    payment_refund: { label: 'Hoàn tiền hủy HĐ', badge: 'badge-purple' },
    sales_return: { label: 'Trả hàng trừ nợ', badge: 'badge-purple' },
    return_refund: { label: 'Hoàn tiền trả hàng', badge: 'badge-amber' },
  };

  function renderDebt(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const now = new Date();

    const receivable = S.getTotalReceivable(db);
    let monthCollected = 0;
    let monthAdded = 0;
    for (const tx of db.debtTransactions || []) {
      if (!U.isSameMonth(tx.date || tx.createdAt, now)) continue;
      if (tx.type === 'payment') monthCollected += Math.abs(Number(tx.amount) || 0);
      if (tx.type === 'invoice' || tx.type === 'debt_add' || tx.type === 'opening') monthAdded += Math.max(0, Number(tx.amount) || 0);
    }

    const customerRows = (db.customers || []).map((c) => {
      const stats = S.getCustomerStats(db, c.id);
      const overLimit = c.creditLimit > 0 && stats.debt > c.creditLimit;
      return { customer: c, stats, overLimit };
    });
    const overLimitCount = customerRows.filter((x) => x.overLimit).length;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tổng công nợ phải thu</span>
            <div class="kpi-icon red">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
            </div>
          </div>
          <div class="kpi-value text-danger">${U.formatVND(receivable.totalDebt)}</div>
          <div class="kpi-sub"><strong>${receivable.debtorCount}</strong> khách hàng đang còn nợ</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Đã thu tháng này</span>
            <div class="kpi-icon green">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value text-success">${U.formatVND(monthCollected)}</div>
          <div class="kpi-sub">Gồm tiền trả tại HĐ và thu công nợ</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Phát sinh tăng nợ tháng này</span>
            <div class="kpi-icon blue">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
            </div>
          </div>
          <div class="kpi-value">${U.formatVND(monthAdded)}</div>
          <div class="kpi-sub">Hóa đơn mới và các khoản cộng nợ</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Cảnh báo hạn mức</span>
            <div class="kpi-icon amber">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
          </div>
          <div class="kpi-value ${overLimitCount > 0 ? 'text-warning' : ''}">${overLimitCount} khách</div>
          <div class="kpi-sub">${overLimitCount > 0 ? 'Cần nhắc thanh toán công nợ' : 'Chưa có khách vượt hạn mức'}</div>
        </div>
      </div>

      <div class="toolbar">
        <div class="tabs" id="debt-subtabs">
          <button class="tab-btn ${debtState.tab === 'summary' ? 'active' : ''}" data-tab="summary">Tổng hợp theo khách hàng (${db.customers.length})</button>
          <button class="tab-btn ${debtState.tab === 'history' ? 'active' : ''}" data-tab="history">Lịch sử giao dịch công nợ (${db.debtTransactions.length})</button>
        </div>
        <div class="toolbar-group">
          <button class="btn btn-outline btn-sm" id="btn-debt-export-csv">Xuất công nợ CSV</button>
          <button class="btn btn-warning btn-sm" id="btn-debt-add">+ Thêm cộng nợ khách</button>
          <button class="btn btn-success btn-sm" id="btn-debt-pay">+ Khách thanh toán (Thu nợ)</button>
        </div>
      </div>

      ${debtState.tab === 'summary' ? renderSummarySection(customerRows) : renderHistorySection(db)}
    `;

    // Bind top actions
    container.querySelectorAll('#debt-subtabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        debtState.tab = btn.dataset.tab;
        renderDebt(container);
      });
    });

    container.querySelector('#btn-debt-export-csv').addEventListener('click', () => exportDebtCsv(customerRows));
    container.querySelector('#btn-debt-pay').addEventListener('click', () => openDebtAdjustModal('payment', null));
    container.querySelector('#btn-debt-add').addEventListener('click', () => openDebtAdjustModal('debt_add', null));

    if (debtState.tab === 'summary') {
      const searchEl = container.querySelector('#debt-search');
      searchEl.addEventListener('input', (e) => {
        debtState.search = e.target.value;
        renderDebt(container);
        const re = container.querySelector('#debt-search');
        if (re) {
          re.focus();
          re.setSelectionRange(re.value.length, re.value.length);
        }
      });
      container.querySelector('#debt-filter-status').addEventListener('change', (e) => {
        debtState.filterStatus = e.target.value;
        renderDebt(container);
      });

      container.querySelectorAll('[data-debt-pay-cus]').forEach((b) => {
        b.addEventListener('click', () => openDebtAdjustModal('payment', b.dataset.debtPayCus));
      });
      container.querySelectorAll('[data-debt-add-cus]').forEach((b) => {
        b.addEventListener('click', () => openDebtAdjustModal('debt_add', b.dataset.debtAddCus));
      });
      container.querySelectorAll('[data-debt-ledger-cus]').forEach((b) => {
        b.addEventListener('click', () => openCustomerLedgerModal(b.dataset.debtLedgerCus));
      });
      container.querySelectorAll('[data-debt-zalo-cus]').forEach((b) => {
        b.addEventListener('click', () => copyDebtZaloMessage(b.dataset.debtZaloCus));
      });
    } else {
      container.querySelector('#hist-type').addEventListener('change', (e) => {
        debtState.historyType = e.target.value;
        renderDebt(container);
      });
      container.querySelector('#hist-cus').addEventListener('change', (e) => {
        debtState.historyCustomer = e.target.value;
        renderDebt(container);
      });
      container.querySelector('#hist-from').addEventListener('change', (e) => {
        debtState.historyDateFrom = e.target.value;
        renderDebt(container);
      });
      container.querySelector('#hist-to').addEventListener('change', (e) => {
        debtState.historyDateTo = e.target.value;
        renderDebt(container);
      });
      const histClr = container.querySelector('#hist-clear-date');
      if (histClr) {
        histClr.addEventListener('click', () => {
          debtState.historyDateFrom = '';
          debtState.historyDateTo = '';
          renderDebt(container);
        });
      }
      container.querySelectorAll('[data-tx-print]').forEach((b) => {
        b.addEventListener('click', () => printPaymentTxById(b.dataset.txPrint));
      });
      container.querySelectorAll('[data-tx-inv]').forEach((b) => {
        b.addEventListener('click', () => SiPro.Views.openInvoiceDetailModal(b.dataset.txInv));
      });
      container.querySelectorAll('[data-tx-del]').forEach((b) => {
        b.addEventListener('click', () => deleteManualDebtTx(b.dataset.txDel));
      });
    }
  }

  function renderSummarySection(customerRows) {
    const U = SiPro.Utils;
    const q = U.normalizeText(debtState.search);
    const list = customerRows
      .filter((x) => {
        if (debtState.filterStatus === 'owing' && x.stats.debt <= 0) return false;
        if (debtState.filterStatus === 'overlimit' && !x.overLimit) return false;
        if (debtState.filterStatus === 'clear' && x.stats.debt > 0) return false;
        if (q) {
          const hay = U.normalizeText(`${x.customer.code} ${x.customer.name} ${x.customer.phone || ''}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.stats.debt - a.stats.debt);

    return `
      <div class="card">
        <div class="card-header">
          <div class="toolbar-group">
            <input type="text" class="input input-sm input-search" id="debt-search" placeholder="Tìm mã KH, tên khách hàng, SĐT..." value="${U.escapeHtml(debtState.search)}" />
            <select class="select select-sm" id="debt-filter-status">
              <option value="all" ${debtState.filterStatus === 'all' ? 'selected' : ''}>Tất cả khách hàng</option>
              <option value="owing" ${debtState.filterStatus === 'owing' ? 'selected' : ''}>Đang có công nợ (&gt; 0)</option>
              <option value="overlimit" ${debtState.filterStatus === 'overlimit' ? 'selected' : ''}>Vượt hạn mức công nợ</option>
              <option value="clear" ${debtState.filterStatus === 'clear' ? 'selected' : ''}>Đã thanh toán hết (≤ 0)</option>
            </select>
          </div>
          <span class="text-muted" style="font-size:12.5px;">Sắp xếp theo công nợ cao nhất trước</span>
        </div>

        <div class="table-wrap">
          ${
            list.length === 0
              ? '<div class="empty-state"><div class="empty-state-title">Không có dữ liệu công nợ phù hợp</div></div>'
              : `<table class="table">
                  <thead>
                    <tr>
                      <th style="width:90px;">Mã KH</th>
                      <th>Khách hàng</th>
                      <th class="text-right">Tổng mua hàng</th>
                      <th class="text-right">Tổng đã thanh toán</th>
                      <th class="text-right">Nợ hiện tại</th>
                      <th class="text-right">Hạn mức</th>
                      <th class="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${list
                      .map(({ customer, stats, overLimit }) => {
                        return `
                          <tr>
                            <td class="font-mono font-bold">${U.escapeHtml(customer.code)}</td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(customer.name)}</div>
                              <div class="text-muted" style="font-size:12px;">${U.escapeHtml(customer.phone || '')}${stats.lastOrderAt ? ' • Mua gần nhất: ' + U.formatDate(stats.lastOrderAt) : ''}</div>
                            </td>
                            <td class="text-right num">${U.formatVND(stats.totalBought)}</td>
                            <td class="text-right num text-success">${U.formatVND(stats.totalPaid)}</td>
                            <td class="text-right num">
                              <div class="font-bold ${stats.debt > 0 ? 'text-danger' : stats.debt < 0 ? 'text-success' : 'text-muted'}" style="font-size:15px;">
                                ${U.formatVND(stats.debt)}
                              </div>
                              ${overLimit ? '<span class="badge badge-red">Vượt hạn mức</span>' : ''}
                              ${stats.debt < 0 ? '<span class="badge badge-green">Khách trả dư</span>' : ''}
                            </td>
                            <td class="text-right num text-secondary">${customer.creditLimit > 0 ? U.formatVND(customer.creditLimit) : 'Không giới hạn'}</td>
                            <td class="text-right nowrap">
                              <button class="btn btn-soft-primary btn-xs" data-debt-pay-cus="${customer.id}">Thanh toán</button>
                              <button class="btn btn-soft-warning btn-xs" data-debt-add-cus="${customer.id}">+ Cộng nợ</button>
                              <button class="btn btn-outline btn-xs" data-debt-ledger-cus="${customer.id}">Sổ công nợ</button>
                              ${stats.debt > 0 ? `<button class="btn btn-soft-blue btn-xs" data-debt-zalo-cus="${customer.id}" title="Sao chép tin nhắn nhắc/báo công nợ để dán vào Zalo">Báo Zalo</button>` : ''}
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
  }

  function renderHistorySection(db) {
    const U = SiPro.Utils;
    const cusMap = {};
    for (const c of db.customers || []) cusMap[c.id] = c;

    const fromTime = debtState.historyDateFrom ? new Date(debtState.historyDateFrom + 'T00:00:00').getTime() : null;
    const toTime = debtState.historyDateTo ? new Date(debtState.historyDateTo + 'T23:59:59.999').getTime() : null;

    const rows = (db.debtTransactions || [])
      .filter((tx) => {
        if (debtState.historyType !== 'all' && tx.type !== debtState.historyType) return false;
        if (debtState.historyCustomer !== 'all' && tx.customerId !== debtState.historyCustomer) return false;
        const t = new Date(tx.date || tx.createdAt).getTime();
        if (fromTime && t < fromTime) return false;
        if (toTime && t > toTime) return false;
        return true;
      })
      .slice()
      .sort((a, b) => SiPro.Storage.sortDebtChronological(b, a));

    return `
      <div class="card">
        <div class="card-header">
          <div class="toolbar-group">
            <select class="select select-sm" id="hist-cus">
              <option value="all">Tất cả khách hàng</option>
              ${db.customers
                .map((c) => `<option value="${c.id}" ${debtState.historyCustomer === c.id ? 'selected' : ''}>[${U.escapeHtml(c.code)}] ${U.escapeHtml(c.name)}</option>`)
                .join('')}
            </select>
            <select class="select select-sm" id="hist-type">
              <option value="all" ${debtState.historyType === 'all' ? 'selected' : ''}>Mọi loại giao dịch</option>
              <option value="payment" ${debtState.historyType === 'payment' ? 'selected' : ''}>Khách thanh toán (-)</option>
              <option value="debt_add" ${debtState.historyType === 'debt_add' ? 'selected' : ''}>Cộng nợ thủ công (+)</option>
              <option value="invoice" ${debtState.historyType === 'invoice' ? 'selected' : ''}>Hóa đơn bán sỉ (+)</option>
              <option value="sales_return" ${debtState.historyType === 'sales_return' ? 'selected' : ''}>Trả hàng trừ nợ (-)</option>
              <option value="opening" ${debtState.historyType === 'opening' ? 'selected' : ''}>Nợ đầu kỳ (+)</option>
              <option value="invoice_cancel" ${debtState.historyType === 'invoice_cancel' ? 'selected' : ''}>Hủy hóa đơn (-)</option>
            </select>
            <input type="date" class="input input-sm" id="hist-from" value="${U.escapeHtml(debtState.historyDateFrom)}" title="Từ ngày" />
            <span class="text-muted">→</span>
            <input type="date" class="input input-sm" id="hist-to" value="${U.escapeHtml(debtState.historyDateTo)}" title="Đến ngày" />
            ${debtState.historyDateFrom || debtState.historyDateTo ? '<button class="btn btn-ghost btn-xs" id="hist-clear-date">Bỏ lọc ngày</button>' : ''}
          </div>
          <span class="text-muted" style="font-size:12.5px;">Hiển thị ${rows.length} bút toán công nợ</span>
        </div>

        <div class="table-wrap">
          ${
            rows.length === 0
              ? '<div class="empty-state"><div class="empty-state-title">Chưa có giao dịch công nợ nào</div></div>'
              : `<table class="table table-compact">
                  <thead>
                    <tr>
                      <th>Ngày giờ</th>
                      <th>Mã CT</th>
                      <th>Khách hàng</th>
                      <th>Loại giao dịch</th>
                      <th>Diễn giải</th>
                      <th class="text-right">Tăng nợ (+)</th>
                      <th class="text-right">Giảm nợ (-)</th>
                      <th class="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows
                      .map((tx) => {
                        const meta = TX_META[tx.type] || { label: tx.type, badge: 'badge-gray' };
                        const cus = cusMap[tx.customerId];
                        const isManual = (tx.type === 'payment' || tx.type === 'debt_add' || tx.type === 'opening') && !tx.refId;
                        return `
                          <tr>
                            <td class="nowrap text-secondary">${U.formatDateTime(tx.date)}</td>
                            <td class="font-mono font-bold">${U.escapeHtml(tx.code || tx.refCode || '—')}</td>
                            <td class="font-semibold">${U.escapeHtml(cus ? cus.name : '(Khách đã xóa)')}</td>
                            <td>
                              <span class="badge ${meta.badge}">${meta.label}</span>
                              ${tx.paymentMethod ? `<div class="text-muted" style="font-size:11px;">${SiPro.Print.paymentMethodLabel(tx.paymentMethod)}</div>` : ''}
                            </td>
                            <td>${U.escapeHtml(tx.note || '')}</td>
                            <td class="text-right num font-bold text-danger">${tx.amount > 0 ? '+' + U.formatNum(tx.amount) : ''}</td>
                            <td class="text-right num font-bold text-success">${tx.amount < 0 ? '-' + U.formatNum(Math.abs(tx.amount)) : ''}</td>
                            <td class="text-right nowrap">
                              ${tx.type === 'payment' ? `<button class="btn btn-outline btn-xs" data-tx-print="${tx.id}">In phiếu thu</button>` : ''}
                              ${tx.refId && tx.type === 'invoice' ? `<button class="btn btn-outline btn-xs" data-tx-inv="${tx.refId}">Xem HĐ</button>` : ''}
                              ${isManual ? `<button class="btn btn-soft-danger btn-xs" data-tx-del="${tx.id}">Xóa</button>` : ''}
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
  }

  // Modal chung cực tiện lợi: chuyển đổi qua lại giữa "Khách thanh toán (Thu nợ)" và "Thêm cộng nợ"
  function openDebtAdjustModal(initialMode, preselectCustomerId, onSaved) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;

    if (!db.customers.length) {
      App.toast('Chưa có khách hàng nào! Hãy thêm khách hàng trước.', 'warning');
      return;
    }

    let mode = initialMode === 'debt_add' ? 'debt_add' : 'payment';
    const defaultCusId = preselectCustomerId && db.customers.some((c) => c.id === preselectCustomerId) ? preselectCustomerId : db.customers[0].id;

    const bodyHtml = `
      <div class="tabs mb-3" id="da-mode-tabs" style="width:100%; display:flex;">
        <button type="button" class="tab-btn flex-1 ${mode === 'payment' ? 'active' : ''}" data-mode="payment">Khách thanh toán (Thu nợ -)</button>
        <button type="button" class="tab-btn flex-1 ${mode === 'debt_add' ? 'active' : ''}" data-mode="debt_add">Thêm cộng nợ (+ Nợ)</button>
      </div>

      <form id="form-debt-adjust" class="form-grid">
        <div class="form-field form-full">
          <label class="form-label">Khách hàng <span class="req">*</span></label>
          <select class="select font-semibold" id="da-customer" name="customerId">
            ${db.customers
              .map((c) => {
                const d = S.getCustomerDebt(db, c.id);
                return `<option value="${c.id}" ${c.id === defaultCusId ? 'selected' : ''}>[${U.escapeHtml(c.code)}] ${U.escapeHtml(c.name)} — Nợ hiện tại: ${U.formatVND(d)}</option>`;
              })
              .join('')}
          </select>
        </div>

        <div class="form-field form-full">
          <label class="form-label" id="da-amount-label">Số tiền khách thanh toán (VNĐ) <span class="req">*</span></label>
          <input type="text" class="input num font-bold" id="da-amount" name="amount" required style="font-size:16px;" placeholder="Nhập số tiền..." />
          <div class="flex gap-1 mt-1" id="da-quick-pills" style="flex-wrap:wrap;"></div>
        </div>

        <div class="form-field" id="da-method-wrap">
          <label class="form-label">Hình thức thanh toán</label>
          <select class="select" name="paymentMethod" id="da-method">
            <option value="cash">Tiền mặt</option>
            <option value="transfer">Chuyển khoản</option>
            <option value="other">Khác</option>
          </select>
        </div>

        <div class="form-field">
          <label class="form-label">Ngày giờ giao dịch</label>
          <input type="datetime-local" class="input" name="date" id="da-date" value="${U.toDateTimeLocalValue(new Date())}" />
        </div>

        <div class="form-field form-full">
          <label class="form-label">Lý do / Ghi chú</label>
          <input type="text" class="input" name="note" id="da-note" placeholder="VD: Khách chuyển khoản thanh toán công nợ..." />
        </div>

        <div class="form-field form-full">
          <div class="summary-box" style="margin-top:0;" id="da-preview"></div>
        </div>

        <div class="form-field form-full" id="da-print-opt">
          <label class="flex items-center gap-2" style="cursor:pointer;">
            <input type="checkbox" id="da-auto-print" />
            <span>Mở in Phiếu thu tiền ngay sau khi lưu</span>
          </label>
        </div>
      </form>
    `;

    App.openModal({
      title: mode === 'payment' ? 'Ghi nhận khách thanh toán công nợ' : 'Thêm cộng nợ cho khách hàng',
      size: 'md',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="submit" form="form-debt-adjust" class="btn btn-primary" id="da-submit-btn">Lưu giao dịch</button>
      `,
      onOpen: (modalEl) => {
        const cusEl = modalEl.querySelector('#da-customer');
        const amtEl = modalEl.querySelector('#da-amount');
        const noteEl = modalEl.querySelector('#da-note');
        const pillsEl = modalEl.querySelector('#da-quick-pills');
        const previewEl = modalEl.querySelector('#da-preview');
        const methodWrap = modalEl.querySelector('#da-method-wrap');
        const printOpt = modalEl.querySelector('#da-print-opt');
        const amountLabel = modalEl.querySelector('#da-amount-label');
        const submitBtn = modalEl.querySelector('#da-submit-btn');

        const refreshUI = () => {
          const cid = cusEl.value;
          const curDebt = S.getCustomerDebt(db, cid);
          const amt = Math.max(0, U.parseMoney(amtEl.value));
          const afterDebt = mode === 'payment' ? curDebt - amt : curDebt + amt;

          if (mode === 'payment') {
            amountLabel.innerHTML = 'Số tiền khách thanh toán (VNĐ) <span class="req">*</span>';
            methodWrap.classList.remove('hidden');
            printOpt.classList.remove('hidden');
            noteEl.placeholder = 'VD: Khách chuyển khoản / đưa tiền mặt thanh toán nợ...';
            submitBtn.className = 'btn btn-success';
            submitBtn.textContent = 'Xác nhận thu nợ';
            pillsEl.innerHTML = `
              ${curDebt > 0 ? `<button type="button" class="btn btn-soft-primary btn-xs" data-qamt="${curDebt}">Trả hết nợ (${U.formatNum(curDebt)}đ)</button>` : ''}
              ${curDebt > 0 ? `<button type="button" class="btn btn-outline btn-xs" data-qamt="${Math.round(curDebt / 2)}">Trả 50%</button>` : ''}
              <button type="button" class="btn btn-outline btn-xs" data-qamt="1000000">1.000.000đ</button>
              <button type="button" class="btn btn-outline btn-xs" data-qamt="5000000">5.000.000đ</button>
            `;
          } else {
            amountLabel.innerHTML = 'Số tiền cộng thêm vào công nợ (VNĐ) <span class="req">*</span>';
            methodWrap.classList.add('hidden');
            printOpt.classList.add('hidden');
            noteEl.placeholder = 'VD: Nợ cũ từ sổ tay, phí xe giao hàng, cộng nợ bổ sung...';
            submitBtn.className = 'btn btn-warning';
            submitBtn.textContent = 'Xác nhận cộng nợ';
            pillsEl.innerHTML = `
              <button type="button" class="btn btn-outline btn-xs" data-qamt="500000">500.000đ</button>
              <button type="button" class="btn btn-outline btn-xs" data-qamt="1000000">1.000.000đ</button>
              <button type="button" class="btn btn-outline btn-xs" data-qamt="2000000">2.000.000đ</button>
            `;
          }

          pillsEl.querySelectorAll('[data-qamt]').forEach((b) => {
            b.addEventListener('click', () => {
              amtEl.value = U.formatNum(b.dataset.qamt);
              refreshUI();
            });
          });

          previewEl.innerHTML = `
            <div class="summary-row" style="padding:3px 0;">
              <span class="text-secondary">Công nợ hiện tại:</span>
              <span class="num font-semibold">${U.formatVND(curDebt)}</span>
            </div>
            <div class="summary-row" style="padding:3px 0;">
              <span class="text-secondary">${mode === 'payment' ? 'Khách thanh toán lần này:' : 'Cộng thêm vào công nợ:'}</span>
              <span class="num font-bold ${mode === 'payment' ? 'text-success' : 'text-danger'}">
                ${mode === 'payment' ? '-' : '+'}${U.formatVND(amt)}
              </span>
            </div>
            <div class="summary-row" style="border-top:1px solid var(--border); padding-top:6px; margin-top:4px;">
              <span class="font-bold">Công nợ sau giao dịch:</span>
              <span class="num font-bold ${afterDebt > 0 ? 'text-danger' : 'text-success'}" style="font-size:15.5px;">${U.formatVND(afterDebt)}</span>
            </div>
          `;
        };

        modalEl.querySelectorAll('#da-mode-tabs .tab-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            mode = btn.dataset.mode;
            modalEl.querySelectorAll('#da-mode-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
            refreshUI();
          });
        });

        cusEl.addEventListener('change', refreshUI);
        amtEl.addEventListener('input', refreshUI);
        refreshUI();

        modalEl.querySelector('#form-debt-adjust').addEventListener('submit', async (e) => {
          e.preventDefault();
          const cid = cusEl.value;
          const amt = Math.max(0, U.parseMoney(amtEl.value));
          if (amt <= 0) {
            App.toast('Vui lòng nhập số tiền lớn hơn 0', 'error');
            return;
          }
          const dateVal = modalEl.querySelector('#da-date').value;
          const isoDate = dateVal ? new Date(dateVal).toISOString() : new Date().toISOString();
          const note = noteEl.value.trim();
          const autoPrint = mode === 'payment' && modalEl.querySelector('#da-auto-print').checked;

          const balanceBefore = S.getCustomerDebt(db, cid);
          const prefix = mode === 'payment' ? db.settings.receiptPrefix || 'PT' : 'CN';
          const tx = {
            id: U.uid('dt'),
            code: U.nextCode(prefix, db.debtTransactions, 'code', 4),
            customerId: cid,
            type: mode === 'payment' ? 'payment' : 'debt_add',
            amount: mode === 'payment' ? -amt : amt,
            date: isoDate,
            paymentMethod: mode === 'payment' ? modalEl.querySelector('#da-method').value : '',
            refId: null,
            refCode: '',
            note: note || (mode === 'payment' ? 'Khách hàng thanh toán công nợ' : 'Cộng thêm công nợ'),
            createdAt: new Date().toISOString(),
            seq: S.nextDebtSeq(db),
          };
          db.debtTransactions.push(tx);
          await App.persist(true);
          App.closeModal();

          const cus = db.customers.find((c) => c.id === cid);
          App.toast(
            mode === 'payment'
              ? `Đã ghi nhận ${cus ? cus.name : 'khách'} thanh toán ${U.formatVND(amt)}!`
              : `Đã cộng nợ ${U.formatVND(amt)} cho ${cus ? cus.name : 'khách'}!`,
            'success'
          );

          if (typeof onSaved === 'function') onSaved(tx);
          else App.renderCurrentView();

          if (autoPrint) {
            const balanceAfter = balanceBefore - amt;
            const html = SiPro.Print.buildPaymentReceiptHtml(tx, cus, balanceBefore, balanceAfter, db.settings, 'a5');
            SiPro.Print.openSimplePrintModal(`Phiếu thu ${tx.code}`, html, 'a5');
          }
        });
      },
    });
  }

  function printPaymentTxById(txId) {
    const App = SiPro.App;
    const S = SiPro.Storage;
    const db = App.db;
    const tx = db.debtTransactions.find((t) => t.id === txId);
    if (!tx) return;
    const cus = db.customers.find((c) => c.id === tx.customerId);
    const ledger = S.getCustomerLedger(db, tx.customerId);
    const entry = ledger.find((r) => r.id === txId);
    const before = entry ? entry.balanceBefore : 0;
    const after = entry ? entry.balanceAfter : 0;
    const html = SiPro.Print.buildPaymentReceiptHtml(tx, cus, before, after, db.settings, 'a5');
    SiPro.Print.openSimplePrintModal(`Phiếu thu ${tx.code}`, html, 'a5');
  }

  function deleteManualDebtTx(txId, afterCallback) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const tx = App.db.debtTransactions.find((t) => t.id === txId);
    if (!tx) return;
    if (tx.refId) {
      App.toast('Giao dịch gắn với hóa đơn bán hàng — vui lòng xử lý tại mục Hóa đơn', 'warning');
      return;
    }
    App.confirm(
      `Xóa giao dịch công nợ ${tx.code}?`,
      `Xóa bút toán "${tx.note}" (${U.formatVND(Math.abs(tx.amount))}). Số dư công nợ của khách sẽ tự động tính lại ngay lập tức.`,
      async () => {
        App.db.debtTransactions = App.db.debtTransactions.filter((t) => t.id !== txId);
        await App.persist(true);
        App.toast(`Đã xóa bút toán ${tx.code} và cập nhật lại số dư công nợ`, 'info');
        if (typeof afterCallback === 'function') afterCallback();
        else App.renderCurrentView();
      }
    );
  }

  // Sổ chi tiết công nợ từng khách hàng (có lọc kỳ & In Bảng đối chiếu công nợ A4)
  function openCustomerLedgerModal(customerId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const customer = db.customers.find((c) => c.id === customerId);
    if (!customer) return;

    let dateFrom = '';
    let dateTo = '';

    const buildBody = () => {
      const stats = S.getCustomerStats(db, customerId);
      const fullLedger = S.getCustomerLedger(db, customerId);
      const fromTime = dateFrom ? new Date(dateFrom + 'T00:00:00').getTime() : null;
      const toTime = dateTo ? new Date(dateTo + 'T23:59:59.999').getTime() : null;

      let opening = 0;
      const periodRows = [];
      for (const r of fullLedger) {
        const t = new Date(r.date || r.createdAt).getTime();
        if (fromTime && t < fromTime) {
          opening = r.balanceAfter;
        } else if (!toTime || t <= toTime) {
          periodRows.push(r);
        }
      }
      const closing = periodRows.length > 0 ? periodRows[periodRows.length - 1].balanceAfter : opening;

      return { stats, periodRows, opening, closing };
    };

    const renderModalContent = (modalEl) => {
      const { stats, periodRows, opening, closing } = buildBody();
      const bodyEl = modalEl.querySelector('#ledger-content-host');
      bodyEl.innerHTML = `
        <div class="grid-3 mb-3">
          <div class="summary-box" style="margin-top:0;">
            <div class="text-muted" style="font-size:12px;">Tổng mua hàng</div>
            <div class="font-bold num" style="font-size:17px;">${U.formatVND(stats.totalBought)}</div>
          </div>
          <div class="summary-box" style="margin-top:0;">
            <div class="text-muted" style="font-size:12px;">Tổng đã thanh toán</div>
            <div class="font-bold num text-success" style="font-size:17px;">${U.formatVND(stats.totalPaid)}</div>
          </div>
          <div class="summary-box" style="margin-top:0;">
            <div class="text-muted" style="font-size:12px;">Công nợ hiện tại</div>
            <div class="font-bold num ${stats.debt > 0 ? 'text-danger' : 'text-success'}" style="font-size:17px;">${U.formatVND(stats.debt)}</div>
          </div>
        </div>

        <div class="toolbar mb-3">
          <div class="toolbar-group">
            <label class="form-label" style="margin:0;">Lọc kỳ:</label>
            <input type="date" class="input input-sm" id="ldg-from" value="${U.escapeHtml(dateFrom)}" />
            <span>→</span>
            <input type="date" class="input input-sm" id="ldg-to" value="${U.escapeHtml(dateTo)}" />
            ${dateFrom || dateTo ? '<button type="button" class="btn btn-ghost btn-xs" id="ldg-clear">Bỏ lọc</button>' : ''}
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-warning btn-xs" id="ldg-add-debt">+ Cộng nợ</button>
            <button type="button" class="btn btn-success btn-xs" id="ldg-pay-debt">+ Khách thanh toán</button>
            ${stats.debt > 0 ? '<button type="button" class="btn btn-outline btn-xs" id="ldg-copy-zalo">Copy báo nợ Zalo</button>' : ''}
            <button type="button" class="btn btn-soft-blue btn-xs" id="ldg-print-stmt">In đối chiếu công nợ (A4)</button>
          </div>
        </div>

        <div class="table-wrap" style="border:1px solid var(--border); border-radius:8px;">
          <table class="table table-compact">
            <thead>
              <tr>
                <th>Ngày giờ</th>
                <th>Chứng từ</th>
                <th>Loại / Diễn giải</th>
                <th class="text-right">Phát sinh (+)</th>
                <th class="text-right">Thanh toán (-)</th>
                <th class="text-right">Dư nợ sau</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${
                dateFrom
                  ? `<tr style="background:var(--bg-subtle);">
                      <td colspan="5" class="text-right font-semibold">Số dư công nợ đầu kỳ:</td>
                      <td class="text-right num font-bold">${U.formatVND(opening)}</td>
                      <td></td>
                    </tr>`
                  : ''
              }
              ${
                periodRows.length === 0
                  ? '<tr><td colspan="7" class="text-center text-muted" style="padding:24px;">Không có giao dịch công nợ nào trong kỳ này</td></tr>'
                  : periodRows
                      .map((r) => {
                        const meta = TX_META[r.type] || { label: r.type, badge: 'badge-gray' };
                        const isManual = (r.type === 'payment' || r.type === 'debt_add' || r.type === 'opening') && !r.refId;
                        return `
                          <tr>
                            <td class="nowrap text-secondary">${U.formatDateTime(r.date)}</td>
                            <td class="font-mono font-bold">${U.escapeHtml(r.code || r.refCode || '—')}</td>
                            <td>
                              <span class="badge ${meta.badge}">${meta.label}</span>
                              <div style="font-size:12px; margin-top:2px;">${U.escapeHtml(r.note || '')}</div>
                            </td>
                            <td class="text-right num font-semibold text-danger">${r.amount > 0 ? '+' + U.formatNum(r.amount) : ''}</td>
                            <td class="text-right num font-semibold text-success">${r.amount < 0 ? '-' + U.formatNum(Math.abs(r.amount)) : ''}</td>
                            <td class="text-right num font-bold">${U.formatVND(r.balanceAfter)}</td>
                            <td class="text-right nowrap">
                              ${r.type === 'payment' ? `<button type="button" class="btn btn-outline btn-xs" data-ldg-print-tx="${r.id}">Phiếu thu</button>` : ''}
                              ${r.refId && r.type === 'invoice' ? `<button type="button" class="btn btn-outline btn-xs" data-ldg-inv="${r.refId}">Xem HĐ</button>` : ''}
                              ${isManual ? `<button type="button" class="btn btn-soft-danger btn-xs" data-ldg-del="${r.id}">✕</button>` : ''}
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      `;

      bodyEl.querySelector('#ldg-from').addEventListener('change', (e) => {
        dateFrom = e.target.value;
        renderModalContent(modalEl);
      });
      bodyEl.querySelector('#ldg-to').addEventListener('change', (e) => {
        dateTo = e.target.value;
        renderModalContent(modalEl);
      });
      const clr = bodyEl.querySelector('#ldg-clear');
      if (clr) {
        clr.addEventListener('click', () => {
          dateFrom = '';
          dateTo = '';
          renderModalContent(modalEl);
        });
      }

      bodyEl.querySelector('#ldg-pay-debt').addEventListener('click', () => {
        App.closeModal();
        openDebtAdjustModal('payment', customerId, () => {
          App.renderCurrentView();
          openCustomerLedgerModal(customerId);
        });
      });
      bodyEl.querySelector('#ldg-add-debt').addEventListener('click', () => {
        App.closeModal();
        openDebtAdjustModal('debt_add', customerId, () => {
          App.renderCurrentView();
          openCustomerLedgerModal(customerId);
        });
      });
      bodyEl.querySelector('#ldg-print-stmt').addEventListener('click', () => {
        const html = SiPro.Print.buildDebtStatementHtml(customer, periodRows, opening, closing, dateFrom, dateTo, db.settings);
        SiPro.Print.openSimplePrintModal(`Đối chiếu công nợ — ${customer.name}`, html, 'a4');
      });
      const zaloBtn = bodyEl.querySelector('#ldg-copy-zalo');
      if (zaloBtn) {
        zaloBtn.addEventListener('click', () => copyDebtZaloMessage(customerId));
      }

      bodyEl.querySelectorAll('[data-ldg-print-tx]').forEach((b) => {
        b.addEventListener('click', () => printPaymentTxById(b.dataset.ldgPrintTx));
      });
      bodyEl.querySelectorAll('[data-ldg-inv]').forEach((b) => {
        b.addEventListener('click', () => {
          App.closeModal();
          SiPro.Views.openInvoiceDetailModal(b.dataset.ldgInv);
        });
      });
      bodyEl.querySelectorAll('[data-ldg-del]').forEach((b) => {
        b.addEventListener('click', () => {
          deleteManualDebtTx(b.dataset.ldgDel, () => {
            App.renderCurrentView();
            renderModalContent(modalEl);
          });
        });
      });
    };

    App.openModal({
      title: `Sổ công nợ — ${customer.name} (${customer.code})`,
      size: 'xl',
      bodyHtml: '<div id="ledger-content-host"></div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-close-modal>Đóng</button>',
      onOpen: (modalEl) => renderModalContent(modalEl),
    });
  }

  function exportDebtCsv(customerRows) {
    const U = SiPro.Utils;
    const App = SiPro.App;
    const headers = ['MaKH', 'TenKhachHang', 'DienThoai', 'DiaChi', 'TongMuaHang', 'TongDaThanhToan', 'CongNoHienTai', 'HanMuc'];
    const rows = customerRows
      .slice()
      .sort((a, b) => b.stats.debt - a.stats.debt)
      .map(({ customer, stats }) =>
        [
          customer.code,
          customer.name,
          customer.phone || '',
          customer.address || '',
          stats.totalBought,
          stats.totalPaid,
          stats.debt,
          customer.creditLimit || 0,
        ]
          .map(U.escapeCsvCell)
          .join(',')
      );
    const csv = [headers.join(','), ...rows].join('\r\n');
    U.downloadTextFile(`bang-cong-no-khach-hang-${U.toDateInputValue(new Date())}.csv`, csv, 'text/csv;charset=utf-8', true);
    App.toast('Đã xuất bảng công nợ ra file CSV (mở trực tiếp bằng Excel)!', 'success');
  }

  function copyDebtZaloMessage(customerId) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const db = App.db;
    const cus = db.customers.find((c) => c.id === customerId);
    if (!cus) return;
    const debt = S.getCustomerDebt(db, customerId);
    const st = db.settings || {};
    const bankLine = st.bankAccount
      ? `${SiPro.Print.getBankName(st.bankId)} - STK: ${st.bankAccount}${st.bankAccountName ? ' (' + st.bankAccountName + ')' : ''}`
      : st.shopBank || '';

    const lines = [
      `Kính gửi Quý khách ${cus.name},`,
      `${st.shopName || 'Cửa hàng'} xin gửi thông báo đối chiếu công nợ tính đến ngày ${U.formatDate(new Date().toISOString())}:`,
      `• Số dư công nợ hiện tại: ${U.formatVND(debt)}`,
      `  (${U.docSoTienViet(debt)})`,
    ];
    if (bankLine) {
      lines.push(`• Thông tin chuyển khoản: ${bankLine}`);
      lines.push(`• Nội dung CK: TT CONG NO ${cus.code}`);
    }
    lines.push('Cảm ơn Quý khách đã luôn đồng hành!');
    const text = lines.join('\n');

    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        App.toast(`Đã sao chép tin nhắn báo nợ của ${cus.name} — bấm Ctrl+V để dán vào Zalo!`, 'success');
      } catch (_) {
        App.toast('Không thể tự động sao chép, vui lòng thử lại', 'error');
      }
      document.body.removeChild(ta);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => App.toast(`Đã sao chép tin nhắn báo nợ của ${cus.name} — bấm Ctrl+V để dán vào Zalo!`, 'success'))
        .catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  SiPro.Views.renderDebt = renderDebt;
  SiPro.Views.openDebtAdjustModal = openDebtAdjustModal;
  SiPro.Views.openCustomerLedgerModal = openCustomerLedgerModal;
})(window);
