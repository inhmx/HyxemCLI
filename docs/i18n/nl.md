# HyxemCLI · Nederlands

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Programmeerassistent voor Windows met een Russische interface. Bekijk afhankelijkheden en hervat sessies in dezelfde map.

## Windows x64

1. Download het niet-ondertekende installatiebestand en controleer SHA-256. Maak voor installatie een back-up van het gedeelde Pi-profiel. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Open een nieuwe terminal in de projectmap en voer dit uit `hyxemcli`
3. Vraag een sleutel aan bij [@HyxemAi](https://t.me/HyxemAi)

   De sleutel wordt lokaal opgeslagen. Aanvragen en automatische controles kunnen geld kosten.

## Menu

- `/hyxem` — Menu
- `/index` — Projectoverzicht (Git)
- `/resume` — Sessie hervatten
- `/pilot off` — Extra controle uitzetten

> Welke modules gebruiken dit bestand en welke tests dekken ze? Wijzig niets.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
