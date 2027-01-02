# HyxemCLI · हिन्दी

[English](../../README.md) · [Русский](../../README.ru.md) · [🌐](README.md)

Windows के लिए कोडिंग सहायक। इंटरफ़ेस रूसी में है। प्रोजेक्ट की निर्भरताएँ देखें और उसी फ़ोल्डर में पिछला सत्र जारी रखें।

## Windows x64

1. बिना डिजिटल हस्ताक्षर वाला इंस्टॉलर डाउनलोड करें और SHA-256 मिलाएँ। इंस्टॉल करने से पहले Pi के साथ साझा प्रोफ़ाइल का बैकअप लें। `%USERPROFILE%\.pi\agent`

   [HyxemCLI-Setup.exe](https://github.com/inhmx/HyxemCLI/releases/latest/download/HyxemCLI-Setup.exe) · [SHA256SUMS.txt](https://github.com/inhmx/HyxemCLI/releases/latest/download/SHA256SUMS.txt)

   ```powershell
   Get-FileHash .\HyxemCLI-Setup.exe -Algorithm SHA256
   ```

2. प्रोजेक्ट फ़ोल्डर में नया टर्मिनल खोलकर चलाएँ `hyxemcli`
3. कुंजी यहाँ से लें [@HyxemAi](https://t.me/HyxemAi)

   कुंजी आपके कंप्यूटर पर रखी जाती है। अनुरोधों और स्वचालित समीक्षा का शुल्क लग सकता है।

## मेनू

- `/hyxem` — मेनू
- `/index` — प्रोजेक्ट का नक्शा (Git)
- `/resume` — सत्र फिर शुरू करें
- `/pilot off` — अतिरिक्त समीक्षा बंद करें

> कौन से मॉड्यूल इस फ़ाइल का उपयोग करते हैं और उनके टेस्ट कहाँ हैं? कोई बदलाव न करें।

![HyxemCLI](../demo.gif)

[MIT](../../LICENSE) · [GitHub](https://github.com/inhmx/HyxemCLI)
