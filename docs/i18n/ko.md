# HyxemCLI · 한국어

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

러시아어 인터페이스를 사용하는 Windows용 코딩 에이전트입니다. 의존성을 살펴보고 같은 폴더에서 세션을 이어갈 수 있습니다.

## Windows x64

1. 서명되지 않은 설치 파일을 다운로드하고 SHA-256을 확인하세요. 설치 전에 Pi와 공유하는 프로필을 백업하세요. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. 프로젝트 폴더에서 새 터미널을 열고 실행할 명령 `hyxemcli`
3. 키 발급 [@HyxemAi](https://t.me/HyxemAi)

   키는 로컬에 저장됩니다. 요청과 자동 검토에는 요금이 부과될 수 있습니다.

## 메뉴

- `/hyxem` — 메뉴
- `/index` — 프로젝트 구조 (Git)
- `/resume` — 세션 재개
- `/pilot off` — 추가 검토 끄기

> 이 파일을 사용하는 모듈과 관련 테스트를 알려 주세요. 파일을 변경하지 마세요.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
