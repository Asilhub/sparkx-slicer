# Slicer

Creality SPARKX i7 (0.4 mm soplo) uchun o'zbekcha, sodda slicer. Mac ilovasi. Dvigateli: [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer).

![Slicer oynasi](rasm/ekran.png)

*A simple Uzbek-language Mac slicer for the Creality SPARKX i7, built on the OrcaSlicer engine.*

## O'rnatish

Terminal'ga qo'ying. OrcaSlicer bo'lmasa, uni ham o'rnatadi:

```bash
curl -fsSL https://raw.githubusercontent.com/Asilhub/sparkx-slicer/main/sayt/ornat.sh | bash
```

Yoki [Slicer.dmg](https://github.com/Asilhub/sparkx-slicer/releases/latest/download/Slicer.dmg) faylini yuklab, belgini Applications papkasiga sudrang. Ilovada Apple imzosi yo'q, shuning uchun DMG bilan birinchi ochishda Tizim sozlamalari → Maxfiylik va xavfsizlik → "Baribir ochish" kerak bo'ladi. Bu yo'lda [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer/releases)ni alohida o'rnatasiz.

Kerak: macOS 14+, Apple Silicon (M1 va yangiroq). STEP fayllar uchun FreeCAD ham kerak.

Printerni ilova tarmoqdan o'zi topadi. Topmasa, tepadagi **Printer** tugmasida manzilini kiriting.

## Yangilanish

Yangi versiya chiqsa, o'ng panel pastida "yangilash" tugmasi chiqadi. Bir bosishda yuklaydi, imzosini tekshiradi va qayta ochiladi. Ilova yangilanishni GitHub'dan, u ishlamasa idrokedu.uz serveridan so'raydi, boshqa ma'lumot yubormaydi.

## Imkoniyatlar

- STL, 3MF, STEP, OBJ; PLA, PETG, TPU, ABS
- Tayanch va hoshiyani detalga qarab o'zi tanlaydi
- Bo'yashda yuza yozuvi bilan birga olinadi, faqat yozuvni ham bo'yash mumkin; rang necha marta almashishi oldindan ko'rinadi
- Detal ichini to'ldirishning 14 xil naqshi, ichini ochib ko'rish
- Ko'p rangli chop (CFS): qismlarga alohida rang, yuzani bo'yash, balandlik bo'yicha rang; 3MF ichidagi ranglar ham o'qiladi
- Printerni o'zi topadi, holati, qatlami, gradusi, CFS uyalari va kamerasi; pauza, davom, to'xtatish
- Printerga yuborish yoki darhol chop etish, "Tez chop"

Ko'p rangli chop hali haqiqiy printerda sinab koʻrilmagan: avval kichik detalda tekshiring. Ko'p rangda hamma uyadagi plastik bir turda bo'lishi kerak. Hali yo'q: bir stolga bir nechta detal.

> Profillar faqat SPARKX i7 uchun. Boshqa printerda ishlatmang.

## Zavod profilidan farqlar

- PLA: stol 65° (zavodda 55°), birinchi 2 qatlam shamolsiz, hoshiya 5-8 mm, detalga yopishgan va 2 qatlam (ikkinchisini `Sources/hoshiya.swift` qo'shadi).
- PETG: soplo 250°, stol 100° (zavodda stol 70°).
- Birinchi qatlam 30/50 mm/s (zavodda 60/95), infill gyroid (zavodda grid).
- Boshlang'ich chiziqdan keyin soplo Z 0.1 da (zavod kodida -0.1).
- Gcode'ga `; multicolor_method = 1` qo'shiladi: printer makrosi Creality faylidagidek ishlashi uchun.

## Ishlab chiqish

- `./build.sh` yig'adi, `./build.sh ornat` /Applications'ga ham qo'yadi (Xcode buyruq qatori vositalari kerak)
- `./chiqar.sh 1.2 "Nima o'zgardi"` yangi versiyani GitHub'ga va serverga chiqaradi (imzo kaliti `~/.config/slicer/imzo.key`)
- `Sources/` oyna (SwiftUI), dvigatel, printer (Moonraker), yangilanish; `Resources/web/` 3D ko'rinish va mantiq; `Resources/profil/` i7 profillari (`asboblar/profil_yasa.py`)
- Sinov: `SLICER_SINOV=skript.js SLICER_MALUMOT=/tmp/x PRINTER=127.0.0.1:7801 Slicer.app/Contents/MacOS/Slicer` skriptni ilova ichida bajaradi va rasmini chiqaradi

## Litsenziya

[AGPL-3.0](LICENSE). Printer profillari Creality Print (AGPL-3.0) profillaridan olingan va o'zgartirilgan. Ichida: three.js (MIT). Creality bilan aloqasi yo'q.
