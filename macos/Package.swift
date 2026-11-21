// swift-tools-version: 6.0

import PackageDescription

// The Mac app: a window around the Pager web UI, served by the reading service (server/) that the app
// carries inside its bundle. build.sh builds this, the web UI and the server, and puts them together
// as Pager.app; `swift build` alone makes only the executable.
let package = Package(
    name: "PagerMac",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "PagerMac",
            path: "Sources/PagerMac"
        ),
    ],
    swiftLanguageModes: [.v5]
)
