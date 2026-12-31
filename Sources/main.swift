import Cocoa
import WebKit
import UniformTypeIdentifiers
import SwiftUI

let ORCA = "/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer"
let FREECAD = "/Applications/FreeCAD.app/Contents/Resources/bin/freecadcmd"
let SINOV = ProcessInfo.processInfo.environment["SLICER_SINOV"]
let TURLAR = ["stl", "3mf", "step", "stp", "obj"]

struct Xato: LocalizedError { let matn: String; init(_ m: String) { matn = m }; var errorDescription: String? { matn } }

let fm = FileManager.default
let MALUMOT = ProcessInfo.processInfo.environment["SLICER_MALUMOT"].map { URL(fileURLWithPath: $0) }
    ?? fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Slicer")
let SOZLAMA = MALUMOT.appendingPathComponent("sozlamalar.json")
let ISH = fm.temporaryDirectory.appendingPathComponent("slicer-\(ProcessInfo.processInfo.processIdentifier)")

/// Hozir ishlayotgan kesish jarayoni ("To'xtatish" tugmasi uchun)
final class Jarayon {
    static let shared = Jarayon()
    private let qulf = NSLock(); private var p: Process?, toxtadi = false
    func boshla(_ x: Process) { qulf.lock(); p = x; toxtadi = false; qulf.unlock() }
    func tugadi() -> Bool { qulf.lock(); defer { p = nil; qulf.unlock() }; return toxtadi }
    func toxtat() { qulf.lock(); if let p, p.isRunning { toxtadi = true; p.terminate() }; qulf.unlock() }
}

/// Dasturni ishga tushirib, tugashini kutadi. Chiqishi faylga yoziladi (pipe to'lib qotib qolmasin).
func bajar(_ yol: String, _ arg: [String], muhit: [String: String] = [:], sekund: Double, toxtaydi: Bool = false) throws -> (Int32, String) {
    guard fm.isExecutableFile(atPath: yol) else { throw Xato("Dastur topilmadi: \(yol)") }
    let log = ISH.appendingPathComponent("log-\(UUID().uuidString).txt")
    fm.createFile(atPath: log.path, contents: nil)
    defer { try? fm.removeItem(at: log) }
    let h = try FileHandle(forWritingTo: log)
    let p = Process()
    p.executableURL = URL(fileURLWithPath: yol)
    p.arguments = arg
    p.currentDirectoryURL = ISH
    p.environment = ProcessInfo.processInfo.environment.merging(muhit) { $1 }
    p.standardOutput = h; p.standardError = h
    let tugadi = DispatchSemaphore(value: 0)
    p.terminationHandler = { _ in tugadi.signal() }
    try p.run()
    if toxtaydi { Jarayon.shared.boshla(p) }
    if tugadi.wait(timeout: .now() + sekund) == .timedOut {
        p.terminate()
        throw Xato("\(Int(sekund)) soniyada tugamadi, to'xtatildi")
    }
    try? h.close()
    if toxtaydi, Jarayon.shared.tugadi() { throw Xato("Tayyorlash toʻxtatildi") }
    return (p.terminationStatus, (try? String(contentsOf: log, encoding: .utf8)) ?? "")
}

/// Har qanday 3D faylni STL'larga aylantiradi: [(nom, fayl)]
func stlga(_ src: URL) throws -> [(String, URL)] {
    let ext = src.pathExtension.lowercased(), nom = src.deletingPathExtension().lastPathComponent
    guard TURLAR.contains(ext) else { throw Xato("Bu turdagi fayl ochilmaydi: .\(ext). STL, 3MF, STEP yoki OBJ kerak.") }
    let papka = ISH.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: papka, withIntermediateDirectories: true)
    if ext == "stl" {
        let d = papka.appendingPathComponent("model.stl"); try fm.copyItem(at: src, to: d); return [(nom, d)]
    }
    if ext == "step" || ext == "stp" {
        let d = papka.appendingPathComponent("model.stl")
        guard let py = Bundle.main.url(forResource: "step", withExtension: "py") else { throw Xato("step.py topilmadi") }
        let (_, log) = try bajar(FREECAD, [py.path], muhit: ["SL_IN": src.path, "SL_OUT": d.path], sekund: 180)
        guard fm.fileExists(atPath: d.path) else { throw Xato("STEP fayl o'qilmadi. " + log.suffix(200)) }
        return [(nom, d)]
    }
    let (_, log) = try bajar(ORCA, ["--datadir", ISH.appendingPathComponent("orca").path, "--export-stls", papka.path, src.path], sekund: 120)
    var top: [URL] = []
    if let e = fm.enumerator(at: papka, includingPropertiesForKeys: nil) {
        for case let u as URL in e where u.pathExtension.lowercased() == "stl" { top.append(u) }
    }
    guard !top.isEmpty else { throw Xato("Faylda model topilmadi. " + log.suffix(200)) }
    top.sort { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
    return top.map { u in
        let n = u.deletingPathExtension().lastPathComponent.replacingOccurrences(of: #"^obj_\d+_"#, with: "", options: .regularExpression)
        return (n.isEmpty ? nom : (top.count == 1 ? nom : n), u)
    }
}

/// Orca gcode'ini shu printerga moslaydi: Creality sarlavhasi, printer ekrani uchun rasm va CFS uyasi.
/// Ko'p rangda uyalar gcode'da allaqachon to'g'ri, uya faqat bir rangda yoziladi.
func moslash(_ s: String, uya: Int?, surat: [String]) throws -> String {
    guard let r = s.range(of: "; HEADER_BLOCK_END\n") else { throw Xato("Gcode sarlavhasi kutilgandek emas") }
    var bosh = String(s[..<r.upperBound]) + "\n; multicolor_method = 1 \n"
    for (o, b) in zip([140, 260], surat) {
        bosh += "; THUMBNAIL_BLOCK_START\n\n;\n; thumbnail begin \(o)x\(o) \(b.count)\n"
        var i = b.startIndex
        while i < b.endIndex { let j = b.index(i, offsetBy: 78, limitedBy: b.endIndex) ?? b.endIndex; bosh += "; \(b[i..<j])\n"; i = j }
        bosh += "; thumbnail end\n; THUMBNAIL_BLOCK_END\n\n"
    }
    var qolgan = String(s[r.upperBound...])
    if let uya, uya > 0 {
        // Boshlang'ich kod birinchi 400 qatorda. Aynan ikkita qator uyani tanlaydi.
        guard let t = qolgan.range(of: "\nT0\n"), let m = qolgan.range(of: "\nM8200 P S0\n") else { throw Xato("CFS uyasini gcode'ga yozib bo'lmadi") }
        let (a, b) = m.lowerBound < t.lowerBound ? ((t, "\nT\(uya)\n"), (m, "\nM8200 P S\(uya)\n")) : ((m, "\nM8200 P S\(uya)\n"), (t, "\nT\(uya)\n"))
        qolgan.replaceSubrange(a.0, with: a.1)   // avval keyingisi, indekslar siljimasin
        qolgan.replaceSubrange(b.0, with: b.1)
    }
    return bosh + qolgan
}

// MARK: Sahifa uchun ichki API (sl://app/...)

final class Api: NSObject, WKURLSchemeHandler {
    var faol = Set<ObjectIdentifier>()
    var fayllar: [String: URL] = [:]      // id -> STL
    var kesilgan: URL?
    weak var oyna: NSWindow?

    func webView(_ w: WKWebView, stop t: WKURLSchemeTask) { faol.remove(ObjectIdentifier(t)) }

    func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
        faol.insert(ObjectIdentifier(t))
        let r = t.request, url = r.url!
        Task { @MainActor in
            var kod = 200, tur = "application/json", tana = Data()
            do {
                (tana, tur) = try await self.javob(url, r)
            } catch {
                kod = 500
                tana = try! JSONSerialization.data(withJSONObject: ["xato": error.localizedDescription])
            }
            guard self.faol.remove(ObjectIdentifier(t)) != nil else { return }
            t.didReceive(HTTPURLResponse(url: url, statusCode: kod, httpVersion: "HTTP/1.1",
                headerFields: ["Content-Type": tur, "Content-Length": "\(tana.count)", "Cache-Control": "no-store"])!)
            t.didReceive(tana); t.didFinish()
        }
    }

    func json(_ o: Any) throws -> (Data, String) { (try JSONSerialization.data(withJSONObject: o), "application/json") }

    func royxat(_ l: [(String, URL)]) throws -> (Data, String) {
        try json(["modellar": l.map { n, u -> [String: String] in
            let id = UUID().uuidString; fayllar[id] = u; return ["nom": n, "id": id]
        }])
    }

    func fonda<T>(_ f: @escaping () throws -> T) async throws -> T {
        try await withCheckedThrowingContinuation { c in
            DispatchQueue.global(qos: .userInitiated).async { c.resume(with: Result { try f() }) }
        }
    }

    func och(_ u: URL) async throws -> (Data, String) {
        guard fm.fileExists(atPath: u.path) else { throw Xato("Fayl topilmadi, koʻchirilgan yoki oʻchirilgan boʻlishi mumkin: \(u.lastPathComponent)") }
        let r: (Data, String)
        if u.pathExtension.lowercased() == "3mf" {   // qism va ranglar yo'qolmasin: avval sahifaning o'zi o'qib ko'radi
            let id = UUID().uuidString, d = ISH.appendingPathComponent(id + ".3mf")
            try fm.copyItem(at: u, to: d); fayllar[id] = d
            r = try json(["modellar": [["nom": u.deletingPathExtension().lastPathComponent, "id": id, "uchmf": true] as [String: Any]]])
        } else { r = try royxat(try await fonda { try stlga(u) }) }
        if SINOV == nil { await MainActor.run { NSDocumentController.shared.noteNewRecentDocumentURL(u) } }
        return r
    }

    @MainActor func javob(_ url: URL, _ r: URLRequest) async throws -> (Data, String) {
        let q = Dictionary((URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []).map { ($0.name, $0.value ?? "") }) { $1 }
        let tana = r.httpBody ?? r.httpBodyStream.map { s in
            s.open(); defer { s.close() }
            var d = Data(), b = [UInt8](repeating: 0, count: 1 << 16)
            while case let n = s.read(&b, maxLength: b.count), n > 0 { d.append(b, count: n) }
            return d
        } ?? Data()
        switch url.path {
        case "/api/och":
            if let y = q["yol"] { return try await och(URL(fileURLWithPath: y)) }
            let p = NSOpenPanel()
            p.allowedContentTypes = TURLAR.compactMap { UTType(filenameExtension: $0) }
            guard await p.beginSheetModal(for: oyna!) == .OK, let u = p.url else { return try json(["modellar": []]) }
            return try await och(u)
        case "/api/stl":
            guard let u = fayllar[q["id"] ?? ""] else { throw Xato("Model topilmadi") }
            return (try Data(contentsOf: u), "application/octet-stream")
        case "/api/aylantir":   // sahifa o'qiy olmagan 3MF'ni dvigatel STL qilib beradi
            guard let u = fayllar[q["id"] ?? ""] else { throw Xato("Model topilmadi") }
            return try royxat(try await fonda { try stlga(u) })
        case "/api/model":   // burilgan, o'lchami o'zgargan tayyor model; ko'p rangda 3MF
            try tana.write(to: ISH.appendingPathComponent(q["tur"] == "3mf" ? "kesish.3mf" : "kesish.stl")); return try json(["hajm": tana.count])
        case "/api/kes":
            kesilgan = nil
            guard let j = try JSONSerialization.jsonObject(with: tana) as? [String: Any], let uya = j["uya"] as? Int, (0...3).contains(uya) else { throw Xato("So'rov noto'g'ri") }
            let log = try await fonda { () -> String in
                let kop = j["kop"] as? Bool == true, fl = j["filamentlar"] as? [Any] ?? []
                for (i, f) in fl.enumerated() { try JSONSerialization.data(withJSONObject: f).write(to: ISH.appendingPathComponent("uya\(i).json")) }
                for k in ["printer", "process", "filament"] {
                    try JSONSerialization.data(withJSONObject: j[k] ?? [:]).write(to: ISH.appendingPathComponent(k + ".json"))
                }
                let out = ISH.appendingPathComponent("natija")
                try? fm.removeItem(at: out); try fm.createDirectory(at: out, withIntermediateDirectories: true)
                let (kod, log) = try bajar(ORCA, ["--datadir", ISH.appendingPathComponent("orca").path, "--load-settings", "printer.json;process.json",
                    "--load-filaments", kop ? "uya0.json;uya1.json;uya2.json;uya3.json" : "filament.json", "--arrange", "0", "--slice", "0", "--export-statistics", "--outputdir", out.path, kop ? "kesish.3mf" : "kesish.stl"], sekund: 1800, toxtaydi: true)
                let g = out.appendingPathComponent("plate_1.gcode")
                guard kod == 0, fm.fileExists(atPath: g.path) else {
                    let m = log.split(separator: "\n").filter { !$0.contains("run found error") }.suffix(6).joined(separator: "\n")
                    throw Xato("Tayyorlab boʻlmadi. " + (kod == 156 && m.isEmpty ? "Detalning havoda turgan qismi boʻlishi mumkin: tayanchni Avto qilib koʻring (kod 156)." : m.isEmpty ? "Qoʻlda oʻzgartirilgan sozlamalarni tekshiring (kod \(kod))." : m))
                }
                let asl = try String(contentsOf: g, encoding: .utf8)
                try moslash(j["ikkiQavat"] as? Bool == true ? ikkiQavatHoshiya(asl) : asl, uya: kop ? nil : uya, surat: j["surat"] as? [String] ?? []).write(to: g, atomically: true, encoding: .utf8)
                return log
            }
            kesilgan = ISH.appendingPathComponent("natija/plate_1.gcode")
            return try json(["log": log])
        case "/api/gcode":
            guard let k = kesilgan else { throw Xato("Avval detalni tayyorlang") }
            return (try Data(contentsOf: k), "text/plain; charset=utf-8")
        case "/api/sozlama":
            if r.httpMethod == "POST" {
                guard (try? JSONSerialization.jsonObject(with: tana)) != nil else { throw Xato("Sozlama buzuq") }
                try fm.createDirectory(at: MALUMOT, withIntermediateDirectories: true)
                try tana.write(to: SOZLAMA, options: .atomic)
                return try json(["ok": true])
            }
            return ((try? Data(contentsOf: SOZLAMA)) ?? Data("{}".utf8), "application/json")
        default:
            let ildiz = Bundle.main.resourceURL!.standardizedFileURL
            let f = ildiz.appendingPathComponent(url.path == "/" ? "web/index.html" : String(url.path.dropFirst())).standardizedFileURL
            guard f.path.hasPrefix(ildiz.path + "/"), let d = try? Data(contentsOf: f) else { throw Xato("Topilmadi: \(url.path)") }
            let turlar = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "json": "application/json", "svg": "image/svg+xml"]
            return (d, turlar[f.pathExtension] ?? "application/octet-stream")
        }
    }
}

// MARK: Ilova

/// Fayl oynaga tashlanganda haqiqiy yo'li bilan ochiladi (shunda "Oxirgi fayllar"ga tushadi)
final class Web: WKWebView {
    var tashlandi: ((URL) -> Void)?, ustida: ((Bool) -> Void)?
    private func fayl(_ s: NSDraggingInfo) -> URL? {
        (s.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL])?.first
    }
    private func belgi(_ y: Bool) { ustida?(y) }
    override func draggingEntered(_ s: NSDraggingInfo) -> NSDragOperation { guard fayl(s) != nil else { return [] }; belgi(true); return .copy }
    override func draggingUpdated(_ s: NSDraggingInfo) -> NSDragOperation { fayl(s) == nil ? [] : .copy }
    override func draggingExited(_ s: NSDraggingInfo?) { belgi(false) }
    override func prepareForDragOperation(_ s: NSDraggingInfo) -> Bool { fayl(s) != nil }
    override func performDragOperation(_ s: NSDraggingInfo) -> Bool { belgi(false); guard let u = fayl(s) else { return false }; tashlandi?(u); return true }
}

@MainActor final class Ilova: NSObject, NSApplicationDelegate, NSMenuDelegate {
    let model = Model()
    var oyna: NSWindow!

    func applicationDidFinishLaunching(_ n: Notification) {
        try? fm.createDirectory(at: ISH, withIntermediateDirectories: true)
        let h = NSHostingController(rootView: Asosiy(m: model, p: model.printer))
        h.sceneBridgingOptions = [.toolbars, .title]
        oyna = NSWindow(contentViewController: h)
        oyna.styleMask = [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView]
        oyna.title = "Slicer"; oyna.toolbarStyle = .unified; oyna.minSize = NSSize(width: 960, height: 620)
        oyna.setContentSize(NSSize(width: 1280, height: 820)); oyna.center()
        if SINOV == nil { oyna.setFrameAutosaveName("asosiy2") }
        model.boshla(oyna)
        menyu()
        if SINOV != nil { oyna.orderBack(nil); return }   // sinov oynasi ishga xalaqit bermasin
        oyna.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }
    func application(_ a: NSApplication, open urls: [URL]) { urls.forEach(model.och) }

    let oxirgi = NSMenu(title: "Oxirgi fayllar")
    func menyu() {
        let m = NSMenu()
        @discardableResult func bolim(_ nom: String, _ items: [NSMenuItem]) -> NSMenu {
            let i = NSMenuItem(); let s = NSMenu(title: nom); items.forEach(s.addItem); i.submenu = s; m.addItem(i); return s
        }
        func js(_ nom: String, _ buyruq: String, _ t: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: nom, action: #selector(buyruqBajar(_:)), keyEquivalent: t); i.keyEquivalentModifierMask = mod; i.target = self; i.representedObject = buyruq; return i
        }
        func tizim(_ nom: String, _ a: Selector, _ t: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: nom, action: a, keyEquivalent: t); i.keyEquivalentModifierMask = mod; return i
        }
        let haqida = NSMenuItem(title: "Slicer haqida", action: #selector(haqidaOyna), keyEquivalent: ""); haqida.target = self
        bolim("Slicer", [haqida, js("Yangilanishni tekshirish…", "yangilash"), .separator(), js("Hamma sozlamalar…", "sozlamalar", ","), js("Printer…", "printer"), .separator(),
            tizim("Slicer'ni yashirish", #selector(NSApplication.hide(_:)), "h"), tizim("Boshqalarni yashirish", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), .separator(),
            tizim("Slicer'dan chiqish", #selector(NSApplication.terminate(_:)), "q")])
        let ox = NSMenuItem(title: "Oxirgi fayllar", action: nil, keyEquivalent: ""); ox.submenu = oxirgi; oxirgi.delegate = self
        bolim("Fayl", [js("Ochish…", "och", "o"), ox, .separator(), js("Tayyorlash", "kes", "r"), js("Gcode'ni saqlash…", "saqla", "s"), js("Printerga yuborish…", "chop", "p"), .separator(), tizim("Yopish", #selector(NSWindow.performClose(_:)), "w")])
        bolim("Tahrir", [js("Orqaga", "orqaga", "z"), .separator(), tizim("Kesib olish", #selector(NSText.cut(_:)), "x"), tizim("Nusxa olish", #selector(NSText.copy(_:)), "c"),
            tizim("Qo'yish", #selector(NSText.paste(_:)), "v"), tizim("Hammasini belgilash", #selector(NSText.selectAll(_:)), "a")])
        bolim("Detal", [js("Yaxshi tomoniga yotqizish", "yotqiz", "l"), js("Yuza tanlab yotqizish", "yuza", "f"), js("Rangga boʻyash", "boya", "b"), .separator(), js("X bo'yicha burish", "x", "1", [.command, .option]), js("Y bo'yicha burish", "y", "2", [.command, .option]), js("Z bo'yicha burish", "z", "3", [.command, .option])])
        bolim("Ko'rinish", [js("Model", "model", "1"), js("Tayyor detal", "tayyor", "2"), js("Ichi", "ichi", "3"), .separator(), js("Detalga yaqinlashish", "qara", "0"), js("Tepadan", "tepa"), js("Olddan", "old"), js("Yondan", "yon"), .separator(),
            tizim("To'liq ekran", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        NSApp.windowsMenu = bolim("Oyna", [tizim("Kichraytirish", #selector(NSWindow.performMiniaturize(_:)), "m"), tizim("Kattalashtirish", #selector(NSWindow.performZoom(_:)))])
        NSApp.mainMenu = m
    }
    @objc func buyruqBajar(_ i: NSMenuItem) {
        guard oyna.attachedSheet == nil else { return NSSound.beep() }
        let b = i.representedObject as! String
        // Matn maydonida Cmd+Z matnning o'zini qaytaradi
        if b == "orqaga", let t = oyna.firstResponder as? NSText { t.undoManager?.undo(); return }
        model.menyudan(b)
    }
    func menuNeedsUpdate(_ m: NSMenu) {
        m.removeAllItems()
        for u in NSDocumentController.shared.recentDocumentURLs {
            let i = NSMenuItem(title: u.lastPathComponent, action: #selector(oxirgiOch(_:)), keyEquivalent: ""); i.target = self; i.representedObject = u
            i.toolTip = u.path; i.image = NSWorkspace.shared.icon(forFile: u.path); i.image?.size = NSSize(width: 16, height: 16); m.addItem(i)
        }
        if m.items.isEmpty { m.addItem(NSMenuItem(title: "Hali yo'q", action: nil, keyEquivalent: "")); return }
        m.addItem(.separator())
        m.addItem(NSMenuItem(title: "Ro'yxatni tozalash", action: #selector(NSDocumentController.clearRecentDocuments(_:)), keyEquivalent: ""))
    }
    @objc func oxirgiOch(_ i: NSMenuItem) { if let u = i.representedObject as? URL { model.och(u) } }
    @objc func haqidaOyna() {
        NSApp.orderFrontStandardAboutPanel(options: [.credits: NSAttributedString(string: "SPARKX i7 uchun sodda slicer.\nDvigateli: OrcaSlicer.", attributes: [.font: NSFont.systemFont(ofSize: 11), .foregroundColor: NSColor.secondaryLabelColor])])
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ n: Notification) { Jarayon.shared.toxtat(); try? fm.removeItem(at: ISH) }
}

let ilova = MainActor.assumeIsolated { Ilova() }
NSApplication.shared.delegate = ilova
NSApp.setActivationPolicy(SINOV == nil ? .regular : .accessory)
NSApp.run()
