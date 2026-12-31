// DMG oynasining foni: chapda ilova, o'ngda Applications, orada strelka. swift asboblar/dmg_fon.swift <chiqish.png> <miqyos>
import Cocoa
let k = Double(CommandLine.arguments[2])!, W = 600.0, H = 380.0
let r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(W * k), pixelsHigh: Int(H * k), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
r.size = NSSize(width: W, height: H)
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: r)
NSGradient(starting: NSColor(white: 0.97, alpha: 1), ending: NSColor(white: 0.87, alpha: 1))!.draw(in: NSRect(x: 0, y: 0, width: W, height: H), angle: -90)
func yoz(_ s: String, _ y: Double, _ o: Double, _ w: NSFont.Weight, _ c: Double) {
    let p = NSMutableParagraphStyle(); p.alignment = .center
    NSAttributedString(string: s, attributes: [.font: NSFont.systemFont(ofSize: o, weight: w), .foregroundColor: NSColor(white: c, alpha: 1), .paragraphStyle: p]).draw(in: NSRect(x: 0, y: y, width: W, height: o * 1.5))
}
yoz("Slicer'ni oʻrnatish", 312, 22, .semibold, 0.12)
yoz("Belgini Applications papkasiga sudrang", 288, 13, .regular, 0.38)
let s = NSBezierPath(); s.lineWidth = 5; s.lineCapStyle = .round; s.lineJoinStyle = .round
s.move(to: NSPoint(x: 268, y: 190)); s.line(to: NSPoint(x: 330, y: 190)); s.move(to: NSPoint(x: 312, y: 208)); s.line(to: NSPoint(x: 331, y: 190)); s.line(to: NSPoint(x: 312, y: 172))
NSColor(white: 0.55, alpha: 1).setStroke(); s.stroke()
try! r.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
