/**
 * Sỉ Thời Trang 6.0 - Bảng Phân Tích Tổng Hợp Đa Chiều & Báo Cáo Doanh Thu / Lãi Lỗ
 * - Tab 1: Bảng phân tích tổng hợp (6 KPI điều hành, Xu hướng Tháng/Ngày, Phân tích theo Hãng, Cơ cấu Đầu mã Size Ri 1..7, Phân hạng ABC & Ma trận Khách × Hãng, Top 10 bán chạy & Phân tích công nợ)
 * - Tab 2: Lãi/Lỗ theo mẫu quần áo (có phân trang)
 * - Tab 3: Doanh số & Lợi nhuận theo khách hàng
 * - Tab 4: Tổng hợp theo ngày
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});
  SiPro.Views = SiPro.Views || {};

  const RI_GROUP_LABELS = {
    '1': 'Đầu 1 — Size Nhí (8 cái/ri)',
    '2': 'Đầu 2 — Size Đại (6 cái/ri)',
    '3': 'Đầu 3 — Size Lớn / Mẹ (5 cái/ri)',
    '4': 'Đầu 4 — Ri 4 (4 cái/ri)',
    '5': 'Đầu 5 — Ri 7 (7 cái/ri)',
    '6': 'Đầu 6 — Sơ sinh / Mũ (10 cái/ri)',
    '7': 'Đầu 7 — Ri 3 (3 cái/ri)',
    OTHER: 'Đầu mã khác / Lẻ',
  };

  const repState = {
    tab: 'summary', // 'summary' | 'products' | 'customers' | 'daily'
    dateFrom: '',
    dateTo: '',
    preset: 'month',
    brandFilter: 'all',
    customerFilter: 'all',
    prodPage: 1,
    initialized: false,
  };

  function getLinePiecesAndRi(it) {
    const ri = Number(it.ri !== undefined ? it.ri : it.qty) || 0;
    const ppr = Math.max(1, Number(it.piecesPerRi) || 1);
    const pieces = Number(it.totalPieces) > 0 ? Number(it.totalPieces) : Math.round(ri * ppr * 100) / 100;
    return { ri, piecesPerRi: ppr, pieces };
  }

  function formatCompactMoney(val) {
    const n = Math.round(Number(val) || 0);
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1000000000) return sign + (abs / 1000000000).toFixed(2).replace(/\.00$/, '') + ' tỷ';
    if (abs >= 1000000) return sign + (abs / 1000000).toFixed(1).replace(/\.0$/, '') + 'tr';
    if (abs >= 1000) return sign + Math.round(abs / 1000) + 'k';
    return String(n);
  }

  function applyPreset(preset) {
    const U = SiPro.Utils;
    const now = new Date();
    repState.preset = preset;
    if (preset === 'today') {
      const t = U.toDateInputValue(now);
      repState.dateFrom = t;
      repState.dateTo = t;
    } else if (preset === '7days') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      repState.dateFrom = U.toDateInputValue(start);
      repState.dateTo = U.toDateInputValue(now);
    } else if (preset === 'month') {
      repState.dateFrom = U.toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
      repState.dateTo = U.toDateInputValue(now);
    } else if (preset === 'last_month') {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      repState.dateFrom = U.toDateInputValue(first);
      repState.dateTo = U.toDateInputValue(last);
    } else if (preset === 'quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      repState.dateFrom = U.toDateInputValue(new Date(now.getFullYear(), qMonth, 1));
      repState.dateTo = U.toDateInputValue(now);
    } else if (preset === 'year') {
      repState.dateFrom = U.toDateInputValue(new Date(now.getFullYear(), 0, 1));
      repState.dateTo = U.toDateInputValue(now);
    } else {
      repState.dateFrom = '';
      repState.dateTo = '';
    }
  }

  function computeReportData(db) {
    const U = SiPro.Utils;
    const S = SiPro.Storage;
    const fromTime = repState.dateFrom ? new Date(repState.dateFrom + 'T00:00:00').getTime() : null;
    const toTime = repState.dateTo ? new Date(repState.dateTo + 'T23:59:59.999').getTime() : null;

    const prodLookup = {};
    const prodByCode = {};
    for (const p of db.products || []) {
      prodLookup[p.id] = p;
      prodByCode[String(p.code || '').toUpperCase()] = p;
    }
    const cusLookup = {};
    for (const c of db.customers || []) cusLookup[c.id] = c;

    const resolveItemBrand = (it, matchedProd) =>
      String((it && it.brand) || (matchedProd && (matchedProd.brand || matchedProd.category)) || U.detectBrand(it.productName, it.productCode) || 'KHÁC')
        .trim()
        .toUpperCase();

    const resolveRiGroupKey = (code) => {
      const first = String(code || '').trim().charAt(0);
      return /^[1-7]$/.test(first) ? first : 'OTHER';
    };

    const validInvoices = (db.invoices || []).filter((inv) => {
      if (inv.status === 'draft' || inv.status === 'cancelled') return false;
      const t = new Date(inv.date || inv.createdAt).getTime();
      if (fromTime && t < fromTime) return false;
      if (toTime && t > toTime) return false;
      if (repState.customerFilter !== 'all') {
        const targetCus = cusLookup[repState.customerFilter];
        const matchById = inv.customerId === repState.customerFilter;
        const matchByName = targetCus && U.normalizeText(inv.customerName) === U.normalizeText(targetCus.name);
        if (!matchById && !matchByName) return false;
      }
      return true;
    });

    const validReturns = (db.salesReturns || []).filter((ret) => {
      const t = new Date(ret.date || ret.createdAt).getTime();
      if (fromTime && t < fromTime) return false;
      if (toTime && t > toTime) return false;
      if (repState.customerFilter !== 'all') {
        const targetCus = cusLookup[repState.customerFilter];
        const matchById = ret.customerId === repState.customerFilter;
        const matchByName = targetCus && U.normalizeText(ret.customerName) === U.normalizeText(targetCus.name);
        if (!matchById && !matchByName) return false;
      }
      return true;
    });

    // Thu tiền trong kỳ (từ sổ công nợ payment + trả tại hóa đơn cũ)
    let debtPaymentsInPeriod = 0;
    for (const tx of db.debtTransactions || []) {
      if (tx.type !== 'payment') continue;
      const t = new Date(tx.date || tx.createdAt).getTime();
      if (fromTime && t < fromTime) continue;
      if (toTime && t > toTime) continue;
      if (repState.customerFilter !== 'all' && tx.customerId !== repState.customerFilter) continue;
      debtPaymentsInPeriod += Math.abs(Number(tx.amount) || 0);
    }

    let grossSales = 0;
    let totalReturnAmount = 0;
    let totalDiscount = 0;
    let totalCogs = 0;
    let totalRiSold = 0;
    let totalPiecesSold = 0;
    let paidAtInvoices = 0;
    let matchedInvoiceCount = 0;
    const missingCostSkus = new Set();

    const prodMap = {};
    const cusMap = {};
    const dayMap = {};
    const monthMap = {};
    const brandMap = {};
    const riGroupMap = {};
    const cusBrandMap = {}; // cusKey -> { brand -> { ri, revenue } }

    const ensureProd = (pid, code, name, unit, brand) => {
      const key = pid || String(code || '').toUpperCase();
      if (!prodMap[key]) {
        prodMap[key] = {
          productId: pid,
          code: code || '',
          name: name || '',
          unit: unit || 'Cái',
          brand: brand || 'KHÁC',
          soldRi: 0,
          returnedRi: 0,
          netRi: 0,
          soldQty: 0,
          returnedQty: 0,
          netQty: 0,
          revenue: 0,
          cogs: 0,
          discount: 0,
          profit: 0,
          margin: 0,
        };
      }
      return prodMap[key];
    };

    const ensureCus = (cid, name) => {
      const key = cid || U.normalizeText(name || 'khach le');
      if (!cusMap[key]) {
        const cusObj = cid ? cusLookup[cid] : null;
        cusMap[key] = {
          key,
          customerId: cid,
          code: cusObj ? cusObj.code : '',
          name: (cusObj && cusObj.name) || name || 'Khách vãng lai',
          pricingBase: cusObj ? cusObj.pricingBase || 'shop' : 'shop',
          invoiceCount: 0,
          totalRi: 0,
          totalPieces: 0,
          revenue: 0,
          cogs: 0,
          discount: 0,
          paidAtInv: 0,
          profit: 0,
          margin: 0,
          sharePct: 0,
          abcTier: 'C',
          lastOrderDate: '',
          debt: cid ? S.getCustomerDebt(db, cid) : 0,
        };
      }
      return cusMap[key];
    };

    const ensureDay = (iso) => {
      const key = U.toDateInputValue(iso);
      if (!dayMap[key]) {
        dayMap[key] = { dateKey: key, label: U.formatDate(iso), invoices: 0, totalRi: 0, totalPieces: 0, revenue: 0, cogs: 0, profit: 0 };
      }
      return dayMap[key];
    };

    const ensureMonth = (iso) => {
      const d = new Date(iso);
      const y = isNaN(d.getTime()) ? 2026 : d.getFullYear();
      const m = isNaN(d.getTime()) ? 1 : d.getMonth() + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (!monthMap[key]) {
        monthMap[key] = { monthKey: key, label: `T${String(m).padStart(2, '0')}/${String(y).slice(-2)}`, fullLabel: `Tháng ${m}/${y}`, invoices: 0, totalRi: 0, revenue: 0, cogs: 0, profit: 0 };
      }
      return monthMap[key];
    };

    const ensureBrand = (brand) => {
      const b = String(brand || 'KHÁC').toUpperCase();
      if (!brandMap[b]) {
        brandMap[b] = { brand: b, skuSet: new Set(), skuCount: 0, totalRi: 0, totalPieces: 0, revenue: 0, cogs: 0, profit: 0, margin: 0, sharePct: 0 };
      }
      return brandMap[b];
    };

    const ensureRiGroup = (key) => {
      if (!riGroupMap[key]) {
        riGroupMap[key] = {
          key,
          label: RI_GROUP_LABELS[key] || RI_GROUP_LABELS.OTHER,
          skuSet: new Set(),
          skuCount: 0,
          totalRi: 0,
          totalPieces: 0,
          revenue: 0,
          sharePct: 0,
          avgUnitPrice: 0,
        };
      }
      return riGroupMap[key];
    };

    for (const inv of validInvoices) {
      const itemsSum = (inv.items || []).reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);
      const extraDisc = Number(inv.extraDiscountAmount) || 0;
      const invIso = inv.date || inv.createdAt;

      let invMatchedAnyItem = false;
      let invFilteredRev = 0;

      const cRow = ensureCus(inv.customerId, inv.customerName);
      const dRow = ensureDay(invIso);
      const mRow = ensureMonth(invIso);

      for (const it of inv.items || []) {
        const matchedProd = prodLookup[it.productId] || prodByCode[String(it.productCode || '').toUpperCase()];
        const brand = resolveItemBrand(it, matchedProd);
        if (repState.brandFilter !== 'all' && brand !== repState.brandFilter) continue;

        invMatchedAnyItem = true;
        const m = getLinePiecesAndRi(it);
        const unitCost =
          it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0
            ? Number(it.costPrice) || 0
            : matchedProd
            ? Number(matchedProd.importPrice) || 0
            : 0;
        if (unitCost <= 0 && m.pieces > 0) {
          missingCostSkus.add(String(it.productCode || it.productName || 'UNKNOWN').toUpperCase());
        }
        const lineCogs = Math.round(m.pieces * unitCost);
        const lineShareExtra = itemsSum > 0 ? Math.round((extraDisc * (Number(it.lineTotal) || 0)) / itemsSum) : 0;
        const lineRev = Math.max(0, (Number(it.lineTotal) || 0) - lineShareExtra);
        const refShop = Number(it.shopPrice || it.unitPrice) || 0;
        const lineDisc = Math.max(0, Math.round(m.pieces * refShop) - lineRev);

        invFilteredRev += lineRev;
        grossSales += lineRev;
        totalDiscount += lineDisc;
        totalCogs += lineCogs;
        totalRiSold += m.ri;
        totalPiecesSold += m.pieces;

        cRow.revenue += lineRev;
        cRow.cogs += lineCogs;
        cRow.discount += lineDisc;
        cRow.totalRi += m.ri;
        cRow.totalPieces += m.pieces;

        dRow.revenue += lineRev;
        dRow.cogs += lineCogs;
        dRow.totalRi += m.ri;
        dRow.totalPieces += m.pieces;

        mRow.revenue += lineRev;
        mRow.cogs += lineCogs;
        mRow.totalRi += m.ri;

        const pRow = ensureProd(it.productId, it.productCode, it.productName, it.unit, brand);
        pRow.soldRi += m.ri;
        pRow.soldQty += m.pieces;
        pRow.revenue += lineRev;
        pRow.cogs += lineCogs;
        pRow.discount += lineDisc;

        const bRow = ensureBrand(brand);
        bRow.skuSet.add(String(it.productCode || '').toUpperCase());
        bRow.totalRi += m.ri;
        bRow.totalPieces += m.pieces;
        bRow.revenue += lineRev;
        bRow.cogs += lineCogs;

        const gKey = resolveRiGroupKey(it.productCode);
        const gRow = ensureRiGroup(gKey);
        gRow.skuSet.add(String(it.productCode || '').toUpperCase());
        gRow.totalRi += m.ri;
        gRow.totalPieces += m.pieces;
        gRow.revenue += lineRev;

        if (!cusBrandMap[cRow.key]) cusBrandMap[cRow.key] = {};
        if (!cusBrandMap[cRow.key][brand]) cusBrandMap[cRow.key][brand] = { ri: 0, revenue: 0 };
        cusBrandMap[cRow.key][brand].ri += m.ri;
        cusBrandMap[cRow.key][brand].revenue += lineRev;
      }

      if (invMatchedAnyItem) {
        matchedInvoiceCount += 1;
        cRow.invoiceCount += 1;
        if (!cRow.lastOrderDate || new Date(invIso) > new Date(cRow.lastOrderDate)) {
          cRow.lastOrderDate = invIso;
        }
        const paidShare =
          repState.brandFilter === 'all'
            ? Number(inv.paidAmount) || 0
            : itemsSum > 0
            ? Math.round(((Number(inv.paidAmount) || 0) * invFilteredRev) / itemsSum)
            : 0;
        paidAtInvoices += paidShare;
        cRow.paidAtInv += paidShare;
        dRow.invoices += 1;
        mRow.invoices += 1;
      }
    }

    // Trừ đi hàng khách trả lại trong kỳ
    for (const ret of validReturns) {
      const retIso = ret.date || ret.createdAt;
      const cRow = ensureCus(ret.customerId, ret.customerName);
      const dRow = ensureDay(retIso);
      const mRow = ensureMonth(retIso);

      for (const it of ret.items || []) {
        const matchedProd = prodLookup[it.productId] || prodByCode[String(it.productCode || '').toUpperCase()];
        const brand = resolveItemBrand(it, matchedProd);
        if (repState.brandFilter !== 'all' && brand !== repState.brandFilter) continue;

        const m = getLinePiecesAndRi(it);
        const lineRetAmt = Number(it.lineTotal) || 0;
        const unitCost =
          it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0
            ? Number(it.costPrice) || 0
            : matchedProd
            ? Number(matchedProd.importPrice) || 0
            : 0;
        const retCogs = Math.round(m.pieces * unitCost);

        totalReturnAmount += lineRetAmt;
        totalCogs -= retCogs;
        totalRiSold -= m.ri;
        totalPiecesSold -= m.pieces;

        cRow.revenue -= lineRetAmt;
        cRow.cogs -= retCogs;
        cRow.totalRi -= m.ri;
        cRow.totalPieces -= m.pieces;

        dRow.revenue -= lineRetAmt;
        dRow.cogs -= retCogs;
        dRow.totalRi -= m.ri;
        dRow.totalPieces -= m.pieces;

        mRow.revenue -= lineRetAmt;
        mRow.cogs -= retCogs;
        mRow.totalRi -= m.ri;

        const pRow = ensureProd(it.productId, it.productCode, it.productName, it.unit, brand);
        pRow.returnedRi += m.ri;
        pRow.returnedQty += m.pieces;
        pRow.revenue -= lineRetAmt;
        pRow.cogs -= retCogs;

        const bRow = ensureBrand(brand);
        bRow.totalRi -= m.ri;
        bRow.totalPieces -= m.pieces;
        bRow.revenue -= lineRetAmt;
        bRow.cogs -= retCogs;

        const gRow = ensureRiGroup(resolveRiGroupKey(it.productCode));
        gRow.totalRi -= m.ri;
        gRow.totalPieces -= m.pieces;
        gRow.revenue -= lineRetAmt;
      }
    }

    const netRevenue = grossSales - totalReturnAmount;
    const grossProfit = netRevenue - totalCogs;
    const grossMargin = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;
    const avgOrderValue = matchedInvoiceCount > 0 ? Math.round(netRevenue / matchedInvoiceCount) : 0;
    const avgRiPerOrder = matchedInvoiceCount > 0 ? Math.round((totalRiSold / matchedInvoiceCount) * 10) / 10 : 0;
    const returnRate = grossSales > 0 ? (totalReturnAmount / grossSales) * 100 : 0;

    const byProduct = Object.values(prodMap)
      .map((p) => {
        p.netRi = Math.round((p.soldRi - p.returnedRi) * 100) / 100;
        p.netQty = Math.round((p.soldQty - p.returnedQty) * 100) / 100;
        p.profit = p.revenue - p.cogs;
        p.margin = p.revenue > 0 ? (p.profit / p.revenue) * 100 : 0;
        return p;
      })
      .sort((a, b) => b.revenue - a.revenue);

    const byCustomer = Object.values(cusMap)
      .filter((c) => c.invoiceCount > 0 || c.revenue !== 0)
      .map((c) => {
        c.totalRi = Math.round(c.totalRi * 100) / 100;
        c.totalPieces = Math.round(c.totalPieces * 100) / 100;
        c.profit = c.revenue - c.cogs;
        c.margin = c.revenue > 0 ? (c.profit / c.revenue) * 100 : 0;
        c.sharePct = netRevenue > 0 ? (c.revenue / netRevenue) * 100 : 0;
        return c;
      })
      .sort((a, b) => b.revenue - a.revenue);

    // Phân hạng ABC theo nguyên lý Pareto (A: Top 80% doanh thu, B: 15% tiếp, C: 5% cuối)
    let cumRev = 0;
    for (let i = 0; i < byCustomer.length; i++) {
      const c = byCustomer[i];
      const prevShare = netRevenue > 0 ? (cumRev / netRevenue) * 100 : 100;
      cumRev += Math.max(0, c.revenue);
      if (i === 0 || prevShare < 80) c.abcTier = 'A';
      else if (prevShare < 95) c.abcTier = 'B';
      else c.abcTier = 'C';
    }

    const byBrand = Object.values(brandMap)
      .map((b) => {
        b.skuCount = b.skuSet.size;
        b.totalRi = Math.max(0, Math.round(b.totalRi * 100) / 100);
        b.totalPieces = Math.max(0, Math.round(b.totalPieces * 100) / 100);
        b.profit = b.revenue - b.cogs;
        b.margin = b.revenue > 0 ? (b.profit / b.revenue) * 100 : 0;
        b.sharePct = netRevenue > 0 ? Math.max(0, (b.revenue / netRevenue) * 100) : 0;
        return b;
      })
      .sort((a, b) => b.revenue - a.revenue);

    const byRiGroup = Object.values(riGroupMap)
      .map((g) => {
        g.skuCount = g.skuSet.size;
        g.totalRi = Math.max(0, Math.round(g.totalRi * 100) / 100);
        g.totalPieces = Math.max(0, Math.round(g.totalPieces * 100) / 100);
        g.sharePct = netRevenue > 0 ? Math.max(0, (g.revenue / netRevenue) * 100) : 0;
        g.avgUnitPrice = g.totalPieces > 0 ? Math.round(g.revenue / g.totalPieces) : 0;
        return g;
      })
      .sort((a, b) => {
        if (a.key === 'OTHER') return 1;
        if (b.key === 'OTHER') return -1;
        return Number(a.key) - Number(b.key);
      });

    const byDay = Object.values(dayMap)
      .filter((d) => d.invoices > 0 || d.revenue !== 0)
      .map((d) => {
        d.totalRi = Math.round(d.totalRi * 100) / 100;
        d.profit = d.revenue - d.cogs;
        return d;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

    const byMonth = Object.values(monthMap)
      .filter((m) => m.invoices > 0 || m.revenue !== 0)
      .map((m) => {
        m.totalRi = Math.round(m.totalRi * 100) / 100;
        m.profit = m.revenue - m.cogs;
        return m;
      })
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey));

    // Quyết định hiển thị biểu đồ xu hướng theo Tháng hay Ngày
    const trendMode = byMonth.length >= 2 || byDay.length > 24 ? 'month' : 'day';
    const trendSeries =
      trendMode === 'month'
        ? byMonth.slice(-14).map((m) => ({ label: m.label, fullLabel: m.fullLabel, revenue: m.revenue, ri: m.totalRi, invoices: m.invoices }))
        : byDay
            .slice(0, 14)
            .reverse()
            .map((d) => ({ label: d.label.slice(0, 5), fullLabel: d.label, revenue: d.revenue, ri: d.totalRi, invoices: d.invoices }));

    // Phân tích công nợ tổng thể
    const receivable = S.getTotalReceivable(db);
    const topDebtors = (db.customers || [])
      .map((c) => {
        const debt = S.getCustomerDebt(db, c.id);
        const cusRevRow = byCustomer.find((x) => x.customerId === c.id);
        return {
          customer: c,
          debt,
          shareDebtPct: receivable.totalDebt > 0 ? (debt / receivable.totalDebt) * 100 : 0,
          overLimit: c.creditLimit > 0 && debt > c.creditLimit,
          periodRevenue: cusRevRow ? cusRevRow.revenue : 0,
          lastOrderDate: cusRevRow ? cusRevRow.lastOrderDate : '',
        };
      })
      .filter((x) => x.debt > 0)
      .sort((a, b) => b.debt - a.debt);

    const totalCollectedApprox = Math.max(paidAtInvoices, debtPaymentsInPeriod);
    const collectionRate = netRevenue > 0 ? Math.min(999, (totalCollectedApprox / netRevenue) * 100) : 0;

    // Top 6 brands cho Ma trận Khách hàng × Hãng
    const matrixBrands = byBrand.slice(0, 6).map((b) => b.brand);
    const matrixRows = byCustomer.slice(0, 15).map((c) => {
      const cells = {};
      for (const b of matrixBrands) {
        cells[b] = (cusBrandMap[c.key] && cusBrandMap[c.key][b]) || { ri: 0, revenue: 0 };
      }
      return { customer: c, cells };
    });

    const periodLabel =
      repState.dateFrom || repState.dateTo
        ? `Kỳ phân tích: ${repState.dateFrom ? U.formatDate(repState.dateFrom) : 'Từ đầu'} đến ${repState.dateTo ? U.formatDate(repState.dateTo) : 'Hiện tại'}`
        : 'Kỳ phân tích: Toàn bộ thời gian';

    return {
      periodLabel,
      invoiceCount: matchedInvoiceCount,
      returnCount: validReturns.length,
      totalRiSold: Math.round(totalRiSold * 100) / 100,
      totalPiecesSold: Math.round(totalPiecesSold * 100) / 100,
      avgOrderValue,
      avgRiPerOrder,
      grossSales,
      totalReturnAmount,
      returnRate,
      netRevenue,
      totalCogs,
      grossProfit,
      grossMargin,
      missingCostCount: missingCostSkus.size,
      totalDiscount,
      paidAtInvoices,
      debtPaymentsInPeriod,
      collectionRate,
      receivable,
      topDebtors,
      activeCustomerCount: byCustomer.length,
      totalCustomersCount: (db.customers || []).length,
      uniqueProductCount: byProduct.length,
      totalProductsCount: (db.products || []).length,
      trendMode,
      trendSeries,
      byBrand,
      byRiGroup,
      matrixBrands,
      matrixRows,
      byProduct,
      byCustomer,
      byDay,
      byMonth,
    };
  }

  function renderReports(container) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const db = App.db;

    if (!repState.initialized) {
      repState.initialized = true;
      applyPreset('month');
      // Nếu tháng hiện tại chưa có hóa đơn nhưng kho có lịch sử (VD: vừa nhập hoadon24/YORI24 năm 2024) -> tự chuyển sang "Tất cả" để hiển thị ngay bảng phân tích!
      const now = new Date();
      const hasThisMonth = (db.invoices || []).some((i) => i.status !== 'draft' && i.status !== 'cancelled' && U.isSameMonth(i.date || i.createdAt, now));
      const hasAnyValid = (db.invoices || []).some((i) => i.status !== 'draft' && i.status !== 'cancelled');
      if (!hasThisMonth && hasAnyValid) {
        applyPreset('all');
      }
    }

    const rep = computeReportData(db);
    const allBrands = Array.from(
      new Set([...U.KNOWN_BRANDS, ...(db.products || []).map((p) => String(p.brand || p.category || 'KHÁC').toUpperCase())])
    );

    container.innerHTML = `
      <!-- Thanh lọc thời gian, Hãng & Khách hàng -->
      <div class="toolbar">
        <div class="toolbar-group">
          <button class="btn ${repState.preset === 'today' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="today">Hôm nay</button>
          <button class="btn ${repState.preset === '7days' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="7days">7 ngày</button>
          <button class="btn ${repState.preset === 'month' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="month">Tháng này</button>
          <button class="btn ${repState.preset === 'last_month' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="last_month">Tháng trước</button>
          <button class="btn ${repState.preset === 'quarter' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="quarter">Quý này</button>
          <button class="btn ${repState.preset === 'year' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="year">Năm nay</button>
          <button class="btn ${repState.preset === 'all' ? 'btn-primary' : 'btn-outline'} btn-xs" data-rep-preset="all">Tất cả</button>
          <input type="date" class="input input-sm" id="rep-from" value="${U.escapeHtml(repState.dateFrom)}" />
          <span class="text-muted">→</span>
          <input type="date" class="input input-sm" id="rep-to" value="${U.escapeHtml(repState.dateTo)}" />
        </div>
        <div class="toolbar-group">
          <select class="select select-sm" id="rep-brand-filter">
            <option value="all">Tất cả Hãng</option>
            ${allBrands.map((b) => `<option value="${U.escapeHtml(b)}" ${repState.brandFilter === b ? 'selected' : ''}>Hãng ${U.escapeHtml(b)}</option>`).join('')}
          </select>
          <select class="select select-sm" id="rep-cus-filter" style="max-width:200px;">
            <option value="all">Tất cả Khách hàng</option>
            ${(db.customers || [])
              .map((c) => `<option value="${c.id}" ${repState.customerFilter === c.id ? 'selected' : ''}>[${U.escapeHtml(c.code)}] ${U.escapeHtml(c.name)}</option>`)
              .join('')}
          </select>
          <button class="btn btn-outline btn-sm" id="btn-rep-csv">Xuất Excel (CSV)</button>
          <button class="btn btn-primary btn-sm" id="btn-rep-print">In phân tích (A4)</button>
        </div>
      </div>

      <!-- 6 Chỉ số tổng hợp cấp điều hành -->
      <div class="grid-3 mb-4">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Doanh thu thuần (sau CK &amp; trả)</span>
            <div class="kpi-icon teal">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value text-primary">${U.formatVND(rep.netRevenue)}</div>
          <div class="kpi-sub"><strong>${rep.invoiceCount}</strong> hóa đơn • TB/đơn: <strong>${U.formatVND(rep.avgOrderValue)}</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tổng sản lượng bán ra (Ri / Cái)</span>
            <div class="kpi-icon blue">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/></svg>
            </div>
          </div>
          <div class="kpi-value">${U.formatQty(rep.totalRiSold)} ri</div>
          <div class="kpi-sub"><strong>${U.formatQty(rep.totalPiecesSold)}</strong> cái • TB: <strong>${U.formatQty(rep.avgRiPerOrder)} ri/đơn</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Chênh lệch / Lợi nhuận gộp</span>
            <div class="kpi-icon ${rep.grossProfit >= 0 ? 'green' : 'red'}">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
            </div>
          </div>
          <div class="kpi-value ${rep.grossProfit >= 0 ? 'text-success' : 'text-danger'}">${U.formatVND(rep.grossProfit)}</div>
          <div class="kpi-sub">
            Tỷ suất: <strong>${rep.grossMargin.toFixed(1)}%</strong> • Giá chuẩn: ${formatCompactMoney(rep.totalCogs)}
            ${rep.missingCostCount > 0 ? `<div class="text-warning" style="font-size:11px; margin-top:2px;">⚠ ${rep.missingCostCount} mẫu chưa nhập Giá chuẩn (lãi tạm tính có thể cao hơn thực tế)</div>` : ''}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tổng công nợ phải thu hiện tại</span>
            <div class="kpi-icon red">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
            </div>
          </div>
          <div class="kpi-value text-danger">${U.formatVND(rep.receivable.totalDebt)}</div>
          <div class="kpi-sub"><strong>${rep.receivable.debtorCount}</strong> khách còn nợ • Thu trong kỳ: <strong>${formatCompactMoney(Math.max(rep.paidAtInvoices, rep.debtPaymentsInPeriod))}</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Trả hàng &amp; Chiết khấu Giá Shop</span>
            <div class="kpi-icon amber">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m19 5-14 14"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>
            </div>
          </div>
          <div class="kpi-value text-warning">${U.formatVND(rep.totalDiscount)}</div>
          <div class="kpi-sub">Phiếu trả: <strong>${rep.returnCount}</strong> (${U.formatVND(rep.totalReturnAmount)} • ${rep.returnRate.toFixed(1)}%)</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Độ phủ Khách sỉ &amp; Mã quần áo</span>
            <div class="kpi-icon teal">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>
            </div>
          </div>
          <div class="kpi-value">${rep.activeCustomerCount} / ${rep.totalCustomersCount} khách</div>
          <div class="kpi-sub">Đã bán <strong>${rep.uniqueProductCount.toLocaleString('vi-VN')}</strong> / ${rep.totalProductsCount.toLocaleString('vi-VN')} mẫu • <strong>${rep.byBrand.length}</strong> hãng</div>
        </div>
      </div>

      <!-- Thanh chuyển 4 Tab báo cáo -->
      <div class="card mb-4">
        <div class="card-header">
          <div class="tabs" id="rep-tabs">
            <button class="tab-btn ${repState.tab === 'summary' ? 'active' : ''}" data-tab="summary">📊 Bảng phân tích tổng hợp</button>
            <button class="tab-btn ${repState.tab === 'products' ? 'active' : ''}" data-tab="products">Chi tiết theo mẫu (${rep.byProduct.length})</button>
            <button class="tab-btn ${repState.tab === 'customers' ? 'active' : ''}" data-tab="customers">Chi tiết theo khách (${rep.byCustomer.length})</button>
            <button class="tab-btn ${repState.tab === 'daily' ? 'active' : ''}" data-tab="daily">Theo ngày (${rep.byDay.length})</button>
          </div>
          <span class="text-muted" style="font-size:12.5px;">${U.escapeHtml(rep.periodLabel)}</span>
        </div>

        ${
          repState.tab === 'summary'
            ? ''
            : `<div class="table-wrap">
                ${repState.tab === 'products' ? renderProductProfitTable(rep) : repState.tab === 'customers' ? renderCustomerProfitTable(rep) : renderDailyProfitTable(rep)}
              </div>`
        }
      </div>

      ${repState.tab === 'summary' ? renderComprehensiveSummaryBody(rep) : ''}
    `;

    // Bind filter & navigation controls
    container.querySelectorAll('[data-rep-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        applyPreset(b.dataset.repPreset);
        repState.prodPage = 1;
        renderReports(container);
      });
    });
    container.querySelector('#rep-from').addEventListener('change', (e) => {
      repState.dateFrom = e.target.value;
      repState.preset = 'custom';
      repState.prodPage = 1;
      renderReports(container);
    });
    container.querySelector('#rep-to').addEventListener('change', (e) => {
      repState.dateTo = e.target.value;
      repState.preset = 'custom';
      repState.prodPage = 1;
      renderReports(container);
    });
    container.querySelector('#rep-brand-filter').addEventListener('change', (e) => {
      repState.brandFilter = e.target.value;
      repState.prodPage = 1;
      renderReports(container);
    });
    container.querySelector('#rep-cus-filter').addEventListener('change', (e) => {
      repState.customerFilter = e.target.value;
      repState.prodPage = 1;
      renderReports(container);
    });
    container.querySelectorAll('#rep-tabs .tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        repState.tab = b.dataset.tab;
        repState.prodPage = 1;
        renderReports(container);
      });
    });
    container.querySelectorAll('[data-rep-page]').forEach((b) => {
      b.addEventListener('click', () => {
        repState.prodPage = parseInt(b.dataset.repPage, 10) || 1;
        renderReports(container);
      });
    });

    // Quick debt actions inside Comprehensive Summary
    container.querySelectorAll('[data-rep-ledger]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.openCustomerLedgerModal(b.dataset.repLedger));
    });
    container.querySelectorAll('[data-rep-pay]').forEach((b) => {
      b.addEventListener('click', () => SiPro.Views.openDebtAdjustModal('payment', b.dataset.repPay));
    });

    container.querySelector('#btn-rep-print').addEventListener('click', () => {
      if (repState.tab === 'summary' && typeof SiPro.Print.buildComprehensiveAnalysisHtml === 'function') {
        const html = SiPro.Print.buildComprehensiveAnalysisHtml(rep, App.db.settings);
        SiPro.Print.openSimplePrintModal('Bảng Phân Tích Tổng Hợp Kinh Doanh Sỉ', html, 'a4');
      } else {
        const printRep = Object.assign({}, rep, { byProduct: rep.byProduct.slice(0, 250) });
        const html = SiPro.Print.buildProfitReportHtml(printRep, App.db.settings);
        SiPro.Print.openSimplePrintModal('Báo cáo Doanh thu & Lợi nhuận', html, 'a4');
      }
    });

    container.querySelector('#btn-rep-csv').addEventListener('click', () => {
      exportReportCsv(rep);
    });
  }

  // =========================================================================
  // TAB 1: BẢNG PHÂN TÍCH TỔNG HỢP ĐA CHIỀU 6.0
  // =========================================================================
  function renderComprehensiveSummaryBody(rep) {
    const U = SiPro.Utils;
    if (rep.invoiceCount === 0 && rep.topDebtors.length === 0) {
      return `
        <div class="card">
          <div class="empty-state">
            <div class="empty-state-title">Chưa có dữ liệu hóa đơn trong kỳ đang lọc</div>
            <div>Hãy chọn nút <strong>"Tất cả"</strong> ở thanh lọc phía trên hoặc lập hóa đơn mới / nhập dữ liệu từ Excel (.xlsm).</div>
          </div>
        </div>
      `;
    }

    const maxTrend = Math.max(1, ...rep.trendSeries.map((x) => Math.max(0, x.revenue)));

    return `
      <!-- 1. Biểu đồ Xu hướng Doanh thu & Sản lượng Ri -->
      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title">1. Xu hướng Doanh thu &amp; Số Ri (${rep.trendMode === 'month' ? 'Theo Tháng' : 'Theo Ngày'})</h3>
            <div class="text-muted" style="font-size:12px;">Di chuột vào từng cột để xem chi tiết doanh thu, số ri và số hóa đơn.</div>
          </div>
          <span class="badge badge-teal">${rep.trendSeries.length} ${rep.trendMode === 'month' ? 'tháng' : 'ngày'} có phát sinh</span>
        </div>
        <div class="card-body">
          ${
            rep.trendSeries.length === 0
              ? '<div class="text-muted text-center" style="padding:20px;">Không có dữ liệu xu hướng trong kỳ lọc.</div>'
              : `<div class="bar-chart" style="height:190px;">
                  ${rep.trendSeries
                    .map((pt) => {
                      const pct = pt.revenue > 0 ? Math.max(8, Math.round((pt.revenue / maxTrend) * 100)) : 3;
                      return `
                        <div class="bar-col" title="${U.escapeHtml(pt.fullLabel)}: ${U.formatVND(pt.revenue)} • ${U.formatQty(pt.ri)} ri • ${pt.invoices} HĐ">
                          <div class="bar-val">${formatCompactMoney(pt.revenue)}</div>
                          <div class="bar-fill" style="height:${pct}%;"></div>
                          <div class="bar-label">${U.escapeHtml(pt.label)}</div>
                          <div style="font-size:10px; color:var(--text-muted);">${U.formatQty(pt.ri)} ri</div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>
      </div>

      <!-- 2. Phân tích theo Hãng & Cơ cấu Đầu mã Size Ri (2 cột) -->
      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">2. Phân tích Tổng hợp theo Hãng (${rep.byBrand.length} hãng)</h3>
            <span class="text-muted" style="font-size:12px;">Xếp hạng theo Doanh thu</span>
          </div>
          <div class="table-wrap">
            <table class="table table-compact">
              <thead>
                <tr>
                  <th>Hãng</th>
                  <th class="text-right">Mã bán</th>
                  <th class="text-right">Số ri / Cái</th>
                  <th class="text-right">Doanh thu &amp; Tỷ trọng</th>
                  <th class="text-right">Lãi gộp</th>
                </tr>
              </thead>
              <tbody>
                ${rep.byBrand
                  .map(
                    (b) => `
                  <tr>
                    <td><span class="badge ${b.brand === 'KHÁC' ? 'badge-gray' : 'badge-teal'}">${U.escapeHtml(b.brand)}</span></td>
                    <td class="text-right num">${b.skuCount}</td>
                    <td class="text-right num">
                      <div class="font-semibold">${U.formatQty(b.totalRi)} ri</div>
                      <div class="text-muted" style="font-size:11px;">${U.formatQty(b.totalPieces)} cái</div>
                    </td>
                    <td class="text-right num" style="min-width:140px;">
                      <div class="font-bold text-primary">${U.formatVND(b.revenue)}</div>
                      <div style="display:flex; align-items:center; gap:6px; justify-content:flex-end; margin-top:2px;">
                        <div style="flex:1; max-width:74px; height:5px; border-radius:99px; background:var(--bg-subtle); overflow:hidden;">
                          <div style="height:100%; width:${Math.min(100, Math.max(2, b.sharePct))}%; background:linear-gradient(90deg, var(--primary), var(--accent));"></div>
                        </div>
                        <span class="text-muted" style="font-size:11px;">${b.sharePct.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td class="text-right num">
                      <div class="font-semibold ${b.profit >= 0 ? 'text-success' : 'text-danger'}">${formatCompactMoney(b.profit)}</div>
                      <div class="text-muted" style="font-size:11px;">${b.margin.toFixed(1)}%</div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">3. Cơ cấu theo Đầu mã Size Ri (1..7)</h3>
            <span class="text-muted" style="font-size:12px;">Nhí vs Đại vs Size lớn</span>
          </div>
          <div class="table-wrap">
            <table class="table table-compact">
              <thead>
                <tr>
                  <th>Nhóm Đầu mã Size Ri</th>
                  <th class="text-right">Số ri</th>
                  <th class="text-right">Tổng cái</th>
                  <th class="text-right">Doanh thu &amp; Tỷ trọng</th>
                  <th class="text-right">Giá TB/cái</th>
                </tr>
              </thead>
              <tbody>
                ${rep.byRiGroup
                  .map(
                    (g) => `
                  <tr>
                    <td>
                      <div class="font-semibold" style="font-size:12.5px;">${U.escapeHtml(g.label)}</div>
                      <div class="text-muted" style="font-size:11px;">${g.skuCount} mã quần áo</div>
                    </td>
                    <td class="text-right num font-bold">${U.formatQty(g.totalRi)}</td>
                    <td class="text-right num">${U.formatQty(g.totalPieces)}</td>
                    <td class="text-right num" style="min-width:132px;">
                      <div class="font-bold text-primary">${formatCompactMoney(g.revenue)}</div>
                      <div style="display:flex; align-items:center; gap:6px; justify-content:flex-end; margin-top:2px;">
                        <div style="flex:1; max-width:66px; height:5px; border-radius:99px; background:var(--bg-subtle); overflow:hidden;">
                          <div style="height:100%; width:${Math.min(100, Math.max(2, g.sharePct))}%; background:linear-gradient(90deg, #38bdf8, #8b5cf6);"></div>
                        </div>
                        <span class="text-muted" style="font-size:11px;">${g.sharePct.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td class="text-right num text-secondary">${U.formatNum(g.avgUnitPrice)}đ</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- 4. Ma trận Phân Tích Tổng Hợp Khách Hàng × Top Hãng + Phân hạng VIP ABC -->
      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title">4. Ma trận Tổng hợp Khách Hàng × Top Hãng &amp; Phân hạng VIP (ABC)</h3>
            <div class="text-muted" style="font-size:12px;">
              <strong>VIP A</strong>: Nhóm khách đóng góp 80% doanh thu • <strong>Hạng B</strong>: 15% tiếp theo • <strong>Hạng C</strong>: 5% còn lại. Mỗi ô hiển thị <strong>Số ri</strong> và doanh thu theo từng Hãng.
            </div>
          </div>
          <span class="badge badge-purple">Top ${rep.matrixRows.length} khách sỉ</span>
        </div>
        <div class="table-wrap">
          ${
            rep.matrixRows.length === 0
              ? '<div class="empty-state" style="padding:22px;">Chưa có dữ liệu ma trận khách hàng.</div>'
              : `<table class="table table-compact">
                  <thead>
                    <tr>
                      <th style="width:48px;">Hạng</th>
                      <th>Khách sỉ / Đại lý</th>
                      <th class="text-right">HĐ</th>
                      ${rep.matrixBrands.map((b) => `<th class="text-right">${U.escapeHtml(b)}</th>`).join('')}
                      <th class="text-right">Tổng Ri</th>
                      <th class="text-right">Tổng Doanh thu</th>
                      <th class="text-right">Công nợ HT</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rep.matrixRows
                      .map(({ customer: c, cells }) => {
                        const tierCls = c.abcTier === 'A' ? 'badge-teal' : c.abcTier === 'B' ? 'badge-blue' : 'badge-gray';
                        return `
                          <tr>
                            <td><span class="badge ${tierCls}">${c.abcTier === 'A' ? 'VIP A' : 'Hạng ' + c.abcTier}</span></td>
                            <td>
                              <div class="font-semibold">${U.escapeHtml(c.name)}</div>
                              <div class="text-muted" style="font-size:11px;">${c.code ? U.escapeHtml(c.code) + ' • ' : ''}Tỷ trọng ${c.sharePct.toFixed(1)}%</div>
                            </td>
                            <td class="text-right num">${c.invoiceCount}</td>
                            ${rep.matrixBrands
                              .map((b) => {
                                const cell = cells[b];
                                if (!cell || (cell.ri === 0 && cell.revenue === 0)) {
                                  return '<td class="text-right text-muted">—</td>';
                                }
                                return `<td class="text-right num">
                                  <div class="font-semibold">${U.formatQty(Math.round(cell.ri * 100) / 100)} ri</div>
                                  <div class="text-muted" style="font-size:10.5px;">${formatCompactMoney(cell.revenue)}</div>
                                </td>`;
                              })
                              .join('')}
                            <td class="text-right num font-bold">${U.formatQty(c.totalRi)}</td>
                            <td class="text-right num font-bold text-primary">${U.formatVND(c.revenue)}</td>
                            <td class="text-right num font-semibold ${c.debt > 0 ? 'text-danger' : 'text-muted'}">${c.debt > 0 ? U.formatVND(c.debt) : '0 ₫'}</td>
                          </tr>
                        `;
                      })
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>

      <!-- 5. Top 10 Mẫu Bán Chạy Nhất & Phân Tích Tập Trung Công Nợ -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">5. Top 10 Mã Hàng Bán Chạy Nhất</h3>
            <span class="text-muted" style="font-size:12px;">Theo Doanh thu ròng</span>
          </div>
          <div class="table-wrap">
            <table class="table table-compact">
              <thead>
                <tr>
                  <th style="width:32px;">#</th>
                  <th>Mã &amp; Tên quần áo</th>
                  <th class="text-right">Số ri / Cái</th>
                  <th class="text-right">Doanh thu</th>
                </tr>
              </thead>
              <tbody>
                ${rep.byProduct
                  .slice(0, 10)
                  .map(
                    (p, i) => `
                  <tr>
                    <td class="font-bold text-muted">${i + 1}</td>
                    <td>
                      <div class="font-semibold" style="font-size:12.5px;"><span class="font-mono text-primary">${U.escapeHtml(p.code)}</span> — ${U.escapeHtml(p.name)}</div>
                      <span class="badge badge-gray" style="font-size:10.5px;">${U.escapeHtml(p.brand)}</span>
                    </td>
                    <td class="text-right num">
                      <div class="font-semibold">${U.formatQty(p.netRi)} ri</div>
                      <div class="text-muted" style="font-size:11px;">${U.formatQty(p.netQty)} cái</div>
                    </td>
                    <td class="text-right num font-bold text-primary">${U.formatVND(p.revenue)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">6. Phân tích &amp; Cảnh báo Công Nợ Phải Thu</h3>
            <span class="badge badge-red">${rep.topDebtors.length} khách nợ</span>
          </div>
          <div class="table-wrap">
            ${
              rep.topDebtors.length === 0
                ? '<div class="empty-state" style="padding:26px;">Tuyệt vời! Hiện không có công nợ tồn đọng.</div>'
                : `<table class="table table-compact">
                    <thead>
                      <tr>
                        <th>Khách hàng</th>
                        <th class="text-right">Công nợ &amp; Tỷ trọng</th>
                        <th class="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${rep.topDebtors
                        .slice(0, 10)
                        .map(
                          (x) => `
                        <tr>
                          <td>
                            <div class="font-semibold">${U.escapeHtml(x.customer.name)} <span class="font-mono text-muted" style="font-size:11px;">(${U.escapeHtml(x.customer.code)})</span></div>
                            <div class="text-muted" style="font-size:11px;">
                              ${x.overLimit ? '<span class="badge badge-red">Vượt hạn mức!</span> ' : ''}
                              ${x.lastOrderDate ? 'Đơn gần nhất: ' + U.formatDate(x.lastOrderDate) : 'Nợ chuyển từ kỳ trước'}
                            </div>
                          </td>
                          <td class="text-right num">
                            <div class="font-bold text-danger">${U.formatVND(x.debt)}</div>
                            <div class="text-muted" style="font-size:11px;">${x.shareDebtPct.toFixed(1)}% tổng nợ</div>
                          </td>
                          <td class="text-right nowrap">
                            <button class="btn btn-soft-primary btn-xs" data-rep-pay="${x.customer.id}">Thu nợ</button>
                            <button class="btn btn-outline btn-xs" data-rep-ledger="${x.customer.id}">Sổ nợ</button>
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
    `;
  }

  function renderProductProfitTable(rep) {
    const U = SiPro.Utils;
    if (rep.byProduct.length === 0) {
      return '<div class="empty-state"><div class="empty-state-title">Chưa có dữ liệu bán hàng trong kỳ này</div><div>Gợi ý: Nếu bạn vừa nhập dữ liệu lịch sử năm trước (VD: 2024), hãy bấm nút <strong>"Tất cả"</strong> ở góc trên để xem toàn bộ!</div></div>';
    }
    const pageSize = 100;
    const totalPages = Math.max(1, Math.ceil(rep.byProduct.length / pageSize));
    if (repState.prodPage > totalPages) repState.prodPage = totalPages;
    const startIdx = (repState.prodPage - 1) * pageSize;
    const slice = rep.byProduct.slice(startIdx, startIdx + pageSize);

    const pagerHtml =
      totalPages > 1
        ? `<div class="flex items-center justify-between gap-2" style="padding:10px 16px; border-top:1px solid var(--border); font-size:12.5px;">
            <span class="text-secondary">Hiển thị ${startIdx + 1}–${Math.min(rep.byProduct.length, startIdx + pageSize)} / ${rep.byProduct.length} mẫu (Trang ${repState.prodPage}/${totalPages})</span>
            <div class="flex gap-1">
              <button type="button" class="btn btn-outline btn-xs" data-rep-page="${Math.max(1, repState.prodPage - 1)}" ${repState.prodPage <= 1 ? 'disabled' : ''}>‹ Trước</button>
              <button type="button" class="btn btn-outline btn-xs" data-rep-page="${Math.min(totalPages, repState.prodPage + 1)}" ${repState.prodPage >= totalPages ? 'disabled' : ''}>Sau ›</button>
            </div>
          </div>`
        : '';

    return `
      <table class="table table-compact">
        <thead>
          <tr>
            <th style="width:42px;">#</th>
            <th style="width:98px;">Mã hàng</th>
            <th>Tên quần áo • Hãng</th>
            <th class="text-right">Số ri / Tổng cái</th>
            <th class="text-right">Doanh thu</th>
            <th class="text-right">Giá chuẩn/vốn</th>
            <th class="text-right">Chênh lệch / Lãi</th>
            <th class="text-right">Tỷ suất</th>
          </tr>
        </thead>
        <tbody>
          ${slice
            .map(
              (p, i) => `
              <tr>
                <td class="text-muted">${startIdx + i + 1}</td>
                <td class="font-mono font-bold text-primary">${U.escapeHtml(p.code)}</td>
                <td>
                  <div class="font-semibold">${U.escapeHtml(p.name)}</div>
                  <span class="badge badge-gray" style="font-size:10.5px;">${U.escapeHtml(p.brand)}</span>
                  ${p.returnedRi > 0 ? `<span class="text-muted" style="font-size:11.5px; margin-left:6px;">Bán ${U.formatQty(p.soldRi)} ri • Trả ${U.formatQty(p.returnedRi)} ri</span>` : ''}
                </td>
                <td class="text-right num">
                  <div class="font-semibold">${U.formatQty(p.netRi)} ri</div>
                  <div class="text-muted" style="font-size:11px;">${U.formatQty(p.netQty)} cái</div>
                </td>
                <td class="text-right num font-semibold">${U.formatVND(p.revenue)}</td>
                <td class="text-right num text-secondary">${U.formatVND(p.cogs)}</td>
                <td class="text-right num font-bold ${p.profit >= 0 ? 'text-success' : 'text-danger'}">${U.formatVND(p.profit)}</td>
                <td class="text-right num"><span class="badge ${p.margin >= 10 ? 'badge-green' : p.margin >= 0 ? 'badge-amber' : 'badge-red'}">${p.margin.toFixed(1)}%</span></td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
      ${pagerHtml}
    `;
  }

  function renderCustomerProfitTable(rep) {
    const U = SiPro.Utils;
    if (rep.byCustomer.length === 0) {
      return '<div class="empty-state"><div class="empty-state-title">Chưa có giao dịch khách hàng trong kỳ này</div></div>';
    }
    return `
      <table class="table table-compact">
        <thead>
          <tr>
            <th style="width:42px;">#</th>
            <th style="width:62px;">Hạng</th>
            <th>Khách hàng / Đại lý</th>
            <th class="text-right">Số HĐ</th>
            <th class="text-right">Tổng ri / cái</th>
            <th class="text-right">Doanh thu (% DT)</th>
            <th class="text-right">Lãi gộp</th>
            <th class="text-right">Công nợ hiện tại</th>
          </tr>
        </thead>
        <tbody>
          ${rep.byCustomer
            .map(
              (c, i) => `
              <tr>
                <td class="text-muted">${i + 1}</td>
                <td><span class="badge ${c.abcTier === 'A' ? 'badge-teal' : c.abcTier === 'B' ? 'badge-blue' : 'badge-gray'}">${c.abcTier === 'A' ? 'VIP A' : c.abcTier}</span></td>
                <td class="font-semibold">${U.escapeHtml(c.name)} ${c.code ? `<span class="font-mono text-muted" style="font-size:11px;">(${U.escapeHtml(c.code)})</span>` : ''}</td>
                <td class="text-right num">${c.invoiceCount}</td>
                <td class="text-right num">
                  <div class="font-semibold">${U.formatQty(c.totalRi)} ri</div>
                  <div class="text-muted" style="font-size:11px;">${U.formatQty(c.totalPieces)} cái</div>
                </td>
                <td class="text-right num">
                  <div class="font-semibold text-primary">${U.formatVND(c.revenue)}</div>
                  <div class="text-muted" style="font-size:11px;">${c.sharePct.toFixed(1)}%</div>
                </td>
                <td class="text-right num font-bold ${c.profit >= 0 ? 'text-success' : 'text-danger'}">${U.formatVND(c.profit)} (${c.margin.toFixed(1)}%)</td>
                <td class="text-right num font-semibold ${c.debt > 0 ? 'text-danger' : 'text-muted'}">${U.formatVND(c.debt)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderDailyProfitTable(rep) {
    const U = SiPro.Utils;
    if (rep.byDay.length === 0) {
      return '<div class="empty-state"><div class="empty-state-title">Chưa có phát sinh theo ngày trong kỳ này</div></div>';
    }
    return `
      <table class="table table-compact">
        <thead>
          <tr>
            <th>Ngày</th>
            <th class="text-right">Số hóa đơn</th>
            <th class="text-right">Tổng số ri</th>
            <th class="text-right">Doanh thu thuần</th>
            <th class="text-right">Giá chuẩn/vốn</th>
            <th class="text-right">Lợi nhuận gộp</th>
          </tr>
        </thead>
        <tbody>
          ${rep.byDay
            .map(
              (d) => `
              <tr>
                <td class="font-semibold">${U.escapeHtml(d.label)}</td>
                <td class="text-right num">${d.invoices}</td>
                <td class="text-right num font-semibold">${U.formatQty(d.totalRi)} ri</td>
                <td class="text-right num font-semibold text-primary">${U.formatVND(d.revenue)}</td>
                <td class="text-right num text-secondary">${U.formatVND(d.cogs)}</td>
                <td class="text-right num font-bold ${d.profit >= 0 ? 'text-success' : 'text-danger'}">${U.formatVND(d.profit)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  function exportReportCsv(rep) {
    const U = SiPro.Utils;
    const App = SiPro.App;
    const lines = [];

    if (repState.tab === 'summary') {
      lines.push(['PHAN TICH TONG HOP KINH DOANH SI', rep.periodLabel].map(U.escapeCsvCell).join(','));
      lines.push(['ChiTieu', 'GiaTri'].join(','));
      lines.push(['Doanh thu thuan (VND)', rep.netRevenue].map(U.escapeCsvCell).join(','));
      lines.push(['So hoa don', rep.invoiceCount].map(U.escapeCsvCell).join(','));
      lines.push(['Tong so ri ban ra', rep.totalRiSold].map(U.escapeCsvCell).join(','));
      lines.push(['Tong so cai ban ra', rep.totalPiecesSold].map(U.escapeCsvCell).join(','));
      lines.push(['Tong gia chuan/von (VND)', rep.totalCogs].map(U.escapeCsvCell).join(','));
      lines.push(['Loi nhuan gop (VND)', rep.grossProfit].map(U.escapeCsvCell).join(','));
      lines.push(['Ty suat lai gop (%)', rep.grossMargin.toFixed(1)].map(U.escapeCsvCell).join(','));
      lines.push(['Tong cong no phai thu hien tai (VND)', rep.receivable.totalDebt].map(U.escapeCsvCell).join(','));
      lines.push('');

      lines.push('--- PHAN TICH THEO HANG ---');
      lines.push(['Hang', 'SoMaBan', 'TongRi', 'TongCai', 'DoanhThu', 'TyTrongPhanTram', 'GiaVon', 'LoiNhuan', 'TySuatLai'].join(','));
      for (const b of rep.byBrand) {
        lines.push([b.brand, b.skuCount, b.totalRi, b.totalPieces, b.revenue, b.sharePct.toFixed(1), b.cogs, b.profit, b.margin.toFixed(1)].map(U.escapeCsvCell).join(','));
      }
      lines.push('');

      lines.push('--- CO CAU DAU MA SIZE RI (1..7) ---');
      lines.push(['NhomSizeRi', 'SoMa', 'TongRi', 'TongCai', 'DoanhThu', 'TyTrongPhanTram', 'DonGiaTB'].join(','));
      for (const g of rep.byRiGroup) {
        lines.push([g.label, g.skuCount, g.totalRi, g.totalPieces, g.revenue, g.sharePct.toFixed(1), g.avgUnitPrice].map(U.escapeCsvCell).join(','));
      }
      lines.push('');

      lines.push('--- PHAN HANG KHACH HANG (ABC) ---');
      lines.push(['HangABC', 'MaKH', 'KhachHang', 'SoHD', 'TongRi', 'TongCai', 'DoanhThu', 'TyTrongPhanTram', 'LoiNhuan', 'CongNoHienTai'].join(','));
      for (const c of rep.byCustomer) {
        lines.push([c.abcTier, c.code, c.name, c.invoiceCount, c.totalRi, c.totalPieces, c.revenue, c.sharePct.toFixed(1), c.profit, c.debt].map(U.escapeCsvCell).join(','));
      }
    } else if (repState.tab === 'customers') {
      lines.push(['HangABC', 'MaKH', 'KhachHang', 'SoHoaDon', 'TongSoRi', 'TongSoCai', 'DoanhThuThuan', 'GiaVon', 'LoiNhuanGop', 'CongNoHienTai'].join(','));
      for (const c of rep.byCustomer) {
        lines.push([c.abcTier, c.code, c.name, c.invoiceCount, c.totalRi, c.totalPieces, c.revenue, c.cogs, c.profit, c.debt].map(U.escapeCsvCell).join(','));
      }
    } else if (repState.tab === 'daily') {
      lines.push(['Ngay', 'SoHoaDon', 'TongSoRi', 'DoanhThuThuan', 'GiaVon', 'LoiNhuanGop'].join(','));
      for (const d of rep.byDay) {
        lines.push([d.label, d.invoices, d.totalRi, d.revenue, d.cogs, d.profit].map(U.escapeCsvCell).join(','));
      }
    } else {
      lines.push(['MaHang', 'TenQuanAo', 'Hang', 'SoRiBanRong', 'TongCaiBanRong', 'DoanhThuThuan', 'GiaVon', 'LoiNhuanGop', 'TySuatLaiPhanTram'].join(','));
      for (const p of rep.byProduct) {
        lines.push([p.code, p.name, p.brand, p.netRi, p.netQty, p.revenue, p.cogs, p.profit, p.margin.toFixed(1)].map(U.escapeCsvCell).join(','));
      }
    }

    U.downloadTextFile(`phan-tich-tong-hop-${repState.tab}-${U.toDateInputValue(new Date())}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8', true);
    App.toast('Đã xuất Bảng phân tích tổng hợp ra file CSV (mở trực tiếp bằng Excel)!', 'success');
  }

  SiPro.Views.renderReports = renderReports;
  SiPro.Views.computeReportData = computeReportData;
})(window);
