![HyxemCLI · A coding agent for Windows terminals](docs/banner-en.svg)

[![Windows build](https://github.com/inhmx/HyxemCLI/actions/workflows/windows.yml/badge.svg)](https://github.com/inhmx/HyxemCLI/actions/workflows/windows.yml) [![MIT](https://img.shields.io/badge/license-MIT-64edc7)](LICENSE) **[Download for Windows x64](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe)** · [Releases](https://github.com/inhmx/HyxemCLI/releases) · [Русское руководство](README.ru.md)

**HyxemCLI** is a Windows coding agent built on Pi. Ask which files depend on a module, let the agent make a change, then get a second review in the same conversation. Close the terminal while a task runs and come back to the saved answer.

**Russian interface** · HyxemAi API key required for first-time setup · Model usage may cost money.

### Quick starts

[English](#install-on-windows) · [Русский](README.ru.md) · [Español](docs/i18n/es.md) · [Português brasileiro](docs/i18n/pt-BR.md) · [Français](docs/i18n/fr.md) · [Deutsch](docs/i18n/de.md) · [Italiano](docs/i18n/it.md) · [Polski](docs/i18n/pl.md) · [Українська](docs/i18n/uk.md) · [Türkçe](docs/i18n/tr.md) · [简体中文](docs/i18n/zh-CN.md) · [繁體中文](docs/i18n/zh-TW.md) · [日本語](docs/i18n/ja.md) · [한국어](docs/i18n/ko.md) · [العربية](docs/i18n/ar.md) · [हिन्दी](docs/i18n/hi.md) · [Bahasa Indonesia](docs/i18n/id.md) · [Tiếng Việt](docs/i18n/vi.md) · [Nederlands](docs/i18n/nl.md) · [فارسی](docs/i18n/fa.md)

![HyxemCLI demo showing the command menu, diagnostics and token usage](docs/demo.gif)

## Install on Windows

1. Download [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) and [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt). The installer is unsigned. Compare the published checksum with the output of this PowerShell command.

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Close running CLI sessions. Back up `%USERPROFILE%\.pi\agent` if you already use Pi. HyxemCLI shares that profile. Run the installer, then open a fresh terminal in a project you trust.
3. Run `hyxemcli`. On first setup, enter a key from [@HyxemAi](https://t.me/HyxemAi). The prompt hides your input. The key is stored locally in `auth.json`. Keep that file private.

## Try it in a Git repository

Start with a question that leaves your files untouched.

> Trace the imports of the main entry point. Which modules would a change affect? List related tests and flag any dependency you couldn't verify. Don't edit files.

| What you want to do | How |
| --- | --- |
| Find the most connected modules | Run `/index`, then `/index filename` to narrow the search |
| Change model or reasoning depth | Press **Ctrl+L** or **Shift+Tab** |
| Explore available tools | Open `/hyxem` or press **Ctrl+P** |
| Check token usage | Run `/usage` |
| Return to a conversation | Reopen the project with `hyxemcli` or use `/resume` |
| Start fresh | Run `/new` |

### What happens when you close the window?

Launch `hyxemcli` without arguments in an interactive Windows terminal. The running agent can finish after the terminal disconnects. Reopen the same directory **after completion** to read the saved answer. Closing the window does not cancel work. Use `/stop` to cancel first. Signing out or rebooting interrupts the process.

Set `$env:HYXEM_FOREGROUND = '1'` before launching to keep the agent attached. For a separate, explicitly launched task, use `/bg` and check `/bg list`. [Background guide in Russian](BACKGROUND.md)

### Review and privacy

After edits made through file tools, automatic review can spend one extra model request. The same agent checks the available evidence without calling tools again. Use `/pilot off` to disable the extra request for this session or `/pilot auto` to restore it.

The agent can read files, run commands and send relevant context to the configured model provider. Use trusted projects and keep secrets out of prompts. Dependency mapping follows common relative JS/TS imports and Python imports. Dynamic imports and custom aliases can be missed.

## Build from source

On Windows x64, install Git, Node.js 24 x64 with npm, Python 3.10+ and the .NET Framework 4.x C# compiler.

```powershell
git clone https://github.com/inhmx/HyxemCLI.git
cd HyxemCLI
npm ci
npm ci --prefix addons --legacy-peer-deps
npm run check:patches
npm run build
npm test
npm start
```

See the [Russian guide](README.ru.md) for installer packaging and more commands.

## Help improve HyxemCLI

If HyxemCLI helped you ship a fix, **star this repository** so other Windows developers can find it. [Report a bug or suggest a translation](https://github.com/inhmx/HyxemCLI/issues/new) with your terminal, Windows version and steps to reproduce. Remove keys and private project details first.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [MIT](LICENSE) · [Pi attribution](PI-LICENSE)
