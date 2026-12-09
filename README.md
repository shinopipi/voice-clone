# マイボイス — 音声生成

入力した文章を、ElevenLabs の声で読み上げて MP3 にするブラウザアプリです。

https://shinopipi.github.io/voice-clone/

## 使い方

1. [ElevenLabs](https://elevenlabs.io/) で API キーを作成する（無料プランで使えます）
2. アプリを開いて API キーを入力し、保存する
3. 声を選んで「試聴」で確認し、文章を入力して「音声を生成」を押す
4. MP3 の保存・共有ができます

## オフラインで使う

- 「すべての声をダウンロード」を押すと、声の一覧と全部の声の試聴音声が端末に保存され、ネットなしで試聴できます
- 作った音声は自動で端末に保存され、ネットなしでも再生・MP3保存できます（不要なものは「削除」）
- **Windows アプリ版では、新しい音声もオフラインで作れます**（「読み上げエンジン」で選択）
  - **VOICEVOX**（無料・日本語の声が豊富）… [VOICEVOX](https://voicevox.hiroshiba.jp/) をインストールしておくと、マイボイスが自動でエンジンを起動します。作った音声を公開するときは「VOICEVOX:キャラ名」の表記が必要です（キャラごとの利用規約も確認してください）
  - **Windows 標準の声** … インストール不要。Windows に入っている声（Haruka など）で読み上げます
  - 作った音声はアプリ内で MP3 に変換されます（MP3 変換に [LAME](https://lame.sourceforge.io/)（lamejs, LGPL）を使用）
- ElevenLabs の声で作る場合だけはネット接続が必要です

## 注意

- API キーは端末のブラウザ内（localStorage）にだけ保存されます。このリポジトリには絶対に書き込まないでください。
- 無料プランは非商用利用のみで、ElevenLabs のクレジット表記が必要です。

## Windows アプリ版（Electron）

同じ画面を Windows のデスクトップアプリとして使えます。

- **ダウンロード**: [Releases](https://github.com/shinopipi/voice-clone/releases) から
  - `MyVoice-Setup-x.x.x.exe` … インストーラー（デスクトップにショートカット作成）
  - `MyVoice-Portable-x.x.x.exe` … インストール不要、ダブルクリックで起動
- 初回は「Windows によって PC が保護されました」と出ることがあります → 「詳細情報」→「実行」
- API キーはアプリ内（PC のユーザーフォルダ）に保存され、Web 版とは別管理です

### ビルド方法

- タグを push すると GitHub Actions が自動で exe を作り、Releases に載せます
  ```
  git tag v1.0.0 && git push origin v1.0.0
  ```
- 手元で試す場合: `npm install` → `npm start`
