# HyxemCLI · 日本語

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Windows 用のコーディング支援エージェントです。画面はロシア語です。依存関係を調べたり、同じフォルダーでセッションを再開したりできます。

## Windows x64

1. 署名のないインストーラーをダウンロードし、SHA-256 を照合します。インストール前に Pi と共有するプロファイルをバックアップしてください。 `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. プロジェクト内で新しいターミナルを開いて実行 `hyxemcli`
3. キーの入手先 [@HyxemAi](https://t.me/HyxemAi)

   キーはローカルに保存されます。リクエストと自動レビューには料金がかかる場合があります。

## メニュー

- `/hyxem` — メニュー
- `/index` — 依存関係の一覧 (Git)
- `/resume` — セッションを再開
- `/pilot off` — 追加レビューを無効化

> このファイルを使うモジュールと関連テストを教えてください。ファイルは変更しないでください。

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
