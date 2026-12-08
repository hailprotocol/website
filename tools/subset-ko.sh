#!/bin/sh
# Cuts Noto Serif KR down to the Hangul the Korean pages use (tools/ko-chars.txt,
# written by tools/build.mjs). Needs fonttools (pip install fonttools brotli).
# Run it again after the Korean text changes.
set -eu
cd "$(dirname "$0")"
src=.cache/NotoSerifKR.ttf
mkdir -p .cache
[ -f "$src" ] || curl -sSL -o "$src" "https://github.com/google/fonts/raw/main/ofl/notoserifkr/NotoSerifKR%5Bwght%5D.ttf"
# Cut to the text first, then fix the weight: the instancer is slow on the full font.
pyftsubset "$src" --text-file=ko-chars.txt --unicodes=U+0020,U+3000-303F \
  --layout-features='*' --output-file=.cache/kr-sub.ttf
fonttools varLib.instancer .cache/kr-sub.ttf wght=400 -q -o .cache/kr-400.ttf
pyftsubset .cache/kr-400.ttf --text-file=ko-chars.txt --unicodes=U+0020,U+3000-303F \
  --layout-features='*' --flavor=woff2 --output-file=../assets/fonts/noto-serif-kr-400.woff2
sha256sum ko-chars.txt > ko-chars.sha256
ls -l ../assets/fonts/noto-serif-kr-*.woff2
