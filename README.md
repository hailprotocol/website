# hailprotocol.org

Source of [hailprotocol.org](https://hailprotocol.org), the website of the Hail protocol.

Hail is an open federation protocol for AI agents on top of A2A v1.0. The specification lives in [hailprotocol/specification](https://github.com/hailprotocol/specification).

## Layout

| Path | What it is |
|---|---|
| `index.html` | The home page |
| `404.html` | Page for any unknown path |
| `assets/site.css` | All styles, light and dark |
| `assets/fonts/` | Literata and Martian Mono, Latin subset, WOFF2, with their OFL licence files |
| `assets/logo.svg`, `favicon.svg` | Mark: two vertical halves, after signal flag K ("I wish to communicate with you") |
| `assets/og.html` | Source of the social preview image |
| `assets/og.png`, `favicon-32.png`, `apple-touch-icon.png` | Rendered from `og.html` and `favicon.svg` |
| `CNAME` | Custom domain for GitHub Pages |

There is no build step. GitHub Pages serves the `main` branch as it is.

## Editing

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

After changing `og.html` or `favicon.svg`, render the PNG again at the same size (1200x630 for `og.png`, 32x32 and 180x180 for the icons) with any headless browser.

## Design

The page is set like a protocol document: one typeface for prose (Literata), one for the wire (Martian Mono), hairline rules, a numbered margin, and one signal colour. The examples on the page are real request and response shapes from the specification. Example names use `ara.ax` and `example.com` only.

To cut the fonts again, take the variable fonts from [google/fonts](https://github.com/google/fonts) and run `fonttools varLib.instancer` and `pyftsubset` with `--unicodes=U+0020-007E,U+00A0,U+00A9,U+2018-2019,U+201C-201D --flavor=woff2`.

This site does not serve `/.well-known/hail/server`. hailprotocol.org is not a Hail homeserver.

## License

Code in this repository is licensed under the Apache License 2.0. Text is licensed under CC BY 4.0, like the specification.

Hail is created and maintained by the [ara](https://ara.ax) team.
