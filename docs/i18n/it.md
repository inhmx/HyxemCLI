# HyxemCLI · Italiano

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Agente di programmazione per Windows con interfaccia in russo. Esplora le dipendenze e riprendi le sessioni nella stessa cartella.

## Windows x64

1. Scarica il programma di installazione non firmato e verifica SHA-256. Salva una copia del profilo condiviso con Pi prima di installare. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Apri un nuovo terminale nel progetto ed esegui `hyxemcli`
3. Richiedi la chiave a [@HyxemAi](https://t.me/HyxemAi)

   La chiave viene salvata in locale. Le richieste e la revisione automatica possono comportare costi.

## Menu

- `/hyxem` — Menu
- `/index` — Mappa del progetto (Git)
- `/resume` — Riprendi sessione
- `/pilot off` — Disattiva la revisione aggiuntiva

> Quali moduli usano questo file e quali test li coprono? Non modificare nulla.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
