/**
 * Sỉ Thời Trang 6.0 - Tầng lưu trữ dữ liệu (Máy chủ cục bộ data/db.json <-> Tự động dự phòng IndexedDB)
 * Chuyên biệt cho bán sỉ quần áo theo RI (Số ri × Cái/ri × Đơn giá), đa hãng & công nợ chuẩn xác.
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  const IDB_NAME = 'SiProWholesaleDB';
  const IDB_STORE = 'kv';
  const IDB_KEY = 'main_db';

  const state = {
    mode: 'detecting', // 'node' | 'powershell' | 'electron' | 'indexeddb'
    serverInfo: null,
    savingPromise: Promise.resolve(),
  };

  function isServerMode() {
    return state.mode === 'node' || state.mode === 'powershell' || state.mode === 'electron';
  }

  function defaultSettings() {
    return {
      shopName: 'YORI KIDS',
      shopTagline: 'Love and joy',
      shopLogo: '',
      shopAddress: '',
      shopPhone: '',
      delivererName: 'Hoa',
      shopBank: '',
      bankId: '',
      bankAccount: '',
      bankAccountName: '',
      bankQrImage: '',
      showQrOnInvoice: false,
      showShopPriceOnInvoice: true,
      invoiceNote: '',
      defaultPrintFormat: 'a5_landscape',
      showDebtOnInvoice: true,
      invoicePrefix: 'HD',
      receiptPrefix: 'PT',
      stockInPrefix: 'PN',
      returnPrefix: 'TH',
      uiTheme: 'light',
      updateManifestUrl: '',
      autoCheckUpdates: true,
      riPrefixRules: {
        '1': 8,
        '2': 6,
        '3': 5,
        '4': 4,
        '5': 7,
        '6': 10,
        '7': 3,
      },
      defaultPricingBase: 'standard', // 'standard' (Giá Chuẩn làm gốc +/- cho khách) | 'shop' (Giá Shop làm gốc trừ CK)
      pricingAutoFill: {
        enabled: true,
        mode: 'amount', // 'amount' (+VNĐ) | 'percent' (+%)
        value: 10000,
        roundStep: 1000,
        categoryRules: {
          SUMI: { mode: 'amount', value: 10000 },
          WINBO: { mode: 'amount', value: 11000 },
          RONI: { mode: 'amount', value: 9000 },
          SURI: { mode: 'amount', value: 10000 },
          YORI: { mode: 'amount', value: 12000 },
          WINME: { mode: 'amount', value: 12000 },
          LSM: { mode: 'amount', value: 7000 },
          WK: { mode: 'amount', value: 10000 },
          HERO: { mode: 'amount', value: 10000 },
          ATO: { mode: 'amount', value: 12000 },
        },
      },
    };
  }

  function createEmptyDb(existingSettings) {
    return {
      version: 2,
      isDemoData: false,
      settings: Object.assign(defaultSettings(), existingSettings || {}),
      products: [],
      customers: [],
      customerDiscounts: [],
      invoices: [],
      debtTransactions: [],
      stockReceipts: [],
      salesReturns: [],
    };
  }

  function makeFashionLookbookSvg(bg1, bg2, silhouettePath, title, subtitle) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="420" viewBox="0 0 360 420">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="360" height="420" fill="url(#g)"/>
      <circle cx="300" cy="64" r="78" fill="rgba(255,255,255,0.12)"/>
      <circle cx="52" cy="240" r="88" fill="rgba(255,255,255,0.08)"/>
      <g transform="translate(88, 34) scale(7.6)" fill="none" stroke="rgba(255,255,255,0.92)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
        ${silhouettePath}
      </g>
      <rect x="20" y="294" width="320" height="104" rx="18" fill="rgba(15,12,26,0.74)"/>
      <text x="36" y="336" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="800" fill="#ffffff">${title}</text>
      <text x="36" y="368" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#f5d0fe">${subtitle}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function createSampleDb() {
    const now = Date.now();
    const day = 24 * 3600 * 1000;
    const isoDaysAgo = (d, h = 9) => {
      const dt = new Date(now - d * day);
      dt.setHours(h, 30, 0, 0);
      return dt.toISOString();
    };

    const SET_PATH = '<path d="M7 3h10l2 5-3 1V12H8V9L5 8l2-5z"/><path d="M8 14h8l1.2 7h-4.2l-1-4-1 4H6.8L8 14z"/>';
    const DRESS_PATH = '<path d="M9 3h6l1 5 4 13H4l4-13 1-5z"/><path d="M9 3a3 3 0 0 0 6 0"/><path d="M8 10h8"/>';
    const TEE_PATH = '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>';

    const products = [
      {
        id: 'prd_1',
        code: '1BTWB401',
        name: 'SN CÁ MẬP ĐẦU BÚA Q DỨT PHỐI WB',
        brand: 'WINBO',
        category: 'WINBO',
        piecesPerRi: 8,
        sizes: 'Size nhí (Ri 8 cái)',
        colors: 'Xanh, Đen, Kem',
        material: 'Cotton 4 chiều',
        unit: 'Cái',
        supplier: 'Xưởng WINBO',
        importPrice: 87000,
        wholesalePrice: 98000,
        image: makeFashionLookbookSvg('#1d4ed8', '#312e81', SET_PATH, '1BTWB401 • WINBO', 'Ri 8 cái • Giá shop 98k'),
        note: 'Đầu mã 1 = 8 cái/ri',
        active: true,
        createdAt: isoDaysAgo(20),
      },
      {
        id: 'prd_2',
        code: '2BTWB401',
        name: 'SN CÁ MẬP ĐẦU BÚA Q DỨT PHỐI WB',
        brand: 'WINBO',
        category: 'WINBO',
        piecesPerRi: 6,
        sizes: 'Size đại (Ri 6 cái)',
        colors: 'Xanh, Đen, Kem',
        material: 'Cotton 4 chiều',
        unit: 'Cái',
        supplier: 'Xưởng WINBO',
        importPrice: 97000,
        wholesalePrice: 108000,
        image: makeFashionLookbookSvg('#2563eb', '#1e1b4b', SET_PATH, '2BTWB401 • WINBO', 'Ri 6 cái • Giá shop 108k'),
        note: 'Đầu mã 2 = 6 cái/ri',
        active: true,
        createdAt: isoDaysAgo(20),
      },
      {
        id: 'prd_3',
        code: '5BTSM6273',
        name: 'BT DAWGS SUMI',
        brand: 'SUMI',
        category: 'SUMI',
        piecesPerRi: 7,
        sizes: 'Size 7 số (Ri 7 cái)',
        colors: 'Đỏ đô, Xám, Trắng',
        material: 'Cotton dày mịn',
        unit: 'Cái',
        supplier: 'Xưởng SUMI',
        importPrice: 107000,
        wholesalePrice: 118000,
        image: makeFashionLookbookSvg('#be185d', '#6d28d9', TEE_PATH, '5BTSM6273 • SUMI', 'Ri 7 cái • Giá shop 118k'),
        note: 'Đầu mã 5 = 7 cái/ri',
        active: true,
        createdAt: isoDaysAgo(18),
      },
      {
        id: 'prd_4',
        code: '2BTSM6273',
        name: 'BT DAWGS SUMI',
        brand: 'SUMI',
        category: 'SUMI',
        piecesPerRi: 6,
        sizes: 'Size đại (Ri 6 cái)',
        colors: 'Đỏ đô, Xám, Trắng',
        material: 'Cotton dày mịn',
        unit: 'Cái',
        supplier: 'Xưởng SUMI',
        importPrice: 122000,
        wholesalePrice: 133000,
        image: makeFashionLookbookSvg('#db2777', '#7e22ce', TEE_PATH, '2BTSM6273 • SUMI', 'Ri 6 cái • Giá shop 133k'),
        note: 'Đầu mã 2 = 6 cái/ri',
        active: true,
        createdAt: isoDaysAgo(18),
      },
      {
        id: 'prd_5',
        code: '1BG2401',
        name: 'NGỐ MICKEY IN NHUNG YORI',
        brand: 'YORI',
        category: 'YORI',
        piecesPerRi: 8,
        sizes: 'Size nhí 2-9 (Ri 8 cái)',
        colors: 'Hồng, Vàng, Kem',
        material: 'Cotton in nhung',
        unit: 'Cái',
        supplier: 'Xưởng YORI',
        importPrice: 72000,
        wholesalePrice: 84000,
        image: makeFashionLookbookSvg('#ec4899', '#9d174d', SET_PATH, '1BG2401 • YORI', 'Ri 8 cái • Giá shop 84k'),
        note: 'Mẫu bé gái bán chạy',
        active: true,
        createdAt: isoDaysAgo(15),
      },
      {
        id: 'prd_6',
        code: '2BG2401',
        name: 'NGỐ MICKEY IN NHUNG YORI',
        brand: 'YORI',
        category: 'YORI',
        piecesPerRi: 6,
        sizes: 'Size đại 10-15 (Ri 6 cái)',
        colors: 'Hồng, Vàng, Kem',
        material: 'Cotton in nhung',
        unit: 'Cái',
        supplier: 'Xưởng YORI',
        importPrice: 82000,
        wholesalePrice: 94000,
        image: makeFashionLookbookSvg('#f43f5e', '#881337', SET_PATH, '2BG2401 • YORI', 'Ri 6 cái • Giá shop 94k'),
        note: 'Mẫu bé gái bán chạy',
        active: true,
        createdAt: isoDaysAgo(15),
      },
      {
        id: 'prd_7',
        code: '3BWM01',
        name: 'ĐÙI DREW SỌC WINME',
        brand: 'WINME',
        category: 'WINME',
        piecesPerRi: 5,
        sizes: 'Size mẹ / lớn (Ri 5 cái)',
        colors: 'Sọc đen, Sọc xanh',
        material: 'Cotton 2 chiều',
        unit: 'Cái',
        supplier: 'Xưởng WINME',
        importPrice: 125000,
        wholesalePrice: 137000,
        image: makeFashionLookbookSvg('#7c3aed', '#3b0764', SET_PATH, '3BWM01 • WINME', 'Ri 5 cái • Giá shop 137k'),
        note: 'Đầu mã 3 = 5 cái/ri',
        active: true,
        createdAt: isoDaysAgo(12),
      },
      {
        id: 'prd_8',
        code: '6M2403',
        name: 'ĐẦM CÁNH TIÊN M2403 LSM',
        brand: 'LSM',
        category: 'LSM',
        piecesPerRi: 10,
        sizes: 'Ri 10 cái',
        colors: 'Hồng phấn, Trắng kem',
        material: 'Lụa phối tơ',
        unit: 'Cái',
        supplier: 'Xưởng LSM',
        importPrice: 128000,
        wholesalePrice: 135000,
        image: makeFashionLookbookSvg('#d97706', '#78350f', DRESS_PATH, '6M2403 • LSM', 'Ri 10 cái • Giá shop 135k'),
        note: 'Đầu mã 6 = 10 cái/ri',
        active: true,
        createdAt: isoDaysAgo(10),
      },
    ];

    const customers = [
      {
        id: 'cus_1',
        code: 'KHTD',
        name: 'Tuấn Dương',
        phone: '0912 345 678',
        address: 'Chợ An Đông, TP. HCM',
        pricingBase: 'standard', // Áp Giá Chuẩn (kiểu hoadon24)
        defaultDiscountType: 'amount',
        defaultDiscount: 0,
        brandAdjustments: {},
        discountLevels: [
          { id: 'lvl_td1', name: 'Giá chuẩn (+0đ)', discountType: 'markup', value: 0 },
          { id: 'lvl_td2', name: 'Hỗ trợ -1.000đ/cái', discountType: 'amount', value: 1000 },
          { id: 'lvl_td3', name: 'Ôm lô -2.000đ/cái', discountType: 'amount', value: 2000 },
        ],
        creditLimit: 350000000,
        note: 'Khách sỉ lớn áp Giá Chuẩn',
        createdAt: isoDaysAgo(30),
      },
      {
        id: 'cus_2',
        code: 'KHBH',
        name: 'BÔNG HÍ',
        phone: '0987 654 321',
        address: 'Shop Bông Hí • Tân Bình',
        pricingBase: 'shop', // Trừ VNĐ/cái từ Giá Shop (kiểu YORI24)
        defaultDiscountType: 'amount',
        defaultDiscount: 12000,
        brandAdjustments: { YORI: -12000, WINBO: -12000, WINME: -12000 },
        discountLevels: [
          { id: 'lvl_bh1', name: 'Mức chính (-12k/cái)', discountType: 'amount', value: 12000 },
          { id: 'lvl_bh2', name: 'Lấy nhiều (-14k/cái)', discountType: 'amount', value: 14000 },
          { id: 'lvl_bh3', name: 'Hàng mới (-10k/cái)', discountType: 'amount', value: 10000 },
        ],
        creditLimit: 80000000,
        note: 'Trừ trực tiếp 12.000đ/cái từ Giá Shop',
        createdAt: isoDaysAgo(25),
      },
      {
        id: 'cus_3',
        code: 'KHTA',
        name: 'Thiên An',
        phone: '0903 221 199',
        address: 'TP. Thủ Đức',
        pricingBase: 'standard',
        defaultDiscountType: 'amount',
        defaultDiscount: 0,
        brandAdjustments: { SUMI: 2000, RONI: 2000, SURI: 2000, LSM: 0, KHÁC: 3000 },
        discountLevels: [
          { id: 'lvl_ta1', name: 'SUMI/RONI (+2k)', discountType: 'markup', value: 2000 },
          { id: 'lvl_ta2', name: 'WINBO/Khác (+3k)', discountType: 'markup', value: 3000 },
          { id: 'lvl_ta3', name: 'LSM (+0đ)', discountType: 'markup', value: 0 },
        ],
        creditLimit: 100000000,
        note: 'Nhóm TA/CH/LH: SUMI +2k, LSM +0, Khác +3k',
        createdAt: isoDaysAgo(20),
      },
      {
        id: 'cus_4',
        code: 'KHLT',
        name: 'LIÊN TRIỀU',
        phone: '0938 111 222',
        address: 'Quận 10, TP. HCM',
        pricingBase: 'shop',
        defaultDiscountType: 'amount',
        defaultDiscount: 15000,
        brandAdjustments: {},
        discountLevels: [
          { id: 'lvl_lt1', name: 'Mức VIP (-15k/cái)', discountType: 'amount', value: 15000 },
          { id: 'lvl_lt2', name: 'Ôm lô (-16k/cái)', discountType: 'amount', value: 16000 },
        ],
        creditLimit: 120000000,
        note: 'Trừ 15.000đ/cái từ Giá Shop',
        createdAt: isoDaysAgo(18),
      },
    ];

    const customerDiscounts = [
      { id: 'cd_1', customerId: 'cus_2', productId: 'prd_5', minQty: 5, levelId: 'lvl_bh2', discountType: 'amount', value: 14000, note: 'Từ 5 ri giảm 14k/cái', updatedAt: isoDaysAgo(5) },
      { id: 'cd_2', customerId: 'cus_1', productId: 'prd_3', minQty: 10, levelId: 'lvl_td2', discountType: 'amount', value: 1000, note: 'Từ 10 ri giảm 1k/cái', updatedAt: isoDaysAgo(5) },
    ];

    const invoices = [
      {
        id: 'inv_1',
        code: 'HD0001',
        date: isoDaysAgo(2, 10),
        customerId: 'cus_1',
        customerCode: 'KHTD',
        customerName: 'Tuấn Dương',
        customerPhone: '0912 345 678',
        customerAddress: 'Chợ An Đông, TP. HCM',
        items: [
          {
            productId: 'prd_3',
            productCode: '5BTSM6273',
            productName: 'BT DAWGS SUMI',
            brand: 'SUMI',
            unit: 'Cái',
            ri: 5,
            piecesPerRi: 7,
            totalPieces: 35,
            qty: 5,
            shopPrice: 118000,
            costPrice: 107000,
            unitPrice: 107000,
            discountType: 'amount',
            discountValue: 0,
            discountSource: 'customer_standard',
            discountLabel: 'Áp Giá chuẩn',
            unitDiscount: 11000,
            finalUnitPrice: 107000,
            lineTotal: 3745000,
            variantNote: '',
          },
          {
            productId: 'prd_4',
            productCode: '2BTSM6273',
            productName: 'BT DAWGS SUMI',
            brand: 'SUMI',
            unit: 'Cái',
            ri: 5,
            piecesPerRi: 6,
            totalPieces: 30,
            qty: 5,
            shopPrice: 133000,
            costPrice: 122000,
            unitPrice: 122000,
            discountType: 'amount',
            discountValue: 0,
            discountSource: 'customer_standard',
            discountLabel: 'Áp Giá chuẩn',
            unitDiscount: 11000,
            finalUnitPrice: 122000,
            lineTotal: 3660000,
            variantNote: '',
          },
        ],
        totalRi: 10,
        totalPieces: 65,
        subtotalBeforeDiscount: 7405000,
        itemDiscountTotal: 0,
        extraDiscountPerPiece: 0,
        extraDiscountType: 'amount',
        extraDiscountValue: 0,
        extraDiscountAmount: 0,
        shippingFee: 0,
        grandTotal: 7405000,
        previousDebt: 0,
        paidAmount: 2000000,
        paymentMethod: 'transfer',
        remainingInvoiceAmount: 5405000,
        newTotalDebt: 5405000,
        status: 'printed',
        printCount: 1,
        printedAt: isoDaysAgo(2, 10),
        note: 'Giao chành xe sáng',
        createdAt: isoDaysAgo(2, 10),
        updatedAt: isoDaysAgo(2, 10),
      },
      {
        id: 'inv_2',
        code: 'HD0002',
        date: isoDaysAgo(1, 14),
        customerId: 'cus_2',
        customerCode: 'KHBH',
        customerName: 'BÔNG HÍ',
        customerPhone: '0987 654 321',
        customerAddress: 'Shop Bông Hí • Tân Bình',
        items: [
          {
            productId: 'prd_5',
            productCode: '1BG2401',
            productName: 'NGỐ MICKEY IN NHUNG YORI',
            brand: 'YORI',
            unit: 'Cái',
            ri: 3,
            piecesPerRi: 8,
            totalPieces: 24,
            qty: 3,
            shopPrice: 84000,
            costPrice: 72000,
            unitPrice: 84000,
            discountType: 'amount',
            discountValue: 12000,
            discountSource: 'customer_brand',
            discountLabel: 'Hãng YORI: -12.000đ',
            unitDiscount: 12000,
            finalUnitPrice: 72000,
            lineTotal: 1728000,
            variantNote: '',
          },
          {
            productId: 'prd_6',
            productCode: '2BG2401',
            productName: 'NGỐ MICKEY IN NHUNG YORI',
            brand: 'YORI',
            unit: 'Cái',
            ri: 3,
            piecesPerRi: 6,
            totalPieces: 18,
            qty: 3,
            shopPrice: 94000,
            costPrice: 82000,
            unitPrice: 94000,
            discountType: 'amount',
            discountValue: 12000,
            discountSource: 'customer_brand',
            discountLabel: 'Hãng YORI: -12.000đ',
            unitDiscount: 12000,
            finalUnitPrice: 82000,
            lineTotal: 1476000,
            variantNote: '',
          },
        ],
        totalRi: 6,
        totalPieces: 42,
        subtotalBeforeDiscount: 3708000,
        itemDiscountTotal: 504000,
        extraDiscountPerPiece: 0,
        extraDiscountType: 'amount',
        extraDiscountValue: 0,
        extraDiscountAmount: 0,
        shippingFee: 0,
        grandTotal: 3204000,
        previousDebt: 0,
        paidAmount: 0,
        paymentMethod: 'cash',
        remainingInvoiceAmount: 3204000,
        newTotalDebt: 3204000,
        status: 'saved',
        printCount: 0,
        printedAt: null,
        note: 'Ghi sổ công nợ',
        createdAt: isoDaysAgo(1, 14),
        updatedAt: isoDaysAgo(1, 14),
      },
    ];

    const debtTransactions = [
      {
        id: 'dt_1',
        code: 'HD0001',
        customerId: 'cus_1',
        type: 'invoice',
        amount: 7405000,
        date: isoDaysAgo(2, 10),
        paymentMethod: '',
        refId: 'inv_1',
        refCode: 'HD0001',
        note: 'Hóa đơn bán sỉ HD0001 (10 ri)',
        createdAt: isoDaysAgo(2, 10),
        seq: 1,
      },
      {
        id: 'dt_2',
        code: 'PT0001',
        customerId: 'cus_1',
        type: 'payment',
        amount: -2000000,
        date: isoDaysAgo(2, 10),
        paymentMethod: 'transfer',
        refId: 'inv_1',
        refCode: 'HD0001',
        note: 'Thanh toán ngay theo hóa đơn HD0001',
        createdAt: isoDaysAgo(2, 10),
        seq: 2,
      },
      {
        id: 'dt_3',
        code: 'HD0002',
        customerId: 'cus_2',
        type: 'invoice',
        amount: 3204000,
        date: isoDaysAgo(1, 14),
        paymentMethod: '',
        refId: 'inv_2',
        refCode: 'HD0002',
        note: 'Hóa đơn bán sỉ HD0002 (6 ri)',
        createdAt: isoDaysAgo(1, 14),
        seq: 3,
      },
    ];

    return {
      version: 2,
      isDemoData: true,
      settings: defaultSettings(),
      products,
      customers,
      customerDiscounts,
      invoices,
      debtTransactions,
      stockReceipts: [],
      salesReturns: [],
    };
  }

  // ---------- IndexedDB Fallback Helpers ----------
  function openIdb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) return reject(new Error('IndexedDB không khả dụng'));
      const req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    const db = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, val) {
    const db = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------- Storage Mode Detection & I/O ----------
  async function initStorage() {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      try {
        const res = await fetch('/api/ping', { cache: 'no-store' });
        if (res.ok) {
          const info = await res.json();
          if (info && info.ok) {
            state.mode = info.mode || 'node';
            state.serverInfo = info;
            return state.mode;
          }
        }
      } catch (e) {}
    }
    state.mode = 'indexeddb';
    state.serverInfo = null;
    return state.mode;
  }

  function normalizeDbStructure(raw) {
    const U = SiPro.Utils;
    const base = createEmptyDb();
    if (!raw || typeof raw !== 'object') return base;

    const mergedSettings = Object.assign(defaultSettings(), raw.settings || {}, {
      // Giữ đồng bộ không chèn QR & để trống nội dung chuyển khoản
      showQrOnInvoice: false,
    });
    mergedSettings.riPrefixRules = Object.assign(
      {},
      defaultSettings().riPrefixRules,
      (raw.settings && raw.settings.riPrefixRules) || {}
    );
    mergedSettings.pricingAutoFill = Object.assign(
      defaultSettings().pricingAutoFill,
      (raw.settings && raw.settings.pricingAutoFill) || {}
    );
    mergedSettings.pricingAutoFill.categoryRules = Object.assign(
      {},
      defaultSettings().pricingAutoFill.categoryRules,
      (raw.settings && raw.settings.pricingAutoFill && raw.settings.pricingAutoFill.categoryRules) || {}
    );

    const products = Array.isArray(raw.products)
      ? raw.products.map((p) => {
          const brand = p.brand || (U ? U.detectBrand(p.name, p.code) : p.category || 'KHÁC');
          const ppr =
            p.piecesPerRi !== undefined && Number(p.piecesPerRi) > 0
              ? Math.round(Number(p.piecesPerRi))
              : U
              ? U.inferPiecesPerRi(p.code, mergedSettings)
              : 1;
          return Object.assign({ brand, piecesPerRi: ppr }, p, { brand, piecesPerRi: ppr });
        })
      : [];

    const customers = Array.isArray(raw.customers)
      ? raw.customers.map((c) => {
          const defDisc = Number(c.defaultDiscount) || 0;
          const defType = c.defaultDiscountType || (defDisc > 100 ? 'amount' : 'percent');
          return Object.assign(
            {
              pricingBase: 'shop',
              defaultDiscountType: defType,
              brandAdjustments: {},
              discountLevels: [],
            },
            c,
            {
              defaultDiscountType: defType,
              brandAdjustments: c.brandAdjustments && typeof c.brandAdjustments === 'object' ? c.brandAdjustments : {},
              discountLevels: Array.isArray(c.discountLevels) ? c.discountLevels : [],
            }
          );
        })
      : [];

    const invoices = Array.isArray(raw.invoices)
      ? raw.invoices.map((inv) =>
          Object.assign({}, inv, {
            items: Array.isArray(inv.items) ? inv.items : [],
          })
        )
      : [];

    const debtTransactions = Array.isArray(raw.debtTransactions)
      ? raw.debtTransactions.filter((t) => t && t.customerId)
      : [];

    return {
      version: raw.version || 2,
      isDemoData: Boolean(raw.isDemoData),
      settings: mergedSettings,
      products,
      customers,
      customerDiscounts: Array.isArray(raw.customerDiscounts) ? raw.customerDiscounts : [],
      invoices,
      debtTransactions,
      stockReceipts: Array.isArray(raw.stockReceipts) ? raw.stockReceipts : [],
      salesReturns: Array.isArray(raw.salesReturns) ? raw.salesReturns : [],
    };
  }

  async function loadDb() {
    if (state.mode === 'detecting') {
      await initStorage();
    }

    if (isServerMode()) {
      const res = await fetch('/api/db', { cache: 'no-store' });
      if (!res.ok) throw new Error('Không thể đọc dữ liệu từ máy chủ cục bộ');
      const payload = await res.json();
      if (payload && payload.exists && payload.data) {
        return normalizeDbStructure(payload.data);
      }
      const demo = createSampleDb();
      await saveDb(demo, true);
      return demo;
    }

    try {
      const existing = await idbGet(IDB_KEY);
      if (existing) {
        return normalizeDbStructure(existing);
      }
    } catch (e) {
      try {
        const ls = localStorage.getItem('sipro_db_fallback');
        if (ls) return normalizeDbStructure(JSON.parse(ls));
      } catch (_) {}
    }

    const demo = createSampleDb();
    await saveDb(demo, false);
    return demo;
  }

  function saveDb(db, forceBackup = false) {
    const snapshot = JSON.stringify(db);
    state.savingPromise = state.savingPromise
      .catch(() => {})
      .then(async () => {
        if (isServerMode()) {
          const url = forceBackup ? '/api/db?backup=1' : '/api/db';
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: snapshot,
          });
          if (!res.ok) throw new Error('Lỗi ghi dữ liệu vào ổ cứng');
          return true;
        }
        try {
          await idbSet(IDB_KEY, JSON.parse(snapshot));
        } catch (e) {
          localStorage.setItem('sipro_db_fallback', snapshot);
        }
        return true;
      });
    return state.savingPromise;
  }

  async function uploadImage(dataUrl, prefix = 'mau') {
    if (isServerMode()) {
      try {
        const res = await fetch('/api/upload-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ dataUrl, prefix }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json && json.ok && json.url) return json.url;
        }
      } catch (e) {}
    }
    return dataUrl;
  }

  async function listServerBackups() {
    if (!isServerMode()) return [];
    try {
      const res = await fetch('/api/backups', { cache: 'no-store' });
      if (!res.ok) return [];
      const json = await res.json();
      return (json && json.backups) || [];
    } catch (_) {
      return [];
    }
  }

  async function shutdownServer() {
    if (!isServerMode()) return;
    try {
      await fetch('/api/shutdown', { method: 'POST' });
    } catch (_) {}
  }

  // ---------- Accounting & Debt Ledger Calculations (Single Source of Truth) ----------
  function nextDebtSeq(db) {
    let max = 0;
    for (const t of db.debtTransactions || []) {
      if ((t.seq || 0) > max) max = t.seq;
    }
    return max + 1;
  }

  function sortDebtChronological(a, b) {
    const ta = new Date(a.date || a.createdAt || 0).getTime();
    const tb = new Date(b.date || b.createdAt || 0).getTime();
    if (ta !== tb) return ta - tb;
    const ca = new Date(a.createdAt || 0).getTime();
    const cb = new Date(b.createdAt || 0).getTime();
    if (ca !== cb) return ca - cb;
    return (a.seq || 0) - (b.seq || 0);
  }

  function getCustomerDebt(db, customerId) {
    let total = 0;
    for (const t of db.debtTransactions || []) {
      if (t.customerId === customerId) {
        total += Math.round(Number(t.amount) || 0);
      }
    }
    return total;
  }

  function getCustomerLedger(db, customerId) {
    const list = (db.debtTransactions || [])
      .filter((t) => t.customerId === customerId)
      .slice()
      .sort(sortDebtChronological);

    let running = 0;
    return list.map((tx) => {
      const amt = Math.round(Number(tx.amount) || 0);
      const balanceBefore = running;
      running += amt;
      return Object.assign({}, tx, {
        amount: amt,
        balanceBefore,
        balanceAfter: running,
      });
    });
  }

  function getCustomerStats(db, customerId) {
    const debt = getCustomerDebt(db, customerId);
    let totalBought = 0;
    let totalPaid = 0;
    let invoiceCount = 0;
    let lastOrderAt = null;

    for (const inv of db.invoices || []) {
      if (inv.customerId === customerId && inv.status !== 'draft' && inv.status !== 'cancelled') {
        invoiceCount++;
        totalBought += Math.round(Number(inv.grandTotal) || 0);
        if (!lastOrderAt || new Date(inv.date) > new Date(lastOrderAt)) {
          lastOrderAt = inv.date;
        }
      }
    }

    for (const tx of db.debtTransactions || []) {
      if (tx.customerId === customerId) {
        if (tx.type === 'payment') {
          totalPaid += Math.abs(Math.round(Number(tx.amount) || 0));
        } else if (tx.type === 'payment_refund' || tx.type === 'return_refund') {
          totalPaid -= Math.abs(Math.round(Number(tx.amount) || 0));
        } else if (tx.type === 'sales_return') {
          totalBought -= Math.abs(Math.round(Number(tx.amount) || 0));
        }
      }
    }

    return { debt, totalBought: Math.max(0, totalBought), totalPaid: Math.max(0, totalPaid), invoiceCount, lastOrderAt };
  }

  function getInvoiceReturnSummary(db, invoiceId) {
    let returnedAmountDebt = 0;
    let returnedAmountCash = 0;
    let returnedTotal = 0;
    for (const ret of db.salesReturns || []) {
      if (ret.invoiceId !== invoiceId) continue;
      const amt = Math.max(0, Math.round(Number(ret.totalAmount) || 0));
      returnedTotal += amt;
      if (ret.refundMode === 'cash') returnedAmountCash += amt;
      else returnedAmountDebt += amt;
    }
    return { returnedAmountDebt, returnedAmountCash, returnedTotal };
  }

  function getTotalReceivable(db) {
    let totalDebt = 0;
    let debtorCount = 0;
    for (const cus of db.customers || []) {
      const d = getCustomerDebt(db, cus.id);
      if (d > 0) {
        totalDebt += d;
        debtorCount++;
      }
    }
    return { totalDebt, debtorCount };
  }

  SiPro.Storage = {
    getMode: () => state.mode,
    getServerInfo: () => state.serverInfo,
    isServerMode,
    defaultSettings,
    createEmptyDb,
    createSampleDb,
    normalizeDbStructure,
    initStorage,
    loadDb,
    saveDb,
    uploadImage,
    listServerBackups,
    shutdownServer,
    nextDebtSeq,
    sortDebtChronological,
    getCustomerDebt,
    getCustomerLedger,
    getCustomerStats,
    getInvoiceReturnSummary,
    getTotalReceivable,
  };
})(window);
