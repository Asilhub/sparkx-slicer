#!/bin/sh
# Slicer.app ni yig'adi. "./build.sh ornat" bo'lsa /Applications ga ham qo'yadi.
set -e
cd "$(dirname "$0")"
APP=Slicer.app V=$(cat VERSIYA)
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp -R Resources "$APP/Contents/Resources"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>uz.idrok.slicer</string>
<key>CFBundleName</key><string>Slicer</string>
<key>CFBundleExecutable</key><string>Slicer</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$V</string>
<key>CFBundleVersion</key><string>$V</string>
<key>LSApplicationCategoryType</key><string>public.app-category.graphics-design</string>
<key>NSHumanReadableCopyright</key><string>AGPL-3.0</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSLocalNetworkUsageDescription</key><string>Tayyor faylni 3D printerga yuborish uchun.</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/></dict>
<key>CFBundleDocumentTypes</key><array><dict>
<key>CFBundleTypeName</key><string>3D model</string>
<key>CFBundleTypeRole</key><string>Viewer</string>
<key>LSHandlerRank</key><string>Alternate</string>
<key>CFBundleTypeExtensions</key><array><string>stl</string><string>3mf</string><string>step</string><string>stp</string><string>obj</string></array>
</dict></array>
</dict></plist>
P
swiftc -O -swift-version 5 -target arm64-apple-macos14.0 Sources/*.swift -o "$APP/Contents/MacOS/Slicer"
codesign -s - -f "$APP" 2>/dev/null
if [ "$1" = ornat ]; then rm -rf /Applications/Slicer.app; cp -R "$APP" /Applications/; echo "o'rnatildi: /Applications/Slicer.app"; fi
echo "tayyor: $APP"
