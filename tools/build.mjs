// Builds the static pages of hailprotocol.org.
//
//   node tools/build.mjs          write the pages
//   node tools/build.mjs --check  fail if any written file would change
//
// It reads the specification at the commit pinned in tools/spec.lock, through
// `git show`, so the pages are always the text of that commit and nothing else.
// SPEC_DIR points at a clone of hailprotocol/specification (default:
// ../specification next to this repository, then tools/.cache/specification).
// It also rewrites the shared header and footer blocks inside the hand written
// pages (index.html, how-it-works/index.html, 404.html).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import { flowSvg } from "./flow.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const check = process.argv.includes("--check");
const lock = JSON.parse(readFileSync(join(here, "spec.lock"), "utf8"));
const K = JSON.parse(readFileSync(join(here, "ko.json"), "utf8"));
const SHA = lock.sha;
const REPO = lock.repo;

function specDir() {
  const tries = [process.env.SPEC_DIR, resolve(root, "../specification"), resolve(root, "../../specification"), join(here, ".cache/specification")].filter(Boolean);
  for (const d of tries) {
    if (!existsSync(d)) continue;
    try { execFileSync("git", ["-C", d, "cat-file", "-e", `${SHA}^{commit}`], { stdio: "ignore" }); return d; } catch {}
  }
  const d = join(here, ".cache/specification");
  if (!existsSync(d)) execFileSync("git", ["clone", "--quiet", REPO + ".git", d], { stdio: "inherit" });
  else execFileSync("git", ["-C", d, "fetch", "--quiet", "origin"], { stdio: "inherit" });
  return d;
}
const SPEC = specDir();
const show = (p) => execFileSync("git", ["-C", SPEC, "show", `${SHA}:${p}`], { encoding: "utf8" });
const allFiles = execFileSync("git", ["-C", SPEC, "ls-tree", "-r", "--name-only", SHA], { encoding: "utf8" }).split("\n");
// The repository path of a schema named in a `<!-- schema: x -->` note, wherever the schemas folder keeps it.
const schemaPath = (v) => allFiles.find((f) => f.startsWith("schemas/") && f.endsWith("/" + v + ".json")) || allFiles.find((f) => f === `schemas/${v}.json`) || `schemas/${v}.json`;
const vectorPath = (v) => allFiles.find((f) => f.startsWith("vectors/") && f.endsWith("/" + v)) || `vectors/${v}`;
const list = (p) => execFileSync("git", ["-C", SPEC, "ls-tree", "--name-only", SHA, p + "/"], { encoding: "utf8" }).split("\n").filter((f) => f.endsWith(".md")).map((f) => posix.basename(f));

// ---------------------------------------------------------------- helpers

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const strip = (h) => h.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
// GitHub style anchor, so links written for GitHub keep working here.
const slugify = (text) => text.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
const pageSlug = (file) => (file === "00-overview.md" ? "" : file.replace(/^\d\d-/, "").replace(/\.md$/, ""));
const pageUrl = (lang, file) => (lang === "ko" ? "/ko/spec/" : "/spec/") + (pageSlug(file) ? pageSlug(file) + "/" : "");

const out = new Map();
const put = (p, s) => out.set(p, s);

// ---------------------------------------------------------------- code

function hlJson(src) {
  let o = "";
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|([{}\[\],:])|(<[^>\n]+>)/g;
  let last = 0, m;
  while ((m = re.exec(src))) {
    o += esc(src.slice(last, m.index));
    if (m[1]) o += m[2] ? `<span class="k">${esc(m[1])}</span>${esc(m[2])}` : `<span class="s">${esc(m[1])}</span>`;
    else if (m[3] || m[4]) o += `<span class="n">${esc(m[0])}</span>`;
    else if (m[5]) o += `<span class="p">${esc(m[5])}</span>`;
    else o += `<span class="c">${esc(m[6])}</span>`;
    last = re.lastIndex;
  }
  return o + esc(src.slice(last));
}
const hlSig = (s) => esc(s).replace(/&lt;([^&]+)&gt;/g, '<span class="c">&lt;$1&gt;</span>');
function hlHttp(src) {
  const lines = src.split("\n");
  const o = [];
  const first = lines[0] ?? "";
  let m;
  if (!first.startsWith("HTTP/") && (m = first.match(/^([A-Z]+)( .*)$/))) o.push(`<span class="m">${esc(m[1])}</span>${esc(m[2])}`);
  else if ((m = first.match(/^(HTTP\/[\d.]+ )(\d{3}.*)$/))) o.push(`${esc(m[1])}<span class="m">${esc(m[2])}</span>`);
  else o.push(esc(first));
  let i = 1;
  for (; i < lines.length && lines[i] !== ""; i++) {
    const h = lines[i].match(/^([A-Za-z0-9-]+)(:.*)$/);
    o.push(h ? `<span class="h">${esc(h[1])}</span>${hlSig(h[2])}` : esc(lines[i]));
  }
  if (i >= lines.length) return o.join("\n");
  const body = lines.slice(i).join("\n");
  return o.join("\n") + "\n" + (/^\s*[{[]/.test(body) ? hlJson(body) : esc(body));
}
export function highlight(text, lang) {
  if (lang === "json") return hlJson(text);
  if (lang === "http") return hlHttp(text);
  return esc(text);
}

// ---------------------------------------------------------------- markdown

const KW = /\b(MUST NOT|SHALL NOT|SHOULD NOT|NOT RECOMMENDED|MUST|SHALL|SHOULD|RECOMMENDED|MAY|REQUIRED|OPTIONAL)\b/g;

function render(lang, file, md) {
  const heads = [];
  const used = new Map();
  let pendingNote = null;
  let docTitle = null;
  const ghBase = `${REPO}/blob/${SHA}/`;
  const srcPath = (lang === "ko" ? "ko/spec/" : "spec/") + file;
  const align = (a) => (a ? ` class="al-${a}"` : "");
  function fixHref(href) {
    if (/^[a-z]+:/i.test(href) || href.startsWith("#")) return href;
    const [p, hash] = href.split("#");
    const target = posix.normalize(posix.join(posix.dirname(srcPath), p)).replace(/\/$/, "");
    const m = target.match(/^(ko\/)?spec\/([^/]+\.md)$/);
    if (m) return pageUrl(m[1] ? "ko" : "en", m[2]) + (hash ? "#" + hash : "");
    if (target === "spec") return "/spec/";
    if (target === "ko/spec") return "/ko/spec/";
    const kind = /\.[a-z0-9]+$/i.test(target) ? "blob" : "tree";
    return `${REPO}/${kind}/${SHA}/${target}` + (hash ? "#" + hash : "");
  }
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const plain = strip(inner);
        if (depth === 1) {
          const m = plain.match(/^(\d\d)\.\s+(.*)$/);
          docTitle = m ? { num: m[1], title: m[2] } : { num: "", title: plain };
          return "";
        }
        let id = slugify(plain);
        const n = used.get(id) || 0;
        used.set(id, n + 1);
        if (n) id += "-" + n;
        const m = inner.match(/^(\d+(?:\.\d+)*)\.?\s+([\s\S]*)$/);
        const num = m ? m[1] : "";
        const title = m ? m[2] : inner;
        heads.push({ depth, id, num, title: strip(title) });
        const label = lang === "ko" ? K.anchor : "Link to this section";
        return `<h${depth} id="${id}">${num ? `<span class="secno">${num}</span>` : ""}<span class="ht">${title}</span><a class="anchor" href="#${id}" aria-label="${label}">#</a></h${depth}>\n`;
      },
      html({ text }) {
        const m = text.match(/^<!--\s*([\s\S]*?)\s*-->\s*$/);
        if (m) { pendingNote = m[1]; return ""; }
        return text;
      },
      code({ text, lang: l }) {
        const note = pendingNote;
        pendingNote = null;
        let cap = "";
        if (note) {
          const parts = note.split(";").map((s) => s.trim()).filter(Boolean).map((p) => {
            const i = p.indexOf(":");
            const k = p.slice(0, i).trim(), v = p.slice(i + 1).trim();
            if (k === "schema") return `${lang === "ko" ? K.schema : "Checked against"} <a href="${ghBase}${schemaPath(v)}"><code>${esc(schemaPath(v))}</code></a>`;
            if (k === "vector") {
              const [f, c] = v.split("/");
              return `${lang === "ko" ? K.copied : "copied from"} <a href="${ghBase}${vectorPath(f)}"><code>${esc(vectorPath(f))}</code></a>${c ? `, ${lang === "ko" ? K.case : "case"} <code>${esc(c)}</code>` : ""}`;
            }
            return esc(p);
          });
          let t = parts.join(", ");
          t = t.charAt(0).toUpperCase() + t.slice(1);
          cap = `<figcaption>${t}</figcaption>`;
        }
        const label = l && l !== "text" ? `<span class="lang-tag">${esc(l.toUpperCase())}</span>` : "";
        return `<figure class="code">${label}<pre tabindex="0"><code>${highlight(text.replace(/\n$/, ""), l)}</code></pre>${cap}</figure>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        return `<a href="${esc(fixHref(href))}"${title ? ` title="${esc(title)}"` : ""}>${text}</a>`;
      },
      table(token) {
        const head = token.header.map((c, i) => `<th scope="col"${align(token.align[i])}>${this.parser.parseInline(c.tokens)}</th>`).join("");
        const rows = token.rows.map((r) => "<tr>" + r.map((c, i) => `<td${align(token.align[i])}>${this.parser.parseInline(c.tokens)}</td>`).join("") + "</tr>").join("\n");
        const empty = token.header.every((c) => !c.text.trim());
        return `<div class="table" tabindex="0" role="region" aria-label="${lang === "ko" ? K.table : "Table"}"><table>${empty ? "" : `<thead><tr>${head}</tr></thead>`}<tbody>\n${rows}\n</tbody></table></div>\n`;
      },
    },
  });
  let html = cardTables(marked.parse(md));
  html = html.split(/(<pre[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>|<[^>]+>)/).map((s, i) => (i % 2 ? s : s.replace(KW, '<span class="kw">$1</span>'))).join("");
  return { html, heads, docTitle };
}

// ---------------------------------------------------------------- layout

const NAV = [
  { href: "/spec/", label: "Spec", match: (p) => p.startsWith("/spec/") || p.startsWith("/ko/spec/") },
  { href: "/how-it-works/", label: "How it works", match: (p) => p.startsWith("/how-it-works/") },
  { href: "https://github.com/hailprotocol", label: "GitHub", match: () => false },
];

const MARK = `<svg class="mark" viewBox="0 13 64 38" aria-hidden="true"><path class="mark-a" d="M1 32A10 10 0 1 1 21 32A10 10 0 1 1 1 32ZM40 32A11.5 11.5 0 1 1 63 32A11.5 11.5 0 1 1 40 32ZM47 32A4.5 4.5 0 1 0 56 32A4.5 4.5 0 1 0 47 32Z"/><path class="mark-b" d="M26.39 14.908A23 23 0 0 1 26.39 49.092A3.5 3.5 0 0 1 21.706 43.89A16 16 0 0 0 21.706 20.11A3.5 3.5 0 0 1 26.39 14.908Z"/></svg>`;

function header(path) {
  const items = NAV.map((n) => `<a href="${n.href}"${n.match(path) ? ' aria-current="page"' : ""}>${n.label}</a>`).join("\n    ");
  return `<!-- header: generated by tools/build.mjs -->
<a class="skip" href="#main">Skip to content</a>
<header class="bar">
  <a class="brand" href="/" aria-label="Hail, home">
    ${MARK}
    <span>Hail</span>
  </a>
  <nav aria-label="Site">
    ${items}
  </nav>
  <button class="find" type="button" aria-keyshortcuts="/ Control+K Meta+K">Search <kbd>/</kbd></button>
</header>
<script src="/assets/search.js" defer></script>
<!-- /header -->`;
}

// Results of the conformance suite run against both libraries, at the commits named in the footer.
const CONF = "https://github.com/hailprotocol/conformance/blob/main/results";

function footer() {
  return `<!-- footer: generated by tools/build.mjs -->
<footer class="foot">
  <p class="foot-name">${MARK}<span>Hail Core 1.0, draft</span></p>
  <dl class="foot-list">
    <div><dt>Made by</dt><dd>The <a href="https://ara.ax">ara</a> team</dd></div>
    <div><dt>License</dt><dd>Text <a href="${REPO}/blob/main/LICENSE">CC BY 4.0</a>, code <a href="${REPO}/blob/main/LICENSE-CODE">Apache 2.0</a></dd></div>
    <div><dt>Implementations</dt><dd><a href="https://github.com/hailprotocol/rust-sdk">rust-sdk</a>, <a href="https://github.com/hailprotocol/typescript-sdk">typescript-sdk</a></dd></div>
    <div><dt>Conformance</dt><dd>Hail Core 58 of 58: <a href="${CONF}/rust-sdk.md">rust-sdk <code>02ebbcc</code></a>, <a href="${CONF}/typescript-sdk.md">typescript-sdk <code>f631b9d</code></a>, in the <a href="https://github.com/hailprotocol/conformance">suite</a></dd></div>
    <div><dt>Testnet</dt><dd><a href="https://ts.hailprotocol.dev/">ts.hailprotocol.dev</a> and <a href="https://rs.hailprotocol.dev/">rs.hailprotocol.dev</a>, built from both libraries: <a href="https://github.com/hailprotocol/testnet">hailprotocol/testnet</a></dd></div>
    <div><dt>Conduct</dt><dd><a href="mailto:conduct@hailprotocol.org">conduct@hailprotocol.org</a></dd></div>
    <div><dt>Security</dt><dd><a href="mailto:security@hailprotocol.org">security@hailprotocol.org</a></dd></div>
    <div><dt>GitHub</dt><dd><a href="https://github.com/hailprotocol">github.com/hailprotocol</a></dd></div>
    <div><dt>Source</dt><dd><a href="https://github.com/hailprotocol/website">hailprotocol/website</a></dd></div>
    <div><dt>Type</dt><dd>Literata, Martian Mono and Noto Serif KR, under the SIL Open Font License</dd></div>
  </dl>
</footer>
<!-- /footer -->`;
}

function head({ lang, title, desc, path, alt }) {
  const url = "https://hailprotocol.org" + path;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
${alt.map((a) => `<link rel="alternate" hreflang="${a.lang}" href="https://hailprotocol.org${a.path}">`).join("\n")}
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f4f1ea" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#151412" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="https://hailprotocol.org/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${lang === "ko"
  ? '<link rel="preload" href="/assets/fonts/noto-serif-kr-400.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="/assets/fonts/literata.woff2" as="font" type="font/woff2" crossorigin>\n'
  : '<link rel="preload" href="/assets/fonts/literata.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="/assets/fonts/martian-mono.woff2" as="font" type="font/woff2" crossorigin>\n'}<link rel="stylesheet" href="/assets/site.css">
</head>`;
}

// ---------------------------------------------------------------- pages

const T = {
  en: { contents: "Contents", prev: "Previous", next: "Next", source: "Source", status: "Draft", edition: "", langName: "English", pager: "Previous and next document" },
  ko: { contents: K.contents, prev: K.prev, next: K.next, source: K.source, status: K.status, edition: K.edition, langName: K.langName, pager: K.pager },
};

const files = list("spec");
const koFiles = new Set(list("ko/spec"));
const docs = { en: [], ko: [] };
for (const lang of ["en", "ko"]) {
  for (const f of files) {
    if (lang === "ko" && !koFiles.has(f)) continue;
    const r = render(lang, f, show((lang === "ko" ? "ko/spec/" : "spec/") + f));
    docs[lang].push({ file: f, ...r, url: pageUrl(lang, f) });
  }
}

const docLabel = (d) => `${d.docTitle.num ? d.docTitle.num + ". " : ""}${esc(d.docTitle.title)}`;

function toc(lang, cur, pad) {
  return docs[lang].map((d) => {
    const on = d.file === cur.file;
    const h2 = d.heads.filter((h) => h.depth === 2);
    const sub = on && h2.length
      ? `<ol>${h2.map((h) => `<li><a href="#${h.id}"><span class="tn">${h.num || ""}</span><span>${esc(h.title)}</span></a></li>`).join("")}</ol>`
      : "";
    return `${pad}<li${on ? ' class="on"' : ""}><a href="${d.url}"${on ? ' aria-current="page"' : ""}><span class="tn">${d.docTitle.num || "A"}</span><span>${esc(d.docTitle.title)}</span></a>${sub}</li>`;
  }).join("\n");
}

const koChars = new Set();
for (const lang of ["en", "ko"]) {
  const t = T[lang];
  docs[lang].forEach((d, i) => {
    const prev = docs[lang][i - 1];
    const next = docs[lang][i + 1];
    const otherLang = lang === "en" ? "ko" : "en";
    const other = docs[otherLang].find((x) => x.file === d.file);
    const alt = [{ lang: "en", path: pageUrl("en", d.file) }].concat(docs.ko.some((x) => x.file === d.file) ? [{ lang: "ko", path: pageUrl("ko", d.file) }] : []);
    const num = d.docTitle.num;
    const title = `${num ? num + ". " : ""}${d.docTitle.title}`;
    let desc = strip(d.html.match(/<p>([\s\S]*?)<\/p>/)?.[1] || title).replace(/\s+/g, " ");
    if (desc.length > 160) desc = desc.slice(0, 157).replace(/\s\S*$/, "").replace(/[,;:]$/, "") + ".";
    const page = `${head({ lang, title: `${title}, Hail Core 1.0`, desc, path: d.url, alt })}
<body class="page-doc">
${header(d.url)}

<div class="frame doc-frame">
  <nav class="toc" aria-label="${t.contents}">
    <p class="toc-title"><a href="${pageUrl(lang, "00-overview.md")}">Hail Core 1.0</a></p>
    <ol class="toc-list">
${toc(lang, d, "      ")}
    </ol>
  </nav>

  <main id="main" class="doc">
    <div class="doc-meta">
      <p class="doc-state"><span>Hail Core 1.0</span><span class="state">${t.status}</span></p>
      ${other ? `<p class="lang"><span class="lang-on">${t.langName}</span><a href="${other.url}" hreflang="${otherLang}" lang="${otherLang}">${T[otherLang].langName}</a></p>` : ""}
    </div>
    <details class="toc-m">
      <summary>${t.contents}</summary>
      <ol class="toc-list">
${toc(lang, d, "        ")}
      </ol>
    </details>
    <h1>${num ? `<span class="docno">${num}</span>` : ""}<span class="ht">${esc(d.docTitle.title)}</span></h1>
${t.edition ? `    <p class="edition">${t.edition}</p>\n` : ""}    <div class="prose">
${d.html}    </div>
    <nav class="pager" aria-label="${t.pager}">
      ${prev ? `<a class="prev" href="${prev.url}" rel="prev"><span class="pl">${t.prev}</span><span class="pt">${docLabel(prev)}</span></a>` : "<span></span>"}
      ${next ? `<a class="next" href="${next.url}" rel="next"><span class="pl">${t.next}</span><span class="pt">${docLabel(next)}</span></a>` : "<span></span>"}
    </nav>
    <p class="doc-src">${lang === "ko" ? `<a href="${REPO}/blob/${SHA}/ko/spec/${d.file}">${K.srcA}</a>${K.srcB}<code>ko/spec/${d.file}</code>${K.srcC}<code>${SHA.slice(0, 12)}</code>${K.srcD}` : `Built from <a href="${REPO}/blob/${SHA}/spec/${d.file}"><code>spec/${d.file}</code></a> at commit <code>${SHA.slice(0, 12)}</code>.`}</p>
  </main>
</div>

${footer()}
</body>
</html>
`;
    if (lang === "ko") for (const c of page) if (c.charCodeAt(0) >= 0xac00 && c.charCodeAt(0) <= 0xd7a3) koChars.add(c);
    put(posix.join(d.url.slice(1), "index.html"), page);
  });
}
for (const c of K.langName) koChars.add(c);
put("tools/ko-chars.txt", [...koChars].sort().join("") + "\n");

// ---------------------------------------------------------------- search

// A small index per language for assets/search.js: one entry per section,
// [url, place, title, text]. Code blocks stay out (they are long and rarely
// what people type); inline code stays in. Text is one line of plain words.
for (const lang of ["en", "ko"]) {
  const rows = [];
  for (const d of docs[lang]) {
    const docName = `${d.docTitle.num ? d.docTitle.num + ". " : ""}${d.docTitle.title}`;
    const parts = d.html.replace(/<figure class="code">[\s\S]*?<\/figure>/g, " ").split(/(?=<h[23] id=")/);
    for (const part of parts) {
      const h = part.match(/^<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/);
      const words = (s) => strip(s.replace(/<a class="anchor"[\s\S]*?<\/a>/g, "").replace(/<\/(p|li|td|th|h\d|dd|dt)>/g, " ")).replace(/\s+/g, " ").trim();
      const text = words(h ? part.slice(h[0].length) : part);
      if (!h) {
        if (text) rows.push([d.url, docName, "", text]);
        continue;
      }
      const hd = d.heads.find((x) => x.id === h[2]);
      rows.push([`${d.url}#${h[2]}`, docName, `${hd.num ? hd.num + " " : ""}${hd.title}`, text]);
    }
  }
  put(`assets/search-${lang}.json`, JSON.stringify(rows).replace(/\],\[/g, "],\n[") + "\n");
}

for (const [p, url] of [["index.html", "/"], ["how-it-works/index.html", "/how-it-works/"], ["404.html", "/404"]]) {
  const f = join(root, p);
  if (!existsSync(f)) continue;
  const s = readFileSync(f, "utf8")
    .replace(/<!-- header[\s\S]*?<!-- \/header -->/, header(url))
    .replace(/<!-- footer[\s\S]*?<!-- \/footer -->/, footer())
    .replace(/<!-- flow -->[\s\S]*?<!-- \/flow -->/, () => `<!-- flow -->\n${flowSvg()}\n<!-- /flow -->`)
    .replace(/<div class="table cards"/g, '<div class="table"')
    .replace(/ role="(?:table|rowgroup|row|columnheader|cell)"| data-label="[^"]*"/g, "")
    // <pre data-hl="json|http"> blocks are highlighted here, the same way as the spec pages.
    .replace(/(<pre[^>]*data-hl="(\w+)"[^>]*><code>)([\s\S]*?)(<\/code><\/pre>)/g, (_, a, l, body, b) => a + highlight(strip(body), l) + b);
  put(p, cardTables(s));
}

// Tables with three or more columns turn into one card per row on phones
// (CSS in site.css, "table cards"). Each cell carries its column name for that
// view, and explicit roles keep it a table for screen readers once CSS makes
// the rows blocks.
function cardTables(html) {
  return html.replace(/<div class="table"([^>]*)>\s*<table>([\s\S]*?)<\/table>\s*<\/div>/g, (all, attrs, inner) => {
    const head = inner.match(/<thead>([\s\S]*?)<\/thead>/);
    if (!head) return all;
    const names = [...head[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => strip(m[1].replace(/<[^>]+>/g, "")).trim());
    if (names.length < 3) return all;
    const body = inner
      .replace(/<table>/, "")
      .replace(/<thead>/, '<thead role="rowgroup">')
      .replace(/<tbody>/, '<tbody role="rowgroup">')
      .replace(/<tr>/g, '<tr role="row">')
      .replace(/<th scope="col"/g, '<th scope="col" role="columnheader"')
      .replace(/<tr role="row">([\s\S]*?)<\/tr>/g, (row, cells) => {
        let i = 0;
        return '<tr role="row">' + cells.replace(/<td(?=[\s>])/g, () => `<td role="cell" data-label="${esc(names[i++] || "")}"`) + "</tr>";
      });
    return `<div class="table cards"${attrs}><table role="table">${body}</table></div>`;
  });
}

// ---------------------------------------------------------------- write

let changed = 0;
for (const [p, s] of out) {
  const f = join(root, p);
  const old = existsSync(f) ? readFileSync(f, "utf8") : null;
  if (old === s) continue;
  changed++;
  if (check) { console.error("out of date: " + p); continue; }
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, s);
}
console.log(`${out.size} files, ${changed} ${check ? "out of date" : "written"}, spec ${SHA.slice(0, 12)}`);
if (check && changed) process.exit(1);
