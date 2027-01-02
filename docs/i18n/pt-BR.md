# HyxemCLI · Português brasileiro

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Agente de programação para Windows com interface em russo. Explore dependências e retome conversas na mesma pasta.

## Windows x64

1. Baixe o instalador sem assinatura e confira o SHA-256. Faça uma cópia do perfil compartilhado com o Pi antes de instalar. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Abra um novo terminal no projeto e execute `hyxemcli`
3. Obtenha a chave em [@HyxemAi](https://t.me/HyxemAi)

   A chave fica salva localmente. As consultas e a revisão automática podem gerar cobranças.

## Menu

- `/hyxem` — Menu
- `/index` — Mapa do projeto (Git)
- `/resume` — Retomar sessão
- `/pilot off` — Desativar revisão extra

> Quais módulos usam este arquivo e quais testes os cobrem? Não altere nada.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
