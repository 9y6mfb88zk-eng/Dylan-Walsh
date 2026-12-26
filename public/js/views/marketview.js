// Market analysis: what the stored prices show, the case for and against, and the risk of a trade you're only thinking
// about. Everything is worked out by the server from the same figures shown here.
import { api } from "../api.js";
import { $, $$, esc, toast, fmtWhen, ago } from "../util.js";
import { pct, blank, act, plural } from "../sable-ui.js";
import { askBar } from "../askbar.js";

const num = (v, d = 2) => (v == null ? "—" : v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const price = (v) => (v == null ? "—" : num(v, Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 2 : 4));
/** A stored close as the source gave it, not rounded to a whole number: what the headline figures and charts show. */
export const exact = (v) => (v == null ? "—" : Math.abs(v) >= 10 ? num(v, 2) : v.toLocaleString("en-GB", { minimumFractionDigits: 4, maximumFractionDigits: 5 }));
const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const move = (v) => (v == null ? '<span class="faint">—</span>' : `<span class="mv ${v > 0 ? "up" : v < 0 ? "down" : ""}">${v > 0 ? "▲" : v < 0 ? "▼" : ""} ${pct(Math.abs(v))}</span>`);

/** "Historical", plus whether it is up to date. Used wherever stored prices appear. */
export const freshTag = (s) => { const f = s.freshness; return `<span class="ptag hist">Historical</span>${f.state === "outdated" ? `<span class="ptag old" title="${esc(f.error || "Refresh to bring it up to date")}">${esc(f.text)}</span>` : f.state === "synthetic" ? '<span class="ptag old">Made up for testing</span>' : f.state === "imported" ? '<span class="ptag">Imported</span>' : '<span class="ptag ok">Up to date</span>'}`; };
export const freshNote = (s) => { const f = s.freshness; return `${f.error ? `<p class="note amber" style="margin-top:8px">The last refresh${f.checkedAt ? ` (${esc(fmtWhen(f.checkedAt))})` : ""} failed: ${esc(f.error)} The prices shown are the ones stored before.</p>` : ""}${s.missing.count ? `<p class="note amber" style="margin-top:8px">${plural(s.missing.count, "day is", "days are")} missing from the source${s.missing.days.length ? `, most recently ${esc(day(s.missing.days.at(-1)))}` : ""}.</p>` : ""}`; };
const DOWNLOADED = new Set(["coinbase", "ecb"]);
export const canRefresh = (s) => DOWNLOADED.has(s.source);
export const refreshSeries = (id) => api("/api/trading/refresh", { method: "POST", body: { id } });

let timer = null;
/** The latest price, kept apart from the history and labelled live only while it is. Stops when the page goes away. */
export function liveQuote(host, symbol) {
  clearInterval(timer); if (!host) return;
  const draw = async () => {
    if (!host.isConnected) return clearInterval(timer); if (document.hidden) return; let q;
    try { q = await api(`/api/trading/quote?symbol=${encodeURIComponent(symbol)}`); } catch (e) { q = { state: "unavailable", text: "No price available", error: e.message }; }
    if (!host.isConnected) return;
    host.innerHTML = `<div class="lq ${q.state}"><span class="ptag ${q.state === "live" ? "live" : "old"}">${esc(q.text)}</span>${q.price == null ? "" : `<b class="num">${num(q.price, q.price >= 10 ? 2 : 4)} ${esc(q.currency)}</b><span class="faint">${esc(q.source)}, ${q.state === "daily" || q.state === "outdated" && !/last trade/.test(q.source) ? esc(day(q.quotedAt.slice(0, 10))) : esc(ago(q.quotedAt))}</span>`}${q.error ? `<span class="note amber">${esc(q.error)}</span>` : ""}</div>`;
  };
  draw(); timer = setInterval(draw, 20_000);
}

let pick = null, bar = null;
export const refreshRuns = () => bar?.refresh();
export async function analysis(Z, { go, ctx }) {
  const S = await api("/api/trading/series"); if (!Z.isConnected) return;
  if (!S.length) { Z.innerHTML = `<article class="panel">${blank("Load some prices first, then SABLE can describe the market.", '<button class="btn primary" id="toD">Go to price data</button>')}</article>`; $("#toD", Z).onclick = () => go("data"); return; }
  pick = S.some((s) => s.id === pick) ? pick : S[0].id; const s = S.find((x) => x.id === pick), [a, B] = await Promise.all([api(`/api/trading/analysis/${pick}`), api("/api/trading/briefing")]); if (!Z.isConnected) return;
  const I = a.indicators, R = a.reading, sim = a.similar, tile = (v, l, n = "") => `<div class="fig"><b>${v}</b><span>${l}</span>${n ? `<small>${n}</small>` : ""}</div>`, WORD = { bullish: "Leaning up", bearish: "Leaning down", mixed: "Mixed", unclear: "Not enough data" };
  Z.innerHTML = `<div id="ask"></div>
    ${B.markets.length > 1 ? `<article class="panel" style="margin-top:14px"><h3 class="h3">Your markets</h3><div class="scroll-x"><table class="tbl"><thead><tr><th>Market</th><th class="amt">Last close</th><th class="amt">1 day</th><th class="amt">1 week</th><th class="amt">1 month</th><th>Signals</th><th>Data</th></tr></thead><tbody>${B.markets.map((m) => `<tr><td><button class="link" data-m="${m.seriesId}"><b>${esc(m.symbol)}</b></button></td><td class="amt">${exact(m.close)} <span class="faint">${esc(m.currency)}</span></td><td class="amt">${move(m.change.day)}</td><td class="amt">${move(m.change.week)}</td><td class="amt">${move(m.change.month)}</td><td>${WORD[m.bias]}</td><td>${freshTag(m)}<div class="src">${esc(day(m.closeDate))}</div></td></tr>`).join("")}</tbody></table></div><p class="note" style="margin-top:8px">${esc(B.source)}</p></article>` : ""}
    <div class="split wide-left" style="margin-top:14px"><div class="stack"><article class="panel"><div class="spread wrap"><div class="row wrap"><select class="inp" id="mk" aria-label="Market" style="width:auto">${S.map((x) => `<option value="${x.id}" ${x.id === pick ? "selected" : ""}>${esc(x.symbol)}</option>`).join("")}</select>${freshTag(s)}</div>${canRefresh(s) ? '<button class="btn small" id="rf">Refresh prices</button>' : ""}</div><div id="lq" style="margin-top:12px"></div>${freshNote(s)}
        <h3 style="font-size:22px;margin:14px 0 4px">${WORD[R.bias]}</h3><p class="note" style="margin:0">Closed at ${exact(a.close)} ${esc(a.currency)} on ${esc(day(a.closeDate))}. This sums up what prices have done; it isn't a forecast.</p>
        <div class="grid cols-2" style="margin-top:14px"><div><h4 class="h4">Points up</h4><ul class="pts">${R.for.map((x) => `<li>${esc(x)}</li>`).join("") || "<li>Nothing</li>"}</ul></div><div><h4 class="h4">Points down</h4><ul class="pts">${R.against.map((x) => `<li>${esc(x)}</li>`).join("") || "<li>Nothing</li>"}</ul></div></div>${R.notes.map((n) => `<p class="note amber" style="margin-top:8px">${esc(n)}.</p>`).join("")}</article>
      <article class="panel"><h3 class="h3">Figures</h3><div class="figs">${tile(price(I.sma50), "50-day average")}${tile(price(I.sma200), "200-day average")}${tile(num(I.rsi14, 0), "RSI, 14 days", "Above 70 or below 30 is stretched")}${tile(pct(I.volatility, 0), "Volatility, a year", I.volatilityRank == null ? "" : `Higher than ${pct(I.volatilityRank, 0)} of the days stored`)}${tile(I.atr14 == null ? "—" : price(I.atr14), "Usual daily range", I.atr14 == null ? "Needs highs and lows" : "")}${tile(pct(I.belowHigh), "From the year's high", price(I.high52))}</div>
        <div class="sect"><h3>Levels where it turned before</h3><div class="scroll-x"><table class="tbl"><thead><tr><th></th><th class="amt">Price</th><th class="amt">Away</th><th class="amt">Turned</th><th>Last</th></tr></thead><tbody>${[...a.levels.resistance.slice().reverse().map((l) => ["Resistance", l]), ...a.levels.support.map((l) => ["Support", l])].map(([k, l]) => `<tr><td>${k}</td><td class="amt">${price(l.price)}</td><td class="amt">${pct(l.distance)}</td><td class="amt">${plural(l.touches, "time")}</td><td class="nowrap muted">${esc(day(l.last))}</td></tr>`).join("") || '<tr><td colspan="5" class="muted">None found in the last year.</td></tr>'}</tbody></table></div></div>
        <div class="sect"><h3>Earlier periods that looked like this</h3><p style="margin:0">${sim.enough ? `${plural(sim.count, "earlier period")} matched. Over the next ${sim.horizon} days the price rose in ${pct(sim.roseShare, 0)} of them. The middle result was ${pct(sim.median)}, and most fell between ${pct(sim.low)} and ${pct(sim.high)}.` : `Only ${plural(sim.count, "earlier period")} matched, which is too few to say anything.`}</p></div></article></div>
    <div class="stack"><form class="panel stack" id="rk"><h3 class="h3" style="margin:0">Risk of a trade you're considering</h3><p class="note" style="margin:0">Nothing is traded.</p><label class="field"><span>Direction</span><select class="inp" name="side"><option value="long">Buy, expecting a rise</option><option value="short">Sell short, expecting a fall</option></select></label>${[["entry", "Entry price", a.close], ["stop", "Stop price", ""], ["target", "Target price (optional)", ""], ["account", "Account value (optional)", ""], ["riskPct", "Most to lose, % of account", 1], ["days", "Days to give it", 20]].map(([k, l, v]) => `<label class="field"><span>${l}</span><input class="inp" name="${k}" type="number" step="any" min="0" value="${v}" ${["entry", "stop"].includes(k) ? "required" : ""}></label>`).join("")}<button class="btn">Work it out</button><div id="rkO" role="status"></div></form>
      <article class="panel"><h3 class="h3">How far to trust this</h3><ul class="pts">${[...a.limits, ...a.risks].map((x) => `<li>${esc(x)}</li>`).join("")}</ul><details class="tview"><summary>Source and method</summary><ul class="pts"><li>${esc(a.data.source)}. ${esc(a.data.type)}. ${plural(a.data.days, "day")}, ${esc(day(a.data.from))} to ${esc(day(a.data.to))}. Loaded ${esc(fmtWhen(a.data.loadedAt))}.</li>${[...a.method, ...a.assumptions].map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details></article></div></div>`;
  askBar($("#ask", Z), { free: false, agent: "trading", ctx, label: "Ask for research or a briefing", placeholder: "Analyse Bitcoin's current market conditions, with recent economic news", examples: ["Analyse Bitcoin's current market conditions", "Give me a market briefing with today's economic news", "Find a trading strategy worth backtesting, and test it"] }).then((b) => { bar = b; });
  $("#mk", Z).onchange = (e) => { pick = Number(e.target.value); go("analysis"); }; $$("[data-m]", Z).forEach((b) => b.onclick = () => { pick = Number(b.dataset.m); go("analysis"); });
  if (canRefresh(s)) liveQuote($("#lq", Z), s.symbol);
  $("#rf", Z)?.addEventListener("click", (e) => act(e.target, async () => { const n = await refreshSeries(s.id); toast(`Prices now run to ${day(n.to)}.`); }, toast).finally(() => { if (Z.isConnected) go("analysis"); }));
  $("#rk", Z).onsubmit = (e) => { e.preventDefault(); act(e.submitter, async () => {
    const d = Object.fromEntries(new FormData(e.target)), r = await api("/api/trading/risk", { method: "POST", body: { ...d, seriesId: pick } });
    $("#rkO", Z).innerHTML = `<dl class="kvs"><dt>Stop is</dt><dd>${pct(r.stopDistance)} away${r.atrs ? `, ${num(r.atrs, 1)} usual days' movement` : ""}</dd>${r.rewardToRisk == null ? "" : `<dt>Gain for each 1 risked</dt><dd>${num(r.rewardToRisk)}. It must work ${pct(r.winsNeeded, 0)} of the time to break even before fees</dd>`}${r.quantity ? `<dt>Size</dt><dd>${num(r.quantity, 4)}, worth ${num(r.positionValue)} ${esc(r.currency)}</dd><dt>Loss at the stop</dt><dd>${num(r.lossAtStop)} ${esc(r.currency)}, or more if the price jumps past it</dd>` : ""}<dt>In the past</dt><dd>Of ${plural(r.history.periods, "period")} of ${r.history.days} days, the stop came first in ${pct(r.history.stopFirst, 0)}${r.history.targetFirst == null ? "" : ` and the target in ${pct(r.history.targetFirst, 0)}`}</dd></dl>${r.warnings.map((w) => `<p class="note amber">${esc(w)}</p>`).join("")}<p class="note">${esc(r.note)}</p>`;
  }, toast); };
}
