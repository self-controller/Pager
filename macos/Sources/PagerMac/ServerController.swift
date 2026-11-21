import Foundation
import Darwin

/// The reading service behind the window: the `pager-server` binary in the app's bundle, started with
/// this flavor's port, data folder and library folder. If a service with the same data folder is
/// already running (the app crashed earlier, or `pager` started one with the same settings), the app
/// uses it instead of starting a second one on the same database.
@MainActor
final class ServerController: ObservableObject {
    enum State: Equatable {
        case starting
        case ready(port: UInt16)
        case failed(String)
    }

    @Published private(set) var state: State = .starting

    let flavor: Flavor
    private var process: Process?
    private var stopping = false

    init(flavor: Flavor = .current) {
        self.flavor = flavor
    }

    // MARK: The library folder

    private static let readsKey = "readsDir"

    var readsDir: URL {
        if let path = UserDefaults.standard.string(forKey: Self.readsKey), !path.isEmpty {
            return URL(fileURLWithPath: path, isDirectory: true)
        }
        return flavor.defaultReadsDir
    }

    func setReadsDir(_ url: URL) {
        UserDefaults.standard.set(url.path, forKey: Self.readsKey)
        restart()
    }

    var origin: URL? {
        guard case .ready(let port) = state else { return nil }
        return URL(string: "http://localhost:\(port)")
    }

    // MARK: Starting and stopping

    func start() {
        state = .starting
        Task { await launch() }
    }

    func restart() {
        stop()
        start()
    }

    /// Stops the service if this app started it. Waits up to two seconds for it to close the database.
    func stop() {
        stopping = true
        defer { stopping = false }
        guard let p = process, p.isRunning else {
            process = nil
            return
        }
        p.terminate()
        let deadline = Date().addingTimeInterval(2)
        while p.isRunning && Date() < deadline {
            usleep(50_000)
        }
        if p.isRunning { kill(p.processIdentifier, SIGKILL) }
        process = nil
    }

    private func launch() async {
        let dataDir = flavor.dataDir
        var port = flavor.port
        switch await Self.health(port: port) {
        case .pager(let runningDataDir) where Self.samePath(runningDataDir, dataDir.path):
            state = .ready(port: port)
            return
        case .pager, .other:
            // Someone else has the port: a Pager with another library, or another program.
            guard let free = Self.freePort() else {
                state = .failed("Port \(port) is in use and no other port was free.")
                return
            }
            port = free
        case .down:
            break
        }
        do {
            try spawn(port: port, dataDir: dataDir)
        } catch {
            state = .failed("The reading service couldn't start: \(error.localizedDescription)")
            return
        }
        for _ in 0..<75 {
            try? await Task.sleep(nanoseconds: 200_000_000)
            if case .pager = await Self.health(port: port) {
                state = .ready(port: port)
                return
            }
            if process?.isRunning != true { break }
        }
        let tail = Self.tail(of: flavor.logFile)
        stop()
        state = .failed("The reading service didn't start." + (tail.isEmpty ? "" : "\n\n" + tail))
    }

    private func spawn(port: UInt16, dataDir: URL) throws {
        let fm = FileManager.default
        guard let exe = Bundle.main.executableURL?.deletingLastPathComponent().appendingPathComponent("pager-server"),
              fm.isExecutableFile(atPath: exe.path)
        else {
            throw NSError(domain: "Pager", code: 1, userInfo: [NSLocalizedDescriptionKey: "pager-server is missing from the app. Build the app with macos/build.sh."])
        }
        try fm.createDirectory(at: dataDir, withIntermediateDirectories: true)
        try fm.createDirectory(at: readsDir, withIntermediateDirectories: true)
        let log = flavor.logFile
        try fm.createDirectory(at: log.deletingLastPathComponent(), withIntermediateDirectories: true)
        if !fm.fileExists(atPath: log.path) { fm.createFile(atPath: log.path, contents: nil) }
        let handle = try FileHandle(forWritingTo: log)
        handle.seekToEndOfFile()

        let p = Process()
        p.executableURL = exe
        var env = ProcessInfo.processInfo.environment
        env["PAGER_PORT"] = String(port)
        env["PAGER_REMOTE_PORT"] = String(port + 1)
        env["PAGER_DATA_DIR"] = dataDir.path
        env["PAGER_READS_DIR"] = readsDir.path
        env.removeValue(forKey: "PAGER_BACKGROUND") // the app's service lives as long as the app
        if let web = Bundle.main.resourceURL?.appendingPathComponent("web"), fm.fileExists(atPath: web.appendingPathComponent("index.html").path) {
            env["PAGER_WEB_DIR"] = web.path
        }
        p.environment = env
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = handle
        p.standardError = handle
        p.terminationHandler = { [weak self] proc in
            Task { @MainActor in
                guard let self, self.process === proc, !self.stopping else { return }
                self.process = nil
                if case .ready = self.state {
                    self.state = .failed("The reading service stopped (exit \(proc.terminationStatus)).\n\n" + Self.tail(of: self.flavor.logFile))
                }
            }
        }
        try p.run()
        process = p
    }

    // MARK: Adding books

    enum ImportError: LocalizedError {
        case notRunning, failed(String)
        var errorDescription: String? {
            switch self {
            case .notRunning: return "Pager's reading service isn't running."
            case .failed(let m): return m
            }
        }
    }

    /// Adds a file or folder to the library's top folder, as `pager <file>` does, and returns the
    /// path to open: the book when there is one, else the library.
    func importFile(_ url: URL) async throws -> String {
        guard case .ready(let port) = state else { throw ImportError.notRunning }
        var body = try await Self.request(port: port, method: "POST", path: "/api/files/import", json: ["dir": "", "path": url.path], timeout: 30)
        if let err = body["error"] as? [String: Any] {
            throw ImportError.failed(err["message"] as? String ?? "Pager couldn't open \(url.lastPathComponent).")
        }
        // A folder is copied in the background; wait for the job.
        for _ in 0..<300 {
            let status = body["status"] as? String ?? ""
            if status == "done" || status == "error" { break }
            try await Task.sleep(nanoseconds: 200_000_000)
            let id = body["id"] as? String ?? ""
            if let again = try? await Self.request(port: port, method: "GET", path: "/api/jobs/\(id)", json: nil, timeout: 5) {
                body = again
            }
        }
        if body["status"] as? String == "error" {
            throw ImportError.failed(body["error"] as? String ?? "Pager couldn't open \(url.lastPathComponent).")
        }
        let ids = body["documentIds"] as? [String] ?? []
        guard let first = ids.first else {
            throw ImportError.failed("Pager couldn't find anything to read in \(url.lastPathComponent).")
        }
        return ids.count == 1 ? "/read/\(first)" : "/"
    }

    // MARK: Loopback HTTP

    private enum Health {
        case pager(dataDir: String)
        case other
        case down
    }

    private static func health(port: UInt16) async -> Health {
        guard let url = URL(string: "http://localhost:\(port)/api/health") else { return .down }
        var req = URLRequest(url: url, timeoutInterval: 1.5)
        req.cachePolicy = .reloadIgnoringLocalCacheData
        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  obj["app"] as? String == "pager"
            else { return .other }
            return .pager(dataDir: obj["dataDir"] as? String ?? "")
        } catch let e as URLError where e.code == .cannotConnectToHost || e.code == .timedOut || e.code == .networkConnectionLost {
            return .down
        } catch {
            return .other
        }
    }

    private static func request(port: UInt16, method: String, path: String, json: [String: Any]?, timeout: TimeInterval) async throws -> [String: Any] {
        var req = URLRequest(url: URL(string: "http://localhost:\(port)\(path)")!, timeoutInterval: timeout)
        req.httpMethod = method
        if let json {
            req.httpBody = try JSONSerialization.data(withJSONObject: json)
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, _) = try await URLSession.shared.data(for: req)
        return (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }

    // MARK: Helpers

    private static func samePath(_ a: String, _ b: String) -> Bool {
        URL(fileURLWithPath: a).standardizedFileURL.resolvingSymlinksInPath().path
            == URL(fileURLWithPath: b).standardizedFileURL.resolvingSymlinksInPath().path
    }

    /// A port nothing is listening on, from the system.
    private static func freePort() -> UInt16? {
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { return nil }
        defer { close(fd) }
        var addr = sockaddr_in()
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_addr.s_addr = inet_addr("127.0.0.1")
        addr.sin_port = 0
        var len = socklen_t(MemoryLayout<sockaddr_in>.size)
        let bound = withUnsafeMutablePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, len) == 0 && getsockname(fd, $0, &len) == 0 }
        }
        return bound ? UInt16(bigEndian: addr.sin_port) : nil
    }

    static func tail(of file: URL, lines: Int = 8) -> String {
        guard let text = try? String(contentsOf: file, encoding: .utf8) else { return "" }
        return text.split(separator: "\n", omittingEmptySubsequences: true).suffix(lines).joined(separator: "\n")
    }
}
