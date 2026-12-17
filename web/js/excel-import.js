/**
 * Sỉ Thời Trang 6.0 - Trình nhập dữ liệu trực tiếp từ file Excel (.xlsm / .xlsx)
 * Hoạt động 100% offline không cần thư viện ngoài (dùng ZIP reader thuần JS + DecompressionStream).
 * Hỗ trợ đọc chuẩn cấu trúc thực tế của hoadon24.xlsm, luudo.xlsm, YORI23.xlsm, YORI24.xlsm:
 *  - Sheet "List Hàng": Mã quần áo, Tên quần áo, Giá Shop, Giá Chuẩn, tự nhận Hãng & Cái/ri (1=8, 2=6, 3=5, 4=4, 5=7, 6=10, 7=3)
 *  - Sheet "Khách Hàng": Mã KH, Tên KH, Địa chỉ, Tiền nợ, Liên hệ, Chiết khấu (YORI) / Nhóm giá Hãng (WINBO-SUMI)
 *  - Sheet "TONGHOADON": Lịch sử hóa đơn bán sỉ nhiều dòng (tự nhóm theo Mã phiếu + Ngày)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  // ---------- Minimal Pure-JS ZIP Reader (supports Stored + Deflate) ----------
  function readU16(bytes, off) {
    return bytes[off] | (bytes[off + 1] << 8);
  }
  function readU32(bytes, off) {
    return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
  }

  async function inflateRaw(compressedBytes) {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(compressedBytes);
      writer.close();
      const out = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(out);
    }
    if (typeof require === 'function') {
      const zlib = require('zlib');
      return new Uint8Array(zlib.inflateRawSync(Buffer.from(compressedBytes)));
    }
    throw new Error('Trình duyệt hiện tại không hỗ trợ giải nén file .xlsm/.xlsx (cần Edge/Chrome mới).');
  }

  function parseZipDirectory(bytes) {
    // Find EOCD signature 0x06054b50
    let eocdOff = -1;
    const minOff = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
        eocdOff = i;
        break;
      }
    }
    if (eocdOff < 0) throw new Error('Tệp không phải định dạng Excel .xlsm / .xlsx hợp lệ');

    const cdCount = readU16(bytes, eocdOff + 10);
    const cdOffset = readU32(bytes, eocdOff + 16);
    const decoder = new TextDecoder('utf-8');
    const entries = {};

    let pos = cdOffset;
    for (let i = 0; i < cdCount && pos + 46 <= bytes.length; i++) {
      if (readU32(bytes, pos) !== 0x02014b50) break;
      const method = readU16(bytes, pos + 10);
      const compSize = readU32(bytes, pos + 20);
      const uncompSize = readU32(bytes, pos + 24);
      const nameLen = readU16(bytes, pos + 28);
      const extraLen = readU16(bytes, pos + 30);
      const commentLen = readU16(bytes, pos + 32);
      const localOff = readU32(bytes, pos + 42);
      const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      entries[name] = { name, method, compSize, uncompSize, localOff };
      pos += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  async function readZipEntryText(bytes, entries, targetName) {
    const entry = entries[targetName] || entries[targetName.replace(/^\//, '')];
    if (!entry) return null;
    const off = entry.localOff;
    if (readU32(bytes, off) !== 0x04034b50) return null;
    const nameLen = readU16(bytes, off + 26);
    const extraLen = readU16(bytes, off + 28);
    const dataStart = off + 30 + nameLen + extraLen;
    const slice = bytes.subarray(dataStart, dataStart + entry.compSize);
    let raw;
    if (entry.method === 0) {
      raw = slice;
    } else if (entry.method === 8) {
      raw = await inflateRaw(slice);
    } else {
      throw new Error('Phương thức nén ZIP không được hỗ trợ: ' + entry.method);
    }
    return new TextDecoder('utf-8').decode(raw);
  }

  // ---------- Fast XML Helpers (works in Browser & Node test harness) ----------
  function decodeXmlEntities(s) {
    return String(s || '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&amp;/g, '&');
  }

  function parseSharedStrings(xml) {
    if (!xml) return [];
    const out = [];
    const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = siRegex.exec(xml)) !== null) {
      const inner = m[1];
      let text = '';
      const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let tm;
      while ((tm = tRegex.exec(inner)) !== null) {
        text += decodeXmlEntities(tm[1]);
      }
      out.push(text);
    }
    return out;
  }

  function parseWorkbookSheets(wbXml, relsXml) {
    const relMap = {};
    const relRegex = /<Relationship\b([^>]+)\/?>/g;
    let rm;
    while ((rm = relRegex.exec(relsXml || '')) !== null) {
      const attrs = rm[1];
      const idM = /\bId="([^"]+)"/.exec(attrs);
      const tgtM = /\bTarget="([^"]+)"/.exec(attrs);
      if (idM && tgtM) relMap[idM[1]] = tgtM[1];
    }

    const sheets = [];
    const shRegex = /<sheet\b([^>]+)\/?>/g;
    let sm;
    while ((sm = shRegex.exec(wbXml || '')) !== null) {
      const attrs = sm[1];
      const nameM = /\bname="([^"]+)"/.exec(attrs);
      const ridM = /\br:id="([^"]+)"/.exec(attrs);
      if (nameM && ridM && relMap[ridM[1]]) {
        const cleanTarget = relMap[ridM[1]].replace(/^\/+/, '').replace(/^xl\//, '');
        sheets.push({
          name: decodeXmlEntities(nameM[1]),
          path: 'xl/' + cleanTarget,
        });
      }
    }
    return sheets;
  }

  function parseWorksheetRows(sheetXml, sharedStrings) {
    const rows = [];
    if (!sheetXml) return rows;

    const rowRegex = /<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
    let rm;
    while ((rm = rowRegex.exec(sheetXml)) !== null) {
      const rowNum = parseInt(rm[1], 10);
      const rowBody = rm[2];
      const cells = {};
      let hasAny = false;

      const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let cm;
      while ((cm = cellRegex.exec(rowBody)) !== null) {
        const attrs = cm[1];
        const inner = cm[2] || '';
        const refM = /\br="([A-Z]+)\d+"/.exec(attrs);
        if (!refM) continue;
        const col = refM[1];
        const typeM = /\bt="([^"]+)"/.exec(attrs);
        const ctype = typeM ? typeM[1] : '';

        let val = '';
        if (ctype === 'inlineStr') {
          const tM = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(inner);
          if (tM) val = decodeXmlEntities(tM[1]);
        } else {
          const vM = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner);
          if (vM) val = decodeXmlEntities(vM[1]);
        }

        if (ctype === 's' && /^\d+$/.test(val)) {
          const idx = parseInt(val, 10);
          val = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        }

        if (val !== '') {
          cells[col] = val;
          hasAny = true;
        }
      }

      if (hasAny) {
        rows.push({ rowNum, cells });
      }
    }
    return rows;
  }

  // ---------- Business Logic Parser for Winbo/Sumi/Yori Workbooks ----------
  function defaultBrandRulesForSuffix(code) {
    const suf = String(code || '').trim().toUpperCase().slice(-2);
    if (suf === 'TA' || suf === 'CH' || suf === 'LH') {
      return { SUMI: 2000, RONI: 2000, SURI: 2000, LSM: 0, KHÁC: 3000 };
    }
    if (suf === 'HN' || suf === 'TT') {
      return { LSM: 0, KHÁC: -1000 };
    }
    if (suf === 'TL') {
      return { SUMI: 4000, RONI: 4000, SURI: 4000, LSM: 0, KHÁC: 3000 };
    }
    if (suf === 'CN') {
      return { SUMI: 1000, RONI: 1000, SURI: 1000, LSM: 0, KHÁC: 2000 };
    }
    if (suf === 'SS') {
      return { SUMI: 1000, RONI: 1000, SURI: 1000, LSM: 0, KHÁC: 0 };
    }
    return {};
  }

  async function parseExcelWorkbook(arrayBuffer, fileName, settings) {
    const U = SiPro.Utils;
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    const entries = parseZipDirectory(bytes);

    const wbXml = await readZipEntryText(bytes, entries, 'xl/workbook.xml');
    const relsXml = await readZipEntryText(bytes, entries, 'xl/_rels/workbook.xml.rels');
    const ssXml = await readZipEntryText(bytes, entries, 'xl/sharedStrings.xml');
    if (!wbXml) throw new Error('Không tìm thấy cấu trúc workbook.xml trong file Excel');

    const sharedStrings = parseSharedStrings(ssXml);
    const sheets = parseWorkbookSheets(wbXml, relsXml);

    const findSheet = (keywords) =>
      sheets.find((s) => {
        const n = U.normalizeText(s.name);
        return keywords.some((k) => n.includes(k));
      });

    const prodSheet = findSheet(['list hang', 'san pham', 'hang hoa']);
    const cusSheet = findSheet(['khach hang']);
    const invSheet = findSheet(['tonghoadon', 'tong hoa don', 'hoa don luu']);
    const hdSheet = findSheet(['hoa don']);

    // Detect shop title from sheet Hóa Đơn A1 if present
    let detectedShopName = '';
    if (hdSheet && hdSheet !== invSheet) {
      const hdXml = await readZipEntryText(bytes, entries, hdSheet.path);
      const hdRows = parseWorksheetRows(hdXml, sharedStrings);
      const r1 = hdRows.find((r) => r.rowNum === 1);
      if (r1 && r1.cells.A) detectedShopName = String(r1.cells.A).trim();
    }

    // 1. Parse List Hàng -> products
    const products = [];
    const seenProdCodes = new Set();
    let workbookStyle = 'standard'; // 'yori_shop' | 'standard'

    if (prodSheet) {
      const pXml = await readZipEntryText(bytes, entries, prodSheet.path);
      const pRows = parseWorksheetRows(pXml, sharedStrings);
      const headerRow = pRows.find((r) => r.rowNum === 1) || pRows[0];
      const hCells = headerRow ? headerRow.cells : {};

      let codeCol = 'A';
      let nameCol = 'B';
      let shopCol = '';
      let stdCol = '';

      for (const [col, label] of Object.entries(hCells)) {
        const norm = U.normalizeText(label);
        if (norm.includes('ma quan') || norm.includes('ma hang') || norm === 'ma sp') codeCol = col;
        else if (norm.includes('ten quan') || norm.includes('ten san') || norm.includes('ten hang')) nameCol = col;
        else if (norm.includes('gia shop')) shopCol = col;
        else if (norm.includes('gia chuan') || norm.includes('gia lay') || norm.includes('gia nhap') || norm.includes('gia thanh pham')) stdCol = col;
      }

      if (shopCol && !stdCol) workbookStyle = 'yori_shop';
      else if (stdCol) workbookStyle = 'standard';

      for (const r of pRows) {
        if (headerRow && r.rowNum <= headerRow.rowNum) continue;
        const code = String(r.cells[codeCol] || '').trim().toUpperCase();
        const name = String(r.cells[nameCol] || '').trim();
        if (!code || !name) continue;
        if (seenProdCodes.has(code)) continue;
        seenProdCodes.add(code);

        const brand = U.detectBrand(name, code);
        const piecesPerRi = U.inferPiecesPerRi(code, settings);
        let shopPrice = shopCol ? U.parseMoney(r.cells[shopCol]) : 0;
        let stdPrice = stdCol ? U.parseMoney(r.cells[stdCol]) : 0;

        // Tự điền 2 chiều Giá Chuẩn <-> Giá Shop nếu 1 trong 2 bị trống
        const rule = U.getPricingRule(settings, brand);
        if (shopPrice > 0 && stdPrice <= 0) {
          stdPrice = U.calcCostPriceFromShop(shopPrice, rule);
        } else if (stdPrice > 0 && shopPrice <= 0) {
          shopPrice = U.calcShopPriceFromCost(stdPrice, rule);
        }

        products.push({
          code,
          name,
          brand,
          category: brand,
          piecesPerRi,
          unit: 'Cái',
          importPrice: stdPrice,
          wholesalePrice: shopPrice,
          sizes: piecesPerRi > 1 ? `Ri ${piecesPerRi} cái` : '',
          colors: '',
          material: '',
          supplier: brand !== 'KHÁC' ? `Xưởng ${brand}` : '',
          image: '',
          note: '',
          active: true,
        });
      }
    }

    // 2. Parse Khách Hàng -> customers
    const customers = [];
    const seenCusCodes = new Set();
    if (cusSheet) {
      const cXml = await readZipEntryText(bytes, entries, cusSheet.path);
      const cRows = parseWorksheetRows(cXml, sharedStrings);
      const headerRow = cRows.find((r) => r.rowNum === 1) || cRows[0];
      const hCells = headerRow ? headerRow.cells : {};

      let codeCol = 'B';
      let nameCol = 'C';
      let addrCol = 'D';
      let debtCol = 'E';
      let phoneCol = 'G';
      let discCol = '';

      for (const [col, label] of Object.entries(hCells)) {
        const norm = U.normalizeText(label);
        if (norm.includes('ma khach') || norm === 'ma kh') codeCol = col;
        else if (norm.includes('ten khach') || norm === 'ten kh') nameCol = col;
        else if (norm.includes('dia chi')) addrCol = col;
        else if (norm === 'tien no' || norm.includes('tien no')) debtCol = col;
        else if (norm.includes('lien he') || norm.includes('dien thoai')) phoneCol = col;
        else if (norm.includes('chiet khau')) discCol = col;
      }

      if (discCol) workbookStyle = 'yori_shop';

      for (const r of cRows) {
        if (headerRow && r.rowNum <= headerRow.rowNum) continue;
        let code = String(r.cells[codeCol] || '').trim().toUpperCase();
        const name = String(r.cells[nameCol] || '').trim();
        if (!code || !name) continue;

        if (seenCusCodes.has(code)) {
          let n = 2;
          while (seenCusCodes.has(code + n)) n++;
          code = code + n;
        }
        seenCusCodes.add(code);

        const debt = U.parseMoney(r.cells[debtCol]);
        const discVnd = discCol ? Math.max(0, U.parseMoney(r.cells[discCol])) : 0;
        const isYori = Boolean(discCol) || workbookStyle === 'yori_shop';

        const brandAdj = isYori ? {} : defaultBrandRulesForSuffix(code);
        const levels = isYori
          ? [
              { id: U.uid('lvl'), name: 'Mức chính', discountType: 'amount', value: discVnd || 10000 },
              { id: U.uid('lvl'), name: 'Mức sỉ lớn', discountType: 'amount', value: (discVnd || 10000) + 2000 },
            ]
          : [
              { id: U.uid('lvl'), name: 'Giá chuẩn (+0đ)', discountType: 'markup', value: 0 },
              { id: U.uid('lvl'), name: 'Cộng +1.000đ', discountType: 'markup', value: 1000 },
              { id: U.uid('lvl'), name: 'Cộng +2.000đ', discountType: 'markup', value: 2000 },
              { id: U.uid('lvl'), name: 'Giảm -1.000đ', discountType: 'amount', value: 1000 },
            ];

        customers.push({
          code,
          name,
          phone: String(r.cells[phoneCol] || '').trim(),
          address: String(r.cells[addrCol] || '').trim(),
          pricingBase: isYori ? 'shop' : 'standard',
          defaultDiscountType: 'amount',
          defaultDiscount: isYori ? discVnd : 0,
          brandAdjustments: brandAdj,
          discountLevels: levels,
          creditLimit: 0,
          openingDebt: debt,
          note: `Nhập từ ${fileName || 'Excel'}`,
        });
      }
    }

    // 3. Parse TONGHOADON -> historical invoices
    const invoices = [];
    if (invSheet) {
      const iXml = await readZipEntryText(bytes, entries, invSheet.path);
      const iRows = parseWorksheetRows(iXml, sharedStrings);
      // Find header row containing "Mã phiếu" or "Mã hàng"
      let headerRowNum = 4;
      for (const r of iRows.slice(0, 10)) {
        const joined = U.normalizeText(Object.values(r.cells).join(' '));
        if (joined.includes('ma phieu') || (joined.includes('so ri') && joined.includes('don gia'))) {
          headerRowNum = r.rowNum;
          break;
        }
      }

      const prodByCode = {};
      for (const p of products) prodByCode[p.code] = p;

      let currentInv = null;
      let autoSeq = 1;

      const finalizeInv = (inv) => {
        if (!inv || inv.items.length === 0) return;
        const calcSum = inv.items.reduce((s, it) => s + it.lineTotal, 0);
        if (!inv.grandTotal || inv.grandTotal <= 0) inv.grandTotal = calcSum;
        inv.subtotalBeforeDiscount = inv.grandTotal;
        inv.totalRi = inv.items.reduce((s, it) => s + (Number(it.ri) || 0), 0);
        inv.totalPieces = inv.items.reduce((s, it) => s + (Number(it.totalPieces) || 0), 0);
        inv.remainingInvoiceAmount = Math.max(0, inv.grandTotal - inv.paidAmount);
        invoices.push(inv);
      };

      for (const r of iRows) {
        if (r.rowNum <= headerRowNum) continue;
        const c = r.cells;
        const prodCode = String(c.D || '').trim().toUpperCase();
        const prodName = String(c.E || '').trim();
        const cusName = String(c.C || '').trim();
        if (!prodCode && !prodName) continue;

        const hasHeaderMarker = Boolean(c.A || c.B || c.J || c.M);
        if (hasHeaderMarker || !currentInv || (cusName && U.normalizeText(cusName) !== U.normalizeText(currentInv.customerName))) {
          finalizeInv(currentInv);
          const rawCode = String(c.B || '').trim();
          const cleanCode =
            rawCode && rawCode !== 'Mã phiếu:'
              ? rawCode.startsWith('HĐ') || rawCode.startsWith('HD')
                ? rawCode
                : 'HD' + rawCode
              : 'HDXL' + String(autoSeq++).padStart(4, '0');
          const dateIso = /^\d+(\.\d+)?$/.test(String(c.A || '')) ? U.excelSerialToIso(c.A) : new Date().toISOString();

          currentInv = {
            code: cleanCode,
            date: dateIso,
            customerName: cusName || 'Khách lẻ',
            items: [],
            totalRi: 0,
            totalPieces: 0,
            subtotalBeforeDiscount: 0,
            itemDiscountTotal: 0,
            extraDiscountPerPiece: 0,
            extraDiscountType: 'amount',
            extraDiscountValue: 0,
            extraDiscountAmount: 0,
            shippingFee: 0,
            grandTotal: U.parseMoney(c.J),
            previousDebt: U.parseMoney(c.K),
            paidAmount: U.parseMoney(c.L),
            paymentMethod: 'cash',
            remainingInvoiceAmount: 0,
            newTotalDebt: U.parseMoney(c.M),
            status: 'printed',
            printCount: 1,
            printedAt: dateIso,
            note: `Nhập từ ${fileName || 'Excel'}`,
            importedFromExcel: true,
          };
        }

        const ri = Math.max(0, U.parseFloatSafe(c.F, 1));
        const ppr = Math.max(1, Math.round(U.parseFloatSafe(c.G, U.inferPiecesPerRi(prodCode, settings))));
        const unitPrice = U.parseMoney(c.H);
        const totalPieces = Math.round(ri * ppr * 100) / 100;
        const lineTotal = U.parseMoney(c.I) || Math.round(totalPieces * unitPrice);
        const matchedProd = prodByCode[prodCode];

        currentInv.items.push({
          productId: null,
          productCode: prodCode,
          productName: prodName || (matchedProd ? matchedProd.name : prodCode),
          brand: matchedProd ? matchedProd.brand : U.detectBrand(prodName, prodCode),
          unit: 'Cái',
          ri,
          piecesPerRi: ppr,
          totalPieces,
          qty: ri,
          shopPrice: matchedProd ? matchedProd.wholesalePrice : unitPrice,
          costPrice: matchedProd ? matchedProd.importPrice : unitPrice,
          unitPrice: matchedProd ? matchedProd.wholesalePrice : unitPrice,
          discountType: 'fixed_price',
          discountValue: unitPrice,
          discountSource: 'imported',
          discountLabel: 'Từ Excel',
          unitDiscount: matchedProd ? Math.max(0, matchedProd.wholesalePrice - unitPrice) : 0,
          finalUnitPrice: unitPrice,
          lineTotal,
          variantNote: '',
        });
      }
      finalizeInv(currentInv);
    }

    return {
      fileName: fileName || 'workbook.xlsm',
      detectedShopName,
      workbookStyle,
      sheetNames: sheets.map((s) => s.name),
      products,
      customers,
      invoices,
    };
  }

  function applyImportedWorkbook(db, parsed, options) {
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const opts = Object.assign(
      {
        mode: 'merge', // 'merge' | 'replace'
        importProducts: true,
        importCustomers: true,
        importDebts: true,
        importInvoices: true,
        updateShopName: false,
      },
      options || {}
    );

    const nowIso = new Date().toISOString();
    let targetDb = opts.mode === 'replace' ? S.createEmptyDb(db.settings) : db;
    targetDb.isDemoData = false;

    if (opts.updateShopName && parsed.detectedShopName) {
      targetDb.settings.shopName = parsed.detectedShopName;
    }

    const stats = { productsAdded: 0, productsUpdated: 0, customersAdded: 0, customersUpdated: 0, debtsSet: 0, invoicesAdded: 0 };

    // 1. Products
    const prodByCode = {};
    for (const p of targetDb.products) prodByCode[String(p.code).toUpperCase()] = p;

    if (opts.importProducts) {
      for (const item of parsed.products) {
        const key = item.code.toUpperCase();
        if (prodByCode[key]) {
          const ex = prodByCode[key];
          ex.name = item.name || ex.name;
          ex.brand = item.brand || ex.brand;
          ex.category = item.category || ex.category;
          ex.piecesPerRi = item.piecesPerRi || ex.piecesPerRi;
          if (item.wholesalePrice > 0) ex.wholesalePrice = item.wholesalePrice;
          if (item.importPrice > 0) ex.importPrice = item.importPrice;
          ex.updatedAt = nowIso;
          stats.productsUpdated++;
        } else {
          const created = Object.assign({ id: U.uid('prd'), createdAt: nowIso }, item);
          targetDb.products.push(created);
          prodByCode[key] = created;
          stats.productsAdded++;
        }
      }
    }

    // 2. Customers & Debts
    const cusByCode = {};
    const cusByName = {};
    for (const c of targetDb.customers) {
      cusByCode[String(c.code).toUpperCase()] = c;
      cusByName[U.normalizeText(c.name)] = c;
    }

    if (opts.importCustomers) {
      for (const item of parsed.customers) {
        let codeKey = item.code.toUpperCase();
        const nameKey = U.normalizeText(item.name);

        // Nếu trùng mã KH nhưng khác hẳn tên người (VD: KHCN là "Chị Ngần QN" ở hoadon24 nhưng là "CHỊ NGUYỆT" ở YORI24) -> tạo mã riêng để không ghi đè khách khác!
        let targetCus = cusByName[nameKey] || null;
        if (!targetCus && cusByCode[codeKey]) {
          const existingNameKey = U.normalizeText(cusByCode[codeKey].name);
          if (existingNameKey === nameKey) {
            targetCus = cusByCode[codeKey];
          } else {
            const suffix = parsed.workbookStyle === 'yori_shop' ? '_YR' : '_WB';
            let candidate = codeKey + suffix;
            let n = 2;
            while (cusByCode[candidate]) {
              candidate = codeKey + suffix + n++;
            }
            codeKey = candidate;
          }
        }

        if (targetCus) {
          targetCus.name = item.name || targetCus.name;
          if (item.phone) targetCus.phone = item.phone;
          if (item.address) targetCus.address = item.address;
          if (item.defaultDiscount > 0) {
            targetCus.pricingBase = item.pricingBase;
            targetCus.defaultDiscountType = item.defaultDiscountType;
            targetCus.defaultDiscount = item.defaultDiscount;
            // Khi chuyển sang chế độ trừ từ Giá Shop (kiểu YORI), xóa quy tắc Hãng cũ kiểu Giá Chuẩn để không che mất mức giảm VNĐ/cái
            if (item.pricingBase === 'shop' && (!item.brandAdjustments || Object.keys(item.brandAdjustments).length === 0)) {
              targetCus.brandAdjustments = {};
            }
          }
          if (item.brandAdjustments && Object.keys(item.brandAdjustments).length > 0) {
            targetCus.pricingBase = item.pricingBase || 'standard';
            targetCus.brandAdjustments = Object.assign({}, targetCus.brandAdjustments || {}, item.brandAdjustments);
          }
          targetCus.updatedAt = nowIso;
          stats.customersUpdated++;
        } else {
          const clean = Object.assign({ id: U.uid('cus'), createdAt: nowIso }, item, { code: codeKey });
          delete clean.openingDebt;
          targetDb.customers.push(clean);
          cusByCode[codeKey] = clean;
          cusByName[nameKey] = clean;
          targetCus = clean;
          stats.customersAdded++;
        }

        // Đặt công nợ chuẩn khớp cột Tiền nợ trong sheet Khách Hàng
        if (opts.importDebts && (item.openingDebt || 0) !== 0) {
          const currentDebt = S.getCustomerDebt(targetDb, targetCus.id);
          const diff = Math.round(item.openingDebt) - currentDebt;
          if (diff !== 0) {
            targetDb.debtTransactions.push({
              id: U.uid('dt'),
              code: U.nextCode('CN', targetDb.debtTransactions, 'code', 4),
              customerId: targetCus.id,
              type: 'opening',
              amount: diff,
              date: nowIso,
              paymentMethod: '',
              refId: null,
              refCode: '',
              note: `Công nợ chuyển từ ${parsed.fileName}`,
              createdAt: nowIso,
              seq: S.nextDebtSeq(targetDb),
            });
            stats.debtsSet++;
          }
        }
      }
    }

    // 3. Historical Invoices (không cộng đúp vào công nợ vì đã chốt số dư chính xác theo cột Tiền nợ!)
    if (opts.importInvoices && parsed.invoices.length > 0) {
      const existingKeys = new Set(
        (targetDb.invoices || []).map((i) => `${i.code}|${U.normalizeText(i.customerName)}|${i.grandTotal}`)
      );

      // Sắp xếp mới nhất lên đầu
      const sorted = parsed.invoices.slice().reverse();
      for (const inv of sorted) {
        const sig = `${inv.code}|${U.normalizeText(inv.customerName)}|${inv.grandTotal}`;
        if (existingKeys.has(sig)) continue;
        existingKeys.add(sig);

        const cus = cusByName[U.normalizeText(inv.customerName)] || null;
        const linkedItems = inv.items.map((it) => {
          const pr = prodByCode[String(it.productCode || '').toUpperCase()];
          return Object.assign({}, it, {
            productId: pr ? pr.id : it.productId,
          });
        });

        targetDb.invoices.push(
          Object.assign({}, inv, {
            id: U.uid('inv'),
            customerId: cus ? cus.id : null,
            customerCode: cus ? cus.code || '' : '',
            customerPhone: cus ? cus.phone || '' : '',
            customerAddress: cus ? cus.address || '' : '',
            items: linkedItems,
            createdAt: inv.date || nowIso,
            updatedAt: nowIso,
          })
        );
        stats.invoicesAdded++;
      }
      targetDb.invoices.sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
    }

    return { db: targetDb, stats };
  }

  function openExcelImportModal() {
    const App = SiPro.App;
    const U = SiPro.Utils;
    let parsedResult = null;

    const bodyHtml = `
      <div class="alert-banner alert-teal mb-3">
        <div>
          <strong>Chuyển dữ liệu trực tiếp từ file Excel (.xlsm / .xlsx)</strong> như <code>hoadon24.xlsm</code>, <code>YORI24.xlsm</code>, <code>luudo.xlsm</code>, <code>YORI23.xlsm</code> — không cần xuất CSV trung gian!
          Phần mềm tự nhận <strong>List Hàng</strong> (mã, tên, Giá Shop, Giá Chuẩn, Hãng, Cái/ri), <strong>Khách Hàng</strong> (chiết khấu, công nợ) và <strong>TONGHOADON</strong>.
        </div>
      </div>

      <div class="form-field mb-3">
        <label class="form-label">1. Chọn file Excel (.xlsm hoặc .xlsx) trên máy tính</label>
        <input type="file" class="input" id="xl-file-input" accept=".xlsm,.xlsx" />
      </div>

      <div id="xl-preview-box" class="summary-box hidden" style="margin-top:0;"></div>

      <div id="xl-options-box" class="hidden mt-3">
        <div class="form-grid">
          <div class="form-field form-full">
            <label class="form-label">2. Chế độ nhập dữ liệu</label>
            <select class="select" id="xl-mode">
              <option value="replace">Thay thế toàn bộ dữ liệu mẫu/cũ bằng file Excel này (Khuyên dùng lần đầu)</option>
              <option value="merge">Gộp thêm vào dữ liệu hiện có (Dùng khi nhập nối tiếp file thứ 2, VD: YORI24 + hoadon24)</option>
            </select>
          </div>
          <div class="form-field form-full" style="gap:8px;">
            <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="xl-opt-prod" checked /> <span>Nhập danh sách mẫu quần áo (List Hàng)</span></label>
            <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="xl-opt-cus" checked /> <span>Nhập danh sách khách hàng &amp; mức chiết khấu (Khách Hàng)</span></label>
            <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="xl-opt-debt" checked /> <span>Đồng bộ số dư công nợ hiện tại theo cột "Tiền nợ"</span></label>
            <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="xl-opt-inv" checked /> <span>Nhập lịch sử hóa đơn cũ (TONGHOADON — để xem lại &amp; báo cáo)</span></label>
            <label class="flex items-center gap-2" style="cursor:pointer;"><input type="checkbox" id="xl-opt-shop" /> <span>Cập nhật tên kho/shop theo tiêu đề file Excel</span></label>
          </div>
        </div>
      </div>
    `;

    App.openModal({
      title: 'Nhập dữ liệu trực tiếp từ file Excel (.xlsm / .xlsx)',
      size: 'md',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Hủy</button>
        <button type="button" class="btn btn-primary" id="btn-xl-do-import" disabled>Tiến hành nhập dữ liệu</button>
      `,
      onOpen: (modalEl) => {
        const fileInp = modalEl.querySelector('#xl-file-input');
        const previewBox = modalEl.querySelector('#xl-preview-box');
        const optionsBox = modalEl.querySelector('#xl-options-box');
        const importBtn = modalEl.querySelector('#btn-xl-do-import');

        fileInp.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          previewBox.classList.remove('hidden');
          previewBox.innerHTML = '<div class="text-secondary">⏳ Đang đọc và phân tích cấu trúc file Excel...</div>';
          importBtn.disabled = true;
          try {
            const buf = await f.arrayBuffer();
            parsedResult = await parseExcelWorkbook(buf, f.name, App.db.settings);
            const styleText =
              parsedResult.workbookStyle === 'yori_shop'
                ? 'Kiểu YORI (Giá Shop − Chiết khấu VNĐ/cái theo khách)'
                : 'Kiểu WINBOKIDS / SUMIKIDS (Giá Chuẩn +/− VNĐ theo Hãng & Khách)';
            previewBox.innerHTML = `
              <div class="font-bold text-primary mb-1">✓ Đọc thành công: ${U.escapeHtml(parsedResult.fileName)}</div>
              <div style="font-size:12.5px; line-height:1.6;">
                <div>• Mô hình nhận diện: <strong>${styleText}</strong></div>
                ${parsedResult.detectedShopName ? `<div>• Tên kho trên hóa đơn: <strong>${U.escapeHtml(parsedResult.detectedShopName)}</strong></div>` : ''}
                <div>• Các sheet: <span class="text-secondary">${U.escapeHtml(parsedResult.sheetNames.join(', '))}</span></div>
                <div class="mt-1">
                  Tìm thấy: <strong class="text-primary">${U.formatNum(parsedResult.products.length)}</strong> mẫu quần áo •
                  <strong class="text-primary">${U.formatNum(parsedResult.customers.length)}</strong> khách hàng •
                  <strong class="text-primary">${U.formatNum(parsedResult.invoices.length)}</strong> hóa đơn lịch sử.
                </div>
              </div>
            `;
            optionsBox.classList.remove('hidden');
            // Nếu đang có dữ liệu thật thì mặc định chọn Gộp thêm
            if (!App.db.isDemoData && App.db.products.length > 0) {
              modalEl.querySelector('#xl-mode').value = 'merge';
            }
            importBtn.disabled = false;
          } catch (err) {
            parsedResult = null;
            previewBox.innerHTML = `<div class="text-danger font-semibold">Lỗi đọc file Excel: ${U.escapeHtml(err.message)}</div>`;
            optionsBox.classList.add('hidden');
          }
        });

        importBtn.addEventListener('click', async () => {
          if (!parsedResult) return;
          importBtn.disabled = true;
          importBtn.textContent = 'Đang nhập...';
          try {
            const res = applyImportedWorkbook(App.db, parsedResult, {
              mode: modalEl.querySelector('#xl-mode').value,
              importProducts: modalEl.querySelector('#xl-opt-prod').checked,
              importCustomers: modalEl.querySelector('#xl-opt-cus').checked,
              importDebts: modalEl.querySelector('#xl-opt-debt').checked,
              importInvoices: modalEl.querySelector('#xl-opt-inv').checked,
              updateShopName: modalEl.querySelector('#xl-opt-shop').checked,
            });
            App.db = res.db;
            SiPro.Views.resetPosDraft();
            await App.persist(true);
            App.closeModal();
            App.toast(
              `Nhập Excel thành công! +${res.stats.productsAdded} mẫu mới (${res.stats.productsUpdated} cập nhật), +${res.stats.customersAdded} khách, +${res.stats.invoicesAdded} hóa đơn!`,
              'success'
            );
            App.renderCurrentView();
          } catch (err) {
            importBtn.disabled = false;
            importBtn.textContent = 'Tiến hành nhập dữ liệu';
            App.toast('Lỗi khi nhập dữ liệu: ' + err.message, 'error');
          }
        });
      },
    });
  }

  SiPro.ExcelImport = {
    parseExcelWorkbook,
    applyImportedWorkbook,
    openExcelImportModal,
  };
})(window);
