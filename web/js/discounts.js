/**
 * Sỉ Thời Trang 6.0 - Động cơ tính Giá & Chiết Khấu Đa Mức Theo Từng Khách Hàng / Hãng / Sản Phẩm
 * Hỗ trợ trọn vẹn cả 2 phương thức vận hành thực tế:
 *  - Chế độ 'shop' (kiểu YORI): Giá Shop - Chiết khấu VNĐ/cái (hoặc %) theo khách / mức CK / sản phẩm
 *  - Chế độ 'standard' (kiểu WINBO/SUMI): Giá Chuẩn +/- VNĐ theo Hãng (SUMI, RONI, SURI, LSM, WINBO...) cho từng khách
 *  - Nhiều mức chiết khấu đặt tên sẵn cho từng khách hàng + bậc số lượng ri/cái + đặt giá riêng từng mẫu
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  function getCustomerLevels(db, customerId) {
    if (!customerId) return [];
    const cus = (db.customers || []).find((c) => c.id === customerId);
    return cus && Array.isArray(cus.discountLevels) ? cus.discountLevels : [];
  }

  function findCustomerLevel(db, customerId, levelId) {
    if (!customerId || !levelId) return null;
    return getCustomerLevels(db, customerId).find((l) => l.id === levelId) || null;
  }

  function formatLevelText(level) {
    const U = SiPro.Utils;
    if (!level) return '';
    let valText = '';
    if (level.discountType === 'amount') {
      valText = `-${U.formatNum(level.value)}đ/cái`;
    } else if (level.discountType === 'markup') {
      const n = Math.round(Number(level.value) || 0);
      valText = (n >= 0 ? '+' : '-') + U.formatNum(Math.abs(n)) + 'đ/cái';
    } else {
      valText = `${level.value}%`;
    }
    return level.name ? `${level.name} (${valText})` : valText;
  }

  function upsertCustomerLevel(db, customerId, { id, name, discountType, value }) {
    const U = SiPro.Utils;
    const cus = (db.customers || []).find((c) => c.id === customerId);
    if (!cus) return null;
    if (!Array.isArray(cus.discountLevels)) cus.discountLevels = [];

    const type = ['amount', 'percent', 'markup'].includes(discountType) ? discountType : 'amount';
    const val =
      type === 'percent'
        ? Math.max(0, Math.min(100, Number(value) || 0))
        : type === 'markup'
        ? Math.round(Number(value) || 0)
        : Math.max(0, Math.round(Number(value) || 0));
    const cleanName = String(name || '').trim() || `Mức ${cus.discountLevels.length + 1}`;

    let target = id ? cus.discountLevels.find((l) => l.id === id) : null;
    if (target) {
      target.name = cleanName;
      target.discountType = type;
      target.value = val;
      for (const r of db.customerDiscounts || []) {
        if (r.customerId === customerId && r.levelId === target.id) {
          r.discountType = type;
          r.value = val;
          r.updatedAt = new Date().toISOString();
        }
      }
      return target;
    }

    const created = {
      id: U.uid('lvl'),
      name: cleanName,
      discountType: type,
      value: val,
    };
    cus.discountLevels.push(created);
    return created;
  }

  function deleteCustomerLevel(db, customerId, levelId) {
    const cus = (db.customers || []).find((c) => c.id === customerId);
    if (!cus || !Array.isArray(cus.discountLevels)) return;
    cus.discountLevels = cus.discountLevels.filter((l) => l.id !== levelId);
    for (const r of db.customerDiscounts || []) {
      if (r.customerId === customerId && r.levelId === levelId) {
        r.levelId = null;
      }
    }
  }

  function getRulesForCustomer(db, customerId) {
    if (!customerId) return [];
    return (db.customerDiscounts || [])
      .filter((r) => r.customerId === customerId)
      .slice()
      .sort((a, b) => {
        if (a.productId !== b.productId) return String(a.productId).localeCompare(String(b.productId));
        return (Number(a.minQty) || 1) - (Number(b.minQty) || 1);
      });
  }

  function getRulesForCustomerProduct(db, customerId, productId) {
    if (!customerId || !productId) return [];
    return (db.customerDiscounts || [])
      .filter((r) => r.customerId === customerId && r.productId === productId)
      .slice()
      .sort((a, b) => (Number(a.minQty) || 1) - (Number(b.minQty) || 1));
  }

  function getEffectiveBasePrice(customer, product, settings) {
    const shopPrice = Math.max(0, Math.round(Number(product && product.wholesalePrice) || 0));
    const stdPrice = Math.max(0, Math.round(Number(product && product.importPrice) || 0));
    const fallbackBase = settings && settings.defaultPricingBase === 'standard' ? 'standard' : 'shop';
    const effectiveMode =
      customer && (customer.pricingBase === 'standard' || customer.pricingBase === 'shop')
        ? customer.pricingBase
        : fallbackBase;

    if (effectiveMode === 'standard') {
      if (stdPrice > 0) {
        return { price: stdPrice, baseType: 'standard', baseLabel: 'Giá chuẩn', shopPrice, stdPrice };
      }
      return { price: shopPrice, baseType: 'standard', baseLabel: 'Giá chuẩn', shopPrice, stdPrice };
    }
    if (shopPrice > 0) {
      return { price: shopPrice, baseType: 'shop', baseLabel: 'Giá shop', shopPrice, stdPrice };
    }
    return { price: stdPrice, baseType: 'shop', baseLabel: 'Giá shop', shopPrice: stdPrice, stdPrice };
  }

  function computeUnitPricing(basePrice, discountType, discountValue) {
    const base = Math.max(0, Math.round(Number(basePrice) || 0));
    const val = Number(discountValue) || 0;

    if (discountType === 'fixed_price') {
      const finalUnitPrice = Math.max(0, Math.round(val));
      const unitDiscount = Math.max(0, base - finalUnitPrice);
      return { unitDiscount, finalUnitPrice };
    }
    if (discountType === 'markup') {
      const delta = Math.round(val);
      const finalUnitPrice = Math.max(0, base + delta);
      const unitDiscount = Math.max(0, base - finalUnitPrice);
      return { unitDiscount, finalUnitPrice };
    }
    if (discountType === 'amount') {
      const unitDiscount = Math.min(base, Math.max(0, Math.round(val)));
      const finalUnitPrice = Math.max(0, base - unitDiscount);
      return { unitDiscount, finalUnitPrice };
    }
    const pct = Math.max(0, Math.min(100, val));
    const unitDiscount = Math.round((base * pct) / 100);
    const finalUnitPrice = Math.max(0, base - unitDiscount);
    return { unitDiscount, finalUnitPrice };
  }

  function getEffectiveRuleValues(db, rule) {
    if (rule && rule.levelId) {
      const lvl = findCustomerLevel(db, rule.customerId, rule.levelId);
      if (lvl) {
        return {
          discountType: lvl.discountType,
          value: Number(lvl.value) || 0,
          levelName: lvl.name,
          levelId: lvl.id,
        };
      }
    }
    return {
      discountType: rule.discountType || 'amount',
      value: Number(rule.value) || 0,
      levelName: '',
      levelId: null,
    };
  }

  function formatRuleLabel(rule, unit, db) {
    const U = SiPro.Utils;
    const eff = db ? getEffectiveRuleValues(db, rule) : { discountType: rule.discountType, value: rule.value, levelName: '' };
    const minQty = Number(rule.minQty) || 1;
    const qtySuffix = minQty > 1 ? ` (≥ ${U.formatQty(minQty)} ri)` : '';
    const prefix = eff.levelName ? `${eff.levelName}: ` : '';
    if (eff.discountType === 'fixed_price') {
      return `Giá riêng ${U.formatNum(eff.value)}đ${qtySuffix}`;
    }
    if (eff.discountType === 'markup') {
      const n = Math.round(Number(eff.value) || 0);
      return `${prefix}${n >= 0 ? '+' : '-'}${U.formatNum(Math.abs(n))}đ/cái${qtySuffix}`;
    }
    if (eff.discountType === 'amount') {
      return `${prefix}-${U.formatNum(eff.value)}đ/cái${qtySuffix}`;
    }
    return `${prefix || 'CK riêng '}${eff.value}%${qtySuffix}`;
  }

  function resolveProductDiscount(db, customerId, product, qty, customBasePrice) {
    const U = SiPro.Utils;
    const customer = (db.customers || []).find((c) => c.id === customerId) || null;
    const baseInfo = getEffectiveBasePrice(customer, product, db && db.settings);
    const basePrice =
      customBasePrice !== undefined && customBasePrice !== null
        ? Math.max(0, Math.round(Number(customBasePrice) || 0))
        : baseInfo.price;

    const q = Math.max(0, Number(qty) || 0);
    const allTiers = getRulesForCustomerProduct(db, customerId, product.id);

    let matchedRule = null;
    let nextTier = null;
    for (const r of allTiers) {
      const mq = Number(r.minQty) || 1;
      if (q >= mq) {
        matchedRule = r;
      } else if (!nextTier) {
        nextTier = r;
      }
    }

    // 1. Ưu tiên cao nhất: Quy tắc chiết khấu riêng gắn cho từng mẫu quần áo
    if (matchedRule) {
      const eff = getEffectiveRuleValues(db, matchedRule);
      const pricing = computeUnitPricing(basePrice, eff.discountType, eff.value);
      return {
        source: 'customer_product',
        baseType: baseInfo.baseType,
        basePrice,
        shopPrice: baseInfo.shopPrice,
        ruleId: matchedRule.id,
        levelId: eff.levelId,
        discountType: eff.discountType,
        discountValue: eff.value,
        unitDiscount: pricing.unitDiscount,
        finalUnitPrice: pricing.finalUnitPrice,
        label: formatRuleLabel(matchedRule, product.unit, db),
        allTiers,
        nextTier,
      };
    }

    // 2. Ưu tiên thứ hai: Điều chỉnh riêng theo Hãng (SUMI, RONI, SURI, LSM, WINBO, YORI, WINME, KHÁC...)
    if (customer && customer.brandAdjustments && typeof customer.brandAdjustments === 'object') {
      const brand = String(product.brand || product.category || U.detectBrand(product.name, product.code) || 'KHÁC')
        .trim()
        .toUpperCase();
      let rawAdj = customer.brandAdjustments[brand];
      let matchedBrand = brand;
      if (rawAdj === undefined || rawAdj === null || rawAdj === '') {
        if (customer.brandAdjustments['KHÁC'] !== undefined && customer.brandAdjustments['KHÁC'] !== null && customer.brandAdjustments['KHÁC'] !== '') {
          rawAdj = customer.brandAdjustments['KHÁC'];
          matchedBrand = 'KHÁC';
        }
      }
      if (rawAdj !== undefined && rawAdj !== null && rawAdj !== '') {
        const adj = Math.round(Number(rawAdj) || 0);
        if (adj < 0) {
          const discAmt = Math.abs(adj);
          const pricing = computeUnitPricing(basePrice, 'amount', discAmt);
          return {
            source: 'customer_brand',
            baseType: baseInfo.baseType,
            basePrice,
            shopPrice: baseInfo.shopPrice,
            ruleId: null,
            levelId: null,
            discountType: 'amount',
            discountValue: discAmt,
            unitDiscount: pricing.unitDiscount,
            finalUnitPrice: pricing.finalUnitPrice,
            label: `Hãng ${matchedBrand}: -${U.formatNum(discAmt)}đ`,
            allTiers,
            nextTier,
          };
        }
        if (adj > 0) {
          const pricing = computeUnitPricing(basePrice, 'markup', adj);
          return {
            source: 'customer_brand',
            baseType: baseInfo.baseType,
            basePrice,
            shopPrice: baseInfo.shopPrice,
            ruleId: null,
            levelId: null,
            discountType: 'markup',
            discountValue: adj,
            unitDiscount: 0,
            finalUnitPrice: pricing.finalUnitPrice,
            label: `Hãng ${matchedBrand}: +${U.formatNum(adj)}đ`,
            allTiers,
            nextTier,
          };
        }
        return {
          source: 'customer_brand',
          baseType: baseInfo.baseType,
          basePrice,
          shopPrice: baseInfo.shopPrice,
          ruleId: null,
          levelId: null,
          discountType: 'amount',
          discountValue: 0,
          unitDiscount: 0,
          finalUnitPrice: basePrice,
          label: `Hãng ${matchedBrand}: ${baseInfo.baseLabel}`,
          allTiers,
          nextTier,
        };
      }
    }

    // 3. Ưu tiên thứ ba: Chiết khấu mặc định của khách hàng (VNĐ/cái kiểu YORI hoặc % CK)
    if (customer) {
      const defVal = Number(customer.defaultDiscount) || 0;
      const defType = customer.defaultDiscountType === 'percent' ? 'percent' : 'amount';
      if (defVal > 0) {
        const pricing = computeUnitPricing(basePrice, defType, defVal);
        return {
          source: 'customer_default',
          baseType: baseInfo.baseType,
          basePrice,
          shopPrice: baseInfo.shopPrice,
          ruleId: null,
          levelId: null,
          discountType: defType,
          discountValue: defVal,
          unitDiscount: pricing.unitDiscount,
          finalUnitPrice: pricing.finalUnitPrice,
          label: defType === 'percent' ? `CK mặc định ${defVal}%` : `Trừ đơn giá -${U.formatNum(defVal)}đ`,
          allTiers,
          nextTier,
        };
      }
      if (baseInfo.baseType === 'standard') {
        return {
          source: 'customer_standard',
          baseType: 'standard',
          basePrice,
          shopPrice: baseInfo.shopPrice,
          ruleId: null,
          levelId: null,
          discountType: 'amount',
          discountValue: 0,
          unitDiscount: Math.max(0, baseInfo.shopPrice - basePrice),
          finalUnitPrice: basePrice,
          label: 'Áp Giá chuẩn',
          allTiers,
          nextTier,
        };
      }
    }

    return {
      source: 'none',
      baseType: baseInfo.baseType,
      basePrice,
      shopPrice: baseInfo.shopPrice,
      ruleId: null,
      levelId: null,
      discountType: 'amount',
      discountValue: 0,
      unitDiscount: 0,
      finalUnitPrice: basePrice,
      label: baseInfo.baseType === 'standard' ? 'Giá chuẩn' : 'Giá shop',
      allTiers,
      nextTier,
    };
  }

  function upsertRule(db, { id, customerId, productId, minQty, levelId, discountType, value, note }) {
    const U = SiPro.Utils;
    const mq = Math.max(1, Number(minQty) || 1);
    let type = ['percent', 'amount', 'markup', 'fixed_price'].includes(discountType) ? discountType : 'amount';
    let val = type === 'markup' ? Math.round(Number(value) || 0) : Math.max(0, Number(value) || 0);
    let resolvedLevelId = levelId || null;

    if (resolvedLevelId) {
      const lvl = findCustomerLevel(db, customerId, resolvedLevelId);
      if (lvl) {
        type = lvl.discountType;
        val = Number(lvl.value) || 0;
      } else {
        resolvedLevelId = null;
      }
    }

    if (id) {
      const existing = db.customerDiscounts.find((r) => r.id === id);
      if (existing) {
        existing.minQty = mq;
        existing.levelId = resolvedLevelId;
        existing.discountType = type;
        existing.value = val;
        existing.note = (note || '').trim();
        existing.updatedAt = new Date().toISOString();
        return existing;
      }
    }

    const sameTier = db.customerDiscounts.find(
      (r) => r.customerId === customerId && r.productId === productId && (Number(r.minQty) || 1) === mq
    );
    if (sameTier) {
      sameTier.levelId = resolvedLevelId;
      sameTier.discountType = type;
      sameTier.value = val;
      if (note !== undefined) sameTier.note = (note || '').trim();
      sameTier.updatedAt = new Date().toISOString();
      return sameTier;
    }

    const created = {
      id: U.uid('cd'),
      customerId,
      productId,
      minQty: mq,
      levelId: resolvedLevelId,
      discountType: type,
      value: val,
      note: (note || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    db.customerDiscounts.push(created);
    return created;
  }

  function assignQuickLevelToProduct(db, customerId, productId, levelId) {
    if (!levelId) {
      db.customerDiscounts = (db.customerDiscounts || []).filter(
        (r) => !(r.customerId === customerId && r.productId === productId && (Number(r.minQty) || 1) === 1)
      );
      return null;
    }
    const lvl = findCustomerLevel(db, customerId, levelId);
    if (!lvl) return null;
    return upsertRule(db, {
      customerId,
      productId,
      minQty: 1,
      levelId: lvl.id,
      discountType: lvl.discountType,
      value: lvl.value,
      note: lvl.name,
    });
  }

  function deleteRule(db, ruleId) {
    db.customerDiscounts = (db.customerDiscounts || []).filter((r) => r.id !== ruleId);
  }

  function copyRulesBetweenCustomers(db, fromCustomerId, toCustomerId, replaceExisting = false) {
    if (!fromCustomerId || !toCustomerId || fromCustomerId === toCustomerId) return 0;
    const fromCus = (db.customers || []).find((c) => c.id === fromCustomerId);
    const toCus = (db.customers || []).find((c) => c.id === toCustomerId);
    if (!fromCus || !toCus) return 0;

    if (replaceExisting) {
      db.customerDiscounts = db.customerDiscounts.filter((r) => r.customerId !== toCustomerId);
      toCus.discountLevels = [];
      toCus.brandAdjustments = {};
    }

    // Chép chế độ giá & quy tắc theo hãng
    toCus.pricingBase = fromCus.pricingBase || 'shop';
    toCus.defaultDiscountType = fromCus.defaultDiscountType || 'amount';
    toCus.defaultDiscount = Number(fromCus.defaultDiscount) || 0;
    toCus.brandAdjustments = Object.assign({}, toCus.brandAdjustments || {}, fromCus.brandAdjustments || {});

    const levelMap = {};
    for (const lvl of fromCus.discountLevels || []) {
      const existingSame = (toCus.discountLevels || []).find(
        (x) => x.name === lvl.name && x.discountType === lvl.discountType && Number(x.value) === Number(lvl.value)
      );
      if (existingSame) {
        levelMap[lvl.id] = existingSame.id;
      } else {
        const createdLvl = upsertCustomerLevel(db, toCustomerId, {
          name: lvl.name,
          discountType: lvl.discountType,
          value: lvl.value,
        });
        if (createdLvl) levelMap[lvl.id] = createdLvl.id;
      }
    }

    const sourceRules = getRulesForCustomer(db, fromCustomerId);
    let count = 0;
    for (const r of sourceRules) {
      const eff = getEffectiveRuleValues(db, r);
      upsertRule(db, {
        customerId: toCustomerId,
        productId: r.productId,
        minQty: r.minQty,
        levelId: r.levelId && levelMap[r.levelId] ? levelMap[r.levelId] : null,
        discountType: eff.discountType,
        value: eff.value,
        note: r.note,
      });
      count++;
    }
    return count;
  }

  SiPro.Discounts = {
    getCustomerLevels,
    findCustomerLevel,
    formatLevelText,
    upsertCustomerLevel,
    deleteCustomerLevel,
    getRulesForCustomer,
    getRulesForCustomerProduct,
    getEffectiveBasePrice,
    getEffectiveRuleValues,
    computeUnitPricing,
    formatRuleLabel,
    resolveProductDiscount,
    upsertRule,
    assignQuickLevelToProduct,
    deleteRule,
    copyRulesBetweenCustomers,
  };
})(window);
