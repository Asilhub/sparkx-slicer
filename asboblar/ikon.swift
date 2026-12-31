// Ilova belgisi: qatlamlardan yig'ilgan kub. swift asboblar/ikon.swift <chiqish.png>
import Cocoa
let S = 1024.0, r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: r)
func c(_ h: Int) -> NSColor { NSColor(red: Double(h >> 16) / 255, green: Double(h >> 8 & 255) / 255, blue: Double(h & 255) / 255, alpha: 1) }
func p(_ n: [(Double, Double)], _ k: NSColor) { let b = NSBezierPath(); b.move(to: NSPoint(x: n[0].0, y: n[0].1)); n.dropFirst().forEach { b.line(to: NSPoint(x: $0.0, y: $0.1)) }; b.close(); k.setFill(); b.fill() }
c(0x202327).setFill(); NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 185, yRadius: 185).fill()
let w = 270.0, d = 135.0, h = 52.0, x = S / 2
for i in 0..<5 {
    let y = 285 + Double(i) * 66, oxir = i == 4
    p([(x - w, y + d), (x, y), (x, y + h), (x - w, y + d + h)], c(oxir ? 0xff8a3d : 0xb9bfc6))
    p([(x + w, y + d), (x, y), (x, y + h), (x + w, y + d + h)], c(oxir ? 0xc95f1b : 0x7f878f))
    if oxir { p([(x - w, y + d + h), (x, y + h), (x + w, y + d + h), (x, y + 2 * d + h)], c(0xffb07a)) }
}
try! r.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
