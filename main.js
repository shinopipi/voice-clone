// マイボイス — Electron デスクトップ版
// Web版と同じ index.html をそのまま読み込みます。
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');

// 二重起動を防ぐ
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 620,
    height: 900,
    minWidth: 380,
    minHeight: 500,
    backgroundColor: '#14161c',
    title: 'マイボイス',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadFile(path.join(__dirname, 'index.html'));

  // 外部リンク（APIキー取得ページなど）は既定のブラウザで開く
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (/^https?:\/\//.test(url)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });

  // 試聴音声（ElevenLabs の配信サーバー）をアプリ内に保存できるよう、取得を許可する
  win.webContents.session.webRequest.onHeadersReceived(
    { urls: ['https://storage.googleapis.com/*', 'https://*.elevenlabs.io/*'] },
    (details, cb) => {
      const h = details.responseHeaders || {};
      const has = Object.keys(h).some(k => k.toLowerCase() === 'access-control-allow-origin');
      if (!has) h['Access-Control-Allow-Origin'] = ['*'];
      cb({ responseHeaders: h });
    }
  );

  // MP3保存時は「名前を付けて保存」ダイアログを出す
  win.webContents.session.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({
      title: 'MP3を保存',
      defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
      filters: [{ name: 'MP3', extensions: ['mp3'] }],
    });
  });
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
