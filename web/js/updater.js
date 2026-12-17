/**
 * Sỉ Thời Trang 6.0 - Trình Cập Nhật Phần Mềm Từ Xa (OTA Auto-Updater & Offline .ZIP Patcher)
 * - Tự động kiểm tra bản mới qua manifest JSON (GitHub Releases / Cloudflare / Web Hosting)
 * - Tải gói cập nhật (.zip), kiểm tra chữ ký SHA-256, tự động sao lưu data/db.json trước khi ghi đè mã nguồn
 * - Tuyệt đối KHÔNG chạm vào thư mục data/ (hóa đơn, khách hàng, công nợ, ảnh sản phẩm luôn an toàn 100%)
 * - Hỗ trợ cập nhật thủ công từ file .zip (gửi qua Zalo cho khách khi không dùng máy chủ web)
 */
(function (global) {
  'use strict';
  const SiPro = (global.SiPro = global.SiPro || {});

  const DEFAULT_MANIFEST_URL = 'https://github.com/ngd7320/sithoitrang60/releases/latest/download/latest.json';

  let localVersionInfo = {
    version: '6.5.0',
    buildDate: '',
    channel: 'stable',
    canAutoUpdate: false,
    defaultManifestUrl: DEFAULT_MANIFEST_URL,
    notes: [],
  };
  let lastCheckResult = null;

  function compareVersions(a, b) {
    const pa = String(a || '0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
    const pb = String(b || '0').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
      const va = pa[i] || 0;
      const vb = pb[i] || 0;
      if (va > vb) return 1;
      if (va < vb) return -1;
    }
    return 0;
  }

  async function loadLocalVersion() {
    if (!SiPro.Storage || !SiPro.Storage.isServerMode()) {
      localVersionInfo.canAutoUpdate = false;
      return localVersionInfo;
    }
    try {
      const res = await fetch('/api/version', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          localVersionInfo = Object.assign({}, localVersionInfo, data);
        }
      }
    } catch (_) {}
    return localVersionInfo;
  }

  function getEffectiveManifestUrl() {
    const st = (SiPro.App && SiPro.App.db && SiPro.App.db.settings) || {};
    return String(st.updateManifestUrl || localVersionInfo.defaultManifestUrl || DEFAULT_MANIFEST_URL).trim();
  }

  function updateTopbarBadge(checkRes) {
    const pill = document.getElementById('btn-update-pill');
    const lbl = document.getElementById('update-pill-label');
    if (!pill || !lbl) return;
    if (checkRes && checkRes.hasUpdate) {
      lbl.textContent = `Bản mới v${checkRes.latestVersion}`;
      pill.classList.remove('hidden');
      pill.title = `Có phiên bản mới v${checkRes.latestVersion} (hiện tại v${checkRes.currentVersion}) — Bấm để xem & cập nhật tự động`;
    } else {
      pill.classList.add('hidden');
    }
  }

  async function checkForUpdates(customUrl, options) {
    const opts = options || {};
    const manifestUrl = String(customUrl !== undefined ? customUrl : getEffectiveManifestUrl()).trim();
    if (!manifestUrl) {
      if (!opts.silent) {
        SiPro.App.toast('Chưa cấu hình Link máy chủ cập nhật (latest.json) trong Cài đặt!', 'warning');
      }
      return null;
    }

    if (!SiPro.Storage.isServerMode()) {
      // Fallback đọc trực tiếp khi chạy file:// (cần host bật CORS)
      const res = await fetch(manifestUrl, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Không tải được manifest (HTTP ${res.status})`);
      const remote = await res.json();
      const result = {
        ok: true,
        currentVersion: localVersionInfo.version,
        latestVersion: String(remote.version || localVersionInfo.version),
        hasUpdate: compareVersions(remote.version, localVersionInfo.version) > 0,
        buildDate: remote.buildDate || '',
        notes: Array.isArray(remote.notes) ? remote.notes : [],
        packageUrl: remote.packageUrl || '',
        installerUrl: remote.installerUrl || '',
        sha256: remote.sha256 || '',
        canAutoUpdate: false,
      };
      lastCheckResult = result;
      updateTopbarBadge(result);
      return result;
    }

    const res = await fetch('/api/update/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ manifestUrl }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (data && data.repoPrivateOrInvalid) {
        throw new Error('Không truy cập được kho GitHub (kho có thể đang để chế độ Riêng tư/Private hoặc sai đường dẫn). Hãy chuyển kho sang Public và chạy DayLenGitHub.bat.');
      }
      throw new Error((data && data.error) || 'Không thể kiểm tra cập nhật từ máy chủ');
    }
    lastCheckResult = data;
    updateTopbarBadge(data);
    return data;
  }

  async function applyRemoteUpdate(info) {
    if (!SiPro.Storage.isServerMode()) {
      throw new Error('Cập nhật tự động 1-click cần mở phần mềm qua biểu tượng đã cài đặt (hoặc MoPhanMemBanSi.bat).');
    }
    if (!info || !info.packageUrl) {
      throw new Error('Manifest cập nhật thiếu đường dẫn tải gói (.zip).');
    }
    // Lưu dữ liệu hiện tại an toàn trước khi cập nhật
    await SiPro.App.persist(true);

    const res = await fetch('/api/update/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageUrl: info.packageUrl,
        sha256: info.sha256 || '',
        targetVersion: info.latestVersion || '',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error((data && data.error) || 'Quá trình cập nhật gặp lỗi');
    }
    return data;
  }

  async function applyLocalZipFile(file) {
    if (!SiPro.Storage.isServerMode()) {
      throw new Error('Cần mở phần mềm từ biểu tượng máy tính (chế độ máy chủ cục bộ) để cập nhật từ file .zip.');
    }
    if (!file) throw new Error('Chưa chọn file gói cập nhật (.zip)');
    await SiPro.App.persist(true);

    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    const zipBase64 = btoa(binary);

    const res = await fetch('/api/update/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zipBase64,
        fileName: file.name,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error((data && data.error) || 'Không thể áp dụng gói cập nhật .zip');
    }
    return data;
  }

  function openUpdateModal(initialResult, autoCheckNow = false) {
    const App = SiPro.App;
    const U = SiPro.Utils;
    const isServer = SiPro.Storage.isServerMode();
    let checkRes = initialResult || lastCheckResult;
    let lastErrorMsg = '';
    const currentUrl = getEffectiveManifestUrl();

    const renderBody = (modalEl) => {
      const statusHost = modalEl.querySelector('#upd-status-host');
      const applyBtn = modalEl.querySelector('#btn-upd-apply');

      if (lastErrorMsg) {
        statusHost.innerHTML = `
          <div class="alert-banner alert-warn" style="display:block; margin-bottom:0;">
            <div class="font-bold text-danger">⚠ Không kiểm tra được bản mới từ máy chủ</div>
            <div class="mt-1" style="font-size:12.5px;">${U.escapeHtml(lastErrorMsg)}</div>
            <div class="text-secondary mt-2" style="font-size:12px;">
              <strong>Gợi ý xử lý:</strong> Kiểm tra kết nối Internet, đảm bảo kho GitHub ở chế độ công khai (Public) và đã chạy <code>DayLenGitHub.bat</code> để phát hành Release. Hoặc dùng mục chọn file <code>SiThoiTrang60_Portable.zip</code> bên dưới để cập nhật ngoại tuyến.
            </div>
          </div>
        `;
        applyBtn.classList.add('hidden');
        return;
      }

      if (!checkRes) {
        statusHost.innerHTML = `
          <div class="summary-box" style="margin-top:0;">
            <div><strong>Phiên bản đang cài:</strong> <span class="badge badge-teal">v${U.escapeHtml(localVersionInfo.version)}</span> ${localVersionInfo.buildDate ? `<span class="text-muted">(${U.escapeHtml(localVersionInfo.buildDate)})</span>` : ''}</div>
            <div class="text-secondary mt-2" style="font-size:12.5px;">
              Nhập đường dẫn <code>latest.json</code> của bạn (GitHub Releases / Web Hosting) rồi bấm <strong>"Kiểm tra bản mới"</strong>, hoặc chọn file <code>SiThoiTrang60_Portable.zip</code> được gửi qua Zalo ở bên dưới để nâng cấp ngay mà vẫn giữ nguyên 100% dữ liệu.
            </div>
          </div>
        `;
        applyBtn.classList.add('hidden');
        return;
      }

      const notesHtml =
        checkRes.notes && checkRes.notes.length
          ? `<ul style="margin:6px 0 0 18px; padding:0; line-height:1.6;">${checkRes.notes.map((n) => `<li>${U.escapeHtml(n)}</li>`).join('')}</ul>`
          : '<div class="text-muted">Cải thiện hiệu năng và sửa lỗi.</div>';

      if (checkRes.hasUpdate) {
        statusHost.innerHTML = `
          <div class="alert-banner alert-teal" style="display:block; margin-bottom:0;">
            <div class="font-bold" style="font-size:14px;">🎉 Đã kết nối mạng — Có phiên bản mới: v${U.escapeHtml(checkRes.latestVersion)} <span class="text-muted font-semibold" style="font-size:12px;">(đang dùng v${U.escapeHtml(checkRes.currentVersion)})</span></div>
            ${checkRes.buildDate ? `<div class="text-muted" style="font-size:12px;">Ngày phát hành: ${U.escapeHtml(checkRes.buildDate)}</div>` : ''}
            <div class="mt-2" style="font-size:12.5px;"><strong>Nội dung nâng cấp:</strong>${notesHtml}</div>
            ${checkRes.sha256 ? `<div class="mt-2 text-muted font-mono" style="font-size:11px; word-break:break-all;">SHA-256: ${U.escapeHtml(checkRes.sha256)}</div>` : ''}
            ${
              !isServer && checkRes.installerUrl
                ? `<div class="mt-2"><a class="btn btn-primary btn-xs" href="${U.escapeHtml(checkRes.installerUrl)}" target="_blank" rel="noopener">Tải file cài đặt (.exe)</a></div>`
                : ''
            }
          </div>
        `;
        applyBtn.classList.toggle('hidden', !isServer || !checkRes.packageUrl);
      } else if (checkRes.releaseNotPublished) {
        statusHost.innerHTML = `
          <div class="alert-banner alert-warn" style="display:block; margin-bottom:0;">
            <div class="font-bold">🌐 Đã kết nối Internet tới GitHub (hiện tại v${U.escapeHtml(checkRes.currentVersion)})</div>
            <div class="text-secondary mt-1" style="font-size:12.5px;">Kho GitHub chưa có bản phát hành Release nào. Để bật cập nhật tự động cho các máy khách hàng, hãy nhấp đúp file <code>DayLenGitHub.bat</code> trong thư mục phần mềm!</div>
          </div>
        `;
        applyBtn.classList.add('hidden');
      } else {
        statusHost.innerHTML = `
          <div class="alert-banner alert-info" style="display:block; margin-bottom:0;">
            <div class="font-bold">✓ Đã kết nối mạng — Bạn đang dùng phiên bản mới nhất (v${U.escapeHtml(checkRes.currentVersion)})!</div>
            <div class="text-secondary mt-1" style="font-size:12.5px;">Hệ thống tự động kiểm tra bản mới mỗi lần mở phần mềm.</div>
          </div>
        `;
        applyBtn.classList.add('hidden');
      }
    };

    const bodyHtml = `
      <div class="form-field mb-3">
        <label class="form-label">Đường dẫn kiểm tra cập nhật từ xa (<code>latest.json</code>)</label>
        <div class="flex gap-2">
          <input type="url" class="input input-sm flex-1 font-mono" id="upd-manifest-url" value="${U.escapeHtml(currentUrl)}" placeholder="https://github.com/.../releases/latest/download/latest.json" />
          <button type="button" class="btn btn-soft-primary btn-sm nowrap" id="btn-upd-check">🔍 Kiểm tra bản mới</button>
        </div>
      </div>

      <div id="upd-status-host" class="mb-3"></div>
      <div id="upd-progress" class="hidden alert-banner alert-warn mb-3"></div>

      <div class="summary-box" style="margin-top:0;">
        <div class="font-bold mb-1" style="font-size:13px;">📦 Hoặc cập nhật nhanh từ file gói <code>.zip</code> (gửi qua Zalo / USB)</div>
        <div class="text-secondary mb-2" style="font-size:12px;">
          Chọn file <code>SiThoiTrang60_Portable.zip</code> bản mới nhất — phần mềm tự sao lưu sổ sách và nâng cấp giao diện + tính năng mà <strong>giữ nguyên 100% hóa đơn, khách hàng, công nợ</strong>.
        </div>
        <div class="flex gap-2 items-center" style="flex-wrap:wrap;">
          <label class="btn btn-outline btn-xs" style="cursor:pointer;">
            <span>Chọn file SiThoiTrang60_Portable.zip...</span>
            <input type="file" id="upd-local-zip" accept=".zip" class="hidden" ${isServer ? '' : 'disabled'} />
          </label>
          ${!isServer ? '<span class="text-muted" style="font-size:11.5px;">(Cần mở app qua biểu tượng đã cài trên Windows)</span>' : ''}
        </div>
      </div>
    `;

    App.openModal({
      title: `Cập nhật phần mềm từ xa — v${localVersionInfo.version}`,
      size: 'md',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
        <button type="button" class="btn btn-primary hidden" id="btn-upd-apply">⚡ Tải &amp; Cập nhật tự động ngay</button>
      `,
      onOpen: (modalEl) => {
        const urlInp = modalEl.querySelector('#upd-manifest-url');
        const checkBtn = modalEl.querySelector('#btn-upd-check');
        const applyBtn = modalEl.querySelector('#btn-upd-apply');
        const progEl = modalEl.querySelector('#upd-progress');
        const localZipInp = modalEl.querySelector('#upd-local-zip');

        renderBody(modalEl);

        const finishSuccess = (res) => {
          progEl.className = 'alert-banner alert-teal mb-3';
          progEl.classList.remove('hidden');
          const restartHint = res.serverChanged
            ? ' (Có cập nhật phần máy chủ nền — hãy bấm "Tải lại ngay", lần mở sau sẽ áp dụng trọn vẹn máy chủ mới)'
            : '';
          progEl.innerHTML = `
            <div>
              <strong>✓ Cập nhật thành công lên v${U.escapeHtml(res.updatedVersion || 'mới')}!</strong>
              Đã sao lưu an toàn dữ liệu trước khi nâng cấp${res.backupFile ? ' (' + U.escapeHtml(res.backupFile) + ')' : ''}.${restartHint}
            </div>
            <button type="button" class="btn btn-primary btn-xs" id="btn-upd-reload-now">Tải lại ngay</button>
          `;
          progEl.querySelector('#btn-upd-reload-now').addEventListener('click', () => {
            window.location.reload();
          });
          updateTopbarBadge(null);
          App.toast(`Cập nhật thành công lên phiên bản v${res.updatedVersion || 'mới'}!`, 'success');
        };

        const runCheck = async () => {
          const url = urlInp.value.trim();
          if (!url) {
            App.toast('Vui lòng nhập link latest.json', 'warning');
            return;
          }
          // Lưu lại link để lần sau tự kiểm tra
          if (App.db && App.db.settings) {
            App.db.settings.updateManifestUrl = url;
            await App.persist();
          }
          lastErrorMsg = '';
          checkBtn.disabled = true;
          checkBtn.textContent = 'Đang kiểm tra...';
          try {
            checkRes = await checkForUpdates(url, { silent: false });
            renderBody(modalEl);
          } catch (err) {
            lastErrorMsg = err.message || 'Không kết nối được tới máy chủ cập nhật';
            renderBody(modalEl);
            App.toast('Lỗi kiểm tra cập nhật: ' + lastErrorMsg, 'error');
          } finally {
            checkBtn.disabled = false;
            checkBtn.textContent = '🔍 Kiểm tra bản mới';
          }
        };

        checkBtn.addEventListener('click', runCheck);
        if (autoCheckNow && currentUrl) {
          runCheck();
        }

        applyBtn.addEventListener('click', async () => {
          if (!checkRes || !checkRes.packageUrl) return;
          applyBtn.disabled = true;
          applyBtn.textContent = '⏳ Đang sao lưu & tải bản mới...';
          progEl.className = 'alert-banner alert-warn mb-3';
          progEl.classList.remove('hidden');
          progEl.textContent = '⏳ Đang sao lưu data/db.json, tải gói cập nhật, kiểm tra mã SHA-256 và giải nén... Vui lòng không tắt cửa sổ!';
          try {
            const res = await applyRemoteUpdate(checkRes);
            applyBtn.classList.add('hidden');
            finishSuccess(res);
          } catch (err) {
            progEl.className = 'alert-banner alert-warn mb-3';
            progEl.innerHTML = `<span class="text-danger font-semibold">Lỗi cập nhật: ${U.escapeHtml(err.message)}</span>`;
            applyBtn.disabled = false;
            applyBtn.textContent = '⚡ Thử cập nhật lại';
          }
        });

        localZipInp.addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          progEl.className = 'alert-banner alert-warn mb-3';
          progEl.classList.remove('hidden');
          progEl.textContent = `⏳ Đang sao lưu dữ liệu và cài gói cập nhật "${file.name}"...`;
          try {
            const res = await applyLocalZipFile(file);
            finishSuccess(res);
          } catch (err) {
            progEl.innerHTML = `<span class="text-danger font-semibold">Lỗi cập nhật từ file ZIP: ${U.escapeHtml(err.message)}</span>`;
          }
          e.target.value = '';
        });
      },
    });
  }

  async function initAutoCheck() {
    await loadLocalVersion();
    const st = (SiPro.App && SiPro.App.db && SiPro.App.db.settings) || {};
    const url = getEffectiveManifestUrl();
    if (url && st.autoCheckUpdates !== false) {
      setTimeout(() => {
        checkForUpdates(url, { silent: true }).catch(() => {});
      }, 150);
    }
  }

  SiPro.Updater = {
    compareVersions,
    loadLocalVersion,
    getLocalVersion: () => localVersionInfo,
    getLastCheckResult: () => lastCheckResult,
    getEffectiveManifestUrl,
    checkForUpdates,
    applyRemoteUpdate,
    applyLocalZipFile,
    openUpdateModal,
    initAutoCheck,
  };
})(window);
