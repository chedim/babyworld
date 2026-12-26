#!/bin/sh
# scripts/fetch_babyworld.sh on a local repository: the tag's tree lands at <out> without .git; a tag whose VERSION differs is refused and leaves nothing.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT INT TERM
git init -q -b main "$t/src"; echo 1.2.3 > "$t/src/VERSION"; echo x > "$t/src/f"
git -C "$t/src" add -A; git -C "$t/src" -c user.name=t -c user.email=t@t commit -q -m c
git -C "$t/src" tag v1.2.3; git -C "$t/src" tag v9.9.9
BABYWORLD_REPO="$t/src" "$here/scripts/fetch_babyworld.sh" 1.2.3 "$t/out" 2>/dev/null
[ -f "$t/out/f" ] && [ ! -e "$t/out/.git" ] || { echo "FAIL: tree not fetched clean"; exit 1; }
if BABYWORLD_REPO="$t/src" "$here/scripts/fetch_babyworld.sh" 9.9.9 "$t/out2" 2>/dev/null; then echo "FAIL: version mismatch accepted"; exit 1; fi
[ ! -e "$t/out2" ] || { echo "FAIL: left a folder"; exit 1; }
echo "ok"
