# HyxemCLI · فارسی

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

دستیار برنامه‌نویسی ویندوز با رابط روسی. وابستگی‌ها را بررسی کنید و نشست‌ها را در همان پوشه ادامه دهید.

## Windows x64

1. نصب‌کننده بدون امضای دیجیتال را دانلود و مقدار SHA-256 را بررسی کنید. پیش از نصب از نمایه مشترک با Pi نسخه پشتیبان بگیرید. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. در پوشه پروژه یک پایانه جدید باز کنید و این فرمان را اجرا کنید `hyxemcli`
3. کلید را از اینجا دریافت کنید [@HyxemAi](https://t.me/HyxemAi)

   کلید روی رایانه شما ذخیره می‌شود. درخواست‌ها و بازبینی خودکار ممکن است هزینه داشته باشند.

## منو

- `/hyxem` — منو
- `/index` — نقشه پروژه (Git)
- `/resume` — ادامه نشست
- `/pilot off` — خاموش کردن بازبینی اضافه

> کدام ماژول‌ها از این فایل استفاده می‌کنند و چه آزمون‌هایی آن‌ها را پوشش می‌دهند؟ چیزی را تغییر نده.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
