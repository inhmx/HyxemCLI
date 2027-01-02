# HyxemCLI · Français

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Agent de programmation pour Windows avec interface en russe. Explorez les dépendances et reprenez vos sessions dans le même dossier.

## Windows x64

1. Téléchargez le programme d’installation non signé et vérifiez le SHA-256. Sauvegardez le profil partagé avec Pi avant l’installation. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Ouvrez un nouveau terminal dans votre projet et lancez `hyxemcli`
3. Obtenez votre clé auprès de [@HyxemAi](https://t.me/HyxemAi)

   La clé est enregistrée localement. Les requêtes et la revue automatique peuvent être payantes.

## Menu

- `/hyxem` — Menu
- `/index` — Carte du projet (Git)
- `/resume` — Reprendre une session
- `/pilot off` — Désactiver la revue supplémentaire

> Quels modules utilisent ce fichier et quels tests les couvrent ? Ne modifie rien.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
