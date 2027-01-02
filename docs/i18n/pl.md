# HyxemCLI · Polski

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Asystent programowania dla Windows z rosyjskim interfejsem. Przeglądaj zależności i wznawiaj sesje w tym samym folderze.

## Windows x64

1. Pobierz niepodpisany instalator i sprawdź sumę SHA-256. Przed instalacją wykonaj kopię profilu współdzielonego z Pi. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Otwórz nowy terminal w folderze projektu i uruchom `hyxemcli`
3. Klucz uzyskasz od [@HyxemAi](https://t.me/HyxemAi)

   Klucz jest przechowywany lokalnie. Zapytania i automatyczny przegląd mogą być płatne.

## Menu

- `/hyxem` — Menu
- `/index` — Mapa projektu (Git)
- `/resume` — Wznów sesję
- `/pilot off` — Wyłącz dodatkowy przegląd

> Które moduły używają tego pliku i jakie testy je obejmują? Niczego nie zmieniaj.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
