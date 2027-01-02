# HyxemCLI · Tiếng Việt

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Trợ lý lập trình cho Windows với giao diện tiếng Nga. Xem các phần phụ thuộc và tiếp tục phiên trong cùng thư mục.

## Windows x64

1. Tải trình cài đặt chưa ký số và kiểm tra SHA-256. Sao lưu hồ sơ dùng chung với Pi trước khi cài đặt. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. Mở cửa sổ dòng lệnh mới trong thư mục dự án và chạy `hyxemcli`
3. Lấy khóa từ [@HyxemAi](https://t.me/HyxemAi)

   Khóa được lưu trên máy. Các yêu cầu và lượt đánh giá tự động có thể phát sinh phí.

## Trình đơn

- `/hyxem` — Trình đơn
- `/index` — Sơ đồ dự án (Git)
- `/resume` — Tiếp tục phiên
- `/pilot off` — Tắt lượt đánh giá bổ sung

> Những mô-đun nào dùng tệp này và những bài kiểm thử nào kiểm tra chúng? Không thay đổi gì cả.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
