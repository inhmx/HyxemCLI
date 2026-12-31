![HyxemCLI — помощник для кода в терминале](docs/banner.svg)

[![Windows](https://github.com/inhmx/HyxemCLI/actions/workflows/windows.yml/badge.svg)](https://github.com/inhmx/HyxemCLI/actions/workflows/windows.yml) [![MIT](https://img.shields.io/badge/license-MIT-64edc7)](LICENSE) [![Windows x64](https://img.shields.io/badge/Windows-x64-91bcff)](https://github.com/inhmx/HyxemCLI/releases)

**HyxemCLI** — русскоязычный терминальный помощник на базе Pi. Работайте с кодом, переключайте модели HyxemAi и сохраняйте точки восстановления Git из одного меню.

**[Скачать для Windows x64](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe)** · [Все выпуски](https://github.com/inhmx/HyxemCLI/releases) · [Что изменилось](CHANGELOG.md) · [Планы](ROADMAP.md)

## Первый запуск

1. Скачайте `HyxemCLI-Setup.exe` и [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt). Сверьте результат `Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256` с контрольной суммой. Установщик без цифровой подписи.
2. Закройте запущенный CLI. Если вы пользуетесь Pi, сохраните копию общего профиля `%USERPROFILE%\.pi\agent`. Запустите установщик. В комплект входят Node.js и 23 пакета дополнений.
3. Откройте новый терминал и выполните `hyxemcli`. В чистом профиле введите ключ из [@HyxemAi](https://t.me/HyxemAi). Ввод скрыт. Ключ хранится локально в `auth.json`. Провайдер проверит его при первом запросе. Запросы могут быть платными.
4. Введите `/hyxem`. Выберите пункт стрелками и нажмите Enter. Esc закрывает меню.

## Интерфейс

![Демонстрация меню, проверки профиля и статистики токенов](docs/demo.gif)

[Меню](docs/menu.png) · [Диагностика](docs/diagnostics.png) · [Логотип](docs/logo.svg)

Демонстрация воспроизводит вывод CLI в тестовом профиле. Оформление зависит от терминала.

## Команды

| Команда | Назначение |
| --- | --- |
| `/hyxem` | Открыть центр управления |
| `/modules` | Настроить локальные модули. Изменения вступят в силу после перезапуска |
| `/diagnostics` | Проверить модель, уровень рассуждений, память и пути модулей |
| `/usage` | Посмотреть токены текущей ветки и заполнение контекста |
| `/memory` | Добавить или удалить личные предпочтения. Сохранённые записи передаются модели во всех проектах |
| `/auto-model on`, `/auto-model off` | Включить или отключить автоматический выбор модели |
| `/balance` | Показать последнее значение баланса, если провайдер передал его в заголовках ответа |
| `/checkpoint`, `/restore` | Сохранить и восстановить изменения содержимого отслеживаемых файлов Git |
| `/quit` | Завершить работу |

Точки Git не включают новые неотслеживаемые файлы. При конфликтах, удалённых файлах и изменениях в индексе операция прерывается.

Команда `hyxemcli --fast` запускает CLI без внешних расширений. Глобальную горячую клавишу можно отключить через `hyxem-f11 off` и вернуть через `hyxem-f11 on`. После обновления команда `hyxem-rollback` переключает установку на предыдущую сохранённую сборку.

Если вы включили F11, клавиша вызывает HyxemCLI из любого приложения. Повторное нажатие в активном полноэкранном окне возвращает его в оконный режим.

Выбор модели и уровня рассуждений сохраняется в профиле. Встроенный навык 10/10 включён по умолчанию и просит помощника проверять результат перед ответом.

<details>
<summary><strong>Сборка из исходников</strong></summary>

Понадобятся Windows x64, Git, Node.js 24 x64 с npm, Python 3.10+ и компилятор C# из .NET Framework 4.x. Для упаковки нужен файл LICENSE рядом с node.exe. Используйте короткий путь к каталогу проекта.

```powershell
git clone https://github.com/inhmx/HyxemCLI.git
cd HyxemCLI
npm ci
npm ci --prefix addons --legacy-peer-deps
npm run check:patches
npm run build
npm test
npm run setup
```

Установщик появится в `out\HyxemCLI-Setup.exe`. При сборке скачиваются зависимости и закреплённая ревизия [agent-skills-pack](https://github.com/qwertkov1/agent-skills-pack). Установщик использует профиль `%USERPROFILE%\.pi\agent`. Если уже работаете с Pi, сохраните копию профиля перед установкой.

[Обновление Pi и работа с патчами](CONTRIBUTING.md)

</details>

## Лицензия

Доработки HyxemCLI распространяются по [MIT](LICENSE). Основа проекта — [Pi 1.12.0](PI-LICENSE). Сторонние модули распространяются на условиях их авторов.
