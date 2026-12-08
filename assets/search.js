// Search the spec, on this page, without a service.
// Press / (or Ctrl K, Cmd K) or the Search button. The index is a static file
// written by tools/build.mjs and is fetched the first time the box opens.
// Wiring waits for an idle moment so it never adds to the first load.
(window.requestIdleCallback || ((f) => setTimeout(f, 1)))(() => {
  const btn = document.querySelector(".find");
  if (!btn || !window.HTMLDialogElement) return;
  // The button keeps its place from the first paint and only becomes visible
  // here, so showing it costs no layout of the page.
  btn.style.visibility = "visible";
  const ko = document.documentElement.lang === "ko";
  const say = ko
    ? { label: "스펙 검색", hint: "절 제목과 본문에서 찾는다", none: "찾은 절이 없다.", count: (n, k) => (n > k ? `${n}개 절 중 앞 ${k}개` : `${n}개 절`) }
    : { label: "Search the spec", hint: "Section titles and text", none: "No section matches.", count: (n, k) => (n > k ? `${n} sections, best ${k} shown` : `${n} section${n === 1 ? "" : "s"}`) };
  let total = 0, rows = null, box, input, list, status, hits = [], at = -1;

  const fold = (s) => s.toLowerCase().normalize("NFKC");
  const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function build() {
    box = document.createElement("dialog");
    box.className = "find-box";
    box.setAttribute("aria-label", say.label);
    box.innerHTML = `<form method="dialog" role="search"><label class="find-label" for="find-q">${say.label}</label>` +
      `<input id="find-q" type="search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="find-list" aria-autocomplete="list" placeholder="${say.hint}">` +
      `<p class="find-status" role="status"></p><ol id="find-list" role="listbox" aria-label="${say.label}"></ol></form>`;
    document.body.append(box);
    input = box.querySelector("input");
    list = box.querySelector("ol");
    status = box.querySelector(".find-status");
    input.addEventListener("input", run);
    input.addEventListener("keydown", key);
    box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
    box.addEventListener("close", () => btn.focus());
    list.addEventListener("click", (e) => { if (e.target.closest("a")) box.close(); });
  }

  async function open() {
    if (!box) build();
    if (!box.open) box.showModal();
    input.select();
    if (!rows) {
      try { rows = await (await fetch(`/assets/search-${ko ? "ko" : "en"}.json`)).json(); }
      catch { rows = []; }
      rows.forEach((r) => r.push(fold(r[2]), fold(r[3])));
      run();
    }
  }

  // Every word must appear; a hit in the title counts most.
  function run() {
    const words = fold(input.value).split(/\s+/).filter(Boolean);
    hits = [];
    if (rows && words.length) {
      for (const r of rows) {
        let score = 0;
        for (const w of words) {
          const t = r[4].includes(w), b = r[5].includes(w);
          if (!t && !b) { score = -1; break; }
          score += t ? 10 : 1;
        }
        if (score > 0) hits.push([score, r]);
      }
      hits.sort((a, b) => b[0] - a[0]);
      total = hits.length;
      hits = hits.slice(0, 20).map((h) => h[1]);
    }
    at = hits.length ? 0 : -1;
    list.innerHTML = hits.map((r, i) => `<li role="option" id="find-${i}"><a href="${r[0]}"><span class="find-where">${escape(r[1])}</span>` +
      `<span class="find-title">${mark(r[2] || r[1], words)}</span><span class="find-text">${mark(snip(r[3], r[5], words), words)}</span></a></li>`).join("");
    status.textContent = !words.length || !rows ? "" : hits.length ? say.count(total, hits.length) : say.none;
    input.setAttribute("aria-expanded", hits.length ? "true" : "false");
    move(0);
  }

  // A short piece of the text around the first word that matched.
  function snip(text, low, words) {
    let i = Math.min(...words.map((w) => low.indexOf(w)).filter((n) => n >= 0));
    if (!isFinite(i)) i = 0;
    const a = Math.max(0, i - 50);
    // Cut at word edges, with no marks added.
    let s = text.slice(a, a + 160);
    if (a) s = s.replace(/^\S*\s/, "");
    if (a + 160 < text.length) s = s.replace(/\s\S*$/, "");
    return s.trim();
  }
  function mark(s, words) {
    let out = escape(s);
    for (const w of words) {
      const re = new RegExp(escape(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      out = out.replace(re, (m) => `<mark>${m}</mark>`);
    }
    return out;
  }

  function move(d) {
    if (!hits.length) { input.removeAttribute("aria-activedescendant"); return; }
    at = (at + d + hits.length) % hits.length;
    list.querySelectorAll("[aria-selected]").forEach((li) => li.removeAttribute("aria-selected"));
    const li = list.children[at];
    li.setAttribute("aria-selected", "true");
    li.scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", li.id);
  }

  function key(e) {
    // a search field eats the first Escape to clear itself; close the box instead
    if (e.key === "Escape") { e.preventDefault(); box.close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const a = list.children[at]?.querySelector("a");
      if (a) { box.close(); location.href = a.href; }
    }
  }

  btn.addEventListener("click", open);
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key === "k" && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      open();
    }
  });
});
