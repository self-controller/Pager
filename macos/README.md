# Pager for Mac

A Mac app around the Pager web UI. It carries the reading service (`server/`, the `pager-server`
binary) inside its bundle, starts it when the app opens, and stops it when the app quits. The window
is a WKWebView on `http://localhost:<port>`, the service's own origin, so the page works exactly as
it does in a browser.

The window has no title bar: the page runs to its top edge and the traffic lights float over it.
The app tells the page so (`data-shell="mac"` on `<html>`, set by a script in `WebView.swift`), and the
page keeps its top-left controls clear of them (`--titlebar-lead` in `src/styles/tokens.css`). The top
28px strip still drags the window.

## Build

```sh
npm install
macos/build.sh          # macos/build/Pager.app        (npm run build:mac)
macos/build.sh debug    # macos/build/Pager Debug.app  (npm run build:mac:debug)
open "macos/build/Pager Debug.app"
```

Needs Node, a Rust toolchain and Swift. The Command Line Tools are enough; Xcode isn't needed. The app
is signed ad hoc, so it runs on the Mac that built it. To give it to someone else, sign it with a
Developer ID and notarize it.

## The two flavors

`build.sh` writes these values into each app's Info.plist (`Info.plist.in`), and `Flavor.swift`
reads them back. A debug build never shares anything with the release build:

| | Release | Debug |
|---|---|---|
| App | `Pager.app` | `Pager Debug.app` |
| Bundle ID | `dev.pager.mac` | `dev.pager.mac.debug` |
| Port | 3006 | 3016 |
| Data (database, keys) | `~/Library/Application Support/Pager` | `~/Library/Application Support/Pager Debug` |
| Library, until you choose another | `~/Documents/Pager` | `~/Documents/Pager Debug` |
| Service log | `~/Library/Logs/Pager/server.log` | `~/Library/Logs/Pager Debug/server.log` |
| Swift build | release | debug (Web Inspector on) |

Both flavors bundle the same web build and a release build of the server. The `npm run dev:*`
scripts stay separate from both: they use port 3006, `server/.data-dev` and `reads/`.

## One service per library

When the app opens, it checks its port. If a Pager service is already running there with the same data
folder (say the app crashed and left it running), the app uses that service. If something else has the
port, including a Pager service with a different data folder, the app starts its own service on a free
port. Two services never open the same database.

## In the app

- **File → Add to Library…** (⌘O), or drop a book on the Dock icon or use Open With: the app copies
  the book into the library's top folder, as `pager <file>` does, and opens it.
- **Library → Choose Library Folder…** restarts the service on the new folder. The choice is kept per
  flavor.
- **Library → Show Library in Finder**, **Show Service Log**, **Restart Reading Service**.
- **View → Reload** (⌘R), **Go → Back / Forward** (⌘[ ⌘]), and the two-finger swipe.
- Links out of Pager open in your default browser.

| File | What it does |
|---|---|
| `Sources/PagerMac/PagerMacApp.swift` | The app, its menus, opening files, the window's starting and error states |
| `Sources/PagerMac/ServerController.swift` | Finding or starting the service, stopping it on quit, adding books (`/api/files/import`) |
| `Sources/PagerMac/WebView.swift` | The web view: tells the page it is in the Mac app, own origin only, file chooser for `<input type=file>`, alerts |
| `Sources/PagerMac/Flavor.swift` | Port, data folder and library folder per flavor |
| `Info.plist.in`, `build.sh` | The bundle |

## Not done yet

- Beyond `data-shell="mac"`, the page doesn't treat the Mac app differently (`isNativeApp()` is only
  true for the iPhone app's `pager-app:` scheme). A Mac bridge on the same `window.webkit.messageHandlers.pager` could add a
  native text menu (Highlight, Note) and match the window's colour to the page's theme.
- No Developer ID signing, notarization or auto-update.
- When the iPhone and Mac apps start sharing more Swift code, move it into a shared package
  (`apple/PagerKit`) that both use.
