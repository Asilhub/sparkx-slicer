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
hdiutil attach -quiet -nobrowse "$T/rw.dmg"
cp Resources/AppIcon.icns /Volumes/Slicer/.VolumeIcon.icns && SetFile -a C /Volumes/Slicer 2>/dev/null || true
cp asboblar/dmg.DS_Store /Volumes/Slicer/.DS_Store   # oyna bezagi (fon, belgilar joyi) tayyor: Finder oynasi ochilmaydi
sync
hdiutil detach -quiet /Volumes/Slicer
hdiutil convert -quiet "$T/rw.dmg" -format UDZO -ov -o ornatuvchi/Slicer.dmg
echo "tayyor: ornatuvchi/Slicer.dmg"
