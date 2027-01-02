# HyxemCLI · العربية

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

مساعد برمجة لنظام Windows بواجهة روسية. استكشف تبعيات المشروع واستأنف الجلسات في المجلد نفسه.

## Windows x64

1. نزّل المثبّت غير الموقّع وتحقق من قيمة SHA-256. احتفظ بنسخة احتياطية من ملف التعريف المشترك مع Pi قبل التثبيت. `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. افتح نافذة طرفية جديدة في مجلد المشروع وشغّل `hyxemcli`
3. احصل على المفتاح من [@HyxemAi](https://t.me/HyxemAi)

   يُحفظ المفتاح محليًا. قد تترتب رسوم على الطلبات والمراجعة التلقائية.

## القائمة

- `/hyxem` — القائمة
- `/index` — خريطة المشروع (Git)
- `/resume` — استئناف جلسة
- `/pilot off` — تعطيل المراجعة الإضافية

> ما الوحدات التي تستخدم هذا الملف وما الاختبارات التي تغطيها؟ لا تعدّل أي ملف.

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
