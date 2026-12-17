/**
 * SỉPro 6.0 - Bộ điều khiển chính (Router, Giao diện Quantum/Spatial 6.0, Command Palette Ctrl+K, Modal Stack, Lưu tự động)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  const ROUTES = {
    dashboard: {
      title: 'Tổng quan Kho Sỉ Thời Trang',
      subtitle: 'Theo dõi doanh thu, số ri bán ra, hóa đơn bán sỉ quần áo và công nợ khách hàng',
      render: (el) => SiPro.Views.renderDashboard(el),
    },
    pos: {
      title: 'Lập hóa đơn sỉ theo Ri',
      subtitle: 'Gõ mã hàng tự suy Cái/ri (1→8, 2→6...), tự áp Giá Chuẩn theo Hãng hoặc trừ CK Giá Shop, in chuẩn A5 Ngang',
      render: (el) => SiPro.Views.renderPos(el),
    },
    invoices: {
      title: 'Hóa đơn đã lưu - đã in',
      subtitle: 'Xem lại hóa đơn bán sỉ, in lại A5 Ngang / A4 / K80, xuất TONGHOADON, lặp đơn và nhận trả hàng',
      render: (el) => SiPro.Views.renderInvoices(el),
    },
    products: {
      title: 'List Hàng Quần Áo & Giá Chuẩn / Giá Shop',
      subtitle: 'Đầu mã 1..7 tự điền Cái/ri, tự nhận Hãng (SUMI/WINBO/YORI...), nhập trực tiếp từ Excel (.xlsm)',
      render: (el) => SiPro.Views.renderProducts(el),
    },
    customers: {
      title: 'Khách sỉ / Đại lý',
      subtitle: 'Quản lý khách sỉ, quy tắc giá theo Hãng (WINBO/SUMI) hoặc trừ VNĐ từ Giá Shop (YORI) và công nợ',
      render: (el) => SiPro.Views.renderCustomers(el),
    },
    discounts: {
      title: 'Bảng Giá & Chiết Khấu Theo Khách',
      subtitle: 'Chỉnh cộng/trừ giá theo Hãng, tạo nhiều mức chiết khấu riêng cho từng khách & áp dụng theo từng mẫu',
      render: (el) => SiPro.Views.renderDiscounts(el),
    },
    debt: {
      title: 'Quản lý công nợ khách sỉ',
      subtitle: 'Theo dõi số dư nợ từng khách, thêm cộng nợ, thu tiền thanh toán và in đối chiếu A4',
      render: (el) => SiPro.Views.renderDebt(el),
    },
    reports: {
      title: 'Phân tích tổng hợp & Báo cáo Lãi / Lỗ',
      subtitle: 'Thống kê doanh thu, số ri theo Hãng, Đầu mã Size (1..7), Ma trận Khách × Hãng & Công nợ',
      render: (el) => SiPro.Views.renderReports(el),
    },
    guide: {
      title: 'Hướng dẫn sử dụng',
      subtitle: 'Lộ trình 4 bước cho người mới, hướng dẫn thao tác hằng ngày, phím tắt & hỏi đáp nhanh',
      render: (el) => SiPro.Views.renderGuide(el),
    },
    settings: {
      title: 'Cài đặt kho sỉ, Mẫu in & Sao lưu',
      subtitle: 'Tên thương hiệu, Logo hóa đơn, người giao hàng, quy ước Cái/ri, nhập Excel (.xlsm), cập nhật từ xa & sao lưu',
      render: (el) => SiPro.Views.renderSettings(el),
    },
  };

  const modalStack = [];
  let cmdOpen = false;

  const App = {
    db: null,
    currentRoute: 'dashboard',

    async init() {
      const S = SiPro.Storage;
      try {
        await S.initStorage();
        this.db = await S.loadDb();
      } catch (err) {
        console.error('Init error:', err);
        this.db = S.createSampleDb();
      }

      this.applyTheme((this.db.settings && this.db.settings.uiTheme) || 'light');
      this.bindGlobalEvents();
      this.refreshChrome();
      this.navigate('dashboard');
      if (SiPro.Updater && typeof SiPro.Updater.initAutoCheck === 'function') {
        SiPro.Updater.initAutoCheck();
      }
    },

    applyTheme(theme) {
      const mode = theme === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', mode);
      const ico = document.getElementById('theme-toggle-icon');
      const lbl = document.getElementById('theme-toggle-label');
      if (ico && lbl) {
        if (mode === 'dark') {
          ico.textContent = '☀';
          lbl.textContent = 'Sáng';
        } else {
          ico.textContent = '☾';
          lbl.textContent = 'Tối';
        }
      }
    },

    async toggleTheme() {
      const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      const next = cur === 'dark' ? 'light' : 'dark';
      this.applyTheme(next);
      if (this.db && this.db.settings) {
        this.db.settings.uiTheme = next;
        await this.persist();
      }
      this.toast(
        next === 'dark' ? 'Đã bật giao diện Tối Haute-Tech 6.0 (Obsidian)' : 'Đã bật giao diện Sáng Studio 6.0 (Editorial Pearl)',
        'info'
      );
    },

    bindGlobalEvents() {
      document.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.navigate(btn.dataset.nav);
          document.getElementById('sidebar').classList.remove('open');
        });
      });

      document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
      });

      document.getElementById('btn-quick-pos').addEventListener('click', () => {
        this.navigate('pos');
      });

      const guideQuickBtn = document.getElementById('btn-quick-guide');
      if (guideQuickBtn) {
        guideQuickBtn.addEventListener('click', () => this.navigate('guide'));
      }

      const themeBtn = document.getElementById('btn-toggle-theme');
      if (themeBtn) {
        themeBtn.addEventListener('click', () => this.toggleTheme());
      }

      const cmdBtn = document.getElementById('btn-open-cmd');
      if (cmdBtn) {
        cmdBtn.addEventListener('click', () => this.openCommandPalette());
      }

      const updPill = document.getElementById('btn-update-pill');
      if (updPill) {
        updPill.addEventListener('click', () => {
          if (SiPro.Updater) SiPro.Updater.openUpdateModal();
        });
      }

      const exitBtn = document.getElementById('btn-exit-server');
      exitBtn.addEventListener('click', () => {
        this.confirm(
          'Thoát phần mềm Sỉ Thời Trang 6.0?',
          'Dữ liệu đã được lưu an toàn trên ổ cứng. Máy chủ cục bộ sẽ tắt gọn gàng.',
          async () => {
            await this.persist(true);
            await SiPro.Storage.shutdownServer();
            window.close();
            document.body.innerHTML =
              '<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:Segoe UI,Arial;text-align:center;color:#c4b5d6;background:#08070f;"><div><h2 style="color:#faf7ff;">Đã thoát phần mềm Sỉ Thời Trang 6.0 an toàn</h2><p>Bạn có thể đóng cửa sổ này.</p></div></div>';
          }
        );
      });

      // Phím tắt toàn cục: Ctrl+K (Command Palette 6.0), F2 (Hóa đơn mới), Esc (Đóng)
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
          e.preventDefault();
          if (cmdOpen) this.closeCommandPalette();
          else this.openCommandPalette();
          return;
        }
        if (e.key === 'Escape') {
          if (cmdOpen) {
            e.preventDefault();
            this.closeCommandPalette();
          } else if (modalStack.length > 0) {
            e.preventDefault();
            this.closeModal();
          }
        } else if (e.key === 'F2') {
          e.preventDefault();
          this.closeCommandPalette();
          this.navigate('pos');
        }
      });
    },

    // ---------- Command Palette 6.0 (Ctrl+K) ----------
    openCommandPalette() {
      const U = SiPro.Utils;
      const S = SiPro.Storage;
      const root = document.getElementById('cmd-root');
      if (!root) return;
      cmdOpen = true;

      let query = '';
      let activeIdx = 0;

      const buildResults = () => {
        const q = U.normalizeText(query);
        const items = [];

        const actions = [
          { group: 'Thao tác nhanh', title: 'Lập hóa đơn sỉ quần áo mới (theo Ri)', meta: 'Phím F2', run: () => this.navigate('pos') },
          { group: 'Thao tác nhanh', title: '📥 Nhập dữ liệu trực tiếp từ file Excel (.xlsm / .xlsx)', meta: 'hoadon24 / YORI24', run: () => SiPro.ExcelImport.openExcelImportModal() },
          { group: 'Thao tác nhanh', title: '📤 Xuất toàn bộ dữ liệu ra Excel (.xlsx — 5 sheet) & Sao lưu (.json)', meta: 'Xuất dữ liệu', run: () => SiPro.DataExport.openExportModal() },
          { group: 'Thao tác nhanh', title: '🗑 Xóa toàn bộ / Xóa chọn lọc dữ liệu (tự sao lưu trước khi xóa)', meta: 'Xóa dữ liệu', run: () => SiPro.DataExport.openWipeDataModal() },
          { group: 'Thao tác nhanh', title: '⚡ Tạo nhanh bộ Size (Đầu 1-Nhí / 2-Đại / 3-Mẹ / 5-Ri7)', meta: 'List Hàng', run: () => SiPro.Views.openBatchSizeModal() },
          { group: 'Thao tác nhanh', title: 'Thêm mẫu quần áo mới (Tự suy Cái/ri & Giá shop)', meta: 'List Hàng', run: () => SiPro.Views.openProductModal(null) },
          { group: 'Thao tác nhanh', title: 'Ghi nhận khách thanh toán công nợ (Thu nợ)', meta: 'Công nợ', run: () => SiPro.Views.openDebtAdjustModal('payment', null) },
          { group: 'Thao tác nhanh', title: 'Thêm cộng nợ cho khách sỉ', meta: 'Công nợ', run: () => SiPro.Views.openDebtAdjustModal('debt_add', null) },
          { group: 'Thao tác nhanh', title: 'Thêm khách sỉ / đại lý mới', meta: 'Khách sỉ', run: () => SiPro.Views.openCustomerModal(null) },
          { group: 'Thao tác nhanh', title: 'Mở bảng giá theo Hãng & chiết khấu theo khách', meta: 'Chiết khấu', run: () => this.navigate('discounts') },
          { group: 'Thao tác nhanh', title: '📖 Mở Hướng dẫn sử dụng (4 bước cho người mới & hỏi đáp)', meta: 'Hướng dẫn', run: () => this.navigate('guide') },
          { group: 'Thao tác nhanh', title: '📊 Mở Bảng Phân Tích Tổng Hợp (Hãng, Đầu mã Ri, Ma trận Khách × Hãng)', meta: 'Phân tích', run: () => this.navigate('reports') },
          { group: 'Thao tác nhanh', title: '🔄 Kiểm tra & Cập nhật phần mềm từ xa (OTA / File .ZIP)', meta: 'Cập nhật', run: () => SiPro.Updater && SiPro.Updater.openUpdateModal() },
          { group: 'Thao tác nhanh', title: 'Đổi giao diện Sáng Studio 6.0 / Tối Haute-Tech 6.0', meta: 'Giao diện', run: () => this.toggleTheme() },
        ];

        for (const a of actions) {
          if (!q || U.normalizeText(`${a.title} ${a.meta}`).includes(q)) {
            items.push(a);
          }
        }

        // Mẫu quần áo
        const prods = (this.db.products || [])
          .filter((p) => !q || U.normalizeText(`${p.code} ${p.name} ${p.category || ''} ${p.sizes || ''} ${p.colors || ''} ${p.material || ''}`).includes(q))
          .slice(0, q ? 8 : 4);
        for (const p of prods) {
          items.push({
            group: 'Mẫu quần áo (Bấm để sửa mẫu / giá)',
            title: `[${p.code}] ${p.name}${p.sizes ? ' (' + p.sizes + ')' : ''}`,
            meta: `Giá shop: ${U.formatVND(p.wholesalePrice)}`,
            run: () => SiPro.Views.openProductModal(p.id),
          });
        }

        // Khách sỉ / Shop
        const cusList = (this.db.customers || [])
          .filter((c) => !q || U.normalizeText(`${c.code} ${c.name} ${c.phone || ''}`).includes(q))
          .slice(0, q ? 6 : 3);
        for (const c of cusList) {
          const d = S.getCustomerDebt(this.db, c.id);
          items.push({
            group: 'Khách sỉ / Shop (Bấm để lập hóa đơn)',
            title: `[${c.code}] ${c.name}`,
            meta: d > 0 ? `Nợ: ${U.formatVND(d)}` : 'Không có nợ',
            run: () => SiPro.Views.startPosWithCustomer(c.id),
          });
        }

        // Hóa đơn
        const invs = (this.db.invoices || [])
          .filter((i) => !q || U.normalizeText(`${i.code} ${i.customerName} ${i.note || ''}`).includes(q))
          .slice(0, q ? 6 : 3);
        for (const inv of invs) {
          items.push({
            group: 'Hóa đơn đã lưu / in',
            title: `${inv.code} — ${inv.customerName}`,
            meta: `${U.formatVND(inv.grandTotal)} • ${U.formatDate(inv.date)}`,
            run: () => SiPro.Views.openInvoiceDetailModal(inv.id),
          });
        }

        return items;
      };

      root.innerHTML = `
        <div class="cmd-backdrop" id="cmd-backdrop">
          <div class="cmd-box" role="dialog" aria-modal="true">
            <div class="cmd-input-row">
              <svg class="ico text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input type="text" class="cmd-input" id="cmd-search-input" autocomplete="off" placeholder="Tìm sản phẩm, khách hàng, mã hóa đơn hoặc gõ lệnh nhanh..." />
              <span class="cmd-kbd">ESC</span>
            </div>
            <div class="cmd-list" id="cmd-results-list"></div>
          </div>
        </div>
      `;

      const backdrop = root.querySelector('#cmd-backdrop');
      const input = root.querySelector('#cmd-search-input');
      const listEl = root.querySelector('#cmd-results-list');

      let currentItems = [];

      const renderList = () => {
        currentItems = buildResults();
        if (activeIdx >= currentItems.length) activeIdx = Math.max(0, currentItems.length - 1);
        if (currentItems.length === 0) {
          listEl.innerHTML = '<div class="empty-state" style="padding:28px 12px;">Không tìm thấy kết quả phù hợp</div>';
          return;
        }
        let html = '';
        let lastGroup = '';
        currentItems.forEach((it, idx) => {
          if (it.group !== lastGroup) {
            html += `<div class="cmd-group-title">${U.escapeHtml(it.group)}</div>`;
            lastGroup = it.group;
          }
          html += `
            <button type="button" class="cmd-item ${idx === activeIdx ? 'selected' : ''}" data-cmd-idx="${idx}">
              <span class="font-semibold">${U.escapeHtml(it.title)}</span>
              <span class="text-muted nowrap" style="font-size:12px;">${U.escapeHtml(it.meta || '')}</span>
            </button>
          `;
        });
        listEl.innerHTML = html;

        listEl.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const picked = currentItems[parseInt(btn.dataset.cmdIdx, 10)];
            this.closeCommandPalette();
            if (picked && typeof picked.run === 'function') picked.run();
          });
        });
      };

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeCommandPalette();
      });

      input.addEventListener('input', (e) => {
        query = e.target.value;
        activeIdx = 0;
        renderList();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (currentItems.length > 0) {
            activeIdx = (activeIdx + 1) % currentItems.length;
            renderList();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (currentItems.length > 0) {
            activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length;
            renderList();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const picked = currentItems[activeIdx];
          this.closeCommandPalette();
          if (picked && typeof picked.run === 'function') picked.run();
        }
      });

      renderList();
      setTimeout(() => input.focus(), 20);
    },

    closeCommandPalette() {
      cmdOpen = false;
      const root = document.getElementById('cmd-root');
      if (root) root.innerHTML = '';
    },

    refreshChrome() {
      const S = SiPro.Storage;
      const db = this.db;
      if (!db) return;

      const shopName = (db.settings && db.settings.shopName) || 'Sỉ Thời Trang 6.0';
      document.getElementById('sidebar-shop-name').textContent = shopName;
      document.title = `${shopName} — Sỉ Thời Trang 6.0 (Quản Lý Bán Sỉ Quần Áo)`;

      const validInvCount = (db.invoices || []).filter((i) => i.status !== 'cancelled').length;
      document.getElementById('badge-invoices').textContent = validInvCount;
      document.getElementById('badge-products').textContent = (db.products || []).length;
      document.getElementById('badge-customers').textContent = (db.customers || []).length;

      const rec = S.getTotalReceivable(db);
      const debtBadge = document.getElementById('badge-debt');
      debtBadge.textContent = rec.debtorCount;
      debtBadge.classList.toggle('hidden', rec.debtorCount === 0);

      const pill = document.getElementById('storage-status-pill');
      const statusText = document.getElementById('storage-status-text');
      const exitBtn = document.getElementById('btn-exit-server');
      if (S.isServerMode()) {
        pill.classList.remove('offline');
        statusText.textContent = 'Lưu trực tiếp vào ổ cứng';
        exitBtn.classList.remove('hidden');
      } else {
        pill.classList.add('offline');
        statusText.textContent = 'Lưu offline (Trình duyệt)';
        exitBtn.classList.add('hidden');
      }
    },

    navigate(routeKey) {
      if (!ROUTES[routeKey]) routeKey = 'dashboard';
      this.currentRoute = routeKey;
      const route = ROUTES[routeKey];

      document.querySelectorAll('#sidebar-nav .nav-item').forEach((el) => {
        el.classList.toggle('active', el.dataset.nav === routeKey);
      });
      document.getElementById('page-title').textContent = route.title;
      document.getElementById('page-subtitle').textContent = route.subtitle;

      this.renderCurrentView();
    },

    renderCurrentView() {
      const route = ROUTES[this.currentRoute];
      const host = document.getElementById('main-view');
      if (route && host) {
        route.render(host);
      }
      this.refreshChrome();
    },

    async persist(forceBackup = false) {
      const ind = document.getElementById('save-indicator');
      if (ind) {
        ind.textContent = 'Đang lưu...';
        ind.classList.add('saving');
      }
      try {
        await SiPro.Storage.saveDb(this.db, forceBackup);
        if (ind) {
          ind.textContent = 'Đã lưu';
          ind.classList.remove('saving');
        }
      } catch (err) {
        if (ind) {
          ind.textContent = 'Lỗi lưu!';
          ind.classList.add('saving');
        }
        this.toast('Không thể lưu dữ liệu: ' + err.message, 'error');
      }
      this.refreshChrome();
    },

    // ---------- Modal Stack ----------
    openModal({ title, size = 'md', bodyHtml = '', footerHtml = '', onOpen, onClose }) {
      const U = SiPro.Utils;
      const root = document.getElementById('modal-root');
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.style.zIndex = String(100 + modalStack.length * 10);

      backdrop.innerHTML = `
        <div class="modal-dialog modal-${U.escapeHtml(size)}" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3 class="modal-title">${U.escapeHtml(title)}</h3>
            <button type="button" class="btn-icon" data-close-modal title="Đóng (Esc)">✕</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
        </div>
      `;

      root.appendChild(backdrop);
      const entry = { backdrop, onClose };
      modalStack.push(entry);

      backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => this.closeModal());
      });
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeModal();
      });

      if (typeof onOpen === 'function') {
        onOpen(backdrop);
      }
      return backdrop;
    },

    closeModal() {
      const entry = modalStack.pop();
      if (!entry) return;
      if (typeof entry.onClose === 'function') {
        try {
          entry.onClose();
        } catch (_) {}
      }
      if (entry.backdrop && entry.backdrop.parentNode) {
        entry.backdrop.parentNode.removeChild(entry.backdrop);
      }
    },

    confirm(title, message, onConfirm) {
      const U = SiPro.Utils;
      this.openModal({
        title,
        size: 'sm',
        bodyHtml: `<p style="margin:0; line-height:1.55;">${U.escapeHtml(message)}</p>`,
        footerHtml: `
          <button type="button" class="btn btn-outline" data-close-modal>Hủy bỏ</button>
          <button type="button" class="btn btn-danger" id="btn-confirm-yes">Xác nhận</button>
        `,
        onOpen: (modalEl) => {
          modalEl.querySelector('#btn-confirm-yes').addEventListener('click', async () => {
            this.closeModal();
            if (typeof onConfirm === 'function') await onConfirm();
          });
        },
      });
    },

    toast(message, type = 'info') {
      const U = SiPro.Utils;
      const root = document.getElementById('toast-root');
      const el = document.createElement('div');
      el.className = `toast toast-${type}`;
      el.innerHTML = `<span>${U.escapeHtml(message)}</span>`;
      root.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s';
        setTimeout(() => {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 260);
      }, 3400);
    },
  };

  SiPro.App = App;

  document.addEventListener('DOMContentLoaded', () => {
    App.init();
  });
})(window);
