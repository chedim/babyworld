#!/bin/sh
# The base of the baby apps at one version, from the babyworld repository (github.com/chedim/babyworld, tag v<version>): clone that tag into <out>, check that its VERSION file says <version>, and drop .git.
# A sibling (babyseat, babyide) pins the version in its BABYWORLD_VERSION file and runs this with it; the engine is pinned apart (CLIFFVM_VERSION, scripts/dist/fetch_cliffvm.sh of the sibling).
#   scripts/fetch_babyworld.sh <version> <out folder>
# BABYWORLD_REPO names another place (a folder or URL git can clone): the tests use a local one. Nothing is left at <out> when a check fails.
set -eu
[ "$#" -eq 2 ] || { echo "usage: scripts/fetch_babyworld.sh <version> <out folder>" >&2; exit 2; }
version=$1; out=$2
repo=${BABYWORLD_REPO:-https://github.com/chedim/babyworld}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM
git clone -q --depth 1 --branch "v$version" "$repo" "$tmp/babyworld" || { echo "fetch_babyworld: cannot clone $repo at v$version" >&2; exit 1; }
[ "$(cat "$tmp/babyworld/VERSION")" = "$version" ] || { echo "fetch_babyworld: the tag v$version says version $(cat "$tmp/babyworld/VERSION"): refused" >&2; exit 1; }
rm -rf "$tmp/babyworld/.git" "$out"
mkdir -p "$(dirname "$out")"
mv "$tmp/babyworld" "$out"
echo "fetch_babyworld: $version ok at $out" >&2
