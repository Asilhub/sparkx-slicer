#!/bin/bash
# Yangi versiya chiqaradi: ./chiqar.sh 1.2 "Nima o'zgardi"
# Yig'adi, imzolaydi, GitHub'ga va serverga qo'yadi. O'rnatilgan ilovalar yangilanishni o'zi ko'radi.
set -euo pipefail
cd "$(dirname "$0")"
V=${1:?versiya kerak, masalan 1.2}; IZOH=${2:?nima ozgarganini yozing}
KALIT=${SLICER_KALIT:-$HOME/.config/slicer/imzo.key}
[[ $V =~ ^[0-9]+(\.[0-9]+)+$ ]] || { echo "Versiya raqami noto'g'ri: $V" >&2; exit 1; }
[ -f "$KALIT" ] || { echo "Imzo kaliti topilmadi: $KALIT" >&2; exit 1; }
if git rev-parse -q --verify "refs/tags/v$V" >/dev/null; then echo "v$V allaqachon chiqarilgan" >&2; exit 1; fi

echo "$V" > VERSIYA
./dmg.sh
O=ornatuvchi
rm -f "$O/Slicer.zip"; ditto -c -k --keepParent Slicer.app "$O/Slicer.zip"
SHA=$(shasum -a 256 "$O/Slicer.zip" | cut -d' ' -f1)
IMZO=$(swift asboblar/imzo.swift "$KALIT" "$V $SHA")
python3 - "$V" "$SHA" "$IZOH" "$IMZO" > "$O/versiya.json" <<'P'
import json, sys
print(json.dumps(dict(zip(('versiya', 'sha256', 'izoh', 'imzo'), sys.argv[1:])), ensure_ascii=False, indent=1))
P
[ -z "${FAQAT_YIG:-}" ] || { echo "yig'ildi: $O"; exit 0; }

git add -A
git diff --cached --quiet || git commit -q -m "v$V: $IZOH"
git tag "v$V"
git push -q origin main "v$V"
gh release create "v$V" --title "Slicer $V" --notes "$IZOH" "$O/Slicer.dmg" "$O/Slicer.zip" "$O/versiya.json"
# versiya.json oxirida: ilova yangi raqamni fayl tayyor bo'lgandagina ko'radi
scp -q "$O/Slicer.dmg" "$O/Slicer.zip" sayt/index.html sayt/ornat.sh rasm/ekran.png contabo:/var/www/slicer/
scp -q "$O/versiya.json" contabo:/var/www/slicer/
ssh contabo 'chmod 644 /var/www/slicer/*'
echo "chiqarildi: v$V"
