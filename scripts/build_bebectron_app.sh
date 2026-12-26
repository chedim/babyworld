#!/bin/sh
# Builds <out-dir>/<name>.app from an Electron copy: scripts/build_bebectron_app.sh <config> <out-dir>
# <name> is the config's name; the icon is the config's icon (a png). macOS; needs `npm install` in bebectron/.
set -eu
[ $# -eq 2 ] || { echo "usage: $0 <config> <out-dir>" >&2; exit 2; }
HERE=$(cd "$(dirname "$0")/.." && pwd)
CONFIG=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
OUT=$2
SRC=$HERE/bebectron/node_modules/electron/dist/Electron.app
[ -d "$SRC" ] || { echo "no Electron: run npm install in $HERE/bebectron" >&2; exit 1; }

# validates the config too: a bad one stops here
NAME=$(BEBECTRON_HERE="$HERE" node -e 'const c=require(process.env.BEBECTRON_HERE+"/bebectron/config").load(process.argv[1]);process.stdout.write(c.name)' "$CONFIG")
ICON=$(node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(c.icon||"")' "$CONFIG")
EXE=$(printf '%s' "$NAME" | tr -cd 'A-Za-z0-9')
[ -n "$EXE" ] || { echo "name has no letters or digits" >&2; exit 1; }

APP=$OUT/$NAME.app
mkdir -p "$OUT"
rm -rf "$APP"
ditto "$SRC" "$APP"

PL=$APP/Contents/Info.plist
plutil -replace CFBundleName -string "$NAME" "$PL"
plutil -replace CFBundleDisplayName -string "$NAME" "$PL"
plutil -replace CFBundleIdentifier -string "dev.baby.bebectron.$EXE" "$PL"
plutil -replace CFBundleExecutable -string "$EXE" "$PL"
mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/$EXE"

if [ -n "$ICON" ]; then
  [ -f "$ICON" ] || { echo "icon not found: $ICON" >&2; exit 1; }
  W=$(mktemp -d); S=$W/icon.iconset; mkdir "$S"
  for z in 16 32 128 256 512; do
    sips -z $z $z "$ICON" --out "$S/icon_${z}x${z}.png" >/dev/null
    sips -z $((z*2)) $((z*2)) "$ICON" --out "$S/icon_${z}x${z}@2x.png" >/dev/null
  done
  iconutil -c icns "$S" -o "$APP/Contents/Resources/electron.icns"
  rm -rf "$W"
fi

R=$APP/Contents/Resources/app
mkdir -p "$R"
cp "$HERE"/bebectron/main.js "$HERE"/bebectron/config.js "$HERE"/bebectron/supervisor.js "$HERE"/bebectron/login.js "$HERE"/bebectron/preload.js "$R/"
cp "$CONFIG" "$R/bebectron.json"
printf '{"name":"%s","version":"0.1.0","main":"main.js"}\n' "$EXE" > "$R/package.json"

xattr -cr "$APP"
codesign --force --deep --sign - "$APP" >/dev/null 2>&1
echo "built $APP"
