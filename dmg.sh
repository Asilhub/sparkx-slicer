#!/bin/sh
# Sudrab o'rnatiladigan ornatuvchi/Slicer.dmg ni yasaydi.
set -e
cd "$(dirname "$0")"
./build.sh
T=$(mktemp -d); trap 'hdiutil detach "/Volumes/Slicer" >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
if [ -e /Volumes/Slicer ]; then echo "Avval ochiq turgan Slicer diskini chiqaring" >&2; trap 'rm -rf "$T"' EXIT; exit 1; fi
swift asboblar/dmg_fon.swift "$T/1.png" 1
swift asboblar/dmg_fon.swift "$T/2.png" 2
mkdir -p "$T/d/.background" ornatuvchi
tiffutil -cathidpicheck "$T/1.png" "$T/2.png" -out "$T/d/.background/fon.tiff" >/dev/null 2>&1
cp -R Slicer.app "$T/d/"
ln -s /Applications "$T/d/Applications"
hdiutil create -quiet -volname Slicer -srcfolder "$T/d" -fs HFS+ -format UDRW "$T/rw.dmg"
hdiutil attach -quiet -noautoopen "$T/rw.dmg"
cp Resources/AppIcon.icns /Volumes/Slicer/.VolumeIcon.icns && SetFile -a C /Volumes/Slicer 2>/dev/null || true
osascript <<'A' || echo "Eslatma: oyna bezagi qo'yilmadi (Finder ruxsati yo'q)"
with timeout of 25 seconds
tell application "Finder"
  tell disk "Slicer"
    open
    set w to container window
    set current view of w to icon view
    set toolbar visible of w to false
    set statusbar visible of w to false
    set bounds of w to {300, 200, 900, 608}
    set o to icon view options of w
    set arrangement of o to not arranged
    set icon size of o to 112
    set text size of o to 13
    set background picture of o to file ".background:fon.tiff"
    set position of item "Slicer.app" of w to {160, 190}
    set position of item "Applications" of w to {440, 190}
    update without registering applications
    delay 1
    close
  end tell
end tell
end timeout
A
sync
hdiutil detach -quiet /Volumes/Slicer
hdiutil convert -quiet "$T/rw.dmg" -format UDZO -ov -o ornatuvchi/Slicer.dmg
echo "tayyor: ornatuvchi/Slicer.dmg"
