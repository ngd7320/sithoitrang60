/**
 * Sỉ Thời Trang 6.0 - Trung tâm Xuất Dữ Liệu (Excel .XLSX nhiều sheet & Sao lưu .JSON) & Xóa Dữ Liệu An Toàn
 * Hoạt động 100% offline không cần thư viện ngoài (ZIP + OOXML .xlsx thuần JS).
 * File Excel xuất ra mở trực tiếp bằng Microsoft Excel / WPS / Google Sheets và tương thích nhập ngược lại phần mềm.
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  // ---------- Pure-JS CRC-32 & ZIP Builder (Stored method, UTF-8 filenames) ----------
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str || ''));
    }
    return new Uint8Array(Buffer.from(String(str || ''), 'utf8'));
  }

  function writeU16(buf, off, val) {
    buf[off] = val & 0xff;
    buf[off + 1] = (val >>> 8) & 0xff;
  }

  function writeU32(buf, off, val) {
    buf[off] = val & 0xff;
    buf[off + 1] = (val >>> 8) & 0xff;
    buf[off + 2] = (val >>> 16) & 0xff;
    buf[off + 3] = (val >>> 24) & 0xff;
  }

  function buildZipBytes(files) {
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >>> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = encodeUtf8(f.name);
      const dataBytes = f.data instanceof Uint8Array ? f.data : encodeUtf8(f.data);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + name)
      const lfh = new Uint8Array(30 + nameBytes.length);
      writeU32(lfh, 0, 0x04034b50);
      writeU16(lfh, 4, 20); // version needed 2.0
      writeU16(lfh, 6, 0x0800); // UTF-8 filename flag
      writeU16(lfh, 8, 0); // method: stored
      writeU16(lfh, 10, dosTime);
      writeU16(lfh, 12, dosDate);
      writeU32(lfh, 14, crc);
      writeU32(lfh, 18, size);
      writeU32(lfh, 22, size);
      writeU16(lfh, 26, nameBytes.length);
      writeU16(lfh, 28, 0);
      lfh.set(nameBytes, 30);

      localParts.push(lfh, dataBytes);

      // Central Directory Header (46 bytes + name)
      const cdh = new Uint8Array(46 + nameBytes.length);
      writeU32(cdh, 0, 0x02014b50);
      writeU16(cdh, 4, 20);
      writeU16(cdh, 6, 20);
      writeU16(cdh, 8, 0x0800);
      writeU16(cdh, 10, 0);
      writeU16(cdh, 12, dosTime);
      writeU16(cdh, 14, dosDate);
      writeU32(cdh, 16, crc);
      writeU32(cdh, 20, size);
      writeU32(cdh, 24, size);
      writeU16(cdh, 28, nameBytes.length);
      writeU16(cdh, 30, 0);
      writeU16(cdh, 32, 0);
      writeU16(cdh, 34, 0);
      writeU16(cdh, 36, 0);
      writeU32(cdh, 38, 0);
      writeU32(cdh, 42, offset);
      cdh.set(nameBytes, 46);

      centralParts.push(cdh);
      offset += lfh.length + dataBytes.length;
    }

    const cdStart = offset;
    let cdSize = 0;
    for (const p of centralParts) cdSize += p.length;

    const eocd = new Uint8Array(22);
    writeU32(eocd, 0, 0x06054b50);
    writeU16(eocd, 4, 0);
    writeU16(eocd, 6, 0);
    writeU16(eocd, 8, files.length);
    writeU16(eocd, 10, files.length);
    writeU32(eocd, 12, cdSize);
    writeU32(eocd, 16, cdStart);
    writeU16(eocd, 20, 0);

    const out = new Uint8Array(cdStart + cdSize + 22);
    let pos = 0;
    for (const p of localParts) {
      out.set(p, pos);
      pos += p.length;
    }
    for (const p of centralParts) {
      out.set(p, pos);
      pos += p.length;
    }
    out.set(eocd, pos);
    return out;
  }

  // ---------- OOXML .XLSX Generator ----------
  function xmlEsc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colIdxToLetter(idx) {
    let n = idx + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function sanitizeSheetName(name, fallbackIdx) {
    const cleaned = String(name || `Sheet${fallbackIdx}`)
      .replace(/[:\\/?*\[\]]/g, ' ')
      .trim()
      .slice(0, 31);
    return cleaned || `Sheet${fallbackIdx}`;
  }

  function buildWorksheetXml(sheet) {
    const colsXml =
      Array.isArray(sheet.colWidths) && sheet.colWidths.length
        ? `<cols>${sheet.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
        : '';

    const rowsXml = [];
    const allRows = [sheet.headers, ...(sheet.rows || [])];
    for (let r = 0; r < allRows.length; r++) {
      const row = allRows[r] || [];
      const rowNum = r + 1;
      const isHeader = r === 0;
      const cellsXml = [];

      for (let c = 0; c < row.length; c++) {
        const val = row[c];
        if (val === '' || val === null || val === undefined) continue;
        const ref = colIdxToLetter(c) + rowNum;
        if (!isHeader && typeof val === 'number' && Number.isFinite(val)) {
          const styleIdx = Number.isInteger(val) && Math.abs(val) >= 1000 ? 2 : 0;
          cellsXml.push(`<c r="${ref}"${styleIdx ? ` s="${styleIdx}"` : ''}><v>${val}</v></c>`);
        } else {
          const styleAttr = isHeader ? ' s="1"' : '';
          cellsXml.push(`<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`);
        }
      }
      rowsXml.push(`<row r="${rowNum}"${isHeader ? ' ht="22" customHeight="1"' : ''}>${cellsXml.join('')}</row>`);
    }

    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      colsXml +
      '<sheetData>' +
      rowsXml.join('') +
      '</sheetData>' +
      '</worksheet>'
    );
  }

  function buildXlsxBytes(sheets) {
    const safeSheets = sheets.map((s, idx) => Object.assign({}, s, { safeName: sanitizeSheetName(s.name, idx + 1) }));

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      safeSheets
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join('') +
      '</Types>';

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' +
      safeSheets
        .map((s, i) => `<sheet name="${xmlEsc(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('') +
      '</sheets>' +
      '</workbook>';

    const wbRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      safeSheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join('') +
      `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>';

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2">' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFCE7F3"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
      '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '</cellXfs>' +
      '</styleSheet>';

    const zipEntries = [
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRelsXml },
      { name: 'xl/styles.xml', data: stylesXml },
    ];
    safeSheets.forEach((s, i) => {
      zipEntries.push({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: buildWorksheetXml(s),
      });
    });

    return buildZipBytes(zipEntries);
  }

  function downloadBinaryFile(filename, uint8Array, mime) {
    const blob = new Blob([uint8Array], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 600);
  }

  // ---------- Dataset Sheet Builders ----------
  function buildProductsSheet(db) {
    const U = SiPro.Utils;
    const rows = (db.products || []).map((p) => {
      const stdPrice = Math.round(Number(p.importPrice) || 0);
      const shopPrice = Math.round(Number(p.wholesalePrice) || 0);
      const ppr = Number(p.piecesPerRi) > 0 ? Math.round(Number(p.piecesPerRi)) : U.inferPiecesPerRi(p.code, db.settings, false);
      const brand = String(p.brand || p.category || U.detectBrand(p.name, p.code) || 'KHÁC').toUpperCase();
      return [
        p.code || '',
        p.name || '',
        brand,
        ppr,
        stdPrice,
        shopPrice,
        stdPrice > 0 && shopPrice > 0 ? shopPrice - stdPrice : '',
        p.sizes || '',
        p.colors || '',
        p.unit || 'Cái',
        p.supplier || '',
        p.note || '',
      ];
    });
    return {
      name: 'List Hàng',
      headers: ['Mã hàng', 'Tên quần áo', 'Hãng', 'Cái/ri', 'Giá chuẩn', 'Giá shop', 'Chênh lệch', 'Size / Ri', 'Màu / Chất liệu', 'Đơn vị', 'Xưởng / Nguồn', 'Ghi chú'],
      colWidths: [15, 34, 12, 9, 13, 13, 13, 18, 18, 10, 16, 22],
      rows,
    };
  }

  function buildCustomersSheet(db) {
    const S = SiPro.Storage;
    const D = SiPro.Discounts;
    const rows = (db.customers || []).map((c) => {
      const stats = S.getCustomerStats(db, c.id);
      const brandAdjStr = Object.entries(c.brandAdjustments || {})
        .filter(([, v]) => v !== '' && v !== null && v !== undefined)
        .map(([k, v]) => `${k}: ${Number(v) >= 0 ? '+' : ''}${v}`)
        .join('; ');
      const levelsStr = (c.discountLevels || []).map((l) => D.formatLevelText(l)).join(' | ');
      const defDiscStr =
        Number(c.defaultDiscount) > 0
          ? c.defaultDiscountType === 'percent'
            ? `${c.defaultDiscount}%`
            : Math.round(Number(c.defaultDiscount))
          : 0;
      return [
        c.code || '',
        c.name || '',
        c.address || '',
        Math.round(stats.debt || 0),
        c.phone || '',
        c.pricingBase === 'standard' ? 'Giá chuẩn' : 'Giá shop',
        defDiscStr,
        brandAdjStr,
        levelsStr,
        Math.round(stats.totalBought || 0),
        stats.invoiceCount || 0,
        Math.round(Number(c.creditLimit) || 0),
        c.note || '',
      ];
    });
    return {
      name: 'Khách Hàng',
      headers: ['Mã KH', 'Tên khách hàng', 'Địa chỉ', 'Tiền nợ', 'Liên hệ', 'Nền giá', 'CK mặc định', 'Điều chỉnh theo Hãng', 'Các mức CK', 'Tổng đã mua', 'Số HĐ', 'Hạn mức nợ', 'Ghi chú'],
      colWidths: [12, 26, 28, 15, 16, 12, 13, 28, 28, 15, 9, 14, 24],
      rows,
    };
  }

  function buildInvoicesSheet(db) {
    const U = SiPro.Utils;
    const rows = [];
    const validInvs = (db.invoices || []).filter((i) => i.status !== 'draft');
    for (const inv of validInvs) {
      const items = inv.items && inv.items.length ? inv.items : [{}];
      const statusTxt =
        inv.status === 'cancelled' ? 'Đã hủy' : inv.status === 'printed' || (inv.printCount || 0) > 0 ? 'Đã in' : 'Đã lưu';
      items.forEach((it, idx) => {
        const isFirst = idx === 0;
        const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
        const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
        rows.push([
          isFirst ? U.formatDate(inv.date || inv.createdAt) : '',
          isFirst ? inv.code || '' : '',
          isFirst ? inv.customerName || '' : '',
          it.productCode || '',
          it.productName || '',
          ri || '',
          it.productCode ? ppr : '',
          it.productCode ? Math.round(Number(it.finalUnitPrice) || 0) : '',
          it.productCode ? Math.round(Number(it.lineTotal) || 0) : '',
          it.productCode && Number(it.shopPrice) > 0 ? Math.round(Number(it.shopPrice)) : '',
          isFirst ? Math.round(Number(inv.grandTotal) || 0) : '',
          isFirst ? Math.round(Number(inv.previousDebt) || 0) : '',
          isFirst ? Math.round(Number(inv.paidAmount) || 0) : '',
          isFirst ? Math.round(Number(inv.newTotalDebt) || 0) : '',
          isFirst ? statusTxt : '',
          isFirst ? inv.note || '' : it.variantNote || '',
        ]);
      });
    }
    return {
      name: 'TONGHOADON',
      headers: ['Ngày', 'Mã phiếu', 'Khách Hàng', 'Mã hàng', 'Tên quần áo', 'Số ri', 'Cái/ri', 'Đơn giá', 'Thành tiền', 'Giá shop', 'Tổng tiền', 'Nợ cũ', 'Thanh toán', 'Nợ còn', 'Trạng thái', 'Ghi chú'],
      colWidths: [13, 12, 24, 14, 30, 9, 9, 12, 14, 12, 14, 14, 14, 14, 11, 22],
      rows,
    };
  }

  function buildDebtSheet(db) {
    const U = SiPro.Utils;
    const cusMap = {};
    for (const c of db.customers || []) cusMap[c.id] = c;
    const typeLabels = {
      opening: 'Nợ đầu kỳ',
      invoice: 'Hóa đơn bán sỉ',
      debt_add: 'Cộng nợ thêm',
      payment: 'Khách thanh toán',
      invoice_cancel: 'Hủy hóa đơn',
      payment_refund: 'Hoàn tiền hủy HĐ',
      sales_return: 'Trả hàng trừ nợ',
      return_refund: 'Hoàn tiền trả hàng',
      adjustment: 'Điều chỉnh nợ',
    };
    const rows = (db.debtTransactions || []).map((tx) => {
      const cus = cusMap[tx.customerId] || {};
      const methodTxt = tx.paymentMethod === 'transfer' ? 'Chuyển khoản' : tx.paymentMethod === 'cash' ? 'Tiền mặt' : tx.paymentMethod || '';
      return [
        U.formatDateTime(tx.date || tx.createdAt),
        cus.code || '',
        cus.name || tx.customerName || '',
        typeLabels[tx.type] || tx.type || '',
        tx.refCode || '',
        Math.round(Number(tx.amount) || 0),
        methodTxt,
        tx.note || '',
      ];
    });
    return {
      name: 'Sổ Công Nợ',
      headers: ['Thời gian', 'Mã KH', 'Khách hàng', 'Loại giao dịch', 'Mã chứng từ', 'Số tiền (+Nợ / -Trả)', 'Hình thức TT', 'Ghi chú'],
      colWidths: [18, 12, 24, 18, 14, 18, 14, 28],
      rows,
    };
  }

  function buildReturnsSheet(db) {
    const U = SiPro.Utils;
    const rows = (db.salesReturns || []).map((r) => [
      U.formatDateTime(r.date || r.createdAt),
      r.code || '',
      r.invoiceCode || '',
      r.customerName || '',
      r.refundMode === 'cash' ? 'Hoàn tiền mặt' : 'Trừ vào công nợ',
      (r.items || []).length,
      Math.round(Number(r.totalAmount) || 0),
      r.note || '',
    ]);
    return {
      name: 'Phiếu Trả Hàng',
      headers: ['Thời gian', 'Mã phiếu trả', 'Hóa đơn gốc', 'Khách hàng', 'Hình thức hoàn', 'Số dòng', 'Tổng tiền trả', 'Ghi chú'],
      colWidths: [18, 14, 14, 24, 18, 10, 15, 28],
      rows,
    };
  }

  function buildFullWorkbookSheets(db) {
    return [
      buildProductsSheet(db),
      buildCustomersSheet(db),
      buildInvoicesSheet(db),
      buildDebtSheet(db),
      buildReturnsSheet(db),
    ];
  }

  function exportFullExcel(db) {
    const U = SiPro.Utils;
    const bytes = buildXlsxBytes(buildFullWorkbookSheets(db));
    const stamp = U.toDateInputValue(new Date());
    downloadBinaryFile(`SiThoiTrang60_ToanBoDuLieu_${stamp}.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (SiPro.App && SiPro.App.toast) {
      SiPro.App.toast('Đã xuất toàn bộ dữ liệu ra file Excel (.xlsx — 5 sheet: List Hàng, Khách Hàng, TONGHOADON, Công Nợ, Trả Hàng)!', 'success');
    }
    return bytes;
  }

  function exportSingleExcel(db, kind) {
    const U = SiPro.Utils;
    const stamp = U.toDateInputValue(new Date());
    let sheet;
    let filePrefix;
    let label;
    if (kind === 'products') {
      sheet = buildProductsSheet(db);
      filePrefix = 'DanhSachQuanAo';
      label = 'Danh sách quần áo';
    } else if (kind === 'customers') {
      sheet = buildCustomersSheet(db);
      filePrefix = 'KhachHang_CongNo';
      label = 'Danh sách Khách hàng & Công nợ';
    } else if (kind === 'invoices') {
      sheet = buildInvoicesSheet(db);
      filePrefix = 'TONGHOADON';
      label = 'Tổng hợp Hóa đơn (TONGHOADON)';
    } else {
      sheet = buildDebtSheet(db);
      filePrefix = 'SoCongNo';
      label = 'Sổ Công Nợ chi tiết';
    }
    const bytes = buildXlsxBytes([sheet]);
    downloadBinaryFile(`SiThoiTrang60_${filePrefix}_${stamp}.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (SiPro.App && SiPro.App.toast) {
      SiPro.App.toast(`Đã xuất ${label} ra file Excel (.xlsx)!`, 'success');
    }
    return bytes;
  }

  function exportFullJson(db) {
    const U = SiPro.Utils;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    U.downloadTextFile(`SiThoiTrang60_SaoLuu_${stamp}.json`, JSON.stringify(db, null, 2), 'application/json;charset=utf-8');
    if (SiPro.App && SiPro.App.toast) {
      SiPro.App.toast('Đã tải file sao lưu đầy đủ (.json) về máy!', 'success');
    }
  }

  // ---------- Modal Trung tâm Xuất Dữ Liệu ----------
  function openExportModal() {
    const App = SiPro.App;
    const db = App.db;

    const bodyHtml = `
      <div class="summary-box mb-3" style="margin-top:0; font-size:13px;">
        <strong>Dữ liệu hiện có trong phần mềm:</strong>
        <div class="mt-1 text-secondary">
          <strong>${(db.products || []).length.toLocaleString('vi-VN')}</strong> mẫu quần áo •
          <strong>${(db.customers || []).length.toLocaleString('vi-VN')}</strong> khách hàng •
          <strong>${(db.invoices || []).length.toLocaleString('vi-VN')}</strong> hóa đơn •
          <strong>${(db.salesReturns || []).length.toLocaleString('vi-VN')}</strong> phiếu trả hàng •
          <strong>${(db.debtTransactions || []).length.toLocaleString('vi-VN')}</strong> bút toán công nợ
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="card" style="border-color:var(--primary); background:var(--primary-soft);">
          <div class="card-body" style="padding:12px 14px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
            <div style="min-width:0; flex:1;">
              <div class="font-bold text-primary" style="font-size:14px;">📊 Xuất TOÀN BỘ dữ liệu ra 1 file Excel (.xlsx — 5 sheet)</div>
              <div class="text-secondary" style="font-size:12px; margin-top:2px;">
                Gồm đủ 5 trang tính: <strong>List Hàng</strong>, <strong>Khách Hàng</strong>, <strong>TONGHOADON</strong>, <strong>Sổ Công Nợ</strong>, <strong>Phiếu Trả Hàng</strong> — mở trực tiếp bằng Excel không lỗi tiếng Việt.
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="exp-btn-full-xlsx">Tải Excel (.xlsx)</button>
          </div>
        </div>

        <div class="card">
          <div class="card-body" style="padding:12px 14px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
            <div style="min-width:0; flex:1;">
              <div class="font-bold" style="font-size:13.5px;">💾 Xuất bản sao lưu đầy đủ để chuyển máy / khôi phục (.json)</div>
              <div class="text-secondary" style="font-size:12px; margin-top:2px;">
                Giữ trọn vẹn 100% cài đặt kho, Logo, quy tắc chiết khấu từng mẫu, công nợ và toàn bộ hóa đơn.
              </div>
            </div>
            <button type="button" class="btn btn-blue btn-sm" id="exp-btn-full-json">Tải sao lưu (.json)</button>
          </div>
        </div>

        <div class="card">
          <div class="card-body" style="padding:12px 14px;">
            <div class="font-bold mb-2" style="font-size:13px;">📑 Hoặc xuất riêng từng bảng ra Excel (.xlsx):</div>
            <div class="flex gap-2" style="flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" data-exp-one="products">Danh sách quần áo (${(db.products || []).length})</button>
              <button type="button" class="btn btn-outline btn-sm" data-exp-one="customers">Khách hàng &amp; Nợ (${(db.customers || []).length})</button>
              <button type="button" class="btn btn-outline btn-sm" data-exp-one="invoices">TONGHOADON (${(db.invoices || []).length})</button>
              <button type="button" class="btn btn-outline btn-sm" data-exp-one="debt">Sổ Công Nợ (${(db.debtTransactions || []).length})</button>
            </div>
          </div>
        </div>
      </div>
    `;

    App.openModal({
      title: '📤 Xuất dữ liệu ra Excel (.xlsx) & Sao lưu (.json)',
      size: 'md',
      bodyHtml,
      footerHtml: '<button type="button" class="btn btn-outline" data-close-modal>Đóng</button>',
      onOpen: (modalEl) => {
        modalEl.querySelector('#exp-btn-full-xlsx').addEventListener('click', () => exportFullExcel(db));
        modalEl.querySelector('#exp-btn-full-json').addEventListener('click', () => exportFullJson(db));
        modalEl.querySelectorAll('[data-exp-one]').forEach((btn) => {
          btn.addEventListener('click', () => exportSingleExcel(db, btn.dataset.expOne));
        });
      },
    });
  }

  // ---------- Modal Xóa Toàn Bộ / Xóa Chọn Lọc Dữ Liệu An Toàn ----------
  function executeSelectiveWipe(db, opts) {
    const S = SiPro.Storage;
    if (opts.mode === 'factory') {
      return S.createEmptyDb();
    }
    if (opts.mode === 'all_business') {
      return S.createEmptyDb(db.settings);
    }
    // Selective wipe
    const next = Object.assign({}, db, { isDemoData: false });
    if (opts.wipeInvoices) {
      next.invoices = [];
      next.salesReturns = [];
      next.stockReceipts = [];
    }
    if (opts.wipeDebt) {
      next.debtTransactions = [];
    }
    if (opts.wipeCustomers) {
      next.customers = [];
      next.customerDiscounts = [];
      next.debtTransactions = [];
    }
    if (opts.wipeProducts) {
      next.products = [];
      next.customerDiscounts = [];
    }
    return next;
  }

  function openWipeDataModal() {
    const App = SiPro.App;
    const db = App.db;

    const bodyHtml = `
      <div class="alert-banner alert-warn mb-3" style="display:block;">
        <strong>⚠ Thao tác xóa dữ liệu sẽ làm trống các mục bạn chọn!</strong>
        <div class="mt-1" style="font-size:12px;">
          Hiện có: <strong>${(db.products || []).length}</strong> sản phẩm • <strong>${(db.customers || []).length}</strong> khách hàng •
          <strong>${(db.customerDiscounts || []).length}</strong> quy tắc CK • <strong>${(db.invoices || []).length}</strong> hóa đơn •
          <strong>${(db.salesReturns || []).length}</strong> phiếu trả • <strong>${(db.debtTransactions || []).length}</strong> bút toán nợ.
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px;" id="wipe-mode-group">
        <label class="summary-box" style="margin-top:0; cursor:pointer; display:flex; align-items:flex-start; gap:10px; border:1.5px solid var(--primary);">
          <input type="radio" name="wipeMode" value="all_business" checked style="margin-top:3px;" />
          <div>
            <div class="font-bold">1. Xóa TOÀN BỘ dữ liệu bán hàng (Giữ tên kho, Logo &amp; cài đặt in)</div>
            <div class="text-secondary" style="font-size:12px;">Xóa sạch toàn bộ sản phẩm, khách hàng, chiết khấu, hóa đơn, phiếu trả và công nợ để bắt đầu nhập liệu mới.</div>
          </div>
        </label>

        <label class="summary-box" style="margin-top:0; cursor:pointer; display:flex; align-items:flex-start; gap:10px;">
          <input type="radio" name="wipeMode" value="factory" style="margin-top:3px;" />
          <div>
            <div class="font-bold text-danger">2. Xóa TRẮNG 100% — Khôi phục gốc như mới cài đặt</div>
            <div class="text-secondary" style="font-size:12px;">Xóa toàn bộ dữ liệu bán hàng VÀ đặt lại tên cửa hàng, Logo, quy ước giá, mẫu in về mặc định ban đầu.</div>
          </div>
        </label>

        <label class="summary-box" style="margin-top:0; cursor:pointer; display:flex; align-items:flex-start; gap:10px;">
          <input type="radio" name="wipeMode" value="selective" style="margin-top:3px;" />
          <div class="flex-1">
            <div class="font-bold">3. Xóa chọn lọc từng phần dữ liệu</div>
            <div class="text-secondary" style="font-size:12px;">Chỉ xóa những mục bạn tích chọn bên dưới, giữ lại các mục khác.</div>
            <div id="wipe-selective-box" class="hidden mt-2" style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px; font-size:12.5px;">
              <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="wipe-chk-inv" checked /><span>Hóa đơn &amp; Phiếu trả (${(db.invoices || []).length})</span></label>
              <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="wipe-chk-debt" checked /><span>Lịch sử Công nợ (${(db.debtTransactions || []).length})</span></label>
              <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="wipe-chk-cus" /><span>Khách hàng &amp; CK (${(db.customers || []).length})</span></label>
              <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="wipe-chk-prod" /><span>Danh sách quần áo (${(db.products || []).length})</span></label>
            </div>
          </div>
        </label>
      </div>

      <label class="flex items-center gap-2 mt-3" style="cursor:pointer; font-size:12.5px; font-weight:600; padding:8px 10px; border-radius:8px; background:var(--bg-subtle); border:1px solid var(--border);">
        <input type="checkbox" id="wipe-auto-backup" checked />
        <span>💾 Tự động tải 1 bản sao lưu dự phòng (<code>.json</code>) về máy trước khi xóa (khuyên bật)</span>
      </label>
    `;

    App.openModal({
      title: '🗑 Xóa toàn bộ / Xóa chọn lọc dữ liệu',
      size: 'md',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy bỏ</button>
        <button type="button" class="btn btn-danger" id="btn-wipe-execute">🗑 Xác nhận xóa dữ liệu</button>
      `,
      onOpen: (modalEl) => {
        const selBox = modalEl.querySelector('#wipe-selective-box');
        selBox.style.display = 'none';
        const radios = modalEl.querySelectorAll('input[name="wipeMode"]');
        const syncRadioUi = () => {
          const picked = modalEl.querySelector('input[name="wipeMode"]:checked').value;
          selBox.classList.toggle('hidden', picked !== 'selective');
          selBox.style.display = picked === 'selective' ? 'grid' : 'none';
        };
        radios.forEach((r) => r.addEventListener('change', syncRadioUi));

        modalEl.querySelector('#btn-wipe-execute').addEventListener('click', async () => {
          const mode = modalEl.querySelector('input[name="wipeMode"]:checked').value;
          const wipeInvoices = modalEl.querySelector('#wipe-chk-inv').checked;
          const wipeDebt = modalEl.querySelector('#wipe-chk-debt').checked;
          const wipeCustomers = modalEl.querySelector('#wipe-chk-cus').checked;
          const wipeProducts = modalEl.querySelector('#wipe-chk-prod').checked;

          if (mode === 'selective' && !wipeInvoices && !wipeDebt && !wipeCustomers && !wipeProducts) {
            App.toast('Vui lòng tích chọn ít nhất 1 mục dữ liệu cần xóa!', 'warning');
            return;
          }

          if (modalEl.querySelector('#wipe-auto-backup').checked) {
            exportFullJson(App.db);
          }

          // Luu 1 ban sao luu tu dong tren o cung truoc khi xoa
          await App.persist(true);

          App.db = executeSelectiveWipe(App.db, {
            mode,
            wipeInvoices,
            wipeDebt,
            wipeCustomers,
            wipeProducts,
          });
          try {
            localStorage.removeItem('sipro_db_fallback');
          } catch (_) {}
          if (SiPro.Views && typeof SiPro.Views.resetPosDraft === 'function') {
            SiPro.Views.resetPosDraft();
          }
          await App.persist(true);
          App.closeModal();
          App.applyTheme((App.db.settings && App.db.settings.uiTheme) || 'light');
          App.refreshChrome();
          App.renderCurrentView();
          App.toast(
            mode === 'factory'
              ? 'Đã xóa trắng 100% dữ liệu và khôi phục về mặc định gốc!'
              : mode === 'all_business'
              ? 'Đã xóa sạch toàn bộ dữ liệu bán hàng. Sẵn sàng nhập dữ liệu mới!'
              : 'Đã xóa các mục dữ liệu đã chọn thành công!',
            'success'
          );
        });
      },
    });
  }

  SiPro.DataExport = {
    buildZipBytes,
    buildXlsxBytes,
    buildFullWorkbookSheets,
    exportFullExcel,
    exportSingleExcel,
    exportFullJson,
    executeSelectiveWipe,
    openExportModal,
    openWipeDataModal,
  };
})(window);
