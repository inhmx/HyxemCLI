# HyxemCLI · Українська

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Помічник програміста для Windows із російськомовним інтерфейсом. Переглядайте залежності й відновлюйте сеанси в тій самій теці.

## Windows x64

1. Завантажте інсталятор без цифрового підпису та перевірте SHA-256. Перед установленням збережіть копію спільного з Pi профілю. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Відкрийте новий термінал у теці проєкту й виконайте `hyxemcli`
3. Отримайте ключ у [@HyxemAi](https://t.me/HyxemAi)

   Ключ зберігається локально. Запити й автоматична перевірка можуть бути платними.

## Меню

- `/hyxem` — Меню
- `/index` — Мапа проєкту (Git)
- `/resume` — Відновити сеанс
- `/pilot off` — Вимкнути додаткову перевірку

> Які модулі використовують цей файл і які тести їх охоплюють? Нічого не змінюй.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
