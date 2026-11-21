#!/bin/sh
# Build Pager for Mac: the web UI, the reading service (server/) and the window (this package), put
# together as an .app in macos/build/.
#
#   macos/build.sh            release: Pager.app        dev.pager.mac        port 3006  ~/Library/Application Support/Pager
#   macos/build.sh debug      debug:   Pager Debug.app  dev.pager.mac.debug  port 3016  ~/Library/Application Support/Pager Debug
#
# The two never share a library, a database, a port or a bundle ID, so a debug build can't touch
# what you read every day. Needs Node (npm install done), a Rust toolchain and Swift (Xcode or the
# Command Line Tools). The app is signed ad hoc: it runs on this Mac; to hand it to anyone else,
# sign it with a Developer ID and notarize it.
set -eu
flavor=${1:-release}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
PATH="$HOME/.cargo/bin:$PATH"

case "$flavor" in
  release) name="Pager"; bundle_id="dev.pager.mac"; port=3006; data="Pager"; swift_conf=release ;;
  debug) name="Pager Debug"; bundle_id="dev.pager.mac.debug"; port=3016; data="Pager Debug"; swift_conf=debug ;;
  *) echo "usage: $0 [release|debug]" >&2; exit 2 ;;
esac

out="$here/build"
web="$out/web"
app="$out/$name.app"
version=$(node -p "require('$root/package.json').version")
build=$(git -C "$root" rev-list --count HEAD 2>/dev/null || echo 1)

echo "==> Web UI"
cd "$root"
npm run --silent typecheck
npx vite build --logLevel warn --outDir "$web" --emptyOutDir

echo "==> Reading service"
cargo build --release --quiet --manifest-path "$root/server/Cargo.toml" --bin pager-server

echo "==> Window ($swift_conf)"
swift build --quiet --package-path "$here" -c "$swift_conf"
bin=$(swift build --package-path "$here" -c "$swift_conf" --show-bin-path)
test -x "$bin/PagerMac"

echo "==> $name.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$bin/PagerMac" "$app/Contents/MacOS/Pager"
cp "$root/server/target/release/pager-server" "$app/Contents/MacOS/pager-server"
cp -R "$web" "$app/Contents/Resources/web"
sed -e "s|@BUNDLE_ID@|$bundle_id|" -e "s|@APP_NAME@|$name|" -e "s|@VERSION@|$version|" -e "s|@BUILD@|$build|" \
    -e "s|@FLAVOR@|$flavor|" -e "s|@PORT@|$port|" -e "s|@DATA_FOLDER@|$data|" -e "s|@READS_FOLDER@|$data|" \
    "$here/Info.plist.in" > "$app/Contents/Info.plist"
plutil -lint -s "$app/Contents/Info.plist"

# The icon, from the web app's 512 px icon.
iconset="$out/AppIcon.iconset"
rm -rf "$iconset" && mkdir -p "$iconset"
for s in 16 32 128 256 512; do
  sips -z $s $s "$root/public/icon-512.png" --out "$iconset/icon_${s}x${s}.png" >/dev/null
  d=$((s * 2)); [ $d -le 512 ] && sips -z $d $d "$root/public/icon-512.png" --out "$iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$iconset" -o "$app/Contents/Resources/AppIcon.icns"
rm -rf "$iconset"

# Ad hoc: the helper first, then the app around it.
codesign --force --sign - --options runtime "$app/Contents/MacOS/pager-server"
codesign --force --sign - --options runtime "$app"

echo "Built $app"
