# HyxemCLI · 繁體中文

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

適用於 Windows 的程式開發助手，介面為俄文。可檢視專案相依性，並在同一個資料夾繼續先前的對話。

## Windows x64

1. 下載未簽署的安裝程式並核對 SHA-256。安裝前請備份與 Pi 共用的設定資料夾。 `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. 在專案資料夾開啟新的終端機，執行 `hyxemcli`
3. 取得金鑰 [@HyxemAi](https://t.me/HyxemAi)

   金鑰儲存在本機。模型請求與自動審查可能產生費用。

## 主選單

- `/hyxem` — 主選單
- `/index` — 專案相依圖 (Git)
- `/resume` — 恢復對話
- `/pilot off` — 關閉額外審查

> 哪些模組使用這個檔案？有哪些相關測試？請不要修改檔案。

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
