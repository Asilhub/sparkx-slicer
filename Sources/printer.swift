import Cocoa
import Darwin

// Printer (Moonraker): o'zi topadi, holatini kuzatadi, boshqaradi va fayl yuboradi.

/// Hozirgi printer manzili (ip:port). Printer sinfi o'zgartiradi.
var PRINTER = ""

func soro(_ yol: String, manzil: String? = nil, metod: String = "GET", tana: Data? = nil, tur: String? = nil, sekund: Double = 8) async throws -> [String: Any] {
    let manzil = manzil ?? PRINTER
    guard !manzil.isEmpty else { throw Xato("Printer hali ulanmagan") }
    guard let u = URL(string: "http://\(manzil)\(yol)") else { throw Xato("Notoʻgʻri manzil") }
    var r = URLRequest(url: u, timeoutInterval: sekund)
    r.httpMethod = metod
    if let tur { r.setValue(tur, forHTTPHeaderField: "Content-Type") }
    let d: Data, resp: URLResponse
    do {
        (d, resp) = tana != nil ? try await URLSession.shared.upload(for: r, from: tana!) : try await URLSession.shared.data(for: r)
    } catch { throw Xato("Printer javob bermadi. Yoqilganini va Wi-Fi'ni tekshiring.") }
    let j = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] ?? [:]
    let kod = (resp as? HTTPURLResponse)?.statusCode ?? 0
    guard (200..<300).contains(kod) else {
        throw Xato("Printer rad etdi (\(kod)): " + (((j["error"] as? [String: Any])?["message"] as? String) ?? ""))
    }
    return j
}
private func kod(_ s: String) -> String { s.addingPercentEncoding(withAllowedCharacters: .alphanumerics)! }

struct Uya: Equatable { var tur = "", rang = "#888888" }
struct Topilgan: Identifiable, Equatable { let manzil: String, nom: String; var id: String { manzil } }

/// Berilgan manzilda Moonraker bormi (faqat o'qiydi)
func printermi(_ manzil: String) async -> Topilgan? {
    guard let j = try? await soro("/printer/info", manzil: manzil, sekund: 4), let r = j["result"] as? [String: Any] else { return nil }
    let h = r["hostname"] as? String ?? ""
    return Topilgan(manzil: manzil, nom: h.hasPrefix("F022") ? "SPARKX i7 (\(h))" : h.isEmpty ? "Klipper printer" : h)
}

/// Port ochiqmi: tez tekshirish (bloklamaydigan connect)
private func ochiq(_ ip: String, _ port: UInt16, ms: Int32) -> Bool {
    var a = sockaddr_in(); a.sin_family = sa_family_t(AF_INET); a.sin_port = port.bigEndian; a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    guard inet_pton(AF_INET, ip, &a.sin_addr) == 1 else { return false }
    let s = socket(AF_INET, SOCK_STREAM, 0); guard s >= 0 else { return false }; defer { close(s) }
    _ = fcntl(s, F_SETFL, O_NONBLOCK)
    let r = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(s, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }
    if r == 0 { return true }
    guard errno == EINPROGRESS else { return false }
    var p = pollfd(fd: s, events: Int16(POLLOUT), revents: 0)
    guard poll(&p, 1, ms) == 1 else { return false }
    var e: Int32 = 0, l = socklen_t(4); getsockopt(s, SOL_SOCKET, SO_ERROR, &e, &l)
    return e == 0
}

/// Mac ulangan uy tarmoqlari: ["192.168.0", ...]
private func tarmoqlar() -> [String] {
    var l: [String] = [], b: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&b) == 0 else { return [] }; defer { freeifaddrs(b) }
    var p = b
    while let x = p?.pointee { p = x.ifa_next
        guard let a = x.ifa_addr, a.pointee.sa_family == UInt8(AF_INET), String(cString: x.ifa_name).hasPrefix("en") else { continue }
        var h = [CChar](repeating: 0, count: 64); getnameinfo(a, socklen_t(a.pointee.sa_len), &h, 64, nil, 0, NI_NUMERICHOST)
        let ip = String(cString: h).split(separator: ".")
        if ip.count == 4, ip[0] == "192" || ip[0] == "10" || ip[0] == "172" { l.append(ip[0...2].joined(separator: ".")) }
    }
    return l
}

@MainActor final class Printer: ObservableObject {
    enum Aloqa { case yoq, ulanmoqda, bor, uzildi }
    @Published var aloqa = Aloqa.yoq
    @Published var manzil = ""
    @Published var nom = ""
    @Published var qidirilmoqda = false
    @Published var topilgan: [Topilgan] = []
    @Published var qidirildi = false
    @Published var holat = ""
    @Published var fayl = ""
    @Published var foiz = 0.0
    @Published var qatlam = 0
    @Published var qatlamlar = 0
    @Published var qolgan: Double?
    @Published var soplo = 0.0
    @Published var soploM = 0.0
    @Published var stol = 0.0
    @Published var stolM = 0.0
    // yuklangan: hozir soploga ulangan uya
    @Published var uyalar: [Uya]?
    @Published var yuklangan: Int?
    @Published var buyruqda = false                     // pauza/davom/to'xtatish yuborilmoqda
    var ozgardi: (() -> Void)?, xabar: ((String, Bool) -> Void)?

    private let fayli = MALUMOT.appendingPathComponent("printer.json"), muhit = ProcessInfo.processInfo.environment
    private var soat: Task<Void, Never>?, xatolar = 0, oxirgiQidiruv = Date.distantPast, qutiBelgi = "", taxmin: (String, Double?) = ("", nil)

    var tayyor: Bool { aloqa == .bor && !holat.isEmpty }
    var band: Bool { holat == "printing" || holat == "paused" }
    var ip: String { String(manzil.split(separator: ":").first ?? "") }
    var holatUz: String {
        switch aloqa {
        case .yoq: return "Printer ulanmagan"
        case .ulanmoqda: return "Ulanmoqda…"
        case .uzildi: return "Printer javob bermayapti"
        case .bor: break
        }
        switch holat {
        case "printing": return "Chop etmoqda"
        case "paused": return "Pauzada"
        case "complete": return "Chop tugadi"
        case "error": return "Xatolik bor"
        case "": return "Printer hali tayyor emas"
        default: return "Boʻsh"
        }
    }

    func boshla() {
        let j = (try? Data(contentsOf: fayli)).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: String]
        // 1-versiyada manzil umumiy sozlamalar ichida edi
        let eski = ((try? Data(contentsOf: SOZLAMA)).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any])?["printer"] as? String
        nom = j?["nom"] ?? ""
        let m = muhit["PRINTER"] ?? j?["manzil"] ?? eski ?? ""
        if !m.isEmpty { ula(m, nom: nom) } else if SINOV == nil { Task { await qidir(ozi: true) } }
    }

    static func tozala(_ m: String) -> String? {
        let x = m.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: #"^https?://|/.*$"#, with: "", options: .regularExpression)
        guard x.range(of: #"^[\w.-]+(:\d+)?$"#, options: .regularExpression) != nil else { return nil }
        return x.contains(":") ? x : x + ":7125"
    }

    func ula(_ m: String, nom n: String = "") {
        guard let x = Self.tozala(m) else { xabar?("Manzil notoʻgʻri. Masalan: 192.168.1.50", true); return }
        manzil = x; PRINTER = x; nom = n; aloqa = .ulanmoqda; xatolar = 0; uyalar = nil; yuklangan = nil; qutiBelgi = ""; holat = ""; fayl = ""; ozgardi?()
        saqla()
        soat?.cancel()
        soat = Task { [weak self] in
            while !Task.isCancelled, let self {
                await self.yangila()
                try? await Task.sleep(for: .seconds(NSApp.isActive || SINOV != nil ? 3 : 15))
            }
        }
    }
    func uz() { soat?.cancel(); manzil = ""; PRINTER = ""; nom = ""; aloqa = .yoq; holat = ""; uyalar = nil; yuklangan = nil; saqla(); ozgardi?() }
    private func saqla() {
        guard muhit["PRINTER"] == nil else { return }
        try? fm.createDirectory(at: MALUMOT, withIntermediateDirectories: true)
        try? JSONSerialization.data(withJSONObject: ["manzil": manzil, "nom": nom]).write(to: fayli, options: .atomic)
    }

    /// Tarmoqdan qidiradi. ozi=true: bitta topilsa (yoki avvalgi printer boshqa manzilda bo'lsa) o'zi ulanadi
    func qidir(ozi: Bool) async {
        guard !qidirilmoqda else { return }
        qidirilmoqda = true; topilgan = []; oxirgiQidiruv = Date(); defer { qidirilmoqda = false; qidirildi = true }
        let asosiy = muhit["SLICER_QIDIR"].map { [$0] } ?? tarmoqlar() + (ip.split(separator: ".").count == 4 ? [ip.split(separator: ".")[0...2].joined(separator: ".")] : [])
        // Uyda ikkita router bo'lsa printer boshqa tarmoqda turadi: topilmasa, routerlarning odatiy manzillari ham ko'riladi
        for t in [asosiy, muhit["SLICER_QIDIR"] == nil ? ["192.168.0", "192.168.1", "192.168.100"].filter { !asosiy.contains($0) } : []] where topilgan.isEmpty {
            let l = Set(t).sorted().flatMap { x in (1...254).map { "\(x).\($0)" } }
            let bor = await withCheckedContinuation { (c: CheckedContinuation<[String], Never>) in DispatchQueue.global().async {
                let q = NSLock(); var r: [String] = []
                let navbat = OperationQueue(); navbat.maxConcurrentOperationCount = 64
                for i in l { navbat.addOperation { if ochiq(i, 7125, ms: 700) { q.lock(); r.append(i); q.unlock() } } }
                navbat.waitUntilAllOperationsAreFinished(); c.resume(returning: r)
            } }
            for i in bor.sorted() { if let x = await printermi(i + ":7125") { topilgan.append(x) } }
        }
        guard ozi, aloqa != .bor else { return }
        if let x = topilgan.first(where: { !nom.isEmpty && $0.nom == nom }) ?? (nom.isEmpty && topilgan.count == 1 ? topilgan[0] : nil), x.manzil != manzil {
            ula(x.manzil, nom: x.nom); xabar?("Printer topildi va ulandi: \(x.nom)", false)
        }
    }

    func yangila() async {
        let m = manzil
        do {
            let info = try await soro("/server/info", manzil: m)
            guard m == manzil else { return }
            if ((info["result"] as? [String: Any])?["klippy_state"] as? String) != "ready" { aloqa = .bor; holat = ""; xatolar = 0; return }
            let j = try await soro("/printer/objects/query?print_stats&virtual_sdcard&extruder&heater_bed&box", manzil: m)
            guard m == manzil else { return }
            let st = (j["result"] as? [String: Any])?["status"] as? [String: Any] ?? [:]
            func o(_ k: String) -> [String: Any] { st[k] as? [String: Any] ?? [:] }
            func son(_ v: Any?) -> Double { (v as? NSNumber)?.doubleValue ?? 0 }
            let ps = o("print_stats"), vs = o("virtual_sdcard"), eski = holat
            holat = ps["state"] as? String ?? ""; fayl = ps["filename"] as? String ?? ""
            foiz = son(vs["progress"]); qatlam = Int(son(vs["layer"])); qatlamlar = Int(son(vs["layer_count"]))
            soplo = son(o("extruder")["temperature"]); soploM = son(o("extruder")["target"]); stol = son(o("heater_bed")["temperature"]); stolM = son(o("heater_bed")["target"])
            aloqa = .bor; xatolar = 0
            if band, taxmin.0 != fayl {
                let b = try? await soro("/server/files/metadata?filename=" + kod(fayl), manzil: m)
                taxmin = (fayl, ((b?["result"] as? [String: Any])?["estimated_time"] as? NSNumber)?.doubleValue)
            }
            let d = son(ps["print_duration"])
            qolgan = !band ? nil : taxmin.1.map { max(0, $0 * (1 - foiz)) } ?? (foiz > 0.03 ? d * (1 - foiz) / foiz : nil)
            if eski == "printing", holat == "complete" { xabar?("Chop tugadi: \(fayl)", false); NSApp.requestUserAttention(.criticalRequest) }
            if eski == "printing", holat == "error" { xabar?("Printerda xatolik: \(ps["message"] as? String ?? "")", true); NSApp.requestUserAttention(.criticalRequest) }
            await quti(o("box"), m)
            if nom.isEmpty, let x = await printermi(m), m == manzil { nom = x.nom; saqla() }
        } catch {
            guard m == manzil, !Task.isCancelled else { return }
            xatolar += 1
            if xatolar >= 2 { aloqa = .uzildi; holat = ""; ozgardi?() }
            // Router printerga yangi manzil bergan bo'lishi mumkin
            if xatolar >= 3, SINOV == nil, muhit["PRINTER"] == nil, Date().timeIntervalSince(oxirgiQidiruv) > 300 { await qidir(ozi: true) }
        }
    }

    // CFS uyalari. Plastik nomini Creality kanali (9999) beradi, u jim bo'lsa kodidan bilinadi.
    private func quti(_ b: [String: Any], _ m: String) async {
        guard b["state"] as? String == "connect", let t = b["T1"] as? [String: Any], let r = t["color_value"] as? [String], let k = t["material_type"] as? [String], r.count == 4, k.count == 4 else {
            if uyalar != nil { uyalar = nil; yuklangan = nil; qutiBelgi = ""; ozgardi?() }
            return
        }
        yuklangan = (t["filament"] as? String).flatMap { "ABCD".firstIndex(of: Character($0.count == 1 ? $0 : "-")) }.map { "ABCD".distance(from: "ABCD".startIndex, to: $0) }
        let belgi = (r + k).joined(separator: ","); guard belgi != qutiBelgi else { return }
        let turi = ["00001": "PLA", "00002": "PLA", "00003": "PETG", "00004": "ABS", "00005": "TPU", "00006": "PLA", "01001": "PLA", "06001": "PETG"]
        let kodli = (0..<4).map { i in Uya(tur: turi[String(k[i].suffix(5))] ?? "", rang: r[i].count >= 6 ? "#" + r[i].suffix(6) : "#888888") }
        let aniq = await crealityUyalari(m)
        guard m == manzil else { return }
        uyalar = aniq ?? kodli; if aniq != nil || SINOV != nil { qutiBelgi = belgi }
        ozgardi?()
    }
    private func crealityUyalari(_ m: String) async -> [Uya]? {
        guard let u = URL(string: "ws://\(ip):9999") else { return nil }
        let w = URLSession.shared.webSocketTask(with: u); w.resume()
        let vaqt = Task { try? await Task.sleep(for: .seconds(4)); w.cancel() }
        defer { vaqt.cancel(); w.cancel(with: .normalClosure, reason: nil) }
        do {
            try await w.send(.string(#"{"method":"get","params":{"boxsInfo":1}}"#))
            while true {
                guard case .string(let s) = try await w.receive(), let j = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String: Any],
                      let l = (j["boxsInfo"] as? [String: Any])?["materialBoxs"] as? [[String: Any]],
                      let b = l.first(where: { $0["type"] as? Int == 0 && "\($0["state"] ?? "")" == "1" }), let ms = b["materials"] as? [[String: Any]] else { continue }
                return (0..<4).map { i in
                    guard let x = ms.first(where: { $0["id"] as? Int == i }), "\(x["state"] ?? "0")" != "0" else { return Uya() }
                    return Uya(tur: x["type"] as? String ?? "", rang: "#" + (x["color"] as? String ?? "888888").suffix(6))
                }
            }
        } catch { return nil }
    }

    /// pause | resume | cancel. Holat aynan yuborishdan oldin qayta tekshiriladi.
    func boshqar(_ b: String) async {
        buyruqda = true; defer { buyruqda = false }
        await yangila()
        guard aloqa == .bor, b == "pause" ? holat == "printing" : b == "resume" ? holat == "paused" : band else { xabar?("Printer holati oʻzgargan, qaytadan qarang", true); return }
        do { _ = try await soro("/printer/print/\(b)", metod: "POST", sekund: 120); xabar?(["pause": "Pauza qilindi", "resume": "Chop davom etmoqda", "cancel": "Chop toʻxtatildi"][b]!, false) }
        catch { xabar?(error.localizedDescription, true) }
        await yangila()
    }

    func yubor(_ g: URL, nom: String, boshla: Bool, tez: Bool) async throws {
        func tekshir() async throws {   // aynan yuborishdan oldin qayta tekshiriladi
            await yangila()
            guard tayyor else { throw Xato("Printer tayyor emas yoki ulanmagan. Faylni saqlab qoʻyishingiz mumkin.") }
            guard !band else { throw Xato("Printer band: \(fayl). Avval oʻsha ish tugasin.") }
        }
        try await tekshir()
        let b = "slicer-\(UUID().uuidString)"
        var t = Data("--\(b)\r\nContent-Disposition: form-data; name=\"root\"\r\n\r\ngcodes\r\n--\(b)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(nom)\"\r\nContent-Type: application/octet-stream\r\n\r\n".utf8)
        t.append(try Data(contentsOf: g)); t.append(Data("\r\n--\(b)--\r\n".utf8))
        let j = try await soro("/server/files/upload", metod: "POST", tana: t, tur: "multipart/form-data; boundary=\(b)", sekund: 300)
        let saqlangan = ((j["item"] ?? (j["result"] as? [String: Any])?["item"]) as? [String: Any])?["path"] as? String ?? nom
        guard boshla else { return }
        try await tekshir()
        _ = try await soro("/printer/gcode/script?script=" + kod("SAVE_VARIABLE VARIABLE=fast_start VALUE=\(tez ? 1 : 0)"), metod: "POST", sekund: 30)
        _ = try await soro("/printer/print/start?filename=" + kod(saqlangan), metod: "POST", sekund: 60)
        await yangila()
    }
}
