import AppKit
import SwiftUI

@main
struct PagerMacApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var app

    var body: some Scene {
        Window(app.server.flavor.isDebug ? "Pager Debug" : "Pager", id: "main") {
            ContentView(server: app.server, browser: app.browser, app: app)
                .frame(minWidth: 480, minHeight: 400)
        }
        .defaultSize(width: 1100, height: 800)
        // No title bar: the page runs to the window's top edge, under the traffic lights, and makes
        // room for them itself (data-shell="mac", WebView.swift; --titlebar-lead, tokens.css).
        .windowStyle(.hiddenTitleBar)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Add to Library…") { app.chooseFilesToAdd() }
                    .keyboardShortcut("o")
            }
            CommandGroup(after: .toolbar) {
                Button("Reload") { app.browser.reload() }
                    .keyboardShortcut("r")
                Divider()
            }
            CommandMenu("Go") {
                Button("Back") { app.browser.goBack() }
                    .keyboardShortcut("[")
                Button("Forward") { app.browser.goForward() }
                    .keyboardShortcut("]")
            }
            CommandMenu("Library") {
                Button("Show Library in Finder") { app.revealLibrary() }
                Button("Choose Library Folder…") { app.chooseLibraryFolder() }
                Divider()
                Button("Show Service Log") { app.showLog() }
                Button("Restart Reading Service") { app.server.restart() }
            }
        }
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let server = ServerController()
    let browser = Browser()
    /// Files opened (Finder, Dock, Open With) before the service was ready.
    private var pending: [URL] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        server.start()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        server.stop()
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        pending.append(contentsOf: urls.filter(\.isFileURL))
        flushPending()
    }

    /// Called when the service becomes ready.
    func serverReady(origin: URL) {
        browser.open(origin: origin)
        flushPending()
    }

    private func flushPending() {
        guard server.origin != nil, !pending.isEmpty else { return }
        let urls = pending
        pending = []
        Task { await add(urls) }
    }

    func chooseFilesToAdd() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = true
        panel.prompt = "Add"
        panel.message = "Choose books or folders to copy into your library."
        guard panel.runModal() == .OK else { return }
        Task { await add(panel.urls) }
    }

    private func add(_ urls: [URL]) async {
        guard let origin = server.origin else { return }
        var last = "/"
        for url in urls {
            do {
                last = try await server.importFile(url)
            } catch {
                let alert = NSAlert()
                alert.messageText = "Couldn't add \(url.lastPathComponent)"
                alert.informativeText = error.localizedDescription
                alert.runModal()
            }
        }
        browser.open(origin: origin, path: urls.count == 1 ? last : "/")
    }

    func revealLibrary() {
        NSWorkspace.shared.activateFileViewerSelecting([server.readsDir])
    }

    func chooseLibraryFolder() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = true
        panel.directoryURL = server.readsDir
        panel.prompt = "Use This Folder"
        panel.message = "Pager shows this folder as your library. Your highlights and places stay with the books."
        guard panel.runModal() == .OK, let url = panel.url else { return }
        server.setReadsDir(url)
    }

    func showLog() {
        NSWorkspace.shared.open(server.flavor.logFile)
    }
}

struct ContentView: View {
    @ObservedObject var server: ServerController
    let browser: Browser
    let app: AppDelegate

    var body: some View {
        ZStack {
            WebViewHost(browser: browser)
                .opacity(server.origin == nil ? 0 : 1)
            switch server.state {
            case .starting:
                ProgressView().controlSize(.small)
            case .ready:
                EmptyView()
            case .failed(let message):
                VStack(spacing: 12) {
                    Text("Pager couldn't open your library").font(.headline)
                    ScrollView {
                        Text(message)
                            .font(.system(.caption, design: .monospaced))
                            .textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .frame(maxWidth: 560, maxHeight: 200)
                    HStack {
                        Button("Show Log") { app.showLog() }
                        Button("Try Again") { server.start() }.keyboardShortcut(.defaultAction)
                    }
                }
                .padding(24)
            }
        }
        .background(Color(nsColor: .windowBackgroundColor))
        // Up into the hidden title bar's strip as well.
        .ignoresSafeArea()
        .onChange(of: server.state) { _, state in
            if case .ready = state, let origin = server.origin { app.serverReady(origin: origin) }
        }
    }
}
