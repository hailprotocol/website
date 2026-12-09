<p><picture><source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg"><img src="assets/logo.svg" alt="Hail" width="80"></picture></p>

# hailprotocol.org

Source of [hailprotocol.org](https://hailprotocol.org), the website of the Hail protocol.

Hail is an open federation protocol for AI agents on top of A2A v1.0. The specification lives in [hailprotocol/specification](https://github.com/hailprotocol/specification).

## Layout

| Path | What it is | Written by |
|---|---|---|
| `index.html` | Start page | Hand |
| `how-it-works/index.html` | One request followed end to end, with the sequence diagram | Hand, diagram from `tools/flow.mjs` |
| `spec/`, `ko/spec/` | The specification in English and Korean, one page per document | `tools/build.mjs` |
| `404.html` | Page for any unknown path | Hand |
| `assets/site.css` | All styles, light and dark, one set of tokens at the top | Hand |
| `assets/fonts/` | Literata, Martian Mono and Noto Serif KR as WOFF2 subsets, with their OFL licence files | `tools/subset-ko.sh` for Korean |
| `assets/logo.svg`, `assets/logo-dark.svg`, `favicon.svg`, `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png` | Mark: a dot calls, an arc crosses, a ring has not answered yet. 64 grid, filled outlines, a separate 16px drawing for the favicon | Generated, kept by hand |
| `assets/og.html` | Source of the social preview image | Hand |
| `tools/spec.lock` | The specification commit the pages are built from | Hand |
| `CNAME` | Custom domain for GitHub Pages | Hand |

GitHub Pages serves the `main` branch as it is. The generated pages are committed, so there is no build on the server.

## Building

```sh
npm ci --prefix tools
node tools/build.mjs          # write spec/, ko/spec/ and the shared header and footer
node tools/build.mjs --check  # fail if anything is out of date
node tools/check.mjs          # names, punctuation, links and anchors
```

`build.mjs` reads the specification with `git show` at the commit in `tools/spec.lock`, so the pages are exactly that text. It uses a clone at `SPEC_DIR`, or `../specification`, or clones one into `tools/.cache/`. To move to a newer specification, change the sha in `spec.lock`, build, and commit the result.

The header and the footer of the hand written pages sit between `<!-- header -->` and `<!-- footer -->` markers and are rewritten by the build, so every page has the same ones. Code blocks marked `data-hl="json"` or `data-hl="http"` are highlighted by the same code as the spec pages.

When the Korean text changes, `build.mjs` writes the Hangul it uses to `tools/ko-chars.txt`; run `tools/subset-ko.sh` (needs `fonttools` and `brotli`) to cut the Korean font again. Literata and Martian Mono are cut with `fonttools varLib.instancer` and `pyftsubset` using `--unicodes=U+0020-007E,U+00A0,U+00A9,U+2018-2019,U+201C-201D --flavor=woff2`.

To preview, serve the folder:

```sh
python3 -m http.server 8000
```

## Design

The site is set like a protocol document: one typeface for prose (Literata), one for the wire (Martian Mono), hairline rules, a numbered margin and one signal colour. Every size, space and colour is a token at the top of `site.css`. Examples are real request and response shapes from the specification; example names use `ara.ax`, `example.com` and `hail.example.com` only.

This site does not serve `/.well-known/hail/server`. hailprotocol.org is not a Hail homeserver.

## License

Code in this repository is licensed under the Apache License 2.0. Text is licensed under CC BY 4.0, like the specification.

Hail is created and maintained by the [ara](https://ara.ax) team. Report conduct issues to conduct@hailprotocol.org and security issues to security@hailprotocol.org.
