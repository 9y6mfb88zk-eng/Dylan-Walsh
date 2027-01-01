// Trading Lab — read-only market research. Real prices (CoinGecko, ECB via Frankfurter), real history, technical analysis
// computed on this device, and an AI summary only when asked. SABLE has no exchange or broker connection and cannot trade.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, confirmDialog, ago, debounce } from "../util.js";
import { failPanel } from "../sable/workspace.js";
import { sma, bollinger, rsi, macd } from "../sable/ta.js";
import { reveal, expand } from "../sable/motion.js";

const RANGES = [["30D", 30], ["90D", 90], ["6M", 180], ["1Y", 365]];
const OVER = [["sma20", "SMA 20"], ["sma50", "SMA 50"], ["sma200", "SMA 200"], ["bb", "Bollinger"]];
const S = { view: "markets", sel: null, range: 180, over: new Set(JSON.parse(localStorage.getItem("sable.ta") || '["sma50","bb"]')), quotes: null, hist: {}, ai: null };
let ROOT = null, CTX = null, ro = null;

const money = (v, cur) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const d = Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 6;
  return cur === "GBP" ? `£${v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })}` : `${v.toLocaleString("en-GB", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} ${cur || ""}`.trim();
};
const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`);
const tone = (v) => (v == null ? "" : v >= 0 ? "up" : "down");
const key = (a) => `${a.type}:${a.id}`;

export async function render(root, ctx) {
  ROOT = root; CTX = ctx;
  root.innerHTML = `<div class="ws tl" data-ws="trading">
    <header class="ws-head">
      <div class="ws-title"><span class="ws-orb tint-green">${icon("chart")}</span><div><h2 class="title">Trading Lab</h2><p>Prices, charts and technical analysis for research. Read-only — SABLE never places trades.</p></div></div>
      <div class="seg ws-views"><button type="button" data-view="markets">Markets</button><button type="button" data-view="research">Research<i class="ws-n" id="nNotes"></i></button></div>
    </header>
    <div id="tlBody"></div>
    <p class="faint ws-small tl-legal">Research only, not financial advice. SABLE has no connection to any exchange or broker. Prices come from CoinGecko and the European Central Bank (via Frankfurter); each shows its source and time.</p>
  </div>`;
  $$("[data-view]", root).forEach((b) => b.onclick = () => { if (S.view !== b.dataset.view) { S.view = b.dataset.view; draw(true); } });
  await draw(false);
  return () => { ro?.disconnect(); ro = null; };
}
export function refresh(entities) { if (S.view === "research" && (entities.includes("lab") || entities.includes("*")) && !document.querySelector(".sheet")) draw(false); }

async function draw(animate) {
  $$("[data-view]", ROOT).forEach((b) => b.classList.toggle("active", b.dataset.view === S.view));
  const body = $("#tlBody", ROOT);
  // Saved notes only feed the Research tab and its count: if they can't be read, the markets still work.
  let notes = [], notesErr = null;
  try { notes = await api("/api/lab/items?workspace=trading&status=saved"); } catch (e) { notesErr = e; console.error(e); }
  $("#nNotes", ROOT).textContent = notes.length ? ` ${notes.length}` : "";
  try {
    if (S.view === "research") { if (notesErr) throw notesErr; drawResearch(body, notes); } else await drawMarkets(body);
  } catch (e) { console.error(e); failPanel(body, e, () => draw(true)); return; }
  if (animate) reveal(body.children, { stagger: 40 });
}

// ---------------------------------------------------------------- Markets
async function drawMarkets(body) {
  body.innerHTML = `<div class="tl-grid">
    <aside class="tl-side">
      <section class="glass-card tl-watch" data-motion>
        <div class="ws-sec-head"><span class="label">Watchlist</span><button class="btn tiny ghost" id="qRefresh" title="Fetch the latest prices">${icon("refresh")}Refresh</button></div>
        <div class="tl-search"><input class="inp" id="aSearch" placeholder="Add a coin or pair — e.g. cardano, EUR/USD" autocomplete="off" aria-label="Add to watchlist"><div class="tl-results glass-card" id="aResults" hidden></div></div>
        <div id="qList" class="tl-list"><div class="tl-q skel"></div><div class="tl-q skel"></div><div class="tl-q skel"></div></div>
        <p class="faint ws-small" id="qMeta"></p>
      </section>
    </aside>
    <main class="tl-main">
      <section class="glass-card tl-chart-card" data-motion id="chartCard"><div class="ws-loading">${icon("chart")}<b>Loading prices…</b></div></section>
      <section class="tl-stats" id="stats" data-motion></section>
      <section class="glass-card tl-ai" id="aiCard" data-motion></section>
    </main></div>`;
  $("#qRefresh", body).onclick = () => loadQuotes(true);
  wireSearch(body);
  await loadQuotes(false);
}
async function loadQuotes(force) {
  const btn = $("#qRefresh", ROOT); if (btn) btn.disabled = true;
  try {
    if (force || !S.quotes || Date.now() - S.quotes.at > 60_000) S.quotes = { ...(await api("/api/markets/quotes")), at: Date.now() };
  } catch (e) { S.quotes = { quotes: [], errors: [e.message], at: Date.now() }; }
  if (btn) btn.disabled = false;
  const list = await api("/api/markets/watchlist");
  const q = Object.fromEntries(S.quotes.quotes.map((x) => [key(x), x]));
  const el = $("#qList", ROOT); if (!el) return;
  el.innerHTML = list.map((a) => { const x = q[key(a)]; return `<div class="tl-q ${S.sel && key(S.sel) === key(a) ? "active" : ""}" role="button" tabindex="0" data-k="${esc(key(a))}">
      <span class="tl-sym tint-${a.type === "fx" ? "blue" : "green"}">${esc(a.symbol.split("/")[0].slice(0, 4))}</span>
      <span class="tl-name"><b>${esc(a.symbol)}</b><small>${esc(a.name)}</small></span>
      <span class="tl-px"><b>${x ? esc(money(x.price, x.currency)) : "—"}</b><small class="${tone(x?.change24h)}">${x ? esc(pct(x.change24h)) : "unavailable"}</small></span>
      <button class="tl-x" data-rm="${esc(key(a))}" title="Remove from watchlist" aria-label="Remove ${esc(a.symbol)}">×</button></div>`; }).join("") || `<p class="muted ws-small">Your watchlist is empty — search above to add something.</p>`;
  $("#qMeta", ROOT).innerHTML = [`Fetched ${esc(ago(S.quotes.fetchedAt || new Date(S.quotes.at).toISOString()))}. Crypto 24 h change; currencies since the previous ECB fixing.`, ...S.quotes.errors.map((e) => `<span class="tl-err">${esc(e)}</span>`)].join("<br>");
  $$(".tl-q[data-k]", el).forEach((r) => {
    const a = list.find((x) => key(x) === r.dataset.k);
    r.onclick = (e) => { if (!e.target.closest("[data-rm]")) select(a); };
    r.onkeydown = (e) => { if (e.key === "Enter") select(a); };
  });
  $$("[data-rm]", el).forEach((b) => b.onclick = async () => { await api("/api/markets/watchlist", { method: "PUT", body: { list: list.filter((x) => key(x) !== b.dataset.rm) } }); if (S.sel && key(S.sel) === b.dataset.rm) S.sel = null; loadQuotes(false); });
  if (!S.sel || !list.some((x) => key(x) === key(S.sel))) { if (list[0]) select(list[0]); else $("#chartCard", ROOT).innerHTML = `<div class="ws-loading">${icon("chart")}<b>Add something to your watchlist</b></div>`; }
  else if (!$("#chart", ROOT)) select(S.sel);
}
function wireSearch(body) {
  const inp = $("#aSearch", body), box = $("#aResults", body);
  const run = debounce(async () => {
    const q = inp.value.trim(); if (q.length < 2) { box.hidden = true; return; }
    try {
      const r = await api(`/api/markets/search?q=${encodeURIComponent(q)}`);
      box.innerHTML = r.length ? r.map((a, i) => `<button type="button" data-i="${i}"><b>${esc(a.symbol)}</b><span>${esc(a.name)}</span><small>${a.type === "fx" ? "currency pair" : a.rank ? `#${a.rank}` : "crypto"}</small></button>`).join("") : `<p class="muted ws-small">No matches.</p>`;
      box.hidden = false;
      $$("[data-i]", box).forEach((b) => b.onclick = async () => {
        const a = r[Number(b.dataset.i)], list = await api("/api/markets/watchlist");
        if (!list.some((x) => key(x) === key(a))) await api("/api/markets/watchlist", { method: "PUT", body: { list: [...list, a] } });
        inp.value = ""; box.hidden = true; S.sel = a; S.quotes = null; toast(`${a.symbol} added.`); loadQuotes(true);
      });
    } catch (e) { box.innerHTML = `<p class="error ws-small">${esc(e.message)}</p>`; box.hidden = false; }
  }, 400);
  inp.addEventListener("input", run);
  inp.addEventListener("keydown", (e) => { if (e.key === "Escape") { box.hidden = true; inp.blur(); } });
  document.addEventListener("click", (e) => { if (!e.target.closest(".tl-search")) box.hidden = true; });
}

async function select(a) {
  S.sel = a; S.ai = null;
  $$(".tl-q", ROOT).forEach((r) => r.classList.toggle("active", r.dataset.k === key(a)));
  const card = $("#chartCard", ROOT);
  card.innerHTML = `<div class="ws-loading">${icon("chart")}<b>Loading ${esc(a.symbol)} history…</b></div>`;
  $("#stats", ROOT).innerHTML = ""; $("#aiCard", ROOT).innerHTML = "";
  let h = S.hist[key(a)];
  try { if (!h || Date.now() - h.at > 15 * 60_000) h = S.hist[key(a)] = { ...(await api(`/api/markets/history?type=${a.type}&id=${encodeURIComponent(a.id)}&symbol=${encodeURIComponent(a.symbol)}&name=${encodeURIComponent(a.name)}&days=365`)), at: Date.now() }; }
  catch (e) { if (S.sel === a) card.innerHTML = `<div class="ws-loading">${icon("bolt")}<b>Couldn't load history</b><span class="muted">${esc(e.message)}</span><button class="btn small" id="retry">Try again</button></div>`; $("#retry", card)?.addEventListener("click", () => select(a)); return; }
  if (S.sel !== a) return;
  const q = S.quotes?.quotes.find((x) => key(x) === key(a));
  card.innerHTML = `<div class="tl-chart-head">
      <div><span class="label">${esc(a.name)}</span><div class="tl-big">${esc(money(q?.price ?? h.points.at(-1)?.v, h.currency))} <small class="${tone(q?.change24h)}">${q ? esc(pct(q.change24h)) : ""}</small></div>
        <span class="faint ws-small">${esc(q ? `${q.source} · ${q.asOf ? new Date(q.asOf).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : ""}` : `${h.source} · last close ${h.points.at(-1)?.t}`)}</span></div>
      <div class="tl-ctl"><div class="seg mini" id="rng">${RANGES.map(([l, d]) => `<button type="button" data-d="${d}">${l}</button>`).join("")}</div>
        <div class="tl-over">${OVER.map(([k, l]) => `<label class="tl-chk k-${k}"><input type="checkbox" data-o="${k}" ${S.over.has(k) ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></div></div>
    <div class="tl-chart" id="chart"></div>
    <div class="tl-sub"><div><span class="label">RSI 14</span><div id="rsiC" class="tl-mini"></div></div><div><span class="label">MACD 12·26·9</span><div id="macdC" class="tl-mini"></div></div></div>
    <p class="faint ws-small">${esc(h.source)} · ${esc(h.interval)} closes in ${esc(h.currency)} · ${h.points.length} points to ${esc(h.points.at(-1)?.t || "")}. Indicators are calculated on this device from that data.</p>`;
  $$("#rng [data-d]", card).forEach((b) => { b.classList.toggle("active", Number(b.dataset.d) === S.range); b.onclick = () => { S.range = Number(b.dataset.d); $$("#rng [data-d]", card).forEach((x) => x.classList.toggle("active", x === b)); charts(h); }; });
  $$("[data-o]", card).forEach((x) => x.onchange = () => { x.checked ? S.over.add(x.dataset.o) : S.over.delete(x.dataset.o); localStorage.setItem("sable.ta", JSON.stringify([...S.over])); charts(h); });
  charts(h);
  ro?.disconnect(); ro = new ResizeObserver(debounce(() => { if ($("#chart", ROOT)) charts(h); }, 120)); ro.observe($("#chart", ROOT));
  stats(h); aiCard(a, h);
}

// ---------------------------------------------------------------- Charts (SVG, drawn at the element's real size)
function charts(h) {
  const v = h.points.map((p) => p.v), t = h.points.map((p) => p.t);
  const n = v.length, from = Math.max(0, n - (h.asset.type === "fx" ? Math.round(S.range * 0.7) : S.range) - 1);
  const ov = { sma20: sma(v, 20), sma50: sma(v, 50), sma200: sma(v, 200) }, bb = bollinger(v);
  const el = $("#chart", ROOT); if (!el) return;
  const W = Math.max(300, el.clientWidth), H = el.clientHeight || 300, P = { l: 8, r: 64, t: 12, b: 24 };
  const win = (arr) => arr.slice(from);
  const V = win(v), T = win(t), N = V.length;
  const all = [...V, ...(S.over.has("bb") ? [...win(bb.up), ...win(bb.lo)] : []), ...["sma20", "sma50", "sma200"].filter((k) => S.over.has(k)).flatMap((k) => win(ov[k]))].filter((x) => x != null);
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.06 || hi * 0.01; lo -= pad; hi += pad;
  const x = (i) => P.l + (i / Math.max(1, N - 1)) * (W - P.l - P.r), y = (val) => P.t + (1 - (val - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = (arr) => { let d = "", pen = false; arr.forEach((val, i) => { if (val == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(val).toFixed(1)}`; pen = true; }); return d; };
  const up = V.at(-1) >= V[0], col = up ? "var(--acc-green)" : "var(--acc-red)";
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 5);
  const dates = [0, Math.round(N / 3), Math.round((2 * N) / 3), N - 1].filter((i, j, a) => a.indexOf(i) === j && T[i]);
  const bbUp = win(bb.up), bbLo = win(bb.lo);
  const band = S.over.has("bb") ? (() => { const idx = bbUp.map((u, i) => (u != null ? i : -1)).filter((i) => i >= 0); if (!idx.length) return ""; return `<path class="tl-band" d="M${idx.map((i) => `${x(i).toFixed(1)},${y(bbUp[i]).toFixed(1)}`).join("L")}L${idx.reverse().map((i) => `${x(i).toFixed(1)},${y(bbLo[i]).toFixed(1)}`).join("L")}Z"/>`; })() : "";
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(h.asset.name)} price chart">
    <defs><linearGradient id="tlFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map((tk) => `<line class="tl-grid-l" x1="${P.l}" x2="${W - P.r}" y1="${y(tk)}" y2="${y(tk)}"/><text class="tl-ax" x="${W - P.r + 8}" y="${y(tk) + 4}">${esc(money(tk, h.currency).replace(/ [A-Z]{3}$/, ""))}</text>`).join("")}
    ${dates.map((i) => `<text class="tl-ax" x="${Math.min(W - P.r - 30, Math.max(P.l, x(i) - 30))}" y="${H - 6}">${new Date(`${T[i]}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: N > 200 ? "2-digit" : undefined })}</text>`).join("")}
    ${band}
    <path d="${path(V)}L${x(N - 1)},${H - P.b}L${x(0)},${H - P.b}Z" fill="url(#tlFill)"/>
    ${["sma200", "sma50", "sma20"].filter((k) => S.over.has(k)).map((k) => `<path class="tl-ma k-${k}" d="${path(win(ov[k]))}"/>`).join("")}
    <path class="tl-line" d="${path(V)}" stroke="${col}"/>
    <circle cx="${x(N - 1)}" cy="${y(V.at(-1))}" r="4" fill="${col}" class="tl-last"/>
    <g class="tl-hover" hidden><line y1="${P.t}" y2="${H - P.b}"/><circle r="4.5"/></g>
    <rect class="tl-hit" x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent"/></svg><div class="tl-tip" hidden></div>`;
  const svg = $("svg", el), g = $(".tl-hover", svg), tip = $(".tl-tip", el);
  $(".tl-hit", svg).addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(N - 1, Math.round(((e.clientX - r.left - P.l) / (W - P.l - P.r)) * (N - 1))));
    g.hidden = false; $("line", g).setAttribute("x1", x(i)); $("line", g).setAttribute("x2", x(i)); $("circle", g).setAttribute("cx", x(i)); $("circle", g).setAttribute("cy", y(V[i]));
    tip.hidden = false; tip.innerHTML = `<b>${esc(money(V[i], h.currency))}</b><span>${new Date(`${T[i]}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>`;
    tip.style.left = `${Math.min(W - 150, Math.max(0, x(i) + 12))}px`; tip.style.top = `${Math.max(0, y(V[i]) - 50)}px`;
  });
  $(".tl-hit", svg).addEventListener("pointerleave", () => { g.hidden = true; tip.hidden = true; });
  mini($("#rsiC", ROOT), win(rsi(v)), { lo: 0, hi: 100, bands: [30, 70] });
  const m = macd(v); mini($("#macdC", ROOT), win(m.line), { hist: win(m.hist), sig: win(m.signal) });
}
function mini(el, arr, { lo, hi, bands, hist, sig }) {
  if (!el) return;
  const W = Math.max(200, el.clientWidth), H = el.clientHeight || 80, N = arr.length;
  const vals = [...arr, ...(hist || []), ...(sig || [])].filter((v) => v != null);
  if (!vals.length) { el.innerHTML = `<p class="faint ws-small">Not enough history.</p>`; return; }
  lo ??= Math.min(...vals, 0); hi ??= Math.max(...vals, 0);
  const x = (i) => (i / Math.max(1, N - 1)) * (W - 40), y = (v) => 4 + (1 - (v - lo) / (hi - lo || 1)) * (H - 8);
  const path = (a) => { let d = "", pen = false; a.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }); return d; };
  const last = arr.filter((v) => v != null).at(-1);
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    ${bands ? `<rect class="tl-rsi-band" x="0" width="${W - 40}" y="${y(bands[1])}" height="${y(bands[0]) - y(bands[1])}"/>${bands.map((b) => `<line class="tl-grid-l" x1="0" x2="${W - 40}" y1="${y(b)}" y2="${y(b)}"/><text class="tl-ax" x="${W - 34}" y="${y(b) + 4}">${b}</text>`).join("")}` : `<line class="tl-grid-l" x1="0" x2="${W - 40}" y1="${y(0)}" y2="${y(0)}"/>`}
    ${hist ? hist.map((v, i) => (v == null ? "" : `<rect class="${v >= 0 ? "tl-h-up" : "tl-h-dn"}" x="${x(i) - 1}" width="2.2" y="${Math.min(y(v), y(0))}" height="${Math.abs(y(v) - y(0)) || 0.5}"/>`)).join("") : ""}
    ${sig ? `<path class="tl-sig" d="${path(sig)}"/>` : ""}
    <path class="tl-mini-l" d="${path(arr)}"/>
    ${last != null ? `<text class="tl-ax hi" x="${W - 34}" y="${Math.min(H - 4, Math.max(12, y(last) + 4))}">${bands ? last.toFixed(0) : last.toPrecision(3)}</text>` : ""}</svg>`;
}

// ---------------------------------------------------------------- Figures, rule-based read-out and the on-request AI summary
function stats(h) {
  const a = h.analysis, c = h.currency, el = $("#stats", ROOT);
  const tile = (l, v, cls = "") => `<div class="glass-card tl-stat ${cls}"><span class="label">${l}</span><b>${v}</b></div>`;
  el.innerHTML = `${tile("7 days", pct(a.change.d7), tone(a.change.d7))}${tile("30 days", pct(a.change.d30), tone(a.change.d30))}${tile("90 days", pct(a.change.d90), tone(a.change.d90))}
    ${tile("RSI 14", a.rsi14 == null ? "—" : a.rsi14.toFixed(0), a.rsi14 >= 70 || a.rsi14 <= 30 ? "warn" : "")}${tile("Volatility 30d", a.volatility30 == null ? "—" : `${a.volatility30.toFixed(0)}%`)}
    ${tile("Support", esc(money(a.support, c)))}${tile("Resistance", esc(money(a.resistance, c)))}${tile("Trend", esc(a.trend), a.trend === "uptrend" ? "up" : a.trend === "downtrend" ? "down" : "")}
    <div class="tl-notes">${a.notes.map((n) => `<span class="tl-note tint-${n.tone}">${esc(n.text)}</span>`).join("")}</div>`;
}
function aiCard(asset, h) {
  const el = $("#aiCard", ROOT);
  const r = S.ai;
  el.innerHTML = r ? `<div class="ws-sec-head"><span class="label">SABLE's read · ${esc(asset.symbol)}</span><span class="faint ws-small">from the figures above, data to ${esc(r.asOf)}</span>
        <button class="btn tiny" id="aiSave">${icon("bookmark")}Save to research</button><button class="btn tiny ghost" id="aiAgain">${icon("refresh")}Again</button></div>
      <h3 class="tl-head">${esc(r.headline)}</h3><p class="tl-sum">${esc(r.summary)}</p>
      <div class="tl-signals">${r.signals.map((s) => `<div class="tl-sig-c tint-${s.tone}"><b>${esc(s.label)}</b><span>${esc(s.detail)}</span></div>`).join("")}</div>
      <div class="tl-cols"><div><span class="label">Risks</span><ul>${r.risks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div><div><span class="label">Worth watching</span><ul>${r.watch.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
      <p class="faint ws-small">Written by SABLE from the calculated indicators only — no outside prices or news. Not advice; no prediction.</p>`
    : `<div class="tl-ai-empty">${icon("sable")}<div><b>Want SABLE's read on ${esc(asset.name)}?</b><p class="muted ws-small">One AI request. SABLE writes a short technical briefing from the figures above — it doesn't add prices or news, and it won't tell you to buy or sell.</p></div>
      <button class="btn primary" id="aiGo">${icon("spark")}Analyse</button></div><p class="error" id="aiErr" hidden></p>`;
  $("#aiGo", el)?.addEventListener("click", () => analyse(asset, h));
  $("#aiAgain", el)?.addEventListener("click", () => analyse(asset, h));
  $("#aiSave", el)?.addEventListener("click", async () => {
    const a = r.analysis;
    await api("/api/lab/items", { method: "POST", body: { workspace: "trading", kind: "note", tool: "analysis", tone: a.trend === "uptrend" ? "green" : a.trend === "downtrend" ? "red" : "blue",
      title: `${asset.symbol} · ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`,
      data: { summary: r.headline, asset, body: `${r.summary}\n\n### Signals\n${r.signals.map((s) => `- **${s.label}:** ${s.detail}`).join("\n")}\n\n### Risks\n${r.risks.map((x) => `- ${x}`).join("\n")}\n\n### Worth watching\n${r.watch.map((x) => `- ${x}`).join("\n")}`, figures: r.facts,
        facts: [{ label: "Price", value: money(a.last, r.currency) }, { label: "RSI 14", value: a.rsi14?.toFixed(0) ?? "—" }, { label: "30 days", value: pct(a.change.d30) }, { label: "Trend", value: a.trend }], source: r.source, asOf: r.asOf } } });
    toast("Saved to Research.");
    const n = await api("/api/lab/items?workspace=trading&status=saved"); $("#nNotes", ROOT).textContent = ` ${n.length}`;
    $("#aiSave", el).disabled = true;
  });
}
async function analyse(asset, h) {
  const btn = $("#aiGo", ROOT) || $("#aiAgain", ROOT); if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spin"></span>Analysing…`; }
  CTX.core.set("thinking", true);
  try { S.ai = await api("/api/markets/analyse", { method: "POST", body: { ...asset, days: 365 } }); if (S.sel === asset) { aiCard(asset, h); reveal($("#aiCard", ROOT).children); } }
  catch (e) { const er = $("#aiErr", ROOT); if (er) { er.textContent = e.message; er.hidden = false; } else toast(e.message); if (btn?.isConnected) { btn.disabled = false; btn.innerHTML = `${icon("spark")}Analyse`; } }
  finally { CTX.core.set("thinking", false); }
}

// ---------------------------------------------------------------- Research (saved notes)
function drawResearch(body, notes) {
  body.innerHTML = `<div class="ws-grid" data-motion>${notes.length ? notes.map((n) => `<article class="glass-card lab-card lift tint-${n.tone || "green"}" data-id="${n.id}" tabindex="0">
      <header><span class="chip">${icon("chart")}${esc(n.data?.asset?.symbol || "Note")}</span></header><h3>${esc(n.title)}</h3><p class="lab-sum">${esc(n.data?.summary || "")}</p>
      ${(n.data?.facts || []).length ? `<dl class="lab-facts">${n.data.facts.slice(0, 4).map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>` : ""}
      <footer><span class="faint">${esc(ago(n.created_at))}${n.data?.research ? ` · ${icon("intel")}news researched` : ""}</span></footer></article>`).join("")
    : `<div class="ws-empty glass-card">${icon("bookmark")}<div><b>No saved research yet</b><p class="muted">Open an asset in Markets, press Analyse, then Save to research. Your notes collect here.</p></div></div>`}</div>`;
  $$(".lab-card[data-id]", body).forEach((c) => { c.onclick = () => openNote(Number(c.dataset.id), c); c.onkeydown = (e) => { if (e.key === "Enter") openNote(Number(c.dataset.id), c); }; });
}
async function openNote(id, from) {
  const { md } = await import("../sable/md.js");
  const sheet = expand(from, () => {}, { accent: "green", label: "Research note" });
  const fill = async () => {
    const n = await api(`/api/lab/items/${id}`), d = n.data || {};
    sheet.body.innerHTML = `<div class="lab-detail"><div class="lab-d-head"><span class="chip">${icon("chart")}${esc(d.asset?.name || "Note")}</span></div>
      <h2 class="sheet-title">${esc(n.title)}</h2><p class="lab-d-sum">${esc(d.summary || "")}</p>
      <div class="lab-actions"><button class="btn small" id="nRes">${icon("intel")}${d.research ? "Research news again" : "Research recent news"}</button><button class="btn small ghost danger-ghost" id="nDel">${icon("trash")}</button></div>
      <p class="faint ws-small lab-cost">News research asks the AI to search the web and cite sources — only when you press it.</p><p class="error" id="nErr" hidden></p>
      <div class="md">${md(d.body || "")}</div>
      ${d.figures ? `<details class="tl-fig"><summary>Figures SABLE was given</summary><p>${esc(d.figures)}</p></details>` : ""}
      ${d.research ? `<section class="lab-research glass-card tint-blue"><span class="label">Recent news · ${d.research.sources?.length || 0} sources · ${esc(ago(d.research.at))}</span><div class="md">${md(d.research.text)}</div>${d.research.sources?.length ? `<ol class="lab-sources">${d.research.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a></li>`).join("")}</ol>` : ""}</section>` : ""}
      <p class="faint ws-small">${esc(d.source || "")}${d.asOf ? ` · data to ${esc(d.asOf)}` : ""}. Research only, not financial advice.</p></div>`;
    $("#nRes", sheet.body).onclick = async (e) => { const b = e.currentTarget; b.disabled = true; b.innerHTML = `<span class="spin"></span>Researching…`; CTX.core.set("thinking", true);
      try { await api(`/api/lab/items/${id}/research`, { method: "POST" }); await fill(); } catch (er) { const x = $("#nErr", sheet.body); x.textContent = er.message; x.hidden = false; b.disabled = false; b.textContent = "Try again"; } finally { CTX.core.set("thinking", false); } };
    $("#nDel", sheet.body).onclick = async () => { if (await confirmDialog("Delete this note?", "", { ok: "Delete", danger: true })) { await api(`/api/lab/items/${id}`, { method: "DELETE" }); sheet.close(); } };
  };
  await fill();
  sheet.closed.then(() => draw(false));
}
