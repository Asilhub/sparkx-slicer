import SwiftUI
import WebKit

// Oyna: hamma tugma va panellar Mac'ning o'ziniki. O'rtadagi 3D ko'rinish va mantiq Resources/web/app.js da.
// JS har o'zgarishda to'liq holatni yuboradi (Holat), bu yerdan buyruqlar boradi (Model.b).

struct Holat: Codable {
    struct Ogoh: Codable, Hashable { var matn: String, xato: Bool }
    struct Qism: Codable, Hashable { var nom: String, uya: Int }
    struct Pol: Codable, Hashable { var z: Double, uya: Int }
    struct Tur: Codable, Hashable { var nom: String, rang: String, yoq: Bool, bor: Bool }
    struct Natija: Codable { var vaqt = "", gramm = "", izoh = "", fayl = "", yaroqli = false, plastik = "", uyalar: [Int] = [], almashish = 0, chiqindi = 0 }
    var bor = false, nom = "", olcham = [0.0, 0, 0], foizOlcham = 100.0, mutanosib = true, orqaga = false
    var korinish = "model", rejim = "", band = "", toxtaydi = false, yangilanmoqda = false
    var plastik = "pla", sifat = "oddiy", tayanch = "avto", hoshiya = "avto", tezlik = 100.0, naqsh = "gyroid", foiz = 15.0
    var soplo = 220.0, stol = 65.0, soploOz = false, stolOz = false
    var tayanchIzoh = "", hoshiyaIzoh = "", ichiIzoh = "", plastikOgoh = "", qolda: [String: String] = [:], ozgargan = 0
    var ogohlar: [Ogoh] = [], kesaOladi = false
    var uya = 0, ranglar = ["#cfd2d6", "#c8553d", "#3f7fbf", "#e0b040"], kop = [0]
    var qismlar: [Qism] = [], balandlik: [Pol] = [], boyalgan = false, taxmin = 0, qalamUya = 1, qalamUsul = "yuza"
    var qs = 1.0, qsMax = 1.0, qz = 0.0, kesim = 0.0, turlar: [Tur] = []
    var natija: Natija?
}
struct Royxat: Codable { var plastik: [[String]] = [], sifat: [[String]] = [], naqsh: [[String]] = [] }

@MainActor final class Model: NSObject, ObservableObject, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    enum Varaq: String, Identifiable { case sozlama, chop; var id: String { rawValue } }
    struct Xabar: Equatable { var matn: String, xato: Bool, id = UUID() }
    @Published var h = Holat()
    @Published var royxat = Royxat()
    @Published var tayyor = false
    @Published var ustida = false
    @Published var varaq: Varaq?
    @Published var printerOyna = false
    @Published var panel = true
    @Published var xabar: Xabar?
    @Published var ish = ""
    @Published var yangi: Yangi?
    let printer = Printer(), api = Api()
    private(set) var web: Web!
    private var kutgan: [URL] = []
    weak var oyna: NSWindow?

    override init() {
        super.init()
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(api, forURLScheme: "sl")
        c.userContentController.add(self, name: "oyna")
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "sora")
        if SINOV != nil { c.userContentController.addUserScript(WKUserScript(source: "for (const t of ['error','unhandledrejection']) addEventListener(t, (e) => webkit.messageHandlers.oyna.postMessage({ xabar: 'JS: ' + (e.message || e.reason) + ' ' + (e.filename || '') + ':' + (e.lineno || ''), xato: true }))", injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        web = Web(frame: .zero, configuration: c)
        web.tashlandi = { [weak self] u in self?.och(u) }
        web.ustida = { [weak self] y in self?.ustida = y }
        web.registerForDraggedTypes([.fileURL])
    }
    func boshla(_ o: NSWindow) {
        oyna = o; api.oyna = o
        web.load(URLRequest(url: URL(string: "sl://app/")!))
        printer.xabar = { [weak self] m, x in self?.ayt(m, xato: x) }
        printer.ozgardi = { [weak self] in self?.uyalarniYubor() }
        printer.boshla()
        if SINOV == nil { Task { while true { await yangilanishKor(ozi: true); try? await Task.sleep(for: .seconds(6 * 3600)) } } }
    }
    private func uyalarniYubor() {
        guard tayyor else { return }
        b("uyalar", printer.uyalar?.map { ["tur": $0.tur, "rang": $0.rang] })
    }

    // MARK: JS bilan aloqa
    func b(_ buyruq: String, _ v: Any? = nil) {
        web.callAsyncJavaScript("window.slicer.buyruq(b, v)", arguments: ["b": buyruq, "v": v ?? NSNull()], in: nil, in: .page) { [weak self] r in
            if case .failure(let e) = r { self?.ayt((e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription, xato: true) }
        }
    }
    func bog<T>(_ k: WritableKeyPath<Holat, T>, _ buyruq: String) -> Binding<T> {
        Binding(get: { self.h[keyPath: k] }, set: { self.h[keyPath: k] = $0; self.b(buyruq, $0) })
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let d = m.body as? [String: Any] else { return }
        if let x = d["holat"], let j = try? JSONSerialization.data(withJSONObject: x) {
            do { h = try JSONDecoder().decode(Holat.self, from: j) } catch { print("holat oʻqilmadi:", error) }
        }
        if SINOV != nil, let x = d["xabar"] { print("XABAR:", x) }
        if let x = d["xabar"] as? String { ayt(x, xato: d["xato"] as? Bool ?? false) }
        if d["tayyor"] != nil, !NSApp.isActive, SINOV == nil { NSApp.requestUserAttention(.informationalRequest) }
        if let x = d["tayyorman"], let j = try? JSONSerialization.data(withJSONObject: x) {   // sahifa to'liq ishga tushdi
            royxat = (try? JSONDecoder().decode(Royxat.self, from: j)) ?? Royxat()
            tayyor = true; uyalarniYubor(); kutgan.forEach(och); kutgan = []
            if let t = SINOV { sinov(t) }
        }
    }
    /// JS'dagi savol: tanlangan tugma raqamini qaytaradi
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard SINOV == nil, let d = m.body as? [String: Any], let t = d["tugmalar"] as? [String], let oyna else { return replyHandler(0, nil) }
        let a = NSAlert(); a.messageText = d["sarlavha"] as? String ?? ""; a.informativeText = d["matn"] as? String ?? ""
        let l = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 260, height: 26)); t.enumerated().forEach { i, x in l.menu?.addItem(withTitle: x, action: nil, keyEquivalent: "").tag = i }
        a.accessoryView = l; a.addButton(withTitle: "Ochish")
        a.beginSheetModal(for: oyna) { _ in replyHandler(l.selectedTag(), nil) }
    }

    func ayt(_ m: String, xato: Bool = false) {
        let x = Xabar(matn: m, xato: xato); xabar = x
        Task { try? await Task.sleep(for: .seconds(xato ? 9 : 4)); if xabar == x { xabar = nil } }
    }

    // MARK: Buyruqlar
    func och(_ u: URL) {
        guard tayyor else { kutgan.append(u); return }
        web.callAsyncJavaScript("window.slicer.ochYol(y)", arguments: ["y": u.path], in: nil, in: .page, completionHandler: nil)
    }
    func menyudan(_ x: String) {
        switch x {
        case "printer": printerOyna = true
        case "sozlamalar": varaq = .sozlama
        case "yangilash": Task { await yangilanishKor(ozi: false) }
        case "saqla": if h.natija != nil { saqla() } else { ayt("Avval detalni tayyorlang") }
        case "chop": if h.natija?.yaroqli == true { varaq = .chop } else { ayt("Avval detalni tayyorlang") }
        default: if h.band.isEmpty, tayyor { b(x) }
        }
    }
    func saqla() {
        guard let n = h.natija, let k = api.kesilgan, let oyna else { return }
        let p = NSSavePanel(); p.nameFieldStringValue = n.fayl
        p.beginSheetModal(for: oyna) { r in
            guard r == .OK, let u = p.url else { return }
            do { try Data(contentsOf: k).write(to: u); self.ayt("Saqlandi") } catch { self.ayt(error.localizedDescription, xato: true) }
        }
    }
    func yubor(boshla: Bool, tez: Bool) async {
        guard ish.isEmpty, let n = h.natija, n.yaroqli, let k = api.kesilgan else { return }
        ish = "Printerga yuborilmoqda…"; defer { ish = "" }
        do { try await printer.yubor(k, nom: n.fayl, boshla: boshla, tez: tez); ayt(boshla ? "Chop boshlandi" : "Fayl printerga joʻnatildi") }
        catch { ayt(error.localizedDescription, xato: true) }
    }
    func yangilanishKor(ozi: Bool) async {
        do {
            yangi = try await yangisi()?.0
            if !ozi { ayt(yangi.map { "Yangi versiya bor: \($0.versiya). \($0.izoh)" } ?? "Sizda eng yangi versiya: \(VERSIYA)") }
        } catch { if !ozi { ayt(error.localizedDescription, xato: true) } }
    }
    func yangilash() async {
        guard ish.isEmpty, h.band.isEmpty else { return }
        ish = "Yangilanmoqda, ilova oʻzi qayta ochiladi"
        do { try await yangilan() } catch { ayt(error.localizedDescription, xato: true); ish = "" }
    }

    /// Avtomatik sinov: JS faylini bajarib, natijasini va oyna rasmini yozadi, keyin chiqadi
    private func sinov(_ js: String) {
        web.callAsyncJavaScript((try? String(contentsOfFile: js, encoding: .utf8)) ?? "return 'skript yoʻq'", arguments: [:], in: nil, in: .page) { r in
            switch r { case .success(let v): print("NATIJA:", v); case .failure(let e): print("XATO:", (e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e) }
            for x in (ProcessInfo.processInfo.environment["SLICER_OYNA"] ?? "").split(separator: ",") {
                switch x { case "printer": self.printerOyna = true; case "sozlama": self.varaq = .sozlama; case "olcham": self.b("olchamOch", true); case "chop": self.varaq = .chop; default: break }
            }
            Task {
                for x in (ProcessInfo.processInfo.environment["SLICER_ISH"] ?? "").split(separator: ",") {
                    switch x { case "yubor": await self.yubor(boshla: true, tez: true); case "jonat": await self.yubor(boshla: false, tez: true); case "qidir": await self.printer.qidir(ozi: true); default: await self.printer.boshqar(String(x)) }
                    print("ISH:", x, self.printer.holat, self.xabar?.matn ?? "")
                }
                try? await Task.sleep(for: .seconds(2)); fflush(stdout)
                self.rasm(js + ".png"); print("PRINTER:", self.printer.holatUz, self.printer.nom, self.printer.uyalar.map { $0.map { "\($0.tur) \($0.rang)" } } ?? [], self.printer.topilgan.map(\.nom)); fflush(stdout); NSApp.terminate(nil)
            }
        }
    }
    /// Faqat shu ilovaning oynalarini rasmga oladi (orqada tursa ham)
    private func rasm(_ yol: String) {
        typealias F = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
        guard let s = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage") else { return print("rasm olinmadi") }
        let f = unsafeBitCast(s, to: F.self)
        for (i, w) in NSApp.windows.filter({ $0.isVisible && $0.frame.width > 100 }).enumerated() {
            guard let r = f(.null, 8, UInt32(w.windowNumber), 1)?.takeRetainedValue() else { print("rasm yoʻq"); continue }
            try? NSBitmapImageRep(cgImage: r).representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: i == 0 ? yol : yol.replacingOccurrences(of: ".png", with: "-\(i).png")))
        }
    }
}

extension Color {
    init(hex: String) {
        let v = UInt32(hex.drop { $0 == "#" }, radix: 16) ?? 0x888888
        self.init(red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255)
    }
}
private let HARF = ["A", "B", "C", "D"]

struct Tuval: NSViewRepresentable {
    let web: Web
    func makeNSView(context: Context) -> Web { web }
    func updateNSView(_ v: Web, context: Context) {}
}

// MARK: Asosiy oyna

struct Asosiy: View {
    @ObservedObject var m: Model
    @ObservedObject var p: Printer
    var h: Holat { m.h }

    var body: some View {
        ZStack {
            Tuval(web: m.web).ignoresSafeArea(edges: .vertical)
            if !h.bor { Salom(m: m) }
            VStack(spacing: 8) {
                if !fm.isExecutableFile(atPath: ORCA) { OrcaYoq() }
                if let x = m.xabar {
                    Label(x.matn, systemImage: x.xato ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                        .symbolRenderingMode(.multicolor).padding(.horizontal, 14).padding(.vertical, 9).background(.regularMaterial, in: .rect(cornerRadius: 10))
                        .shadow(color: .black.opacity(0.15), radius: 8, y: 2).frame(maxWidth: 520).transition(.move(edge: .top).combined(with: .opacity)).onTapGesture { m.xabar = nil }
                }
                Spacer()
                if h.rejim == "boya" { Boyoq(m: m) }
                if h.rejim == "yotqiz" { Text("Stolga yotadigan yuzani bosing").padding(.horizontal, 14).padding(.vertical, 9).background(.regularMaterial, in: .capsule) }
            }.padding(14).animation(.snappy(duration: 0.2), value: m.xabar)
            if h.korinish != "model", h.natija != nil { Qatlamlar(m: m) }
            if m.ustida { RoundedRectangle(cornerRadius: 12).strokeBorder(Color.accentColor, lineWidth: 3).padding(8).allowsHitTesting(false) }
        }
        .frame(minWidth: 480, minHeight: 480)
        .inspector(isPresented: $m.panel) { Panel(m: m, p: p).inspectorColumnWidth(min: 300, ideal: 320, max: 400) }
        .navigationTitle(h.bor ? h.nom : "Slicer")
        .navigationSubtitle(h.bor ? h.olcham.map { $0.formatted(.number.precision(.fractionLength(0...1)).locale(Locale(identifier: "en_US"))) }.joined(separator: " × ") + " mm" : "")
        .toolbar { asboblar }
        .sheet(item: $m.varaq) { v in
            switch v { case .sozlama: Hammasi(m: m); case .chop: Chop(m: m, p: p) }
        }
    }

    @ToolbarContentBuilder var asboblar: some ToolbarContent {
        ToolbarItem(placement: .navigation) {
            Button("Ochish", systemImage: "folder") { m.b("och") }.help("Detal ochish (⌘O)").disabled(!h.band.isEmpty)
        }
        ToolbarItem(placement: .principal) {
            Picker("Koʻrinish", selection: Binding(get: { h.korinish }, set: { m.b($0) })) {
                Text("Model").tag("model"); Text("Tayyor").tag("tayyor"); Text("Ichi").tag("ichi")
            }.pickerStyle(.segmented).disabled(!h.bor || !h.band.isEmpty).help("Model, tayyor detal va uning ichi (⌘1, ⌘2, ⌘3)")
        }
        ToolbarItemGroup(placement: .primaryAction) {
            Menu {
                Button("Yaxshi tomoniga yotqizish", systemImage: "square.3.layers.3d.down.right") { m.b("yotqiz") }
                Button("Yuzani tanlab yotqizish", systemImage: "hand.point.up.left") { m.b("yuza") }
                Divider()
                Button("Oldinga agʻdarish") { m.b("x") }
                Button("Oʻngga agʻdarish") { m.b("y") }
                Button("Joyida burish (45°)") { m.b("z") }
            } label: { Label("Joylash", systemImage: "rotate.3d") }.help("Burish va yotqizish").disabled(!h.bor || !h.band.isEmpty)
            Toggle(isOn: Binding(get: { h.rejim == "boya" }, set: { _ in m.b("boya") })) { Label("Boʻyash", systemImage: "paintbrush") }
                .help("Rang berish (⌘B)").disabled(!h.bor || !h.band.isEmpty)
            Button { m.printerOyna.toggle() } label: {
                Label { Text(p.band ? "\(Int(p.foiz * 100))%" : "Printer") } icon: {
                    Image(systemName: p.holat == "paused" ? "pause.circle.fill" : "printer").foregroundStyle(p.aloqa == .uzildi || p.holat == "error" ? .red : p.holat == "paused" ? .orange : .primary)
                }.labelStyle(.titleAndIcon)
            }.help(p.holatUz).popover(isPresented: $m.printerOyna, arrowEdge: .bottom) { PrinterOyna(m: m, p: p) }
            Button("Panel", systemImage: "sidebar.trailing") { m.panel.toggle() }.help("Sozlamalar panelini koʻrsatish yoki yashirish")
        }
    }
}

struct OrcaYoq: View {
    var body: some View {
        HStack { Label("Detalni tayyorlash uchun OrcaSlicer kerak, u topilmadi.", systemImage: "exclamationmark.triangle.fill").symbolRenderingMode(.multicolor)
            Button("Yuklab olish") { NSWorkspace.shared.open(URL(string: "https://github.com/OrcaSlicer/OrcaSlicer/releases")!) }
        }.padding(10).background(.regularMaterial, in: .rect(cornerRadius: 10))
    }
}

struct Salom: View {
    @ObservedObject var m: Model
    private var oxirgi: [URL] { NSDocumentController.shared.recentDocumentURLs.filter { fm.fileExists(atPath: $0.path) }.prefix(4).map { $0 } }
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "cube.transparent").font(.system(size: 44, weight: .light)).foregroundStyle(.secondary)
            Text("Detalni shu yerga tashlang").font(.title2.weight(.semibold))
            Text("STL, 3MF, STEP yoki OBJ").foregroundStyle(.secondary)
            Button("Fayl ochish…") { m.b("och") }.controlSize(.large).buttonStyle(.borderedProminent)
            if !oxirgi.isEmpty, SINOV == nil {
                Divider().frame(width: 260).padding(.vertical, 4)
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(oxirgi, id: \.self) { u in
                        Button { m.och(u) } label: {
                            HStack { Image(nsImage: NSWorkspace.shared.icon(forFile: u.path)).resizable().frame(width: 18, height: 18); Text(u.lastPathComponent).lineLimit(1).truncationMode(.middle); Spacer() }.contentShape(.rect)
                        }.buttonStyle(.plain).padding(4).help(u.path)
                    }
                }.frame(width: 260)
            }
        }.padding(28).background(.regularMaterial, in: .rect(cornerRadius: 18)).disabled(!h.isEmpty)
    }
    private var h: String { m.h.band }
}

// MARK: Rang tanlash

/// A B C D uyalari: rangli doiralar. oz: "Asosiy" (qism uchun alohida rang yo'q)
struct UyaTanlov: View {
    let ranglar: [String], tanlangan: Int
    var turlar: [Uya]? = nil
    let tanla: (Int) -> Void
    var body: some View {
        HStack(spacing: 6) {
            ForEach(0..<4, id: \.self) { i in
                Button { tanla(i) } label: {
                    VStack(spacing: 3) {
                        Circle().fill(Color(hex: ranglar[i])).overlay(Circle().strokeBorder(.primary.opacity(0.2)))
                            .frame(width: turlar == nil ? 16 : 24, height: turlar == nil ? 16 : 24)
                            .padding(3).overlay(Circle().strokeBorder(Color.accentColor, lineWidth: tanlangan == i ? 2 : 0))
                        if let t = turlar { Text("\(HARF[i]) \(t[i].tur.isEmpty ? "boʻsh" : t[i].tur)".replacingOccurrences(of: " –", with: "")).font(.caption).foregroundStyle(tanlangan == i ? .primary : .secondary).lineLimit(1) }
                    }.frame(maxWidth: turlar == nil ? nil : .infinity).contentShape(.rect)
                }.buttonStyle(.plain).help("\(HARF[i]) uyasi" + (turlar.map { ": " + ($0[i].tur.isEmpty ? "boʻsh" : $0[i].tur) } ?? ""))
                    .accessibilityLabel("\(HARF[i]) uyasi").accessibilityAddTraits(tanlangan == i ? .isSelected : [])
            }
        }
    }
}

struct Boyoq: View {
    @ObservedObject var m: Model
    private let usullar = [("yuza", "Yuza", "Bosilgan yuza yozuvi bilan birga boʻyaladi"), ("yozuv", "Faqat yozuv", "Yuzadagi hamma yozuv va naqsh boʻyaladi"), ("butun", "Butun detal", "Bosilgan detal toʻliq boʻyaladi")]
    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 12) {
                UyaTanlov(ranglar: m.h.ranglar, tanlangan: m.h.qalamUya) { m.b("qalam", ["uya": $0]) }
                Picker("", selection: Binding(get: { m.h.qalamUsul }, set: { m.b("qalam", ["usul": $0]) })) { ForEach(usullar, id: \.0) { Text($0.1).tag($0.0) } }
                    .pickerStyle(.segmented).labelsHidden().fixedSize()
                Button("Orqaga", systemImage: "arrow.uturn.backward") { m.b("orqaga"); }.labelStyle(.iconOnly).disabled(!m.h.orqaga).help("Oxirgisini bekor qilish (⌘Z)")
                Button("Tayyor") { m.b("boya") }.keyboardShortcut(.cancelAction)
            }
            Text(usullar.first { $0.0 == m.h.qalamUsul }?.2 ?? "").font(.callout).foregroundStyle(.secondary)
        }.padding(.horizontal, 14).padding(.vertical, 10).background(.regularMaterial, in: .rect(cornerRadius: 14)).shadow(color: .black.opacity(0.15), radius: 8, y: 2)
    }
}

// MARK: Qatlam surgichi va turlar

struct TikSurgich: NSViewRepresentable {
    @Binding var qiymat: Double; let max: Double
    final class Q: NSObject { var f: (Double) -> Void = { _ in }; @objc func s(_ x: NSSlider) { f(x.doubleValue) } }
    func makeCoordinator() -> Q { Q() }
    func makeNSView(context: Context) -> NSSlider {
        let s = NSSlider(value: qiymat, minValue: 1, maxValue: max, target: context.coordinator, action: #selector(Q.s(_:)))
        s.isVertical = true; s.isContinuous = true; s.setAccessibilityLabel("Qatlam"); return s
    }
    func updateNSView(_ s: NSSlider, context: Context) {
        context.coordinator.f = { qiymat = $0.rounded() }
        s.maxValue = Swift.max(max, 2); if s.doubleValue.rounded() != qiymat { s.doubleValue = qiymat }
    }
}

struct Qatlamlar: View {
    @ObservedObject var m: Model
    var body: some View {
        HStack(alignment: .bottom) {
            if m.h.korinish == "ichi" {
                VStack(alignment: .leading, spacing: 5) {
                    ForEach(Array(m.h.turlar.enumerated()), id: \.offset) { i, t in
                        if t.bor {
                            Toggle(isOn: Binding(get: { t.yoq }, set: { m.b("tur", ["n": i, "yoq": $0]) })) {
                                HStack(spacing: 6) { RoundedRectangle(cornerRadius: 3).fill(Color(hex: t.rang)).frame(width: 11, height: 11); Text(t.nom) }
                            }.toggleStyle(.checkbox)
                        }
                    }
                    Divider()
                    Text("Ichini ochib koʻrish"); Slider(value: m.bog(\.kesim, "kesim"), in: 0...95)
                    if !m.h.ichiIzoh.isEmpty { Text(m.h.ichiIzoh).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                }.font(.callout).controlSize(.small).frame(width: 190, alignment: .leading).padding(12).background(.regularMaterial, in: .rect(cornerRadius: 12))
            }
            Spacer()
            VStack(spacing: 6) {
                Text("\(Int(m.h.qs))").font(.callout.monospacedDigit().weight(.semibold))
                TikSurgich(qiymat: m.bog(\.qs, "qatlam"), max: m.h.qsMax).frame(width: 24).frame(maxHeight: 420)
                Text(String(format: "%.2f mm", m.h.qz)).font(.caption.monospacedDigit()).foregroundStyle(.secondary)
            }.frame(width: 58).padding(.vertical, 12).background(.regularMaterial, in: .rect(cornerRadius: 12))
        }.padding(14)
    }
}

// MARK: O'ng panel

/// Yozib bo'lingach (Enter yoki boshqa joyga o'tganda) yuboriladigan son maydoni
struct SonMaydon: View {
    let nom: String, qiymat: Double; var birlik = ""; let yubor: (Double) -> Void
    @State private var matn = ""; @FocusState private var fokus: Bool
    private var asl: String { String(format: qiymat == qiymat.rounded() ? "%.0f" : "%.2f", qiymat) }
    var body: some View {
        HStack(spacing: 3) {
            TextField(nom, text: $matn).labelsHidden().multilineTextAlignment(.trailing).monospacedDigit().textFieldStyle(.roundedBorder).focused($fokus).onSubmit(tugat)
            if !birlik.isEmpty { Text(birlik).foregroundStyle(.secondary) }
        }
        .onAppear { matn = asl }.onChange(of: qiymat) { matn = asl }.onChange(of: fokus) { if !fokus { tugat() } }.accessibilityLabel(nom)
    }
    private func tugat() {
        guard matn != asl else { return }
        if let v = Double(matn.replacingOccurrences(of: ",", with: ".")) { yubor(v) }
        matn = asl
    }
}

/// Kichik "?" tugmasi: bosilsa, sozlama nima qilishini oddiy gap bilan aytadi
struct Savol: View {
    let matn: String; init(_ m: String) { matn = m }
    @State private var ochiq = false
    var body: some View {
        Button("Bu nima?", systemImage: "questionmark.circle") { ochiq = true }.labelStyle(.iconOnly).buttonStyle(.borderless).foregroundStyle(.secondary)
            .popover(isPresented: $ochiq) { Text(matn).padding(12).frame(width: 240, alignment: .leading).fixedSize(horizontal: false, vertical: true) }
    }
}

struct Panel: View {
    @ObservedObject var m: Model
    @ObservedObject var p: Printer
    @State private var naqshOchiq = false
    @State private var olchamOchiq = (ProcessInfo.processInfo.environment["SLICER_OYNA"] ?? "").contains("olcham")
    @State private var qoshimcha = (ProcessInfo.processInfo.environment["SLICER_OYNA"] ?? "").contains("qoshimcha")
    var h: Holat { m.h }

    var body: some View {
        Form {
            Section("Plastik") {
                Picker("Turi", selection: m.bog(\.plastik, "plastik")) { ForEach(m.royxat.plastik, id: \.self) { Text($0[1]).tag($0[0]) } }.pickerStyle(.segmented).labelsHidden()
                UyaTanlov(ranglar: h.ranglar, tanlangan: h.uya, turlar: p.uyalar ?? Array(repeating: Uya(tur: "–"), count: 4)) { m.b("uya", $0) }
                izoh(h.plastikOgoh)
            }
            if h.bor { ranglar }
            Section("Chop etish") {
                Picker("Sifati", selection: m.bog(\.sifat, "sifat")) { ForEach(m.royxat.sifat, id: \.self) { Text($0[1]).tag($0[0]) } }
                izoh(m.royxat.sifat.first { $0[0] == h.sifat }?[2] ?? "")
                surgich("Ichi toʻlaligi", m.bog(\.foiz, "foiz"), 0...100, 5, "Detal ichining necha foizi plastik. 15% koʻp narsaga yetadi, yuk koʻtaradigan detalga 40% qoʻying.")
                Picker(selection: m.bog(\.tayanch, "tayanch")) { Text("Avto").tag("avto"); Text("Yoʻq").tag("yoq"); Text("Bor").tag("daraxt") } label: { nomli("Tayanch", "Support. Detalning havoda turgan joyi ostiga qoʻyiladi, chop tugagach sindirib olinadi.") }
                if h.bor { izoh(h.tayanchIzoh) }
            }
            if h.bor { olcham }
            Section {
                yigma("Qoʻshimcha", $qoshimcha)
                if qoshimcha {
                    LabeledContent("Ichining naqshi") {
                        Button { naqshOchiq = true } label: { HStack(spacing: 6) { Naqsh(h.naqsh).frame(width: 18, height: 18); Text(m.royxat.naqsh.first { $0[0] == h.naqsh }?[1] ?? h.naqsh).lineLimit(1) } }
                            .popover(isPresented: $naqshOchiq, arrowEdge: .leading) { naqshlar }
                    }
                    Picker(selection: m.bog(\.hoshiya, "hoshiya")) { Text("Avto").tag("avto"); Text("Yoʻq").tag("yoq"); Text("Bor").tag("bor") } label: { nomli("Yopishtiruvchi chet", "Detal atrofiga chiziladigan yupqa hoshiya. Burchaklari stoldan koʻtarilib ketmaydi. Chop tugagach pichoq bilan kesib olinadi.") }
                    surgich("Tezligi", m.bog(\.tezlik, "tezlik"), 50...150, 10, "100% oddiy tezlik. Sekinroq boʻlsa chiroyliroq chiqadi.")
                    gradus("Soplo harorati", h.soplo, h.soploOz, "soplo")
                    gradus("Stol harorati", h.stol, h.stolOz, "stol")
                    Button(h.ozgargan > 0 ? "Boshqa sozlamalar… (\(h.ozgargan) ta oʻzgargan)" : "Boshqa sozlamalar…") { m.varaq = .sozlama }.buttonStyle(.link)
                }
            }
        }
        .formStyle(.grouped).disabled(!h.band.isEmpty)
        .onChange(of: olchamOchiq, initial: true) { if m.tayyor { m.b("olchamOch", olchamOchiq) } }
        .safeAreaInset(edge: .bottom, spacing: 0) { Pastki(m: m, p: p) }
    }

    @ViewBuilder func izoh(_ s: String) -> some View { if !s.isEmpty { Text(s).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) } }
    func yigma(_ nom: String, _ ochiq: Binding<Bool>) -> some View {
        Button { withAnimation { ochiq.wrappedValue.toggle() } } label: {
            HStack { Text(nom).fontWeight(.medium); Spacer(); Image(systemName: "chevron.right").rotationEffect(.degrees(ochiq.wrappedValue ? 90 : 0)).foregroundStyle(.secondary) }.contentShape(.rect)
        }.buttonStyle(.plain)
    }
    func nomli(_ nom: String, _ savol: String) -> some View { HStack(spacing: 4) { Text(nom); Savol(savol) } }
    func gradus(_ nom: String, _ v: Double, _ oz: Bool, _ buyruq: String) -> some View {
        LabeledContent(nom) {
            HStack(spacing: 6) {
                if oz { Button("Asliga qaytarish", systemImage: "arrow.uturn.backward") { m.b(buyruq) }.labelStyle(.iconOnly).buttonStyle(.borderless).help("Asliga qaytarish") }
                SonMaydon(nom: nom, qiymat: v, birlik: "°") { m.b(buyruq, $0) }.frame(width: 66)
                Stepper(nom, value: Binding(get: { v }, set: { m.b(buyruq, $0) }), step: 5).labelsHidden()
            }
        }
    }
    func surgich(_ nom: String, _ v: Binding<Double>, _ ch: ClosedRange<Double>, _ qadam: Double, _ savol: String) -> some View {
        LabeledContent {
            HStack { Slider(value: Binding(get: { v.wrappedValue }, set: { let x = ($0 / qadam).rounded() * qadam; if x != v.wrappedValue { v.wrappedValue = x } }), in: ch); Text("\(Int(v.wrappedValue))%").monospacedDigit().frame(width: 42, alignment: .trailing) }
        } label: { nomli(nom, savol) }
    }

    var ranglar: some View {
        Section("Ranglar") {
            if h.qismlar.count > 1 {
                ForEach(Array(h.qismlar.enumerated()), id: \.offset) { i, q in
                    LabeledContent { UyaTanlov(ranglar: h.ranglar, tanlangan: q.uya < 0 ? h.uya : q.uya) { m.b("qismUya", ["qism": i, "uya": $0]) } } label: { Text("\(i + 1). \(q.nom)").lineLimit(1).truncationMode(.middle).help(q.nom) }
                }
            }
            // Raqamlar qismlarnikidan boshqa bo'lsin: bir xil bo'lsa Form qatorlarni almashtirib ko'rsatadi
            ForEach(h.balandlik.indices.map { 1000 + $0 }, id: \.self) { k in
                let i = k - 1000, x = i < h.balandlik.count ? h.balandlik[i] : .init(z: 0, uya: 0)
                HStack {
                    SonMaydon(nom: "Balandlik", qiymat: x.z, birlik: "mm dan") { v in pol { $0[i].z = v } }.frame(width: 120)
                    Spacer()
                    UyaTanlov(ranglar: h.ranglar, tanlangan: x.uya) { v in pol { $0[i].uya = v } }
                    Button("Oʻchirish", systemImage: "minus.circle") { pol { $0.remove(at: i) } }.labelStyle(.iconOnly).buttonStyle(.borderless)
                }
            }
            HStack {
                Button("Boʻyash", systemImage: "paintbrush") { m.b("boya") }
                Button("Yuqorisi boshqa rang", systemImage: "square.3.layers.3d.top.filled") {
                    let past = h.balandlik.last?.z ?? 0
                    pol { $0.append(.init(z: ((past + h.olcham[2]) / 2 * 5).rounded() / 5, uya: (($0.last?.uya ?? h.uya) + 1) % 4)) }
                }.disabled(h.balandlik.count >= 8).help("Tanlangan balandlikdan yuqorisi boshqa rangda chiqadi")
            }.controlSize(.small)
            if h.taxmin > 0, h.natija == nil {
                izoh("Rang taxminan \(h.taxmin) marta almashadi." + (h.taxmin > 15 ? " Har almashish vaqt va plastik oladi. Rangli yuza tepaga qarab yotsa, ancha kamayadi." : ""))
            }
            if h.boyalgan || !h.balandlik.isEmpty || h.qismlar.contains(where: { $0.uya >= 0 }) { Button("Hammasi bir rangda") { m.b("rangTozala") }.buttonStyle(.link) }
        }
    }
    func pol(_ f: (inout [Holat.Pol]) -> Void) { var l = h.balandlik; f(&l); m.b("balandlik", l.map { ["z": $0.z, "uya": $0.uya] as [String: Any] }) }

    var olcham: some View {
        Section {
            yigma("Oʻlchami", $olchamOchiq)
                if olchamOchiq {
                if h.foizOlcham > 0 { LabeledContent("Kattaligi") { SonMaydon(nom: "Kattaligi", qiymat: (h.foizOlcham * 10).rounded() / 10, birlik: "%") { m.b("olcham", ["oq": 3, "qiymat": $0] as [String: Any]) }.frame(width: 96) } }
                oq(0, "Eni", "#c2483d"); oq(1, "Uzunligi", "#2f8a55"); oq(2, "Balandligi", "#2f6fd0")
                Toggle("Faqat bitta tomonini oʻzgartirish", isOn: Binding(get: { !h.mutanosib }, set: { m.b("mutanosib", !$0) }))
                izoh(h.mutanosib ? "Bittasini oʻzgartirsangiz, detal butunlay kattalashadi yoki kichrayadi." : "Detal shakli choʻziladi yoki qisiladi.")
            }
        }
    }
    func oq(_ i: Int, _ nom: String, _ rang: String) -> some View {
        LabeledContent { SonMaydon(nom: nom, qiymat: (h.olcham[i] * 100).rounded() / 100, birlik: "mm") { m.b("olcham", ["oq": i, "qiymat": $0] as [String: Any]) }.frame(width: 96) }
            label: { HStack(spacing: 6) { Circle().fill(Color(hex: rang)).frame(width: 9, height: 9); Text(nom) } }
    }
    var naqshlar: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(104)), count: 4), spacing: 8) {
            ForEach(m.royxat.naqsh, id: \.self) { x in
                Button { m.b("naqsh", x[0]); naqshOchiq = false } label: {
                    VStack(spacing: 5) { Naqsh(x[0]).frame(width: 52, height: 52); Text(x[1]).font(.caption).multilineTextAlignment(.center).lineLimit(2, reservesSpace: true) }
                        .frame(maxWidth: .infinity).padding(6).background(x[0] == h.naqsh ? Color.accentColor.opacity(0.2) : .clear, in: .rect(cornerRadius: 8)).contentShape(.rect)
                }.buttonStyle(.plain)
            }
        }.padding(14)
    }
}

struct Naqsh: View {
    let nom: String; init(_ n: String) { nom = n }
    var body: some View {
        if let u = Bundle.main.url(forResource: nom, withExtension: "svg", subdirectory: "web/infill"), let i = NSImage(contentsOf: u) { Image(nsImage: i).resizable().renderingMode(.template).foregroundStyle(.primary) }
    }
}

/// Panel pastida doim ko'rinadigan asosiy tugma va natija
struct Pastki: View {
    @ObservedObject var m: Model
    @ObservedObject var p: Printer
    var h: Holat { m.h }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let y = m.yangi { Button("\(y.versiya) versiyaga yangilash", systemImage: "arrow.down.circle") { Task { await m.yangilash() } }.buttonStyle(.link).help(y.izoh) }
            ForEach(h.ogohlar, id: \.self) { o in
                Label { Text(o.matn).fixedSize(horizontal: false, vertical: true) } icon: { Image(systemName: o.xato ? "xmark.octagon.fill" : "exclamationmark.triangle.fill").foregroundStyle(o.xato ? .red : .orange) }.font(.callout)
            }
            if !h.band.isEmpty || !m.ish.isEmpty {
                HStack { ProgressView().controlSize(.small); Text(m.ish.isEmpty ? h.band : m.ish).lineLimit(2); Spacer(); if h.toxtaydi { Button("Toʻxtatish") { Jarayon.shared.toxtat() } } }.frame(minHeight: 30)
            } else if let n = h.natija {
                HStack(alignment: .firstTextBaseline) { Text(n.vaqt).font(.title2.weight(.semibold)); Spacer(); Text(n.gramm).font(.title3).foregroundStyle(.secondary) }.help(n.izoh)
                if n.uyalar.count > 1 { Text("Rang \(n.almashish) marta almashadi, \(n.chiqindi < 1 ? "1 g dan kam" : "\(n.chiqindi) g") plastik isrof boʻladi").font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                HStack {
                    Button { m.saqla() } label: { Text("Saqlash…").frame(maxWidth: .infinity) }
                    Button { m.varaq = .chop } label: { Text("Chop etish…").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent).disabled(!n.yaroqli)
                }.controlSize(.large)
            } else {
                Button { m.b("kes") } label: { HStack { if h.yangilanmoqda { ProgressView().controlSize(.small) }; Text(h.yangilanmoqda ? "Yangilanmoqda…" : "Tayyorlash") }.frame(maxWidth: .infinity) }
                    .buttonStyle(.borderedProminent).controlSize(.large).disabled(!h.kesaOladi || h.yangilanmoqda)
            }
        }.padding(16).background(.bar).overlay(alignment: .top) { Divider() }
    }
}

// MARK: Boshqa sozlamalar

struct Hammasi: View {
    struct Qator: Codable, Hashable { var tur: String, kalit: String, nom: String, qiymat: String, asl: String, oz: Bool, izoh: String?, xil: String?, birlik: String?, tanlov: [[String]]? }
    struct Bolim: Codable, Hashable { var nom: String, qatorlar: [Qator] }
    struct Royxat: Codable { var oddiy: [Bolim] = [], hammasi: [Bolim] = [] }
    @ObservedObject var m: Model
    @State private var l = Royxat()
    @State private var qidiruv = ""
    @State private var usta = false
    private var korinadi: [Bolim] {
        l.hammasi.map { x in Bolim(nom: x.nom, qatorlar: x.qatorlar.filter { qidiruv.isEmpty || $0.nom.localizedCaseInsensitiveContains(qidiruv) || $0.kalit.localizedCaseInsensitiveContains(qidiruv) }) }.filter { !$0.qatorlar.isEmpty }
    }
    var body: some View {
        VStack(spacing: 0) {
            if usta {
                HStack { Text("Hamma sozlamalar").font(.headline); Spacer(); TextField("Qidirish", text: $qidiruv).textFieldStyle(.roundedBorder).frame(width: 190) }.padding(14)
                Divider()
                List {
                    ForEach(korinadi, id: \.nom) { b in Section(b.nom) { ForEach(b.qatorlar, id: \.kalit) { q in SozlamaQator(q: q) { qoy(q, $0) } } } }
                }.overlay { if korinadi.isEmpty, !l.hammasi.isEmpty { ContentUnavailableView("Hech narsa topilmadi", systemImage: "magnifyingglass") } }
            } else {
                Form { ForEach(l.oddiy, id: \.nom) { b in Section(b.nom) { ForEach(b.qatorlar, id: \.kalit) { q in OddiyQator(q: q) { qoy(q, $0) } } } } }.formStyle(.grouped)
            }
            Divider()
            HStack {
                Button(usta ? "Oddiy koʻrinish" : "Mutaxassislar uchun hammasi") { usta.toggle() }.buttonStyle(.link)
                Spacer()
                let oz = l.hammasi.flatMap(\.qatorlar).filter(\.oz)
                if !oz.isEmpty { Button("Hammasini asliga qaytarish") { oz.forEach { m.b("qiymat", ["tur": $0.tur, "kalit": $0.kalit, "qiymat": NSNull()] as [String: Any]) }; oqi() } }
                Button("Tayyor") { m.varaq = nil }.keyboardShortcut(.defaultAction)
            }.padding(12)
        }.frame(width: usta ? 640 : 500, height: 560).onAppear(perform: oqi)
    }
    private func qoy(_ q: Qator, _ v: String?) { m.b("qiymat", ["tur": q.tur, "kalit": q.kalit, "qiymat": v as Any? ?? NSNull()] as [String: Any]); oqi() }
    private func oqi() {
        m.web.callAsyncJavaScript("return window.slicer.royxat()", arguments: [:], in: nil, in: .page) { r in
            if case .success(let v) = r, let s = v as? String, let x = try? JSONDecoder().decode(Royxat.self, from: Data(s.utf8)) { l = x }
        }
    }
}
/// Asosiy sozlama: nomi, bir qator izohi va turiga mos boshqaruv
struct OddiyQator: View {
    let q: Hammasi.Qator, yubor: (String?) -> Void
    var body: some View {
        LabeledContent {
            HStack(spacing: 6) {
                if q.oz { Button("Asliga qaytarish", systemImage: "arrow.uturn.backward") { yubor(nil) }.labelStyle(.iconOnly).buttonStyle(.borderless).help("Asliga qaytarish") }
                switch q.xil {
                case "yoq": Toggle(q.nom, isOn: Binding(get: { q.qiymat == "1" }, set: { yubor($0 ? "1" : "0") })).labelsHidden().toggleStyle(.switch).controlSize(.small)
                case "tanlov": Picker(q.nom, selection: Binding(get: { q.qiymat }, set: { yubor($0) })) {
                    ForEach(q.tanlov ?? [], id: \.self) { Text($0[1]).tag($0[0]) }
                    if !(q.tanlov ?? []).contains(where: { $0[0] == q.qiymat }) { Text(q.qiymat).tag(q.qiymat) }
                }.labelsHidden().fixedSize()
                default: SonMaydon(nom: q.nom, qiymat: Double(q.qiymat) ?? 0, birlik: q.birlik ?? "") { yubor("\(($0 * 1000).rounded() / 1000)".replacingOccurrences(of: #"\.0$"#, with: "", options: .regularExpression)) }.frame(width: 100)
                }
            }
        } label: { Text(q.nom); if let i = q.izoh, !i.isEmpty { Text(i) } }
    }
}
struct SozlamaQator: View {
    let q: Hammasi.Qator, yubor: (String?) -> Void
    @State private var matn = ""; @FocusState private var fokus: Bool
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 1) { Text(q.nom).fontWeight(q.oz ? .semibold : .regular); Text(q.kalit).font(.caption).foregroundStyle(.tertiary) }.frame(maxWidth: .infinity, alignment: .leading)
            if q.oz { Button("Asliga qaytarish", systemImage: "arrow.uturn.backward") { yubor(nil) }.labelStyle(.iconOnly).buttonStyle(.borderless).help("Asli: \(q.asl)") }
            TextField(q.nom, text: $matn, axis: q.qiymat.contains("\n") ? .vertical : .horizontal).labelsHidden().lineLimit(1...6).textFieldStyle(.roundedBorder).multilineTextAlignment(q.qiymat.count > 20 ? .leading : .trailing)
                .frame(width: q.qiymat.count > 20 ? 320 : 150).focused($fokus).onSubmit(tugat)
        }.onAppear { matn = q.qiymat }.onChange(of: q.qiymat) { matn = q.qiymat }.onChange(of: fokus) { if !fokus { tugat() } }
    }
    private func tugat() { if matn != q.qiymat { yubor(matn) } }
}

// MARK: Chop etish

struct Chop: View {
    @ObservedObject var m: Model
    @ObservedObject var p: Printer
    @AppStorage("tezChop") private var tez = true
    var body: some View {
        let n = m.h.natija ?? .init(), nomi = m.royxat.plastik.first { $0[0] == n.plastik }?[1] ?? ""
        VStack(alignment: .leading, spacing: 14) {
            Text("Printerga yuborish").font(.headline)
            Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: 12, verticalSpacing: 7) {
                qator("Fayl") { Text(n.fayl).lineLimit(2).textSelection(.enabled) }
                qator("Vaqti") { Text("\(n.vaqt), \(n.gramm)") }
                qator("Printer") { Text(p.tayyor ? "\(p.nom.isEmpty ? p.ip : p.nom), \(p.holatUz.lowercased())" : p.holatUz).foregroundStyle(p.tayyor && !p.band ? .primary : Color.red) }
                qator("Plastik") {
                    VStack(alignment: .leading, spacing: 5) { ForEach(n.uyalar, id: \.self) { i in
                        let u = p.uyalar?[i], mos = u.map { $0.tur.uppercased().hasPrefix(nomi) } ?? true
                        HStack(spacing: 6) { Circle().fill(Color(hex: m.h.ranglar[i])).frame(width: 13, height: 13).overlay(Circle().strokeBorder(.primary.opacity(0.2))); Text("\(HARF[i]) uyasi, \(nomi)")
                            if !mos { Text("CFS'da \(u!.tur.isEmpty ? "boʻsh" : u!.tur)").foregroundStyle(.red) } }
                    } }
                }
            }
            Toggle("Tez chop: tayyorgarlikni qisqartirish", isOn: $tez)
            Label("Stol boʻsh va toza ekanini tekshiring", systemImage: "exclamationmark.triangle").foregroundStyle(.secondary)
            HStack {
                Button("Bekor qilish", role: .cancel) { m.varaq = nil }.keyboardShortcut(.cancelAction)
                Spacer()
                Button("Faqat joʻnatish") { yubor(false) }.disabled(!p.tayyor || p.band)
                Button("Chop etish") { yubor(true) }.keyboardShortcut(.defaultAction).disabled(!p.tayyor || p.band)
            }
        }.padding(20).frame(width: 460)
    }
    private func qator<V: View>(_ s: String, @ViewBuilder _ v: () -> V) -> some View { GridRow { Text(s).foregroundStyle(.secondary).gridColumnAlignment(.trailing); v() } }
    private func yubor(_ boshla: Bool) { m.varaq = nil; Task { await m.yubor(boshla: boshla, tez: tez) } }
}

// MARK: Printer oynasi

struct Kamera: NSViewRepresentable {   // printerning o'z video sahifasi
    let ip: String
    func makeNSView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration(); c.mediaTypesRequiringUserActionForPlayback = []; c.websiteDataStore = .nonPersistent()
        c.userContentController.addUserScript(WKUserScript(source: "const s=document.createElement('style');s.textContent='body{margin:0;background:#000;overflow:hidden}video{width:100vw;height:100vh;object-fit:contain}';document.head.append(s)", injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        let w = WKWebView(frame: .zero, configuration: c)
        if let u = URL(string: "http://\(ip):8000/") { w.load(URLRequest(url: u)) }
        return w
    }
    func updateNSView(_ v: WKWebView, context: Context) {}
}

struct PrinterOyna: View {
    @ObservedObject var m: Model
    @ObservedObject var p: Printer
    @State private var kamera = false
    @State private var tasdiq = false
    @State private var manzil = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if p.aloqa == .yoq || p.aloqa == .uzildi { ulash } else { ulangan }
        }.padding(16).frame(width: 340).onAppear { manzil = p.ip }
    }

    @ViewBuilder var ulangan: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) { Text(p.nom.isEmpty ? "Printer" : p.nom).font(.headline); Text(p.ip).font(.callout).foregroundStyle(.secondary).textSelection(.enabled) }
            Spacer()
            Menu { Button(kamera ? "Kamerani yopish" : "Kamerani koʻrsatish") { kamera.toggle() }; Divider(); Button("Boshqa printerni ulash") { p.uz() } } label: { Image(systemName: "ellipsis.circle") }.menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
        }
        if kamera { Kamera(ip: p.ip).aspectRatio(16 / 9, contentMode: .fit).clipShape(.rect(cornerRadius: 8)) }
        VStack(alignment: .leading, spacing: 6) {
            HStack { Text(p.holatUz).fontWeight(.medium).foregroundStyle(p.holat == "paused" ? .orange : p.holat == "error" ? .red : .primary); Spacer(); if p.band { Text("\(Int(p.foiz * 100))%").monospacedDigit() } }
            if p.band {
                ProgressView(value: min(1, max(0, p.foiz))).tint(p.holat == "paused" ? .orange : .accentColor)
                Text(p.fayl).font(.callout).lineLimit(1).truncationMode(.middle).help(p.fayl)
                Text([p.qatlamlar > 0 ? "\(p.qatlam)/\(p.qatlamlar) qavat" : nil, p.qolgan.map { "yana \(vaqt($0))" }].compactMap { $0 }.joined(separator: ", ")).font(.callout).foregroundStyle(.secondary)
            }
        }
        if p.band {
            HStack {
                if p.holat == "printing" { Button { Task { await p.boshqar("pause") } } label: { Label("Pauza", systemImage: "pause.fill").frame(maxWidth: .infinity) } }
                else { Button { Task { await p.boshqar("resume") } } label: { Label("Davom", systemImage: "play.fill").frame(maxWidth: .infinity) } }
                Button(role: .destructive) { tasdiq = true } label: { Label("Toʻxtatish", systemImage: "stop.fill").frame(maxWidth: .infinity) }
            }.disabled(p.buyruqda)
                .confirmationDialog("Chop toʻxtatilsinmi?", isPresented: $tasdiq) { Button("Toʻxtatish", role: .destructive) { Task { await p.boshqar("cancel") } }; Button("Yoʻq", role: .cancel) {} } message: { Text("Bu ishni davom ettirib boʻlmaydi, detal boshidan chop etiladi.") }
        }
        if p.tayyor {
            Divider()
            HStack { harorat("Soplo", p.soplo, p.soploM); Spacer(); harorat("Stol", p.stol, p.stolM); Spacer() }
        }
        if let u = p.uyalar {
            Divider()
            HStack {
                ForEach(0..<4, id: \.self) { i in
                    VStack(spacing: 4) {
                        Circle().fill(Color(hex: u[i].rang)).overlay(Circle().strokeBorder(.primary.opacity(0.2))).frame(width: 26, height: 26).opacity(u[i].tur.isEmpty ? 0.3 : 1)
                        Text("\(HARF[i]) \(u[i].tur.isEmpty ? "boʻsh" : u[i].tur)").font(.caption)
                        Text(p.yuklangan == i ? "soploda" : " ").font(.caption2).foregroundStyle(.secondary)
                    }.frame(maxWidth: .infinity)
                }
            }
        }
    }
    func harorat(_ n: String, _ v: Double, _ maqsad: Double) -> some View {
        VStack(alignment: .leading, spacing: 1) { Text(n).font(.caption).foregroundStyle(.secondary); Text("\(Int(v.rounded()))°" + (maqsad > 0 ? " / \(Int(maqsad))°" : "")).font(.title3.monospacedDigit()) }
    }
    func vaqt(_ s: Double) -> String { let d = Int(s / 60); return d >= 60 ? "\(d / 60) soat \(d % 60) daq" : "\(max(1, d)) daq" }

    @ViewBuilder var ulash: some View {
        Text(p.holatUz).font(.headline)
        if p.aloqa == .uzildi { Text("\(p.ip) javob bermayapti. Printer yoqilgan va Wi-Fi'ga ulangan boʻlsin.").font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
        if p.qidirilmoqda { HStack { ProgressView().controlSize(.small); Text("Tarmoqdan qidirilmoqda…") } }
        else { Button("Tarmoqdan qidirish", systemImage: "magnifyingglass") { Task { await p.qidir(ozi: false) } } }
        ForEach(p.topilgan) { x in
            HStack { VStack(alignment: .leading) { Text(x.nom); Text(x.manzil.replacingOccurrences(of: ":7125", with: "")).font(.caption).foregroundStyle(.secondary) }; Spacer(); Button("Ulash") { p.ula(x.manzil, nom: x.nom) } }
        }
        if p.qidirildi, p.topilgan.isEmpty, !p.qidirilmoqda { Text("Printer topilmadi. Manzili printer ekranida, tarmoq sozlamalarida yozilgan.").font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
        Divider()
        HStack { TextField("Manzil, masalan 192.168.1.50", text: $manzil).textFieldStyle(.roundedBorder).onSubmit { p.ula(manzil) }; Button("Ulash") { p.ula(manzil) }.disabled(manzil.isEmpty) }
    }
}
