# HyxemCLI · Bahasa Indonesia

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Asisten pemrograman Windows dengan antarmuka berbahasa Rusia. Telusuri dependensi dan lanjutkan sesi di folder yang sama.

## Windows x64

1. Unduh penginstal tanpa tanda tangan digital dan periksa SHA-256. Cadangkan profil yang digunakan bersama Pi sebelum memasang. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Buka terminal baru di folder proyek dan jalankan `hyxemcli`
3. Dapatkan kunci dari [@HyxemAi](https://t.me/HyxemAi)

   Kunci disimpan secara lokal. Permintaan dan tinjauan otomatis dapat dikenai biaya.

## Menu

- `/hyxem` — Menu
- `/index` — Peta proyek (Git)
- `/resume` — Lanjutkan sesi
- `/pilot off` — Matikan tinjauan tambahan

> Modul apa saja yang menggunakan berkas ini dan pengujian mana yang mencakupnya? Jangan ubah apa pun.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
