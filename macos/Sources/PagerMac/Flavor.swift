import Foundation

/// Which build this is, and what keeps it apart from the others. build.sh writes these into
/// Info.plist per flavor (release or debug), so a debug build never opens your real library, never
/// takes the release build's port, and shows up as its own app in the Dock and in Finder.
struct Flavor {
    /// "release" or "debug".
    let name: String
    /// The port the app's reading service prefers. If another program has it, the service takes a free one.
    let port: UInt16
    /// The folder under ~/Library/Application Support for the database, keys and logs.
    let dataFolderName: String
    /// The library's folder under ~/Documents when you haven't chosen one.
    let readsFolderName: String

    static let current: Flavor = {
        let info = Bundle.main.infoDictionary ?? [:]
        let name = info["PagerFlavor"] as? String ?? "debug"
        let port = (info["PagerPort"] as? String).flatMap(UInt16.init) ?? (name == "release" ? 3006 : 3016)
        let data = info["PagerDataFolder"] as? String ?? (name == "release" ? "Pager" : "Pager Debug")
        let reads = info["PagerReadsFolder"] as? String ?? data
        return Flavor(name: name, port: port, dataFolderName: data, readsFolderName: reads)
    }()

    var isDebug: Bool { name != "release" }

    var dataDir: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(dataFolderName, isDirectory: true)
    }

    var logFile: URL {
        FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Logs", isDirectory: true)
            .appendingPathComponent(dataFolderName, isDirectory: true)
            .appendingPathComponent("server.log")
    }

    var defaultReadsDir: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(readsFolderName, isDirectory: true)
    }
}
