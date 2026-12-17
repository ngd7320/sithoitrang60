/**
 * Sỉ Thời Trang 6.0 - Local Desktop Server (Zero-dependency Node.js)
 * Hỗ trợ chạy độc lập (node server/server.js) hoặc nhúng trực tiếp trong Electron (require('./server')).
 * Lưu trữ dữ liệu cục bộ vào thư mục data/ (hoặc SIPRO_DATA_DIR) và phục vụ giao diện ứng dụng.
 */
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { URL } = require('url');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

function createAppServer(options) {
  const opts = options || {};
  const HOST = opts.host || '127.0.0.1';
  const PORT =
    opts.port !== undefined && opts.port !== null
      ? parseInt(opts.port, 10)
      : parseInt(process.env.SIPRO_PORT || '3868', 10);
  const ROOT_DIR = path.resolve(__dirname, '..');
  const WEB_DIR = path.resolve(opts.webDir || process.env.SIPRO_WEB_DIR || path.join(ROOT_DIR, 'web'));
  const DATA_DIR = path.resolve(opts.dataDir || process.env.SIPRO_DATA_DIR || path.join(ROOT_DIR, 'data'));
  const IMAGES_DIR = path.join(DATA_DIR, 'images');
  const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
  const DB_FILE = path.join(DATA_DIR, 'db.json');
  const MODE_LABEL = opts.modeLabel || 'node';
  const ON_SHUTDOWN = typeof opts.onShutdown === 'function' ? opts.onShutdown : () => setTimeout(() => process.exit(0), 250);

  function ensureDirs() {
    for (const dir of [DATA_DIR, IMAGES_DIR, BACKUPS_DIR]) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }

  let lastBackupTime = 0;

  function writeDbAtomic(jsonString, forceBackup = false) {
    ensureDirs();
    JSON.parse(jsonString);

    const tmpFile = DB_FILE + '.tmp';
    fs.writeFileSync(tmpFile, jsonString, 'utf8');
    fs.renameSync(tmpFile, DB_FILE);

    const now = Date.now();
    if (forceBackup || now - lastBackupTime > 5 * 60 * 1000) {
      lastBackupTime = now;
      try {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const backupPath = path.join(BACKUPS_DIR, `db-${stamp}.json`);
        fs.writeFileSync(backupPath, jsonString, 'utf8');

        const files = fs
          .readdirSync(BACKUPS_DIR)
          .filter((f) => f.startsWith('db-') && f.endsWith('.json'))
          .sort();
        while (files.length > 30) {
          const oldest = files.shift();
          fs.unlinkSync(path.join(BACKUPS_DIR, oldest));
        }
      } catch (err) {
        console.error('Backup warning:', err.message);
      }
    }
  }

  function readVersionInfo() {
    const fallback = {
      appName: 'Sỉ Thời Trang 6.0',
      version: '6.5.0',
      buildDate: '',
      channel: 'stable',
      defaultManifestUrl: '',
      notes: [],
    };
    const verFile = path.join(ROOT_DIR, 'version.json');
    if (fs.existsSync(verFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(verFile, 'utf8'));
        return Object.assign(fallback, parsed || {});
      } catch (_) {}
    }
    return fallback;
  }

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

  function fetchRemoteBuffer(targetUrl, maxBytes = 60 * 1024 * 1024, redirectsLeft = 5) {
    return new Promise((resolve, reject) => {
      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch (_) {
        return reject(new Error('Đường dẫn cập nhật không hợp lệ'));
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return reject(new Error('Chỉ hỗ trợ đường dẫn http:// hoặc https://'));
      }
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.get(
        parsed,
        {
          headers: {
            'User-Agent': 'SiThoiTrang60-Updater/6.5',
            Accept: 'application/vnd.github+json, application/json, */*',
          },
          timeout: 20000,
        },
        (res) => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume();
            if (redirectsLeft <= 0) return reject(new Error('Quá nhiều chuyển hướng URL'));
            const nextUrl = new URL(res.headers.location, parsed).toString();
            return fetchRemoteBuffer(nextUrl, maxBytes, redirectsLeft - 1).then(resolve, reject);
          }
          if (res.statusCode !== 200) {
            res.resume();
            const err = new Error(`Máy chủ cập nhật phản hồi lỗi HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            return reject(err);
          }
          const chunks = [];
          let total = 0;
          res.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
              req.destroy();
              reject(new Error('Gói cập nhật vượt quá dung lượng cho phép'));
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () => resolve(Buffer.concat(chunks)));
          res.on('error', reject);
        }
      );
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Hết thời gian kết nối máy chủ cập nhật'));
      });
      req.on('error', reject);
    });
  }

  function runUpdateZipHelper(zipPath, expectedSha256) {
    return new Promise((resolve, reject) => {
      const scriptPath = path.join(ROOT_DIR, 'scripts', 'cap-nhat-tu-xa.ps1');
      if (!fs.existsSync(scriptPath)) {
        return reject(new Error('Thiếu tệp scripts/cap-nhat-tu-xa.ps1'));
      }
      const args = [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-ZipPath',
        zipPath,
        '-RootDir',
        ROOT_DIR,
        '-DataDir',
        DATA_DIR,
      ];
      if (expectedSha256) {
        args.push('-ExpectedSha256', expectedSha256);
      }
      execFile('powershell.exe', args, { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) {
          return reject(new Error((stderr || stdout || err.message || 'Cập nhật thất bại').trim()));
        }
        try {
          const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
          const jsonLine = lines[lines.length - 1];
          resolve(JSON.parse(jsonLine));
        } catch (parseErr) {
          reject(new Error('Không đọc được kết quả cập nhật: ' + (stdout || parseErr.message)));
        }
      });
    });
  }

  function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function readRequestBody(req, maxBytes = 25 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(new Error('Payload quá lớn'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  function serveFile(res, filePath) {
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=86400',
    });
    fs.createReadStream(filePath).pipe(res);
  }

  ensureDirs();

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, `http://${req.headers.host || HOST}`);
      const pathname = decodeURIComponent(reqUrl.pathname);

      if (pathname === '/api/ping' && req.method === 'GET') {
        const ver = readVersionInfo();
        return sendJson(res, 200, {
          ok: true,
          mode: MODE_LABEL,
          version: ver.version,
          dataDir: DATA_DIR,
        });
      }

      if (pathname === '/api/version' && req.method === 'GET') {
        const ver = readVersionInfo();
        return sendJson(res, 200, {
          ok: true,
          appName: ver.appName,
          version: ver.version,
          buildDate: ver.buildDate,
          channel: ver.channel,
          defaultManifestUrl: ver.defaultManifestUrl || '',
          notes: ver.notes || [],
          canAutoUpdate: true,
          rootDir: ROOT_DIR,
          dataDir: DATA_DIR,
        });
      }

      if (pathname === '/api/update/check' && req.method === 'POST') {
        const body = await readRequestBody(req, 1024 * 1024);
        const payload = JSON.parse(body || '{}');
        const ver = readVersionInfo();
        const manifestUrl = String(payload.manifestUrl || ver.defaultManifestUrl || '').trim();
        if (!manifestUrl) {
          return sendJson(res, 400, { ok: false, error: 'Chưa cấu hình đường dẫn latest.json' });
        }
        let remote;
        try {
          const rawBuf = await fetchRemoteBuffer(manifestUrl, 2 * 1024 * 1024);
          remote = JSON.parse(rawBuf.toString('utf8').replace(/^\uFEFF/, ''));
        } catch (fetchErr) {
          // Dự phòng: nếu latest.json trả về 404 (chưa phát hành tag có latest.json), hỏi GitHub Releases API để báo chính xác cho người dùng
          const ghMatch = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/latest\/download\//i.exec(manifestUrl);
          if (ghMatch && fetchErr && fetchErr.statusCode === 404) {
            try {
              const apiBuf = await fetchRemoteBuffer(`https://api.github.com/repos/${ghMatch[1]}/${ghMatch[2]}/releases/latest`, 1024 * 1024);
              const rel = JSON.parse(apiBuf.toString('utf8').replace(/^\uFEFF/, ''));
              const tagVer = String(rel.tag_name || ver.version).replace(/^v/i, '');
              const zipAsset = (rel.assets || []).find((a) => /\.zip$/i.test(a.name));
              const exeAsset = (rel.assets || []).find((a) => /\.exe$/i.test(a.name));
              return sendJson(res, 200, {
                ok: true,
                currentVersion: ver.version,
                latestVersion: tagVer,
                hasUpdate: compareVersions(tagVer, ver.version) > 0,
                buildDate: rel.published_at ? String(rel.published_at).slice(0, 10) : '',
                notes: rel.body ? [String(rel.body).slice(0, 400)] : [],
                packageUrl: zipAsset ? zipAsset.browser_download_url : '',
                installerUrl: exeAsset ? exeAsset.browser_download_url : '',
                sha256: '',
                canAutoUpdate: true,
                connectedOnline: true,
              });
            } catch (apiErr) {
              if (apiErr && apiErr.statusCode === 404) {
                let repoPublic = false;
                try {
                  const repoBuf = await fetchRemoteBuffer(`https://api.github.com/repos/${ghMatch[1]}/${ghMatch[2]}`, 512 * 1024);
                  repoPublic = repoBuf && repoBuf.length > 2;
                } catch (_) {}
                if (repoPublic) {
                  return sendJson(res, 200, {
                    ok: true,
                    currentVersion: ver.version,
                    latestVersion: ver.version,
                    hasUpdate: false,
                    releaseNotPublished: true,
                    connectedOnline: true,
                    notes: ['Kho GitHub đã kết nối mạng, nhưng chủ phần mềm chưa đăng bản phát hành Release nào (cần chạy DayLenGitHub.bat).'],
                    packageUrl: '',
                    installerUrl: '',
                    sha256: '',
                    canAutoUpdate: true,
                  });
                }
                return sendJson(res, 400, {
                  ok: false,
                  error: 'Không truy cập được kho GitHub (có thể kho đang để chế độ Riêng tư/Private hoặc sai đường dẫn). Hãy chuyển kho GitHub sang Public và chạy DayLenGitHub.bat.',
                });
              }
            }
          }
          throw fetchErr;
        }
        const latestVersion = String(remote.version || ver.version).trim();
        const resolveUrl = (u) => {
          if (!u) return '';
          try {
            return new URL(u, manifestUrl).toString();
          } catch (_) {
            return String(u);
          }
        };
        return sendJson(res, 200, {
          ok: true,
          currentVersion: ver.version,
          latestVersion,
          hasUpdate: compareVersions(latestVersion, ver.version) > 0,
          buildDate: remote.buildDate || '',
          notes: Array.isArray(remote.notes) ? remote.notes : [],
          packageUrl: resolveUrl(remote.packageUrl),
          installerUrl: resolveUrl(remote.installerUrl),
          sha256: String(remote.sha256 || '').trim(),
          canAutoUpdate: true,
          connectedOnline: true,
        });
      }

      if (pathname === '/api/update/apply' && req.method === 'POST') {
        const body = await readRequestBody(req, 80 * 1024 * 1024);
        const payload = JSON.parse(body || '{}');
        const tmpZip = path.join(os.tmpdir(), `SiThoiTrang60_pkg_${Date.now()}.zip`);
        try {
          let zipBuf;
          if (payload.zipBase64) {
            zipBuf = Buffer.from(String(payload.zipBase64), 'base64');
          } else if (payload.packageUrl) {
            zipBuf = await fetchRemoteBuffer(String(payload.packageUrl), 60 * 1024 * 1024);
          } else {
            return sendJson(res, 400, { ok: false, error: 'Thiếu đường dẫn hoặc tệp gói cập nhật (.zip)' });
          }

          if (payload.sha256) {
            const actualSha = crypto.createHash('sha256').update(zipBuf).digest('hex').toLowerCase();
            if (actualSha !== String(payload.sha256).trim().toLowerCase()) {
              return sendJson(res, 400, { ok: false, error: 'Mã SHA-256 không khớp — hủy cập nhật để bảo vệ hệ thống!' });
            }
          }

          fs.writeFileSync(tmpZip, zipBuf);
          const result = await runUpdateZipHelper(tmpZip, payload.sha256 || '');
          return sendJson(res, 200, result);
        } finally {
          try {
            if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip);
          } catch (_) {}
        }
      }

      if (pathname === '/api/db' && req.method === 'GET') {
        ensureDirs();
        if (!fs.existsSync(DB_FILE)) {
          return sendJson(res, 200, { exists: false, data: null });
        }
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ exists: true, data: JSON.parse(raw) }));
        return;
      }

      if (pathname === '/api/db' && req.method === 'POST') {
        const body = await readRequestBody(req);
        const forceBackup = reqUrl.searchParams.get('backup') === '1';
        writeDbAtomic(body, forceBackup);
        return sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
      }

      if (pathname === '/api/upload-image' && req.method === 'POST') {
        ensureDirs();
        const body = await readRequestBody(req, 15 * 1024 * 1024);
        const parsed = JSON.parse(body);
        const dataUrl = parsed.dataUrl || '';
        const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i.exec(dataUrl);
        if (!match) {
          return sendJson(res, 400, { ok: false, error: 'Định dạng ảnh không hợp lệ' });
        }
        const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
        const baseName =
          String(parsed.prefix || 'mau')
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 32) || 'mau';
        const fileName = `${baseName}_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
        const fullPath = path.join(IMAGES_DIR, fileName);
        const buffer = Buffer.from(match[2], 'base64');
        fs.writeFileSync(fullPath, buffer);
        return sendJson(res, 200, { ok: true, url: `/images/${fileName}` });
      }

      if (pathname === '/api/backups' && req.method === 'GET') {
        ensureDirs();
        const files = fs
          .readdirSync(BACKUPS_DIR)
          .filter((f) => f.endsWith('.json'))
          .sort()
          .reverse()
          .map((f) => {
            const st = fs.statSync(path.join(BACKUPS_DIR, f));
            return { name: f, size: st.size, mtime: st.mtime.toISOString() };
          });
        return sendJson(res, 200, { ok: true, backups: files });
      }

      if (pathname === '/api/shutdown' && req.method === 'POST') {
        sendJson(res, 200, { ok: true });
        ON_SHUTDOWN();
        return;
      }

      if (pathname.startsWith('/images/')) {
        const safeName = path.basename(pathname.slice('/images/'.length));
        const imgPath = path.join(IMAGES_DIR, safeName);
        return serveFile(res, imgPath);
      }

      let relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const targetPath = path.resolve(WEB_DIR, relPath);
      if (!targetPath.startsWith(WEB_DIR)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      serveFile(res, targetPath);
    } catch (err) {
      console.error('Server error:', err);
      sendJson(res, 500, { ok: false, error: err.message });
    }
  });

  return { server, host: HOST, port: PORT, dataDir: DATA_DIR };
}

function startServer(options) {
  return new Promise((resolve, reject) => {
    const ctx = createAppServer(options);
    ctx.server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && options && options.allowExisting) {
        resolve({ server: null, host: ctx.host, port: ctx.port, url: `http://${ctx.host}:${ctx.port}`, existing: true });
        return;
      }
      reject(err);
    });
    ctx.server.listen(ctx.port, ctx.host, () => {
      const addr = ctx.server.address();
      const actualPort = addr && typeof addr === 'object' ? addr.port : ctx.port;
      resolve({
        server: ctx.server,
        host: ctx.host,
        port: actualPort,
        dataDir: ctx.dataDir,
        url: `http://${ctx.host}:${actualPort}`,
        existing: false,
      });
    });
  });
}

if (require.main === module) {
  startServer({ allowExisting: true })
    .then((info) => {
      if (info.existing) {
        console.log(`Si Thoi Trang 6.0 server already running on ${info.url}`);
        process.exit(0);
      } else {
        console.log(`Si Thoi Trang 6.0 Desktop Server running at ${info.url}`);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { createAppServer, startServer };
