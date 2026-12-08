#!/bin/sh
# Cuts Noto Serif KR down to the Hangul the Korean pages use (tools/ko-chars.txt,
# written by tools/build.mjs). Needs fonttools (pip install fonttools brotli).
# Run it again after the Korean text changes.
set -eu
cd "$(dirname "$0")"
src=.cache/NotoSerifKR.ttf
mkdir -p .cache
[ -f "$src" ] || curl -sSL -o "$src" "https://github.com/google/fonts/raw/main/ofl/notoserifkr/NotoSerifKR%5Bwght%5D.ttf"
for w in 400 600; do
  fonttools varLib.instancer "$src" wght=$w -q -o .cache/kr-$w.ttf
  pyftsubset .cache/kr-$w.ttf --text-file=ko-chars.txt --unicodes=U+0020,U+3000-303F \
    --layout-features='*' --flavor=woff2 --output-file=../assets/fonts/noto-serif-kr-$w.woff2
done
sha256sum ko-chars.txt > ko-chars.sha256
ls -l ../assets/fonts/noto-serif-kr-*.woff2
