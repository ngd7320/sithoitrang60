/**
 * SỉPro - Tiện ích chung (Định dạng tiền tệ, ngày giờ, tìm kiếm tiếng Việt, đọc số tiền, xử lý ảnh & CSV)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNum(value) {
    const n = Number(value) || 0;
    return Math.round(n).toLocaleString('vi-VN');
  }

  function formatVND(value, withSymbol = true) {
    const n = Math.round(Number(value) || 0);
    const formatted = n.toLocaleString('vi-VN');
    return withSymbol ? formatted + ' ₫' : formatted;
  }

  function formatQty(value) {
    const n = Number(value) || 0;
    if (Number.isInteger(n)) return n.toLocaleString('vi-VN');
    return n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  }

  // Dùng cho các ô tiền VND (người dùng có thể gõ 150000 hoặc 150.000 hoặc 150,000)
  function parseMoney(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : 0;
    if (!value) return 0;
    const cleaned = String(value).replace(/[^\d-]/g, '');
    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) ? n : 0;
  }

  // Dùng cho số lượng, phần trăm chiết khấu (hỗ trợ 12.5 hoặc 12,5)
  function parseFloatSafe(value, fallback = 0) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
    if (value === null || value === undefined || value === '') return fallback;
    const cleaned = String(value).trim().replace(',', '.').replace(/[^0-9.-]/g, '');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }

  function normalizeText(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function toDateInputValue(date) {
    const d = date ? new Date(date) : new Date();
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function toDateTimeLocalValue(date) {
    const d = date ? new Date(date) : new Date();
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function isSameDay(isoA, dateB) {
    const a = new Date(isoA);
    const b = new Date(dateB);
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function isSameMonth(isoA, dateB) {
    const a = new Date(isoA);
    const b = new Date(dateB);
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function nextCode(prefix, items, field = 'code', pad = 4) {
    let maxNum = 0;
    const regex = new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$', 'i');
    for (const item of items || []) {
      const m = regex.exec(String(item[field] || '').trim());
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return prefix + String(maxNum + 1).padStart(pad, '0');
  }

  // Đọc số tiền thành chữ tiếng Việt chuẩn cho hóa đơn
  const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  function readTriple(num, fullHundreds) {
    const tram = Math.floor(num / 100);
    const chuc = Math.floor((num % 100) / 10);
    const donvi = num % 10;
    let out = '';

    if (tram > 0 || fullHundreds) {
      out += DIGITS[tram] + ' trăm';
      if (chuc === 0 && donvi > 0) out += ' lẻ';
    }

    if (chuc > 1) {
      out += (out ? ' ' : '') + DIGITS[chuc] + ' mươi';
      if (donvi === 1) out += ' mốt';
      else if (donvi === 4) out += ' tư';
      else if (donvi === 5) out += ' lăm';
      else if (donvi > 0) out += ' ' + DIGITS[donvi];
    } else if (chuc === 1) {
      out += (out ? ' ' : '') + 'mười';
      if (donvi === 5) out += ' lăm';
      else if (donvi > 0) out += ' ' + DIGITS[donvi];
    } else if (donvi > 0) {
      out += (out ? ' ' : '') + DIGITS[donvi];
    }
    return out.trim();
  }

  function docSoTienViet(amount) {
    const n = Math.round(Number(amount) || 0);
    if (n === 0) return 'Không đồng.';
    const isNeg = n < 0;
    let abs = Math.abs(n);
    const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
    const parts = [];
    let groupIdx = 0;

    while (abs > 0) {
      const triple = abs % 1000;
      abs = Math.floor(abs / 1000);
      if (triple > 0) {
        const fullHundreds = abs > 0;
        const text = readTriple(triple, fullHundreds);
        parts.unshift(text + (units[groupIdx] ? ' ' + units[groupIdx] : ''));
      }
      groupIdx++;
    }

    let sentence = (isNeg ? 'Âm ' : '') + parts.join(' ') + ' đồng chẵn.';
    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  }

  function compressImageFile(file, maxSize = 600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        return reject(new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP)'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không thể đọc file hình ảnh'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Tệp hình ảnh không hợp lệ'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxSize || h > maxSize) {
            if (w >= h) {
              h = Math.round((h * maxSize) / w);
              w = maxSize;
            } else {
              w = Math.round((w * maxSize) / h);
              h = maxSize;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8', withBom = false) {
    const data = withBom ? '\uFEFF' + content : content;
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function escapeCsvCell(val) {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function parseCsv(text) {
    const cleaned = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = cleaned.split(/\r?\n/)[0] || '';
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semiCount = (firstLine.match(/;/g) || []).length;
    const delimiter = semiCount > commaCount ? ';' : ',';

    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      const next = cleaned[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(cell.trim());
          cell = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(cell.trim());
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          cell = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(cell.trim());
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    if (cell !== '' || row.length > 0) {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
    }
    return rows;
  }

  function productThumbHtml(product, sizeClass = '') {
    if (product && product.image) {
      return `<div class="prod-thumb ${sizeClass}"><img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name || '')}" loading="lazy" /></div>`;
    }
    return `<div class="prod-thumb ${sizeClass}" title="Chưa có ảnh">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
        <path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>
      </svg>
    </div>`;
  }

  const DEFAULT_RI_PREFIX_MAP = {
    '1': 8,
    '2': 6,
    '3': 5,
    '4': 4,
    '5': 7,
    '6': 10,
    '7': 3,
  };

  const KNOWN_BRANDS = ['SUMI', 'WINBO', 'RONI', 'SURI', 'YORI', 'WINME', 'LSM', 'WK', 'HERO', 'ATO', 'KHÁC'];

  function inferPiecesPerRi(code, settings, fallbackNull = false) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return fallbackNull ? null : 1;
    const first = clean.charAt(0);
    const rules = (settings && settings.riPrefixRules) || DEFAULT_RI_PREFIX_MAP;
    if (rules[first] !== undefined && Number(rules[first]) > 0) {
      return Math.round(Number(rules[first]));
    }
    return fallbackNull ? null : 1;
  }

  function detectBrand(name, code) {
    const n = String(name || '').trim().toUpperCase();
    const c = String(code || '').trim().toUpperCase();
    if (/\bSUMI\b/.test(n) || n.endsWith('SUMI') || /SM\d|SMC\d|SMK\d/.test(c)) return 'SUMI';
    if (/\bRONI\b/.test(n) || n.endsWith('RONI') || /RN\d/.test(c)) return 'RONI';
    if (/\bSURI\b/.test(n) || n.endsWith('SURI')) return 'SURI';
    if (/\bLSM\b/.test(n) || n.endsWith('LSM') || /^6(M|S|MLS)/.test(c)) return 'LSM';
    if (/\bWINME\b/.test(n) || n.endsWith('WINME') || /WM\d|BNL/.test(c)) return 'WINME';
    if (/\bWINBO\b/.test(n) || /\bWB\b/.test(n) || n.endsWith('WB') || /WB\d/.test(c)) return 'WINBO';
    if (/\bYORI\b/.test(n) || n.endsWith('YORI')) return 'YORI';
    if (/\bWK\b/.test(n) || n.endsWith('WK') || /WK\d/.test(c)) return 'WK';
    if (/\bHERO\b/.test(n) || /\bHR\b/.test(n) || /HR/.test(c)) return 'HERO';
    if (/\bATO\b/.test(n) || /ATO/.test(c)) return 'ATO';
    return 'KHÁC';
  }

  function excelSerialToIso(serial) {
    const n = Number(serial);
    if (!Number.isFinite(n) || n < 20000 || n > 100000) return new Date().toISOString();
    const days = Math.floor(n);
    const msInDay = Math.round((n - days) * 86400000);
    const d = new Date(1899, 11, 30, 0, 0, 0, 0);
    d.setDate(d.getDate() + days);
    d.setMilliseconds(msInDay);
    return d.toISOString();
  }

  function roundToStep(value, step) {
    const n = Math.max(0, Number(value) || 0);
    const s = Number(step) || 0;
    if (s <= 1) return Math.round(n);
    return Math.round(n / s) * s;
  }

  function getPricingRule(settings, categoryOrBrand) {
    const cfg = (settings && settings.pricingAutoFill) || { enabled: true, mode: 'amount', value: 10000, roundStep: 1000, categoryRules: {} };
    const key = String(categoryOrBrand || '').trim();
    const upperKey = key.toUpperCase();
    const catRules = cfg.categoryRules || {};
    const catRule =
      (key && catRules[key]) ||
      (upperKey && catRules[upperKey]) ||
      null;
    return {
      enabled: cfg.enabled !== false,
      mode: (catRule && catRule.mode) || cfg.mode || 'amount',
      value: catRule ? Number(catRule.value) || 0 : Number(cfg.value) || 0,
      roundStep: Number(cfg.roundStep) || 0,
      fromCategory: Boolean(catRule),
      categoryName: key,
    };
  }

  function calcShopPriceFromCost(costPrice, rule) {
    const cost = Math.max(0, Math.round(Number(costPrice) || 0));
    if (cost <= 0) return 0;
    const raw =
      rule.mode === 'amount'
        ? cost + Math.max(0, Number(rule.value) || 0)
        : cost * (1 + Math.max(0, Number(rule.value) || 0) / 100);
    return roundToStep(raw, rule.roundStep);
  }

  function calcCostPriceFromShop(shopPrice, rule) {
    const shop = Math.max(0, Math.round(Number(shopPrice) || 0));
    if (shop <= 0) return 0;
    const raw =
      rule.mode === 'amount'
        ? Math.max(0, shop - Math.max(0, Number(rule.value) || 0))
        : shop / (1 + Math.max(0, Number(rule.value) || 0) / 100);
    return roundToStep(raw, rule.roundStep);
  }

  // Tiện ích gắn ô tìm kiếm an toàn cho bộ gõ tiếng Việt (UniKey/EVKey/Telex/VNI) — không làm mất dấu khi đang gõ
  function bindImeSearch(inputEl, onCommit, delayMs = 260) {
    if (!inputEl) return;
    let timer = null;
    let composing = false;
    const commit = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      const val = inputEl.value;
      const selStart = inputEl.selectionStart;
      const selEnd = inputEl.selectionEnd;
      const wasFocused = document.activeElement === inputEl;
      onCommit(val, { selStart, selEnd, wasFocused });
    };
    inputEl.addEventListener('compositionstart', () => {
      composing = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    });
    inputEl.addEventListener('compositionend', () => {
      composing = false;
      if (timer) clearTimeout(timer);
      timer = setTimeout(commit, 90);
    });
    inputEl.addEventListener('input', (e) => {
      if (composing || (e && e.isComposing)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(commit, delayMs);
    });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !composing && !e.isComposing) {
        e.preventDefault();
        commit();
      }
    });
  }

  function restoreInputFocus(container, selector, meta) {
    if (!meta || !meta.wasFocused) return;
    const el = container.querySelector(selector);
    if (!el) return;
    el.focus();
    try {
      const len = el.value.length;
      const s = typeof meta.selStart === 'number' ? Math.min(len, meta.selStart) : len;
      const e = typeof meta.selEnd === 'number' ? Math.min(len, meta.selEnd) : s;
      el.setSelectionRange(s, e);
    } catch (_) {}
  }

  SiPro.Utils = {
    DEFAULT_RI_PREFIX_MAP,
    KNOWN_BRANDS,
    escapeHtml,
    formatNum,
    formatVND,
    formatQty,
    parseMoney,
    parseFloatSafe,
    normalizeText,
    formatDate,
    formatDateTime,
    toDateInputValue,
    toDateTimeLocalValue,
    isSameDay,
    isSameMonth,
    uid,
    nextCode,
    docSoTienViet,
    compressImageFile,
    downloadTextFile,
    escapeCsvCell,
    parseCsv,
    productThumbHtml,
    inferPiecesPerRi,
    detectBrand,
    excelSerialToIso,
    roundToStep,
    getPricingRule,
    calcShopPriceFromCost,
    calcCostPriceFromShop,
    bindImeSearch,
    restoreInputFocus,
  };
})(window);
