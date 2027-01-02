# HyxemCLI · 简体中文

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

适用于 Windows 的编程助手，界面为俄语。可查看项目依赖，并在同一目录中继续之前的会话。

## Windows x64

1. 下载未签名的安装程序并核对 SHA-256。安装前请备份与 Pi 共用的配置目录。 `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. 在项目目录中打开新终端，运行 `hyxemcli`
3. 获取密钥 [@HyxemAi](https://t.me/HyxemAi)

   密钥保存在本地。模型请求和自动审查可能产生费用。

## 主菜单

- `/hyxem` — 主菜单
- `/index` — 项目依赖图 (Git)
- `/resume` — 恢复会话
- `/pilot off` — 关闭额外审查

> 哪些模块依赖这个文件？有哪些相关测试？请勿修改文件。

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
