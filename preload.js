// デスクトップ版だけで使える機能（オフライン読み上げエンジン）を画面に渡す
const { contextBridge, ipcRenderer } = require('electron');

const call = async (ch, ...args) => {
  try {
    return await ipcRenderer.invoke(ch, ...args);
  } catch (e) {
    // "Error invoking remote method 'x': Error: メッセージ" → "メッセージ"
    throw new Error(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  }
};

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  vvSpeakers: () => call('vv:speakers'),
  vvSynth: (text, speaker, speed) => call('vv:synth', text, speaker, speed),
  sapiVoices: () => call('sapi:voices'),
  sapiSynth: (text, voice, speed) => call('sapi:synth', text, voice, speed),
});
