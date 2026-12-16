/**
 * SỉPro - Tạo mẫu in & Xem trước in chuyên nghiệp
 * Hỗ trợ: Hóa đơn A4 / A5 / K80 (kèm mã QR chuyển khoản VietQR), Phiếu thu nợ, Đối chiếu công nợ,
 * Bảng báo giá riêng cho từng khách hàng, Phiếu nhập kho, Phiếu nhận trả hàng, Báo cáo lãi lỗ.
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  const VIET_BANKS = [
    { id: 'VCB', name: 'Vietcombank' },
    { id: 'TCB', name: 'Techcombank' },
    { id: 'MB', name: 'MB Bank (Quân Đội)' },
    { id: 'BIDV', name: 'BIDV' },
    { id: 'ICB', name: 'VietinBank' },
    { id: 'ACB', name: 'ACB' },
    { id: 'VPB', name: 'VPBank' },
    { id: 'TPB', name: 'TPBank' },
    { id: 'VBA', name: 'Agribank' },
    { id: 'STB', name: 'Sacombank' },
    { id: 'HDB', name: 'HDBank' },
    { id: 'VIB', name: 'VIB' },
    { id: 'SHB', name: 'SHB' },
    { id: 'OCB', name: 'OCB' },
    { id: 'MSB', name: 'MSB' },
    { id: 'EIB', name: 'Eximbank' },
    { id: 'LPB', name: 'LPBank' },
    { id: 'SEAB', name: 'SeABank' },
    { id: 'SCB', name: 'SCB' },
  ];

  function getBankName(bankId) {
    const b = VIET_BANKS.find((x) => x.id === bankId);
    return b ? b.name : bankId || '';
  }

  function buildVietQrUrl(settings, amount, addInfo) {
    if (!settings || !settings.bankId || !settings.bankAccount) return '';
    const bank = encodeURIComponent(String(settings.bankId).trim());
    const acc = encodeURIComponent(String(settings.bankAccount).replace(/\s+/g, ''));
    if (!bank || !acc) return '';
    const params = [];
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (amt > 0) params.push('amount=' + amt);
    if (addInfo) params.push('addInfo=' + encodeURIComponent(addInfo));
    if (settings.bankAccountName) params.push('accountName=' + encodeURIComponent(settings.bankAccountName));
    return `https://img.vietqr.io/image/${bank}-${acc}-compact2.png${params.length ? '?' + params.join('&') : ''}`;
  }

  function buildQrBoxHtml(settings, amount, addInfo, compact = false) {
    const U = SiPro.Utils;
    const dynamicUrl = buildVietQrUrl(settings, amount, addInfo);
    const offlineImg = settings && settings.bankQrImage ? settings.bankQrImage : '';
    if (!dynamicUrl && !offlineImg) return '';

    const primarySrc = dynamicUrl || offlineImg;
    const fallbackAttr =
      dynamicUrl && offlineImg
        ? `onerror="this.onerror=null;this.src='${U.escapeHtml(offlineImg)}';"`
        : `onerror="this.style.display='none';"`;

    const bankSummary = settings.bankAccount
      ? `${getBankName(settings.bankId)} • <strong>${U.escapeHtml(settings.bankAccount)}</strong>${settings.bankAccountName ? ' • ' + U.escapeHtml(settings.bankAccountName) : ''}`
      : U.escapeHtml(settings.shopBank || '');

    if (compact) {
      return `
        <div style="text-align:center; margin:8px 0; padding-top:6px; border-top:1px dashed #666;">
          <div style="font-weight:700; font-size:10.5px; margin-bottom:4px;">QUÉT MÃ QR CHUYỂN KHOẢN</div>
          <img src="${U.escapeHtml(primarySrc)}" ${fallbackAttr} alt="VietQR" style="width:145px; max-width:100%; height:auto; display:inline-block;" />
          <div style="font-size:10px; margin-top:3px;">${bankSummary}</div>
          ${amount > 0 ? `<div style="font-size:10px;">Số tiền: <strong>${U.formatVND(amount)}</strong> • ND: ${U.escapeHtml(addInfo)}</div>` : ''}
        </div>
      `;
    }

    return `
      <div style="display:flex; align-items:center; gap:12px; border:1px solid #cbd5e1; border-radius:8px; padding:8px 10px; margin:8px 0; background:#f8fafc;">
        <img src="${U.escapeHtml(primarySrc)}" ${fallbackAttr} alt="VietQR" style="width:118px; height:auto; border-radius:4px; background:#fff; border:1px solid #e2e8f0; flex-shrink:0;" />
        <div style="font-size:11.5px; line-height:1.5;">
          <div style="font-weight:800; font-size:12px; text-transform:uppercase; margin-bottom:2px;">Quét mã QR chuyển khoản nhanh</div>
          <div>${bankSummary}</div>
          ${amount > 0 ? `<div>Số tiền cần thanh toán: <strong>${U.formatVND(amount)}</strong></div>` : ''}
          ${addInfo ? `<div>Nội dung chuyển khoản: <strong class="font-mono">${U.escapeHtml(addInfo)}</strong></div>` : ''}
        </div>
      </div>
    `;
  }

  function applyPageSizeStyle(format) {
    const el = document.getElementById('dynamic-page-style');
    if (!el) return;
    if (format === 'k80') {
      el.textContent = '@page { size: 80mm auto; margin: 2mm; }';
    } else if (format === 'a5_landscape') {
      el.textContent = '@page { size: A5 landscape; margin: 5mm; }';
    } else if (format === 'a5') {
      el.textContent = '@page { size: A5 portrait; margin: 8mm; }';
    } else {
      el.textContent = '@page { size: A4 portrait; margin: 10mm; }';
    }
  }

  function paymentMethodLabel(method) {
    if (method === 'transfer') return 'Chuyển khoản';
    if (method === 'cash') return 'Tiền mặt';
    if (method === 'other') return 'Khác';
    return '—';
  }

  function buildInvoiceSheetHtml(invoice, settings, options) {
    const U = SiPro.Utils;
    const format = (options && options.format) || settings.defaultPrintFormat || 'a5_landscape';
    const showDebt = options && options.showDebt !== undefined ? options.showDebt : settings.showDebtOnInvoice !== false;
    const showQr = options && options.showQr !== undefined ? options.showQr : settings.showQrOnInvoice !== false;
    const showShopPrice =
      options && options.showShopPrice !== undefined ? options.showShopPrice : settings.showShopPriceOnInvoice !== false;
    const isK80 = format === 'k80';

    let calcTotalRi = 0;
    let calcTotalPieces = 0;

    const itemsRows = (invoice.items || [])
      .map((it, idx) => {
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
        const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
        const pieces = Number(it.totalPieces) || Math.round(ri * ppr * 100) / 100;
        const shopPrice = Number(it.shopPrice) || Number(it.unitPrice) || 0;
        calcTotalRi += ri;
        calcTotalPieces += pieces;

        if (isK80) {
          return `
            <tr>
              <td colspan="3" style="border-bottom:none; padding-bottom:1px;">
                <strong>${U.escapeHtml(it.productCode)}</strong> — ${U.escapeHtml(it.productName)}
                ${it.variantNote ? `<div style="font-size:10px;color:#444;font-style:italic;">${U.escapeHtml(it.variantNote)}</div>` : ''}
              </td>
            </tr>
            <tr>
              <td style="border-top:none; padding-top:0;">${U.formatQty(ri)} ri × ${ppr} cái × ${U.formatNum(it.finalUnitPrice)}</td>
              <td style="border-top:none; padding-top:0;" class="text-right">${showShopPrice && shopPrice > 0 ? 'GS ' + U.formatNum(shopPrice) : ''}</td>
              <td style="border-top:none; padding-top:0;" class="text-right font-bold">${U.formatNum(it.lineTotal)}</td>
            </tr>
          `;
        }

        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td class="nowrap font-mono" style="font-weight:700;">${U.escapeHtml(it.productCode)}</td>
            <td><div style="font-weight:600;">${U.escapeHtml(it.productName)}</div></td>
            <td class="text-center num font-bold">${U.formatQty(ri)}</td>
            <td class="text-center num">${ppr}</td>
            <td class="text-right num font-bold">${U.formatNum(it.finalUnitPrice)}</td>
            ${showShopPrice ? `<td class="text-right num">${shopPrice > 0 ? U.formatNum(shopPrice) : '—'}</td>` : ''}
            <td class="text-right num font-bold">${U.formatNum(it.lineTotal)}</td>
            <td style="font-size:10.5px;">${U.escapeHtml(it.variantNote || '')}</td>
          </tr>
        `;
      })
      .join('');

    const totalRi = Number(invoice.totalRi) || Math.round(calcTotalRi * 100) / 100;
    const totalPieces = Number(invoice.totalPieces) || Math.round(calcTotalPieces * 100) / 100;

    const statusStamp =
      invoice.status === 'cancelled'
        ? '<div style="text-align:center;color:#b91c1c;font-weight:800;border:2px solid #b91c1c;padding:4px;margin-bottom:8px;">HÓA ĐƠN ĐÃ HỦY</div>'
        : invoice.status === 'draft'
        ? '<div style="text-align:center;color:#92400e;font-weight:700;border:1px dashed #92400e;padding:4px;margin-bottom:8px;">BẢN NHÁP (CHƯA CHỐT CÔNG NỢ)</div>'
        : '';

    const debtBlock = showDebt
      ? `
        <div class="print-totals-row"><span>Nợ cũ:</span><span class="num">${U.formatVND(invoice.previousDebt)}</span></div>
        <div class="print-totals-row"><span>Thanh toán (${paymentMethodLabel(invoice.paymentMethod)}):</span><span class="num">${invoice.paidAmount > 0 ? '-' : ''}${U.formatVND(invoice.paidAmount)}</span></div>
        <div class="print-totals-row grand"><span>NỢ CÒN:</span><span class="num">${U.formatVND(invoice.newTotalDebt)}</span></div>
      `
      : `
        <div class="print-totals-row"><span>Thanh toán (${paymentMethodLabel(invoice.paymentMethod)}):</span><span class="num">${U.formatVND(invoice.paidAmount)}</span></div>
        <div class="print-totals-row"><span>Còn lại của hóa đơn:</span><span class="num font-bold">${U.formatVND(invoice.remainingInvoiceAmount)}</span></div>
      `;

    const wordsTarget = showDebt ? Number(invoice.newTotalDebt) || 0 : Number(invoice.grandTotal) || 0;
    const qrAmount = showDebt
      ? Math.max(0, Number(invoice.newTotalDebt) || 0)
      : Math.max(0, Number(invoice.remainingInvoiceAmount) || Number(invoice.grandTotal) || 0);
    const qrBlock =
      showQr && invoice.status !== 'cancelled' && qrAmount > 0
        ? buildQrBoxHtml(settings, qrAmount, `TT ${invoice.code}`, isK80)
        : '';

    const delivererName = (settings && settings.delivererName) || '';

    return `
      <div class="print-sheet format-${U.escapeHtml(format)}">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'WINBOKIDS - SUMIKIDS')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
            ${settings.shopPhone ? `<div>ĐT: ${U.escapeHtml(settings.shopPhone)}</div>` : ''}
          </div>
          ${
            !isK80
              ? `<div class="text-right">
                  <div><strong>Mã phiếu:</strong> ${U.escapeHtml(invoice.code)}</div>
                  <div><strong>Ngày:</strong> ${U.formatDateTime(invoice.date)}</div>
                  ${invoice.printCount > 0 ? `<div style="font-size:10.5px;color:#555;">Lần in: #${invoice.printCount + 1}</div>` : ''}
                </div>`
              : ''
          }
        </div>

        ${statusStamp}

        <div class="print-doc-title">HÓA ĐƠN BÁN HÀNG</div>
        ${isK80 ? `<div class="print-doc-meta">Phiếu: <strong>${U.escapeHtml(invoice.code)}</strong> • ${U.formatDateTime(invoice.date)}</div>` : ''}

        <div class="print-info-grid">
          <div><strong>Khách hàng:</strong> ${U.escapeHtml(invoice.customerName)}${invoice.customerCode ? ' (' + U.escapeHtml(invoice.customerCode) + ')' : ''}</div>
          <div><strong>Liên hệ:</strong> ${U.escapeHtml(invoice.customerPhone || '—')}</div>
          ${invoice.customerAddress ? `<div><strong>Địa chỉ:</strong> ${U.escapeHtml(invoice.customerAddress)}</div>` : ''}
          ${invoice.note ? `<div><strong>Ghi chú:</strong> ${U.escapeHtml(invoice.note)}</div>` : ''}
        </div>

        <table class="print-table">
          <thead>
            ${
              isK80
                ? `<tr><th class="text-left">Mã / Ri × Cái × ĐG</th><th class="text-right">Giá shop</th><th class="text-right">T.Tiền</th></tr>`
                : `<tr>
                    <th style="width:28px;">STT</th>
                    <th style="width:76px;">Mã hàng</th>
                    <th>Tên quần áo</th>
                    <th style="width:44px;">Số ri</th>
                    <th style="width:46px;">Cái/ri</th>
                    <th style="width:78px;">Đơn giá</th>
                    ${showShopPrice ? '<th style="width:76px;">Giá Shop</th>' : ''}
                    <th style="width:94px;">Thành tiền</th>
                    <th style="width:76px;">Ghi chú</th>
                  </tr>`
            }
          </thead>
          <tbody>${itemsRows}</tbody>
          ${
            !isK80
              ? `<tfoot>
                  <tr style="font-weight:700; background:#f8fafc;">
                    <td colspan="3" class="text-right">Tổng ri / Tổng cái:</td>
                    <td class="text-center num">${U.formatQty(totalRi)}</td>
                    <td class="text-center num">${U.formatQty(totalPieces)}</td>
                    <td colspan="${showShopPrice ? 2 : 1}" class="text-right">Tổng tiền hàng:</td>
                    <td class="text-right num">${U.formatNum(invoice.grandTotal)}</td>
                    <td></td>
                  </tr>
                </tfoot>`
              : ''
          }
        </table>

        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:14px; flex-wrap:wrap;">
          <div style="flex:1; min-width:210px;">
            ${isK80 ? `<div style="font-weight:700; margin-bottom:4px;">Tổng: ${U.formatQty(totalRi)} ri (${U.formatQty(totalPieces)} cái)</div>` : ''}
            <div class="print-words" style="margin-top:2px;">
              <strong>Bằng chữ${showDebt ? ' (Nợ còn)' : ''}:</strong> ${U.escapeHtml(U.docSoTienViet(wordsTarget))}
            </div>
            ${qrBlock || (settings.shopBank ? `<div style="font-size:11px; margin-bottom:4px;"><strong>CK:</strong> ${U.escapeHtml(settings.shopBank)}</div>` : '')}
            ${settings.invoiceNote ? `<div style="font-size:10.5px; color:#333;">${U.escapeHtml(settings.invoiceNote)}</div>` : ''}
          </div>
          <div class="print-totals" style="margin-left:0;">
            ${invoice.extraDiscountPerPiece > 0 ? `<div class="print-totals-row"><span>CK thêm (${U.formatNum(invoice.extraDiscountPerPiece)}đ × ${U.formatQty(totalPieces)} cái):</span><span class="num">-${U.formatVND(Math.round(invoice.extraDiscountPerPiece * totalPieces))}</span></div>` : ''}
            ${invoice.extraDiscountAmount > 0 && !(invoice.extraDiscountPerPiece > 0 && invoice.extraDiscountAmount === Math.round(invoice.extraDiscountPerPiece * totalPieces)) ? `<div class="print-totals-row"><span>Chiết khấu thêm:</span><span class="num">-${U.formatVND(invoice.extraDiscountAmount)}</span></div>` : ''}
            ${invoice.shippingFee > 0 ? `<div class="print-totals-row"><span>Phí vận chuyển:</span><span class="num">+${U.formatVND(invoice.shippingFee)}</span></div>` : ''}
            <div class="print-totals-row grand"><span>TỔNG TIỀN:</span><span class="num">${U.formatVND(invoice.grandTotal)}</span></div>
            ${debtBlock}
          </div>
        </div>

        <div class="print-signs">
          <div>
            <strong>Bên nhận hàng</strong>
            <div style="font-size:10.5px;">(Ký, ghi rõ họ tên)</div>
            <div class="print-sign-space"></div>
          </div>
          <div>
            <strong>Bên giao hàng</strong>
            <div style="font-size:10.5px;">(Ký, ghi rõ họ tên)</div>
            <div class="print-sign-space"></div>
            ${delivererName ? `<div style="font-weight:800; font-size:13px;">${U.escapeHtml(delivererName)}</div>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function buildPaymentReceiptHtml(tx, customer, balanceBefore, balanceAfter, settings, format = 'a5') {
    const U = SiPro.Utils;
    const paidAbs = Math.abs(Number(tx.amount) || 0);
    return `
      <div class="print-sheet format-${U.escapeHtml(format)}">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'CỬA HÀNG BÁN SỈ')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
            ${settings.shopPhone ? `<div>ĐT: ${U.escapeHtml(settings.shopPhone)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Số phiếu:</strong> ${U.escapeHtml(tx.code || '')}</div>
            <div><strong>Ngày:</strong> ${U.formatDateTime(tx.date)}</div>
          </div>
        </div>

        <div class="print-doc-title">PHIẾU THU TIỀN CÔNG NỢ</div>
        <div class="print-doc-meta">Ngày ${U.formatDate(tx.date)}</div>

        <div class="print-info-grid" style="grid-template-columns:1fr; gap:6px; margin:12px 0;">
          <div><strong>Khách hàng nộp tiền:</strong> ${U.escapeHtml(customer ? customer.name : '')} (${U.escapeHtml(customer ? customer.code : '')})</div>
          ${customer && customer.phone ? `<div><strong>Điện thoại:</strong> ${U.escapeHtml(customer.phone)}</div>` : ''}
          ${customer && customer.address ? `<div><strong>Địa chỉ:</strong> ${U.escapeHtml(customer.address)}</div>` : ''}
          <div><strong>Hình thức thanh toán:</strong> ${paymentMethodLabel(tx.paymentMethod)}</div>
          <div><strong>Nội dung / Lý do thu:</strong> ${U.escapeHtml(tx.note || 'Khách hàng thanh toán công nợ')}</div>
        </div>

        <table class="print-table">
          <tbody>
            <tr>
              <td>Công nợ trước khi thanh toán</td>
              <td class="text-right num">${U.formatVND(balanceBefore)}</td>
            </tr>
            <tr>
              <td><strong>Số tiền khách thanh toán lần này</strong></td>
              <td class="text-right num font-bold" style="font-size:15px;">${U.formatVND(paidAbs)}</td>
            </tr>
            <tr>
              <td><strong>Công nợ còn lại sau thanh toán</strong></td>
              <td class="text-right num font-bold">${U.formatVND(balanceAfter)}</td>
            </tr>
          </tbody>
        </table>

        <div class="print-words"><strong>Số tiền viết bằng chữ:</strong> ${U.escapeHtml(U.docSoTienViet(paidAbs))}</div>

        <div class="print-signs">
          <div><strong>Người nộp tiền</strong><div style="font-size:11px;">(Ký, ghi rõ họ tên)</div><div class="print-sign-space"></div></div>
          <div><strong>Người thu tiền</strong><div style="font-size:11px;">(Ký, ghi rõ họ tên)</div><div class="print-sign-space"></div></div>
        </div>
      </div>
    `;
  }

  function buildDebtStatementHtml(customer, rows, openingBalance, closingBalance, dateFrom, dateTo, settings) {
    const U = SiPro.Utils;
    const typeLabel = {
      opening: 'Nợ đầu kỳ',
      invoice: 'Hóa đơn bán sỉ',
      debt_add: 'Cộng nợ thêm',
      payment: 'Khách thanh toán',
      invoice_cancel: 'Hủy hóa đơn',
      payment_refund: 'Hoàn tiền hủy HĐ',
      sales_return: 'Trả hàng trừ công nợ',
      return_refund: 'Hoàn tiền trả hàng',
    };

    const trHtml = rows
      .map((r, idx) => {
        const inc = r.amount > 0 ? U.formatNum(r.amount) : '';
        const dec = r.amount < 0 ? U.formatNum(Math.abs(r.amount)) : '';
        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td class="nowrap">${U.formatDateTime(r.date)}</td>
            <td class="nowrap">${U.escapeHtml(r.code || r.refCode || '')}</td>
            <td>${U.escapeHtml(typeLabel[r.type] || r.type)}<div style="font-size:11px;color:#444;">${U.escapeHtml(r.note || '')}</div></td>
            <td class="text-right num">${inc}</td>
            <td class="text-right num">${dec}</td>
            <td class="text-right num font-bold">${U.formatNum(r.balanceAfter)}</td>
          </tr>
        `;
      })
      .join('');

    const periodText =
      dateFrom || dateTo
        ? `Kỳ đối chiếu: ${dateFrom ? U.formatDate(dateFrom) : 'Từ đầu'} đến ${dateTo ? U.formatDate(dateTo) : 'Hiện tại'}`
        : `Tính đến ngày ${U.formatDate(new Date().toISOString())}`;

    const qrBlock =
      settings.showQrOnInvoice !== false && closingBalance > 0
        ? buildQrBoxHtml(settings, closingBalance, `TT CONG NO ${customer.code}`, false)
        : '';

    return `
      <div class="print-sheet format-a4">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'CỬA HÀNG BÁN SỈ')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
            ${settings.shopPhone ? `<div>ĐT: ${U.escapeHtml(settings.shopPhone)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Ngày in:</strong> ${U.formatDateTime(new Date().toISOString())}</div>
          </div>
        </div>

        <div class="print-doc-title">BẢNG ĐỐI CHIẾU CÔNG NỢ KHÁCH HÀNG</div>
        <div class="print-doc-meta">${U.escapeHtml(periodText)}</div>

        <div class="print-info-grid">
          <div><strong>Khách hàng:</strong> ${U.escapeHtml(customer.name)} (${U.escapeHtml(customer.code)})</div>
          <div><strong>Điện thoại:</strong> ${U.escapeHtml(customer.phone || '—')}</div>
          <div style="grid-column:1/-1;"><strong>Địa chỉ:</strong> ${U.escapeHtml(customer.address || '—')}</div>
        </div>

        <table class="print-table">
          <thead>
            <tr>
              <th style="width:34px;">STT</th>
              <th style="width:110px;">Ngày giờ</th>
              <th style="width:76px;">Chứng từ</th>
              <th>Diễn giải</th>
              <th style="width:92px;">Phát sinh (+)</th>
              <th style="width:92px;">Thanh toán (-)</th>
              <th style="width:100px;">Dư nợ cuối</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="6" class="text-right"><strong>Số dư công nợ đầu kỳ:</strong></td>
              <td class="text-right num font-bold">${U.formatNum(openingBalance)}</td>
            </tr>
            ${trHtml || '<tr><td colspan="7" class="text-center">Không có phát sinh trong kỳ</td></tr>'}
          </tbody>
        </table>

        <div class="print-totals">
          <div class="print-totals-row grand"><span>CÔNG NỢ CÒN LẠI PHẢI THU:</span><span class="num">${U.formatVND(closingBalance)}</span></div>
        </div>
        <div class="print-words"><strong>Bằng chữ:</strong> ${U.escapeHtml(U.docSoTienViet(closingBalance))}</div>
        ${qrBlock || (settings.shopBank ? `<div style="font-size:11.5px; margin-bottom:6px;"><strong>Tài khoản nhận thanh toán:</strong> ${U.escapeHtml(settings.shopBank)}</div>` : '')}

        <div class="print-signs">
          <div><strong>Xác nhận của khách hàng</strong><div style="font-size:11px;">(Ký, ghi rõ họ tên)</div><div class="print-sign-space"></div></div>
          <div><strong>Đại diện bên bán</strong><div style="font-size:11px;">(Ký, ghi rõ họ tên)</div><div class="print-sign-space"></div></div>
        </div>
      </div>
    `;
  }

  function buildCustomerPriceListHtml(customer, products, db, options) {
    const U = SiPro.Utils;
    const D = SiPro.Discounts;
    const settings = db.settings || {};
    const showImages = !options || options.showImages !== false;

    const pricingModeDesc =
      customer.pricingBase === 'standard'
        ? 'Theo Giá Chuẩn & Quy tắc Hãng'
        : Number(customer.defaultDiscount) > 0
        ? customer.defaultDiscountType === 'percent'
          ? `CK mặc định ${customer.defaultDiscount}%`
          : `Trừ -${U.formatNum(customer.defaultDiscount)}đ/cái từ Giá Shop`
        : 'Giá Shop niêm yết';

    const rowsHtml = products
      .map((p, idx) => {
        const tiers = D.getRulesForCustomerProduct(db, customer.id, p.id);
        const ppr = Number(p.piecesPerRi) > 0 ? Math.round(Number(p.piecesPerRi)) : U.inferPiecesPerRi(p.code, settings, false);
        const brand = String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').toUpperCase();
        const baseInfo = D.getEffectiveBasePrice(customer, p);

        let tierCell = '';
        let finalCell = '';
        if (tiers.length === 0) {
          const resolved = D.resolveProductDiscount(db, customer.id, p, 1);
          tierCell = U.escapeHtml(resolved.label);
          finalCell = `<strong>${U.formatNum(resolved.finalUnitPrice)}đ</strong>`;
        } else {
          tierCell = tiers
            .map((r) => {
              const eff = D.getEffectiveRuleValues(db, r);
              const qtyTxt = Number(r.minQty) > 1 ? `≥ ${U.formatQty(r.minQty)} ri: ` : '';
              const prefix = eff.levelName ? U.escapeHtml(eff.levelName) + ' — ' : '';
              const dTxt =
                eff.discountType === 'percent'
                  ? `CK ${eff.value}%`
                  : eff.discountType === 'amount'
                  ? `-${U.formatNum(eff.value)}đ/cái`
                  : eff.discountType === 'markup'
                  ? `${eff.value >= 0 ? '+' : '-'}${U.formatNum(Math.abs(eff.value))}đ/cái`
                  : `Giá riêng`;
              return `<div>${qtyTxt}${prefix}<strong>${dTxt}</strong></div>`;
            })
            .join('');
          finalCell = tiers
            .map((r) => {
              const eff = D.getEffectiveRuleValues(db, r);
              const pr = D.computeUnitPricing(baseInfo.price, eff.discountType, eff.value);
              return `<div><strong>${U.formatNum(pr.finalUnitPrice)}đ</strong></div>`;
            })
            .join('');
        }

        const fashionMeta = [p.sizes, p.colors, p.material].filter(Boolean).join(' • ');

        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            ${
              showImages
                ? `<td class="text-center" style="width:48px;">${
                    p.image
                      ? `<img src="${U.escapeHtml(p.image)}" alt="" style="width:40px;height:48px;object-fit:cover;border-radius:4px;border:1px solid #e2e8f0;" />`
                      : '—'
                  }</td>`
                : ''
            }
            <td class="nowrap font-mono font-bold">${U.escapeHtml(p.code)}</td>
            <td>
              <strong>${U.escapeHtml(p.name)}</strong>
              <div style="font-size:10px;color:#444;">Hãng: ${U.escapeHtml(brand)}${fashionMeta ? ' • ' + U.escapeHtml(fashionMeta) : ''}</div>
            </td>
            <td class="text-center num">${ppr}</td>
            <td class="text-right num">${U.formatNum(p.wholesalePrice)}đ</td>
            <td>${tierCell}</td>
            <td class="text-right num">${finalCell}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="print-sheet format-a4">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'KHO SỈ THỜI TRANG')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
            ${settings.shopPhone ? `<div>ĐT: ${U.escapeHtml(settings.shopPhone)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Ngày báo giá:</strong> ${U.formatDate(new Date().toISOString())}</div>
            <div><strong>Số mẫu quần áo:</strong> ${products.length} mẫu</div>
          </div>
        </div>

        <div class="print-doc-title">BẢNG BÁO GIÁ SỈ QUẦN ÁO &amp; CHIẾT KHẤU RIÊNG</div>
        <div class="print-doc-meta">Áp dụng riêng cho Quý khách: <strong>${U.escapeHtml(customer.name)}</strong> (${U.escapeHtml(customer.code)})</div>

        <div class="print-info-grid">
          <div><strong>Kính gửi:</strong> ${U.escapeHtml(customer.name)}</div>
          <div><strong>Điện thoại:</strong> ${U.escapeHtml(customer.phone || '—')}</div>
          <div><strong>Địa chỉ:</strong> ${U.escapeHtml(customer.address || '—')}</div>
          <div><strong>Chính sách giá:</strong> ${U.escapeHtml(pricingModeDesc)}</div>
        </div>

        <table class="print-table">
          <thead>
            <tr>
              <th style="width:32px;">STT</th>
              ${showImages ? '<th style="width:48px;">Ảnh</th>' : ''}
              <th style="width:76px;">Mã hàng</th>
              <th>Tên quần áo • Hãng</th>
              <th style="width:46px;">Cái/ri</th>
              <th style="width:82px;">Giá Shop</th>
              <th style="width:155px;">Quy tắc áp dụng</th>
              <th style="width:88px;">Đơn giá KH</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="${showImages ? 8 : 7}" class="text-center">Chưa có mẫu quần áo nào</td></tr>`}
          </tbody>
        </table>

        ${settings.shopBank ? `<div style="font-size:11.5px; margin-top:8px;"><strong>Tài khoản thanh toán:</strong> ${U.escapeHtml(settings.shopBank)}</div>` : ''}
        <div style="font-size:11px; color:#444; margin-top:4px;">Báo giá áp dụng từ ngày ${U.formatDate(new Date().toISOString())}. Rất hân hạnh được đồng hành cùng Quý khách!</div>
      </div>
    `;
  }

  function buildSalesReturnHtml(ret, settings) {
    const U = SiPro.Utils;
    const rows = (ret.items || [])
      .map((it, idx) => {
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
        const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
        return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td class="nowrap font-mono">${U.escapeHtml(it.productCode)}</td>
          <td>
            <strong>${U.escapeHtml(it.productName)}</strong>
            ${it.variantNote ? `<div style="font-size:10.5px;color:#444;font-style:italic;">Ghi chú: ${U.escapeHtml(it.variantNote)}</div>` : ''}
          </td>
          <td class="text-center num">${U.formatQty(ri)}</td>
          <td class="text-center num">${ppr}</td>
          <td class="text-right num">${U.formatNum(it.finalUnitPrice)}</td>
          <td class="text-right num font-bold">${U.formatNum(it.lineTotal)}</td>
        </tr>
      `;
      })
      .join('');

    const refundText =
      ret.refundMode === 'cash'
        ? `Hoàn tiền trực tiếp cho khách (${paymentMethodLabel(ret.refundMethod)})`
        : 'Trừ trực tiếp vào công nợ khách hàng';

    return `
      <div class="print-sheet format-a4">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'CỬA HÀNG BÁN SỈ')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
            ${settings.shopPhone ? `<div>ĐT: ${U.escapeHtml(settings.shopPhone)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Số phiếu trả:</strong> ${U.escapeHtml(ret.code)}</div>
            <div><strong>Hóa đơn gốc:</strong> ${U.escapeHtml(ret.invoiceCode || '—')}</div>
            <div><strong>Ngày:</strong> ${U.formatDateTime(ret.date)}</div>
          </div>
        </div>

        <div class="print-doc-title">PHIẾU NHẬN TRẢ HÀNG KHÁCH SỈ</div>
        <div class="print-info-grid">
          <div><strong>Khách hàng:</strong> ${U.escapeHtml(ret.customerName)}</div>
          <div><strong>Xử lý tiền trả:</strong> ${refundText}</div>
          ${ret.note ? `<div style="grid-column:1/-1;"><strong>Lý do trả hàng:</strong> ${U.escapeHtml(ret.note)}</div>` : ''}
        </div>

        <table class="print-table">
          <thead>
            <tr>
              <th style="width:34px;">STT</th>
              <th style="width:82px;">Mã hàng</th>
              <th>Tên quần áo trả lại</th>
              <th style="width:52px;">Số ri</th>
              <th style="width:52px;">Cái/ri</th>
              <th style="width:86px;">Đơn giá mua</th>
              <th style="width:105px;">Thành tiền trả</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <div class="print-totals">
          <div class="print-totals-row grand"><span>TỔNG GIÁ TRỊ HÀNG TRẢ:</span><span class="num">${U.formatVND(ret.totalAmount)}</span></div>
        </div>
        <div class="print-words"><strong>Bằng chữ:</strong> ${U.escapeHtml(U.docSoTienViet(ret.totalAmount))}</div>

        <div class="print-signs">
          <div><strong>Khách sỉ trả hàng</strong><div style="font-size:11px;">(Ký, ghi rõ họ tên)</div><div class="print-sign-space"></div></div>
          <div><strong>Người nhận hàng</strong><div style="font-size:11px;">(Ký, ghi rõ họ tên)</div><div class="print-sign-space"></div></div>
        </div>
      </div>
    `;
  }

  function buildStockReceiptHtml(receipt, settings) {
    const U = SiPro.Utils;
    const rows = (receipt.items || [])
      .map(
        (it, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td>${U.escapeHtml(it.productCode)}</td>
        <td>${U.escapeHtml(it.productName)}</td>
        <td class="text-center">${U.escapeHtml(it.unit || '')}</td>
        <td class="text-right num">${U.formatQty(it.qty)}</td>
        <td class="text-right num">${U.formatNum(it.importPrice)}</td>
        <td class="text-right num font-bold">${U.formatNum(it.total)}</td>
      </tr>
    `
      )
      .join('');

    return `
      <div class="print-sheet format-a4">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'CỬA HÀNG BÁN SỈ')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Số phiếu nhập:</strong> ${U.escapeHtml(receipt.code)}</div>
            <div><strong>Ngày nhập:</strong> ${U.formatDateTime(receipt.date)}</div>
          </div>
        </div>
        <div class="print-doc-title">PHIẾU NHẬP KHO HÀNG HÓA</div>
        <div class="print-info-grid">
          <div><strong>Nhà cung cấp:</strong> ${U.escapeHtml(receipt.supplier || '—')}</div>
          <div><strong>Ghi chú:</strong> ${U.escapeHtml(receipt.note || '—')}</div>
        </div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:34px;">STT</th>
              <th style="width:80px;">Mã SP</th>
              <th>Tên sản phẩm</th>
              <th style="width:60px;">ĐVT</th>
              <th style="width:60px;">SL nhập</th>
              <th style="width:95px;">Giá nhập</th>
              <th style="width:105px;">Thành tiền</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="print-totals">
          <div class="print-totals-row grand"><span>TỔNG GIÁ TRỊ NHẬP:</span><span class="num">${U.formatVND(receipt.totalAmount)}</span></div>
        </div>
        <div class="print-words"><strong>Bằng chữ:</strong> ${U.escapeHtml(U.docSoTienViet(receipt.totalAmount))}</div>
        <div class="print-signs">
          <div><strong>Người giao hàng</strong><div class="print-sign-space"></div></div>
          <div><strong>Người lập phiếu / Thủ kho</strong><div class="print-sign-space"></div></div>
        </div>
      </div>
    `;
  }

  function buildProfitReportHtml(report, settings) {
    const U = SiPro.Utils;
    const prodRows = (report.byProduct || [])
      .map(
        (p, idx) => `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td class="nowrap">${U.escapeHtml(p.code)}</td>
          <td>${U.escapeHtml(p.name)}</td>
          <td class="text-right num">${U.formatQty(p.netQty)}</td>
          <td class="text-right num">${U.formatNum(p.revenue)}</td>
          <td class="text-right num">${U.formatNum(p.cogs)}</td>
          <td class="text-right num font-bold">${U.formatNum(p.profit)}</td>
          <td class="text-right num">${p.margin.toFixed(1)}%</td>
        </tr>
      `
      )
      .join('');

    return `
      <div class="print-sheet format-a4">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'CỬA HÀNG BÁN SỈ')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Ngày xuất:</strong> ${U.formatDateTime(new Date().toISOString())}</div>
          </div>
        </div>
        <div class="print-doc-title">BÁO CÁO DOANH THU &amp; LỢI NHUẬN BÁN SỈ</div>
        <div class="print-doc-meta">${U.escapeHtml(report.periodLabel)}</div>

        <table class="print-table" style="margin-bottom:14px;">
          <tbody>
            <tr>
              <td><strong>Doanh thu thuần (sau CK &amp; trả hàng)</strong></td>
              <td class="text-right num font-bold">${U.formatVND(report.netRevenue)}</td>
              <td><strong>Tổng chiết khấu đã giảm</strong></td>
              <td class="text-right num">${U.formatVND(report.totalDiscount)}</td>
            </tr>
            <tr>
              <td><strong>Tổng giá vốn hàng bán (COGS)</strong></td>
              <td class="text-right num">${U.formatVND(report.totalCogs)}</td>
              <td><strong>Số hóa đơn / Phiếu trả</strong></td>
              <td class="text-right num">${report.invoiceCount} HĐ / ${report.returnCount} trả</td>
            </tr>
            <tr>
              <td><strong>LỢI NHUẬN GỘP</strong></td>
              <td class="text-right num font-bold" style="font-size:14px;">${U.formatVND(report.grossProfit)}</td>
              <td><strong>Tỷ suất lợi nhuận gộp</strong></td>
              <td class="text-right num font-bold">${report.grossMargin.toFixed(1)}%</td>
            </tr>
          </tbody>
        </table>

        <div style="font-weight:700; margin-bottom:6px;">CHI TIẾT LÃI / LỖ THEO TỪNG SẢN PHẨM</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:32px;">STT</th>
              <th style="width:74px;">Mã SP</th>
              <th>Tên sản phẩm</th>
              <th style="width:52px;">SL bán</th>
              <th style="width:94px;">Doanh thu</th>
              <th style="width:94px;">Giá vốn</th>
              <th style="width:94px;">Lãi gộp</th>
              <th style="width:54px;">Tỷ suất</th>
            </tr>
          </thead>
          <tbody>${prodRows || '<tr><td colspan="8" class="text-center">Không có dữ liệu trong kỳ</td></tr>'}</tbody>
        </table>
      </div>
    `;
  }

  function buildComprehensiveAnalysisHtml(rep, settings) {
    const U = SiPro.Utils;
    const brandRows = (rep.byBrand || [])
      .map(
        (b, i) => `
        <tr>
          <td class="text-center">${i + 1}</td>
          <td><strong>${U.escapeHtml(b.brand)}</strong></td>
          <td class="text-right num">${b.skuCount}</td>
          <td class="text-right num font-bold">${U.formatQty(b.totalRi)}</td>
          <td class="text-right num">${U.formatQty(b.totalPieces)}</td>
          <td class="text-right num font-bold">${U.formatNum(b.revenue)}</td>
          <td class="text-right num">${b.sharePct.toFixed(1)}%</td>
          <td class="text-right num">${U.formatNum(b.profit)} (${b.margin.toFixed(1)}%)</td>
        </tr>
      `
      )
      .join('');

    const riRows = (rep.byRiGroup || [])
      .map(
        (g) => `
        <tr>
          <td>${U.escapeHtml(g.label)}</td>
          <td class="text-right num">${g.skuCount}</td>
          <td class="text-right num font-bold">${U.formatQty(g.totalRi)}</td>
          <td class="text-right num">${U.formatQty(g.totalPieces)}</td>
          <td class="text-right num font-bold">${U.formatNum(g.revenue)}</td>
          <td class="text-right num">${g.sharePct.toFixed(1)}%</td>
          <td class="text-right num">${U.formatNum(g.avgUnitPrice)}đ</td>
        </tr>
      `
      )
      .join('');

    const cusRows = (rep.byCustomer || [])
      .slice(0, 20)
      .map(
        (c, i) => `
        <tr>
          <td class="text-center">${i + 1}</td>
          <td class="text-center"><strong>${c.abcTier === 'A' ? 'VIP A' : c.abcTier}</strong></td>
          <td><strong>${U.escapeHtml(c.name)}</strong>${c.code ? ' (' + U.escapeHtml(c.code) + ')' : ''}</td>
          <td class="text-right num">${c.invoiceCount}</td>
          <td class="text-right num font-bold">${U.formatQty(c.totalRi)}</td>
          <td class="text-right num font-bold">${U.formatNum(c.revenue)}</td>
          <td class="text-right num">${c.sharePct.toFixed(1)}%</td>
          <td class="text-right num">${U.formatNum(c.debt)}</td>
        </tr>
      `
      )
      .join('');

    return `
      <div class="print-sheet format-a4">
        <div class="print-header">
          <div>
            <div class="print-shop-name">${U.escapeHtml(settings.shopName || 'KHO SỈ THỜI TRANG')}</div>
            ${settings.shopAddress ? `<div>Đ/C: ${U.escapeHtml(settings.shopAddress)}</div>` : ''}
          </div>
          <div class="text-right">
            <div><strong>Ngày xuất:</strong> ${U.formatDateTime(new Date().toISOString())}</div>
          </div>
        </div>

        <div class="print-doc-title">BẢNG PHÂN TÍCH TỔNG HỢP KINH DOANH SỈ</div>
        <div class="print-doc-meta">${U.escapeHtml(rep.periodLabel)}</div>

        <table class="print-table" style="margin-bottom:12px;">
          <tbody>
            <tr>
              <td><strong>Doanh thu thuần</strong></td>
              <td class="text-right num font-bold">${U.formatVND(rep.netRevenue)}</td>
              <td><strong>Tổng sản lượng bán</strong></td>
              <td class="text-right num font-bold">${U.formatQty(rep.totalRiSold)} ri (${U.formatQty(rep.totalPiecesSold)} cái)</td>
            </tr>
            <tr>
              <td><strong>Số hóa đơn / TB mỗi đơn</strong></td>
              <td class="text-right num">${rep.invoiceCount} HĐ • ${U.formatVND(rep.avgOrderValue)}</td>
              <td><strong>Lợi nhuận gộp / Tỷ suất</strong></td>
              <td class="text-right num font-bold">${U.formatVND(rep.grossProfit)} (${rep.grossMargin.toFixed(1)}%)</td>
            </tr>
            <tr>
              <td><strong>Công nợ phải thu hiện tại</strong></td>
              <td class="text-right num font-bold">${U.formatVND(rep.receivable.totalDebt)} (${rep.receivable.debtorCount} khách)</td>
              <td><strong>Khách hoạt động / Mã đã bán</strong></td>
              <td class="text-right num">${rep.activeCustomerCount} khách • ${rep.uniqueProductCount} mã</td>
            </tr>
          </tbody>
        </table>

        <div style="font-weight:700; margin:10px 0 4px;">1. PHÂN TÍCH TỔNG HỢP THEO HÃNG</div>
        <table class="print-table" style="margin-bottom:12px;">
          <thead>
            <tr>
              <th style="width:28px;">#</th>
              <th>Hãng</th>
              <th style="width:52px;">Mã bán</th>
              <th style="width:56px;">Tổng ri</th>
              <th style="width:66px;">Tổng cái</th>
              <th style="width:94px;">Doanh thu</th>
              <th style="width:48px;">Tỷ trọng</th>
              <th style="width:108px;">Lãi gộp (%)</th>
            </tr>
          </thead>
          <tbody>${brandRows || '<tr><td colspan="8" class="text-center">Không có dữ liệu</td></tr>'}</tbody>
        </table>

        <div style="font-weight:700; margin:10px 0 4px;">2. CƠ CẤU THEO ĐẦU MÃ SIZE RI (1..7)</div>
        <table class="print-table" style="margin-bottom:12px;">
          <thead>
            <tr>
              <th>Nhóm Đầu mã Size Ri</th>
              <th style="width:52px;">Số mã</th>
              <th style="width:56px;">Tổng ri</th>
              <th style="width:66px;">Tổng cái</th>
              <th style="width:94px;">Doanh thu</th>
              <th style="width:48px;">Tỷ trọng</th>
              <th style="width:78px;">Giá TB/cái</th>
            </tr>
          </thead>
          <tbody>${riRows || '<tr><td colspan="7" class="text-center">Không có dữ liệu</td></tr>'}</tbody>
        </table>

        <div style="font-weight:700; margin:10px 0 4px;">3. TOP KHÁCH HÀNG &amp; PHÂN HẠNG VIP (ABC)</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:28px;">#</th>
              <th style="width:48px;">Hạng</th>
              <th>Khách hàng</th>
              <th style="width:44px;">HĐ</th>
              <th style="width:54px;">Tổng ri</th>
              <th style="width:94px;">Doanh thu</th>
              <th style="width:48px;">Tỷ trọng</th>
              <th style="width:92px;">Công nợ HT</th>
            </tr>
          </thead>
          <tbody>${cusRows || '<tr><td colspan="8" class="text-center">Không có dữ liệu</td></tr>'}</tbody>
        </table>
      </div>
    `;
  }

  function triggerBrowserPrint(html, format) {
    applyPageSizeStyle(format);
    const root = document.getElementById('print-root');
    root.innerHTML = html;
    setTimeout(() => {
      window.print();
    }, 80);
  }

  function openInvoicePrintModal(invoice, onPrinted) {
    const App = SiPro.App;
    const settings = App.db.settings;
    let currentFormat = settings.defaultPrintFormat || 'a5_landscape';
    let showDebt = settings.showDebtOnInvoice !== false;
    let showQr = settings.showQrOnInvoice !== false;
    let showShopPrice = settings.showShopPriceOnInvoice !== false;

    const renderPreview = () => {
      const stage = document.getElementById('invoice-print-stage');
      if (stage) {
        stage.innerHTML = buildInvoiceSheetHtml(invoice, settings, { format: currentFormat, showDebt, showQr, showShopPrice });
      }
    };

    const bodyHtml = `
      <div class="toolbar mb-3">
        <div class="toolbar-group">
          <label class="form-label" style="margin:0;">Khổ giấy:</label>
          <div class="tabs" id="print-format-tabs">
            <button type="button" class="tab-btn ${currentFormat === 'a5_landscape' ? 'active' : ''}" data-fmt="a5_landscape">A5 Ngang (Chuẩn kho)</button>
            <button type="button" class="tab-btn ${currentFormat === 'a4' ? 'active' : ''}" data-fmt="a4">Khổ A4</button>
            <button type="button" class="tab-btn ${currentFormat === 'a5' ? 'active' : ''}" data-fmt="a5">A5 Dọc</button>
            <button type="button" class="tab-btn ${currentFormat === 'k80' ? 'active' : ''}" data-fmt="k80">Bill nhiệt K80</button>
          </div>
        </div>
        <div class="toolbar-group">
          <label class="flex items-center gap-2" style="cursor:pointer; font-size:12.5px; font-weight:600;">
            <input type="checkbox" id="chk-print-show-shop" ${showShopPrice ? 'checked' : ''} />
            <span>Cột Giá Shop</span>
          </label>
          <label class="flex items-center gap-2" style="cursor:pointer; font-size:12.5px; font-weight:600;">
            <input type="checkbox" id="chk-print-show-debt" ${showDebt ? 'checked' : ''} />
            <span>Hiện công nợ</span>
          </label>
          <label class="flex items-center gap-2" style="cursor:pointer; font-size:12.5px; font-weight:600;">
            <input type="checkbox" id="chk-print-show-qr" ${showQr ? 'checked' : ''} />
            <span>Mã QR CK</span>
          </label>
        </div>
      </div>
      <div class="print-preview-stage" id="invoice-print-stage"></div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
      <button type="button" class="btn btn-primary" id="btn-do-print-invoice">
        <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
        <span>In hóa đơn / Xuất PDF</span>
      </button>
    `;

    App.openModal({
      title: `Xem trước & In hóa đơn ${invoice.code}`,
      size: 'xl',
      bodyHtml,
      footerHtml,
      onOpen: (modalEl) => {
        renderPreview();
        modalEl.querySelectorAll('#print-format-tabs .tab-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            currentFormat = btn.dataset.fmt;
            modalEl.querySelectorAll('#print-format-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderPreview();
          });
        });
        modalEl.querySelector('#chk-print-show-shop').addEventListener('change', (e) => {
          showShopPrice = e.target.checked;
          renderPreview();
        });
        modalEl.querySelector('#chk-print-show-debt').addEventListener('change', (e) => {
          showDebt = e.target.checked;
          renderPreview();
        });
        modalEl.querySelector('#chk-print-show-qr').addEventListener('change', (e) => {
          showQr = e.target.checked;
          renderPreview();
        });
        modalEl.querySelector('#btn-do-print-invoice').addEventListener('click', () => {
          const html = buildInvoiceSheetHtml(invoice, settings, { format: currentFormat, showDebt, showQr, showShopPrice });
          if (typeof onPrinted === 'function') {
            onPrinted();
          }
          triggerBrowserPrint(html, currentFormat);
        });
      },
    });
  }

  function openSimplePrintModal(title, html, format = 'a4') {
    const App = SiPro.App;
    App.openModal({
      title,
      size: 'xl',
      bodyHtml: `<div class="print-preview-stage">${html}</div>`,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
        <button type="button" class="btn btn-primary" id="btn-do-simple-print">In ngay / Xuất PDF</button>
      `,
      onOpen: (modalEl) => {
        modalEl.querySelector('#btn-do-simple-print').addEventListener('click', () => {
          triggerBrowserPrint(html, format);
        });
      },
    });
  }

  SiPro.Print = {
    VIET_BANKS,
    getBankName,
    buildVietQrUrl,
    paymentMethodLabel,
    buildInvoiceSheetHtml,
    buildPaymentReceiptHtml,
    buildDebtStatementHtml,
    buildCustomerPriceListHtml,
    buildSalesReturnHtml,
    buildStockReceiptHtml,
    buildProfitReportHtml,
    buildComprehensiveAnalysisHtml,
    openInvoicePrintModal,
    openSimplePrintModal,
  };
})(window);
