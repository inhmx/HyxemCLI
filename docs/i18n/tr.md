# HyxemCLI · Türkçe

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Windows için Rusça arayüzlü kodlama asistanı. Bağımlılıkları inceleyin ve aynı klasörde oturumlara devam edin.

## Windows x64

1. İmzasız yükleyiciyi indirin ve SHA-256 değerini doğrulayın. Kurulumdan önce Pi ile ortak profili yedekleyin. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Proje klasöründe yeni bir terminal açıp şu komutu çalıştırın `hyxemcli`
3. Anahtar için [@HyxemAi](https://t.me/HyxemAi)

   Anahtar yerel olarak saklanır. İstekler ve otomatik inceleme ücretli olabilir.

## Menü

- `/hyxem` — Menü
- `/index` — Proje haritası (Git)
- `/resume` — Oturuma devam et
- `/pilot off` — Ek incelemeyi kapat

> Bu dosyayı hangi modüller kullanıyor ve hangi testler bunları kapsıyor? Hiçbir şeyi değiştirme.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
