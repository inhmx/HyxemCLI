# HyxemCLI · Español

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Agente de programación para Windows con interfaz en ruso. Explora dependencias y retoma sesiones en la misma carpeta.

## Windows x64

1. Descarga el instalador sin firma y verifica SHA-256. Haz una copia del perfil compartido con Pi antes de instalar. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Abre una terminal nueva en tu proyecto y ejecuta `hyxemcli`
3. Obtén la clave en [@HyxemAi](https://t.me/HyxemAi)

   La clave se guarda localmente. Las consultas y la revisión automática pueden tener coste.

## Menú

- `/hyxem` — Menú
- `/index` — Mapa del proyecto (Git)
- `/resume` — Recuperar sesión
- `/pilot off` — Desactivar la revisión adicional

> ¿Qué módulos usan este archivo y qué pruebas los cubren? No modifiques nada.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
