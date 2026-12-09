// マイボイス — Electron デスクトップ版
// Web版と同じ index.html をそのまま読み込みます。
const { app, BrowserWindow, shell, Menu, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');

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
      preload: path.join(__dirname, 'preload.js'),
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

// ================= オフライン読み上げ：VOICEVOX =================
// VOICEVOX（https://voicevox.hiroshiba.jp/）をインストールしておけば、
// 起動していなくても自動でエンジンを立ち上げて使います。
const VV = process.env.VOICEVOX_URL || 'http://127.0.0.1:50021';
let vvProc = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function vvReady() {
  try {
    const r = await fetch(VV + '/version', { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch { return false; }
}

function findVoicevoxEngine() {
  const la = process.env.LOCALAPPDATA || '';
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const cands = [
    path.join(la, 'Programs', 'VOICEVOX', 'vv-engine', 'run.exe'),
    path.join(la, 'Programs', 'VOICEVOX', 'run.exe'),
    path.join(pf, 'VOICEVOX', 'vv-engine', 'run.exe'),
    path.join(pf, 'VOICEVOX', 'run.exe'),
  ];
  return cands.find(p => { try { return fs.existsSync(p); } catch { return false; } });
}

let vvStarting = null;
async function ensureVoicevox() {
  if (await vvReady()) return;
  if (!vvStarting) {
    vvStarting = (async () => {
      const exe = findVoicevoxEngine();
      if (!exe) throw new Error('VOICEVOX が見つかりません。VOICEVOX をインストールするか、VOICEVOX アプリを起動してからもう一度お試しください。');
      vvProc = spawn(exe, [], { cwd: path.dirname(exe), windowsHide: true, stdio: 'ignore' });
      vvProc.on('exit', () => { vvProc = null; });
      for (let i = 0; i < 90; i++) {
        await sleep(1000);
        if (await vvReady()) return;
      }
      throw new Error('VOICEVOX エンジンの起動に時間がかかっています。少し待ってからもう一度お試しください。');
    })().finally(() => { vvStarting = null; });
  }
  return vvStarting;
}

ipcMain.handle('vv:speakers', async () => {
  await ensureVoicevox();
  const r = await fetch(VV + '/speakers');
  if (!r.ok) throw new Error('VOICEVOX の声の一覧を取得できませんでした（' + r.status + '）');
  const list = await r.json();
  return list.map(s => ({ name: s.name, styles: (s.styles || []).filter(st => !st.type || st.type === 'talk').map(st => ({ id: st.id, name: st.name })) }))
             .filter(s => s.styles.length);
});

ipcMain.handle('vv:synth', async (_e, text, speaker, speed) => {
  await ensureVoicevox();
  const q = await fetch(VV + '/audio_query?' + new URLSearchParams({ text, speaker: String(speaker) }), { method: 'POST' });
  if (!q.ok) throw new Error('VOICEVOX で文章を解析できませんでした（' + q.status + '）');
  const query = await q.json();
  query.speedScale = Number(speed) || 1;
  const r = await fetch(VV + '/synthesis?speaker=' + encodeURIComponent(speaker), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query),
  });
  if (!r.ok) throw new Error('VOICEVOX で音声を作れませんでした（' + r.status + '）');
  return new Uint8Array(await r.arrayBuffer());
});

// ================= オフライン読み上げ：Windows 標準の声 =================
const PS_LIST = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object {
  $v = $_.VoiceInfo; "$($v.Name)\t$($v.Culture.Name)\t$($v.Gender)"
}
$s.Dispose()
`;
const PS_SYNTH = `
param($tf, $voice, $rate, $out)
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($voice) { $s.SelectVoice($voice) }
$s.Rate = [int]$rate
$s.SetOutputToWaveFile($out)
$s.Speak([IO.File]::ReadAllText($tf, [Text.Encoding]::UTF8))
$s.Dispose()
`;

function runPs(script, args) {
  if (process.platform !== 'win32') return Promise.reject(new Error('Windows 標準の声は Windows でのみ使えます。'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'myvoice-'));
  const file = path.join(dir, 'run.ps1');
  fs.writeFileSync(file, script, 'utf8');
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, ...args],
      { windowsHide: true, encoding: 'utf8', maxBuffer: 1 << 20 },
      (err, stdout, stderr) => {
        if (err) reject(new Error('Windows の読み上げでエラーが出ました: ' + (stderr || err.message).trim().split('\n')[0]));
        else resolve({ stdout, dir });
      });
  });
}

ipcMain.handle('sapi:voices', async () => {
  const { stdout, dir } = await runPs(PS_LIST, []);
  fs.rmSync(dir, { recursive: true, force: true });
  return stdout.split(/\r?\n/).filter(Boolean).map(l => {
    const [name, culture, gender] = l.split('\t');
    return { name, culture, gender };
  });
});

ipcMain.handle('sapi:synth', async (_e, text, voice, speed) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'myvoice-'));
  const tf = path.join(dir, 'text.txt'), out = path.join(dir, 'out.wav');
  fs.writeFileSync(tf, text, 'utf8');
  // 速さ 0.5〜2.0 → Windows の Rate -10〜10
  const rate = Math.max(-10, Math.min(10, Math.round(Math.log2(Number(speed) || 1) * 10)));
  try {
    const r = await runPs(PS_SYNTH, [tf, voice || '', String(rate), out]);
    fs.rmSync(r.dir, { recursive: true, force: true });
    return new Uint8Array(fs.readFileSync(out));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

app.on('will-quit', () => { if (vvProc) { try { vvProc.kill(); } catch {} } });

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
