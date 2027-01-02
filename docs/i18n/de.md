# HyxemCLI · Deutsch

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Programmierassistent für Windows mit russischer Oberfläche. Prüfe Abhängigkeiten und setze Sitzungen im selben Ordner fort.

## Windows x64

1. Lade das unsignierte Installationsprogramm herunter und prüfe den SHA-256-Wert. Sichere vor der Installation das gemeinsame Pi-Profil. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Öffne im Projekt ein neues Terminal und starte `hyxemcli`
3. Den Schlüssel bekommst du bei [@HyxemAi](https://t.me/HyxemAi)

   Der Schlüssel wird lokal gespeichert. Anfragen und automatische Reviews können Kosten verursachen.

## Menü

- `/hyxem` — Menü
- `/index` — Projektübersicht (Git)
- `/resume` — Sitzung fortsetzen
- `/pilot off` — Zusätzliches Review deaktivieren

> Welche Module nutzen diese Datei und welche Tests decken sie ab? Ändere nichts.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
