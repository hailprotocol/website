// The sequence diagram on /how-it-works/, drawn as plain SVG.
// Every coordinate is computed here so the rows stay on one grid.
// Colours come from the page through CSS classes, so it follows light and dark.

const W = 920;
const cols = {
  ara: { x: 100, who: "ara.ax", role: ["homeserver of", "krisamin"] },
  ex: { x: 330, who: "example.com", role: ["server name"] },
  host: { x: 545, who: "hail.example.com", role: ["homeserver of", "jeamxn"] },
  own: { x: 720, who: "jeamxn", role: ["owner"] },
  agent: { x: 845, who: "assistant", role: ["jeamxn's agent"] },
};

// kind: msg (request), ret (answer), own (owner in the loop), self (a step on one line)
const rows = [
  { phase: "Find" },
  { n: 1, kind: "msg", from: "ara", to: "ex", text: "GET /.well-known/hail/server" },
  { kind: "ret", from: "ex", to: "ara", text: "hail.example.com:443" },
  { n: 2, kind: "msg", from: "ara", to: "host", text: "GET keys, then signed GET resolve" },
  { kind: "ret", from: "host", to: "ara", text: "principal ID, policy knock" },
  { n: 3, kind: "msg", from: "ara", to: "host", text: "GET principals/{id}/card" },
  { kind: "ret", from: "host", to: "ara", text: "Agent Card, signed by example.com" },
  { phase: "Ask" },
  { n: 4, kind: "msg", from: "ara", to: "host", text: "POST knock" },
  { kind: "ret", from: "host", to: "ara", text: "202 pending" },
  { n: 5, kind: "own", from: "host", to: "own", text: "knock in inbox" },
  { kind: "ownret", from: "own", to: "host", text: "acceptModified" },
  { n: 6, kind: "msg", from: "host", to: "ara", text: "invite to a direct conversation" },
  { kind: "msg", from: "ara", to: "host", text: "GET knock/{id}" },
  { kind: "ret", from: "host", to: "ara", text: "accepted, grant ID" },
  { phase: "Work" },
  { n: 7, kind: "msg", from: "ara", to: "host", text: "PUT send: hail.task.request" },
  { n: 8, kind: "self", at: "host", text: "grant, chain, budget, rate" },
  { kind: "msg", from: "host", to: "agent", text: "A2A task" },
  { n: 9, kind: "ret", from: "agent", to: "host", text: "answer" },
  { kind: "msg", from: "host", to: "ara", text: "hail.message, task completed" },
];

const CH = 10;         // width of one 12px label glyph, measured
const R = 30;          // row height
const TOP = 86;        // below the column heads
const PH = 34;         // phase row height

export function flowSvg() {
  let y = TOP;
  const body = [];
  const at = (k) => cols[k].x;
  for (const r of rows) {
    if (r.phase) {
      y += 8;
      body.push(`<line class="sep" x1="0" x2="${W}" y1="${y}" y2="${y}"/>`);
      body.push(`<text class="ph" x="0" y="${y + 17}">${r.phase.toUpperCase()}</text>`);
      y += PH - 8;
      continue;
    }
    y += R;
    if (r.n) body.push(`<text class="no" x="0" y="${r.kind === "self" ? y + 4 : y - 7}">${r.n}</text>`);
    if (r.kind === "self") {
      const x = at(r.at);
      body.push(`<rect class="act" x="${x - 4}" y="${y - 11}" width="8" height="22"/>`);
      const tw = ("checks " + r.text).length * CH + 8;
      body.push(`<rect class="pad" x="${x - 18 - tw + 4}" y="${y - 9}" width="${tw}" height="18"/>`);
      body.push(`<text class="t2" x="${x - 14}" y="${y + 4}" text-anchor="end">checks ${r.text}</text>`);
      continue;
    }
    const x1 = at(r.from), x2 = at(r.to);
    const dir = x2 > x1 ? 1 : -1;
    const line = r.kind === "ret" || r.kind === "ownret" ? "ret" : "msg";
    const own = r.kind === "own" || r.kind === "ownret" ? " own" : "";
    const end = x2 - dir * 2;
    body.push(`<line class="${line}${own}" x1="${x1 + dir * 2}" x2="${end - dir * 7}" y1="${y}" y2="${y}"/>`);
    body.push(`<path class="hd${own ? " hd-o" : line === "ret" ? " hd-r" : ""}" d="M${end} ${y} l${-dir * 8} -4 v8 z"/>`);
    const tx = x1 + dir * 12;
    const tw = r.text.length * CH + 8;
    body.push(`<rect class="pad" x="${dir < 0 ? tx - tw + 4 : tx - 4}" y="${y - 21}" width="${tw}" height="18"/>`);
    body.push(`<text class="${line === "ret" ? "t2" : "t"}${own ? " t-o" : ""}" x="${tx}" y="${y - 7}"${dir < 0 ? ' text-anchor="end"' : ""}>${r.text.replace(/&/g, "&amp;")}</text>`);
  }
  const H = y + 26;
  const heads = Object.values(cols).map((c) => {
    const role = c.role.map((t, i) => `<tspan x="${c.x}" dy="${i ? 14 : 0}">${t.replace(/'/g, "&#8217;")}</tspan>`).join("");
    return `<line class="ln" x1="${c.x}" x2="${c.x}" y1="${TOP - 20}" y2="${H}"/>
<text class="who" x="${c.x}" y="18" text-anchor="middle">${c.who}</text>
<text class="role" x="${c.x}" y="38" text-anchor="middle">${role}</text>`;
  }).join("\n");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="flow-title" focusable="false">
<title id="flow-title">Sequence of steps 1 to 9 between ara.ax, example.com, hail.example.com, jeamxn and jeamxn's assistant. The same steps are listed as text below.</title>
${heads}
${body.join("\n")}
</svg>`;
}
