#!/bin/bash
# Slicer'ni o'rnatadi yoki yangilaydi:
#   curl -fsSL https://raw.githubusercontent.com/Asilhub/sparkx-slicer/main/sayt/ornat.sh | bash
# Kesish dvigateli OrcaSlicer bo'lmasa, uni ham rasmiy GitHub sahifasidan o'rnatadi.
set -euo pipefail

ornat() {
  local manbalar="${SLICER_MANBA:-https://github.com/Asilhub/sparkx-slicer/releases/latest/download https://idrokedu.uz/slicer}"
  local ilovalar="${SLICER_PAPKA:-/Applications}"
  local orca_url="https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v2.5.5/OrcaSlicer_Mac_universal_V2.5.5.dmg"
  local orca_sha="ff1657329ed3492f3e4f55812a50257c74f2988c6fdfcecebb7f4fd07b2ae24c"
  xato() { echo "Xato: $1" >&2; exit 1; }

  [ "$(uname -s)" = Darwin ] || xato "bu ilova faqat Mac uchun"
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ] || xato "Apple Silicon (M1 va undan yangi) Mac kerak"
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || xato "macOS 14 yoki undan yangisi kerak"
  [ -w "$ilovalar" ] || xato "$ilovalar papkasiga yozish huquqi yo'q"

  T=$(mktemp -d); trap 'hdiutil detach -quiet "$T/orca" 2>/dev/null || true; rm -rf "$T"' EXIT

  echo "Slicer yuklanmoqda…"
  local m tayyor=
  for m in $manbalar; do
    if curl -fsSL --retry 2 -o "$T/versiya.json" "$m/versiya.json" && curl -fL# --retry 2 -o "$T/Slicer.zip" "$m/Slicer.zip" &&
       [ "$(plutil -extract sha256 raw "$T/versiya.json")" = "$(shasum -a 256 "$T/Slicer.zip" | cut -d' ' -f1)" ]; then tayyor=1; break; fi
  done
  [ -n "$tayyor" ] || xato "yuklab bo'lmadi, internetni tekshiring"
  ditto -x -k "$T/Slicer.zip" "$T/yangi"
  codesign --verify --deep "$T/yangi/Slicer.app" || xato "yuklangan ilova buzuq"

  if pgrep -f "^$ilovalar/Slicer.app/Contents/MacOS/Slicer" >/dev/null; then
    xato "Slicer ochiq turibdi. Uni yoping va buyruqni qayta bering"
  fi
  rm -rf "$ilovalar/Slicer.app"
  ditto "$T/yangi/Slicer.app" "$ilovalar/Slicer.app"

  if [ ! -d /Applications/OrcaSlicer.app ]; then
    echo "Kesish dvigateli OrcaSlicer yuklanmoqda (367 MB)…"
    curl -fL# --retry 2 -o "$T/orca.dmg" "$orca_url"
    [ "$(shasum -a 256 "$T/orca.dmg" | cut -d' ' -f1)" = "$orca_sha" ] || xato "OrcaSlicer fayli buzuq"
    hdiutil attach -quiet -nobrowse -readonly -mountpoint "$T/orca" "$T/orca.dmg"
    ditto "$T/orca/OrcaSlicer.app" /Applications/OrcaSlicer.app
  fi

  echo "Tayyor: Slicer $(plutil -extract versiya raw "$T/versiya.json") o'rnatildi."
  [ -n "${SLICER_OCHMA:-}" ] || open "$ilovalar/Slicer.app"
}
ornat
