// Repository checks, run in CI and before every push.
//   1. no banned names (internal machines, people and products that must not appear)
//   2. no banned punctuation: middle dot, en and em dash, horizontal bar, ellipsis
//   3. every internal link and #anchor in the built pages resolves
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, dirname, posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skipDir = new Set([".git", "node_modules", ".cache"]);
const textExt = /\.(html|css|js|mjs|json|md|txt|svg|yml|yaml|sh|lock)$|^(CNAME|LICENSE)$/;
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    if (skipDir.has(n)) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (textExt.test(n) && !/^OFL-/.test(n)) files.push(p);
  }
})(root);

// Names are kept as code points so this file does not contain them either.
const names = [
  [108,105,108,121], [112,102,99,116], [115,104,105,114,111], [114,97,110,103],
  [104,97,109,109,101,114], [109,101,116,97,45,107,110,105,103,104,116], [107,105,114,98,121],
  [49884,47196], [47004], [47560,47196],
].map((c) => String.fromCodePoint(...c));
// Latin names as whole words; Hangul names when they start a word (a name may take a particle after it).
const nameRe = new RegExp(names.map((n) => (/^[a-z-]+$/.test(n) ? `\\b${n}\\b` : `(?<![\\uac00-\\ud7a3])${n}`)).join("|"), "giu");
const symRe = /[\u00b7\u2013\u2014\u2015\u2026]/g;

let bad = 0;
const report = (f, what, line, text) => { bad++; console.error(`${relative(root, f)}:${line}: ${what}: ${text.trim().slice(0, 120)}`); };
for (const f of files) {
  if (f.endsWith("tools/check.mjs")) continue;
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((l, i) => {
    for (const m of l.matchAll(nameRe)) report(f, `banned name "${m[0]}"`, i + 1, l);
    if (symRe.test(l)) report(f, "banned punctuation", i + 1, l);
    symRe.lastIndex = 0;
  });
}

// Links and anchors.
const pages = files.filter((f) => f.endsWith(".html") && !f.includes("/assets/"));
const ids = new Map();
for (const f of pages) ids.set(f, new Set([...readFileSync(f, "utf8").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
function target(from, href) {
  const [p] = href.split("#");
  let abs = p === "" ? from : p.startsWith("/") ? join(root, p) : join(dirname(from), p);
  if (abs.endsWith("/") || (existsSync(abs) && statSync(abs).isDirectory())) abs = join(abs, "index.html");
  return abs;
}
for (const f of pages) {
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const href = m[1];
    if (/^(https?:|mailto:|data:)/.test(href)) continue;
    const t = target(f, href);
    if (!existsSync(t)) { report(f, "broken link", 0, href); continue; }
    const hash = href.split("#")[1];
    if (hash && t.endsWith(".html") && !ids.get(t)?.has(decodeURIComponent(hash))) report(f, "missing anchor", 0, href);
  }
}

console.log(`${files.length} files, ${pages.length} pages, ${bad} problems`);
process.exit(bad ? 1 : 0);
