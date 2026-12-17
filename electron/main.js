/**
 * Sỉ Thời Trang 6.0 - Electron Main Process
 * Khởi chạy máy chủ dữ liệu cục bộ (lưu an toàn tại AppData\Roaming\Si Thoi Trang 6.0\data)
 * và hiển thị cửa sổ ứng dụng Desktop độc lập.
 */
'use strict';

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const { startServer } = require('../server/server');

let mainWindow = null;
let serverHandle = null;

// Đảm bảo chỉ chạy 1 cửa sổ duy nhất
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function buildAppMenu() {
  const template = [
    {
      label: 'Hệ thống',
      submenu: [
        {
          label: 'Mở thư mục lưu dữ liệu (data)',
          click: () => {
            if (serverHandle && serverHandle.dataDir) {
              shell.openPath(serverHandle.dataDir);
            }
          },
        },
        { type: 'separator' },
        {
          label: 'In trang hiện tại',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow) mainWindow.webContents.print({ silent: false, printBackground: true });
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Thoát phần mềm' },
      ],
    },
    {
      label: 'Hiển thị',
      submenu: [
        { role: 'reload', label: 'Tải lại (F5)' },
        { type: 'separator' },
        { role: 'zoomIn', label: 'Phóng to' },
        { role: 'zoomOut', label: 'Thu nhỏ' },
        { role: 'resetZoom', label: 'Kích thước 100%' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Toàn màn hình (F11)' },
      ],
    },
    {
      label: 'Hỗ trợ',
      submenu: [
        {
          label: 'Giới thiệu Sỉ Thời Trang 6.0',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Sỉ Thời Trang 6.0',
              message: 'Sỉ Thời Trang 6.0 — Phần mềm Quản Lý Bán Sỉ Quần Áo Theo RI',
              detail:
                'Phiên bản: 6.3.0 Desktop\n' +
                'Quản lý bán sỉ quần áo theo Số ri × Cái/ri × Đơn giá (không cần nhập kho rườm rà), tự suy Cái/ri theo đầu mã 1..7, ' +
                'nhiều mức chiết khấu riêng cho từng khách/hãng, nhập trực tiếp file Excel (.xlsm), lập/in hóa đơn A5 Ngang chuẩn YORI KIDS & sổ công nợ chi tiết.\n\n' +
                'Thư mục dữ liệu:\n' +
                (serverHandle ? serverHandle.dataDir : ''),
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  const dataDir = path.join(app.getPath('userData'), 'data');
  const webDir = path.resolve(__dirname, '..', 'web');

  serverHandle = await startServer({
    host: '127.0.0.1',
    port: 0, // Tự chọn cổng nội bộ trống, không xung đột với phần mềm khác
    webDir,
    dataDir,
    modeLabel: 'electron',
    onShutdown: () => {
      app.quit();
    },
  });

  const pngIcon = path.resolve(__dirname, '..', 'assets', 'siquanao60.png');
  const icoIcon = path.resolve(__dirname, '..', 'assets', 'siquanao60.ico');
  const windowIcon = fs.existsSync(pngIcon) ? pngIcon : fs.existsSync(icoIcon) ? icoIcon : undefined;

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: 'Sỉ Thời Trang 6.0 — Quản Lý Bán Sỉ Quần Áo',
    backgroundColor: '#08070f',
    icon: windowIcon,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  buildAppMenu();

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Mở các liên kết ngoài (nếu có) bằng trình duyệt mặc định
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1:') || url.startsWith('http://localhost:')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(serverHandle.url);
}

app.whenReady().then(async () => {
  try {
    await createMainWindow();
  } catch (err) {
    dialog.showErrorBox('Lỗi khởi động Sỉ Thời Trang 6.0', String(err && err.stack ? err.stack : err));
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

app.on('before-quit', () => {
  if (serverHandle && serverHandle.server) {
    try {
      serverHandle.server.close();
    } catch (_) {}
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
