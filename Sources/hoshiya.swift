import Foundation

// PLA hoshiyasining ikkinchi qavati. OrcaSlicer hoshiyani faqat birinchi qatlamda chizadi,
// shu chiziqlar ikkinchi qatlam boshida yana bir marta chiziladi: chet qalinroq bo'lib, stolni mahkamroq ushlaydi.

private struct Nuqta { var x = 0.0, y = 0.0 }

/// Bitta G0/G1 qatoridagi qiymatlar
private func qiymat(_ q: Substring, _ harf: Character) -> Double? {
    for p in q.prefix(while: { $0 != ";" }).split(separator: " ").dropFirst() where p.first == harf { return Double(p.dropFirst()) }
    return nil
}

func ikkiQavatHoshiya(_ s: String) -> String {
    let belgi = "\n;LAYER_CHANGE\n"
    guard let q1 = s.range(of: belgi), let q2 = s.range(of: belgi, range: q1.upperBound..<s.endIndex) else { return s }
    let oxir = s.range(of: belgi, range: q2.upperBound..<s.endIndex)?.lowerBound ?? s.endIndex

    var p = Nuqta(), z = 0.0, f = "1800", tortish = 0.8, eni = 0.45, boyi = [0.0, 0.0], tur = ""
    var chiziqlar: [(Nuqta, Nuqta, Double)] = [], hoshiyaEni = 0.5, hoshiyaF = "3600"   // boshi, oxiri, 1 mm ga plastik
    // 2-qatlam chiziqlarigacha masofa, 0.1 mm katakda, 0.6 mm gacha
    let N = 2700, uzoq = 0.6
    var masofa = [Float](repeating: Float(uzoq), count: N * N)
    var qayt: (Nuqta, Double, String)?, joy2 = s.endIndex   // qo'shiladigan joy va undagi holat

    for (n, bolak) in [s[q1.upperBound..<q2.lowerBound], s[q2.upperBound..<oxir]].enumerated() {
        for l in bolak.split(separator: "\n") {
            if l.hasPrefix(";TYPE:") {
                tur = String(l.dropFirst(6))
                if n == 1, qayt == nil, tur != "Prime tower" { qayt = (p, z, f); joy2 = l.startIndex }   // minoradan keyin, detal boshlanishidan oldin
                continue
            }
            if l.hasPrefix(";WIDTH:") { eni = Double(l.dropFirst(7)) ?? eni; continue }
            if l.hasPrefix(";HEIGHT:"), boyi[n] == 0 { boyi[n] = Double(l.dropFirst(8)) ?? 0; continue }
            if l.hasPrefix("G2 ") || l.hasPrefix("G3 ") {
                if qiymat(l, "X") != nil || qiymat(l, "Y") != nil { return s }   // yoyli kod qo'lda yoqilgan bo'lsa, tegmaymiz
                z = qiymat(l, "Z") ?? z; continue                                // rang almashishdan oldingi aylanib ko'tarilish
            }
            guard l.hasPrefix("G1 ") || l.hasPrefix("G0 ") else { continue }
            if let v = l.split(separator: " ").first(where: { $0.first == "F" }) { f = String(v.dropFirst()) }
            if let v = qiymat(l, "Z") { z = v }
            let a = p, e = qiymat(l, "E") ?? 0
            p.x = qiymat(l, "X") ?? p.x; p.y = qiymat(l, "Y") ?? p.y
            let u = hypot(p.x - a.x, p.y - a.y)
            if u == 0, e < 0, e > -2 { tortish = -e }   // -2 va undan ko'pi rang almashtirish kodidan
            guard e > 0, u > 0 else { continue }
            if n == 0 {
                if tur == "Brim" { chiziqlar.append((a, p, e / u)); hoshiyaEni = eni; hoshiyaF = f }
                continue
            }
            let qadam = max(1, Int((u / 0.1).rounded(.up)))
            for i in 0...qadam {
                let t = Double(i) / Double(qadam), x = a.x + (p.x - a.x) * t, y = a.y + (p.y - a.y) * t
                let cx = Int(x * 10), cy = Int(y * 10)
                for gy in max(0, cy - 6)...max(0, min(N - 1, cy + 6)) { for gx in max(0, cx - 6)...max(0, min(N - 1, cx + 6)) {
                    // detal chizig'ining yarim eni ayirilgan: uning chetigacha masofa
                    let d = Float(hypot(Double(gx) / 10 + 0.05 - x, Double(gy) / 10 + 0.05 - y) - eni / 2)
                    if d < masofa[gy * N + gx] { masofa[gy * N + gx] = d }
                } }
            }
        }
    }
    guard !chiziqlar.isEmpty, boyi[0] > 0, boyi[1] > 0, let (qp, qz, qf) = qayt else { return s }

    /// Shu nuqtada chiziq qancha enli bo'la oladi (1 = to'liq). Detal ichiga kirib qolsa 0.
    func ulush(_ x: Double, _ y: Double) -> Double {
        let gx = Int(x * 10), gy = Int(y * 10)
        guard gx >= 0, gy >= 0, gx < N, gy < N else { return 0 }
        let bosh = min(1, (Double(masofa[gy * N + gx]) + hoshiyaEni / 2) / hoshiyaEni)
        return bosh < 0.35 ? 0 : (bosh * 10).rounded() / 10
    }
    func r(_ v: Double, _ k: Int = 3) -> String { String(format: "%.\(k)f", v) }
    let tepa = r(qz + 0.4), past = r(qz), k = boyi[1] / boyi[0]
    let tezlik = r((Double(hoshiyaF) ?? 1800) * 2, 0)   // plastik ustiga, shuning uchun birinchi qatlamdan ikki barobar tez
    var chiq = ";TYPE:Brim\n;WIDTH:\(r(hoshiyaEni, 2))\n", hozir = qp, enUlush = 1.0, chizildi = false
    func kochish(_ b: Nuqta) {
        let u = hypot(b.x - hozir.x, b.y - hozir.y)
        if u > 0.6 { chiq += "G1 E-\(r(tortish, 2)) F1800\nG1 Z\(tepa) F1200\nG1 X\(r(b.x)) Y\(r(b.y)) F24000\nG1 Z\(past) F1200\nG1 E\(r(tortish, 2)) F1800\n" }
        else if u > 0.001 { chiq += "G1 X\(r(b.x)) Y\(r(b.y)) F24000\n" }
        if u > 0.001 || !chizildi { chiq += "G1 F\(tezlik)\n" }
        hozir = b
    }
    for (a, b, zich) in chiziqlar {
        let u = hypot(b.x - a.x, b.y - a.y), m = max(1, Int((u / 0.3).rounded(.up)))
        func joy(_ i: Int) -> Nuqta { let t = Double(i) / Double(m); return Nuqta(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t) }
        func bolakUlushi(_ i: Int) -> Double { let c = joy(i), d = joy(i + 1); return ulush((c.x + d.x) / 2, (c.y + d.y) / 2) }
        var i = 0
        while i < m {
            let v = bolakUlushi(i); var j = i + 1
            while j < m, bolakUlushi(j) == v { j += 1 }
            if v > 0 {
                kochish(joy(i)); let o = joy(j)
                if v != enUlush { chiq += ";WIDTH:\(r(hoshiyaEni * v, 2))\n"; enUlush = v }
                chiq += "G1 X\(r(o.x)) Y\(r(o.y)) E\(r(hypot(o.x - hozir.x, o.y - hozir.y) * zich * k * v, 5))\n"
                hozir = o; chizildi = true
            }
            i = j
        }
    }
    guard chizildi else { return s }
    kochish(qp)
    chiq += "G1 F\(qf)\n"
    return String(s[..<joy2]) + chiq + String(s[joy2...])
}
