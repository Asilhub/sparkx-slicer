// Yangilanish fayllarini imzolash (Ed25519). swift asboblar/imzo.swift kalit <fayl> | swift asboblar/imzo.swift <kalit fayli> <matn>
import CryptoKit
import Foundation
let a = CommandLine.arguments
if a[1] == "kalit" {
    guard !FileManager.default.fileExists(atPath: a[2]) else { fatalError("kalit allaqachon bor: \(a[2])") }
    let k = Curve25519.Signing.PrivateKey()
    FileManager.default.createFile(atPath: a[2], contents: Data(k.rawRepresentation.base64EncodedString().utf8), attributes: [.posixPermissions: 0o600])
    print(k.publicKey.rawRepresentation.base64EncodedString())
} else {
    let k = try Curve25519.Signing.PrivateKey(rawRepresentation: Data(base64Encoded: String(contentsOfFile: a[1], encoding: .utf8))!)
    print(try k.signature(for: Data(a[2].utf8)).base64EncodedString())
}
