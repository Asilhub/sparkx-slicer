import Cocoa
import CryptoKit

// Ilovaning o'zini yangilashi. Har bir versiya chiqaruvchining kaliti bilan imzolangan:
// imzo mos kelmasa, fayl qayerdan kelganidan qat'i nazar o'rnatilmaydi.
let OCHIQ_KALIT = "v4Lo9Yx4XzlTqk4H/m0JFQOtJkBvqdx7vKljCQu0KN4="
let MANBALAR = ProcessInfo.processInfo.environment["SLICER_MANBA"].map { [$0] }
    ?? ["https://github.com/Asilhub/sparkx-slicer/releases/latest/download", "https://idrokedu.uz/slicer"]
let VERSIYA = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0"

struct Yangi: Codable { let versiya: String, sha256: String, izoh: String, imzo: String }

private func yukla(_ manzil: String, sekund: Double) async throws -> Data {
    guard let u = URL(string: manzil) else { throw Xato("Noto'g'ri manzil") }
    let r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: sekund)
    guard let (d, j) = try? await URLSession.shared.data(for: r), (j as? HTTPURLResponse)?.statusCode == 200 else { throw Xato("Internetga ulanib boʻlmadi") }
    return d
}

private func imzoTogri(_ y: Yangi) -> Bool {
    guard let k = Data(base64Encoded: OCHIQ_KALIT), let i = Data(base64Encoded: y.imzo), let ochiq = try? Curve25519.Signing.PublicKey(rawRepresentation: k) else { return false }
    return ochiq.isValidSignature(i, for: Data("\(y.versiya) \(y.sha256)".utf8))
}

/// Yangi versiya bo'lsa uni va qayerdan olinishini qaytaradi. Birinchi manba ishlamasa, ikkinchisi so'raladi.
func yangisi() async throws -> (Yangi, String)? {
    var oxirgi: Error = Xato("Internetga ulanib boʻlmadi")
    for m in MANBALAR {
        do {
            let y = try JSONDecoder().decode(Yangi.self, from: try await yukla(m + "/versiya.json", sekund: 10))
            guard imzoTogri(y) else { throw Xato("Yangilanish imzosi notoʻgʻri") }
            return y.versiya.compare(VERSIYA, options: .numeric) == .orderedDescending ? (y, m) : nil
        } catch { oxirgi = error }
    }
    throw oxirgi
}

/// Yangi versiyani yuklab, tekshirib, ilova o'rniga qo'yadi va qayta ochadi
func yangilan() async throws {
    guard let (y, m) = try await yangisi() else { throw Xato("Sizda eng yangi versiya") }
    let joy = Bundle.main.bundleURL
    guard !joy.path.hasPrefix("/Volumes/"), !joy.path.contains("/AppTranslocation/"), fm.isWritableFile(atPath: joy.deletingLastPathComponent().path) else {
        throw Xato("Avval Slicer'ni Applications papkasiga koʻchiring")
    }
    let zip = try await yukla(m + "/Slicer.zip", sekund: 300)
    guard SHA256.hash(data: zip).map({ String(format: "%02x", $0) }).joined() == y.sha256 else { throw Xato("Yuklangan fayl buzuq, qayta urinib koʻring") }
    // Almashtirish bir zumda bo'lishi uchun vaqtincha papka ilova turgan diskda ochiladi
    let papka = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: joy, create: true)
    defer { try? fm.removeItem(at: papka) }
    let z = papka.appendingPathComponent("Slicer.zip"), yangi = papka.appendingPathComponent("Slicer.app")
    try zip.write(to: z)
    guard try bajar("/usr/bin/ditto", ["-x", "-k", z.path, papka.path], sekund: 60).0 == 0,
          try bajar("/usr/bin/codesign", ["--verify", "--deep", yangi.path], sekund: 60).0 == 0,
          NSDictionary(contentsOf: yangi.appendingPathComponent("Contents/Info.plist"))?["CFBundleShortVersionString"] as? String == y.versiya
    else { throw Xato("Yangi versiya ochilmadi, eskisi joyida qoldi") }
    _ = try fm.replaceItemAt(joy, withItemAt: yangi)
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh")
    p.arguments = ["-c", "while kill -0 $0 2>/dev/null; do sleep 0.2; done; open -n \"$1\"", "\(ProcessInfo.processInfo.processIdentifier)", joy.path]
    try p.run()
    await MainActor.run { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { NSApp.terminate(nil) } }
}
