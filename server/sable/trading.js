// Trading Lab: historical data, backtests and paper trading, for learning. There is no broker connection, no account
// credential and no code path that could place a real order. Past results say nothing certain about future ones.
import { db, tx } from "../db.js";
import { crud } from "../services/crud.js";
import { changed } from "../realtime.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const now = () => new Date().toISOString();
const COINBASE = process.env.COINBASE_URL || "https://api.exchange.coinbase.com";
const ECB = process.env.FRANKFURTER_URL || "https://api.frankfurter.dev/v1";
export const CRYPTO = { "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum", "SOL-USD": "Solana", "BTC-GBP": "Bitcoin in pounds", "ETH-GBP": "Ethereum in pounds" };
export const FX = { "GBP/USD": "Pound to dollar", "EUR/USD": "Euro to dollar", "EUR/GBP": "Euro to pound", "GBP/JPY": "Pound to yen" };
export const SOURCES = {
  coinbase: { label: "Coinbase Exchange daily candles", delay: "Completed days only; the current day is left out" },
  ecb: { label: "European Central Bank reference rates", delay: "One rate each working day, published about 16:00 CET. Close only: no intraday highs or lows" },
  csv: { label: "Imported by you", delay: "As fresh as the file you imported" },
  synthetic: { label: "Synthetic data", delay: "Randomly generated for testing. Not a real market" },
};

// ---------------------------------------------------------------- Data
const day = (d) => new Date(d).toISOString().slice(0, 10);
async function getJson(url) {
  let r;
  try { r = await fetch(url, { headers: { accept: "application/json", "user-agent": "personal-research-app" }, signal: AbortSignal.timeout(20_000) }); } catch { throw bad("The data provider couldn't be reached. Try again later, or import a CSV file.", 502); }
  if (r.status === 429) throw bad("The data provider is limiting requests. Try again in a few minutes.", 503);
  if (!r.ok) throw bad(`The data provider answered with an error (${r.status}).`, 502);
  try { return await r.json(); } catch { throw bad("The data provider sent something that isn't price data. Nothing was changed.", 502); }
}

// ---------------------------------------------------------------- Is it up to date?
const DAY = 86400_000, dayNo = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;
/** Days the European Central Bank publishes no rates, besides weekends. */
function ecbClosed(d) {
  const t = new Date(`${d}T00:00:00Z`), y = t.getUTCFullYear();
  if ([0, 6].includes(t.getUTCDay()) || ["01-01", "05-01", "12-25", "12-26"].includes(d.slice(5))) return true;
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
  return t.getTime() === easter - 2 * DAY || t.getTime() === easter + DAY;
}
/** The newest day a source should have by now. Null when there is nothing to compare with. */
export function expectedDay(source, at = Date.now()) {
  if (source === "coinbase") return day(at - 2 * 3600_000 - DAY);         // yesterday, once it has had two hours to appear
  if (source !== "ecb") return null;
  let t = at - 17 * 3600_000;                                              // today's rates count from 17:00 UTC
  while (ecbClosed(day(t))) t -= DAY;
  return day(t);
}
export function freshness({ source, to, error = null, checkedAt = null }, at = Date.now()) {
  if (source === "synthetic") return { state: "synthetic", text: "Made up for testing", error: null, checkedAt };
  if (source === "csv") return { state: "imported", text: `Imported file, ends ${to}`, error: null, checkedAt };
  const expected = expectedDay(source, at), behind = Math.max(0, dayNo(expected) - dayNo(to));
  return { state: behind ? "outdated" : "current", expected, daysBehind: behind, text: behind ? `Outdated: ends ${to}, ${behind} day${behind === 1 ? "" : "s"} behind` : "Up to date", error, checkedAt };
}
/** Days that should be in a downloaded history and aren't. */
export function gaps(bars, source) {
  if (!["coinbase", "ecb"].includes(source) || !bars.length) return [];
  const have = new Set(bars.map((b) => b[0])), out = [];
  for (let n = dayNo(bars[0][0]), end = dayNo(bars.at(-1)[0]); n < end; n++) { const d = day(n * DAY); if (!have.has(d) && !(source === "ecb" && ecbClosed(d))) out.push(d); }
  return out;
}
const busy = new Map();
/** Download a market's daily history. A failure is recorded and the prices already stored are left alone. */
export function fetchSeries(symbol, opts = {}) {
  if (busy.has(symbol)) return busy.get(symbol);
  const p = download(symbol, opts).catch((e) => {
    if (db.prepare("UPDATE market_series SET checked_at = ?, error = ? WHERE symbol = ? AND source IN ('coinbase','ecb')").run(now(), String(e.message).slice(0, 300), String(symbol)).changes) changed("trading");
    throw e;
  }).finally(() => busy.delete(symbol));
  busy.set(symbol, p);
  return p;
}
async function download(symbol, { days = 1000 } = {}) {
  days = Math.max(60, Math.min(2000, Math.round(days)));
  const today = day(Date.now());
  let bars, source, currency, name;
  if (CRYPTO[symbol]) {
    const seen = new Map();
    for (let end = Date.now(); end > Date.now() - days * 86400_000; end -= 299 * 86400_000) {
      const start = Math.max(Date.now() - days * 86400_000, end - 299 * 86400_000);
      const candles = await getJson(`${COINBASE}/products/${symbol}/candles?granularity=86400&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`);
      if (!Array.isArray(candles)) throw bad("The data provider sent something that isn't price data. Nothing was changed.", 502);
      for (const k of candles) if (!Array.isArray(k) || !(k[0] > 0 && k[0] < 1e11)) throw bad("The data provider sent something that isn't price data. Nothing was changed.", 502);
      for (const [t, low, high, open, close, vol] of candles) seen.set(day(t * 1000), [day(t * 1000), open, high, low, close, vol]);
    }
    bars = [...seen.values()].filter((b) => b[0] < today); source = "coinbase"; currency = symbol.split("-")[1]; name = CRYPTO[symbol];
  } else if (FX[symbol]) {
    const [base, quote] = symbol.split("/");
    const j = await getJson(`${ECB}/${day(Date.now() - days * 86400_000)}..?base=${base}&symbols=${quote}`);
    if (!j?.rates || typeof j.rates !== "object") throw bad("The data provider sent something that isn't price data. Nothing was changed.", 502);
    bars = Object.entries(j.rates).map(([d, r]) => [d, r?.[quote], r?.[quote], r?.[quote], r?.[quote], 0]); source = "ecb"; currency = quote; name = FX[symbol];
  } else throw bad("Choose one of the listed markets, or import a CSV file.");
  // Add to what is stored: a short or partial answer never shortens the history.
  const old = db.prepare("SELECT bars FROM market_series WHERE symbol = ? AND source = ?").get(symbol, source);
  if (!bars.length) throw bad("The data provider had no prices for those days.", 502);
  bars = bars.filter((b) => sane(b) && b[0] <= today);
  if (!bars.length) throw bad("The data provider sent something that isn't price data. Nothing was changed.", 502);
  if (old) bars = [...new Map([...JSON.parse(old.bars), ...bars].map((b) => [b[0], b])).values()];
  return save({ symbol, name, source, currency, bars, days });
}
/**
 * Bring stored histories up to date by themselves. Free public data, no AI. After a good answer a market is left alone for
 * 25 minutes, after a failure for 5; when SABLE starts, a failed one is tried again at once (you were probably offline).
 */
export async function refreshDue(at = Date.now(), { starting = false } = {}) {
  const done = [];
  for (const r of db.prepare("SELECT id, symbol, source, checked_at, error, json_extract(bars, '$[#-1][0]') AS last FROM market_series WHERE source IN ('coinbase','ecb')").all()) {
    const f = freshness({ source: r.source, to: r.last }, at);
    const rest = r.error ? (starting ? 0 : 5) : 25;
    if (f.state !== "outdated" || (r.checked_at && at - Date.parse(r.checked_at) < rest * 60_000)) continue;
    try { await fetchSeries(r.symbol, { days: f.daysBehind + 60 }); done.push({ symbol: r.symbol, ok: true }); } catch (e) { done.push({ symbol: r.symbol, ok: false, error: e.message }); }
  }
  return done;
}
let refresher = null;
export function startMarketRefresh() {
  if (refresher || process.env.JARVIS_MARKET_REFRESH === "false") return;
  const go = (o) => refreshDue(Date.now(), o).catch((e) => console.error("[markets]", e.message));
  setTimeout(() => go({ starting: true }), 15_000).unref(); refresher = setInterval(() => go(), 5 * 60_000); refresher.unref();
}

// ---------------------------------------------------------------- Latest price (never mixed with the daily history)
const LIVE_MS = 90_000;
function quoteView(symbol, row, error = null) {
  const fx = !!FX[symbol], age = row ? Math.max(0, Date.now() - Date.parse(row.quoted_at)) : null, live = !!row && !fx && !error && age <= LIVE_MS;
  const base = { symbol, name: CRYPTO[symbol] || FX[symbol], currency: row?.currency || symbol.split(/[-/]/)[1], price: row?.price ?? null, quotedAt: row?.quoted_at || null, fetchedAt: row?.fetched_at || null, source: fx ? "European Central Bank reference rate" : "Coinbase Exchange, last trade", live, error };
  const state = !row ? "unavailable" : live ? "live" : fx ? (freshness({ source: "ecb", to: row.quoted_at.slice(0, 10) }).state === "current" ? "daily" : "outdated") : "outdated";
  return { ...base, state, text: { live: "Live", daily: "Daily rate, not live", outdated: "Not live: an earlier price", unavailable: "No price available" }[state] };
}
export async function quote(symbol, { maxAgeMs = 10_000 } = {}) {
  if (!CRYPTO[symbol] && !FX[symbol]) throw bad("Choose one of the listed markets.");
  const stored = db.prepare("SELECT * FROM market_quotes WHERE symbol = ?").get(symbol);
  if (stored && Date.now() - Date.parse(stored.fetched_at) < (FX[symbol] ? 30 * 60_000 : maxAgeMs)) return quoteView(symbol, stored);
  try {
    let px, at, source;
    if (CRYPTO[symbol]) { const t = await getJson(`${COINBASE}/products/${symbol}/ticker`); px = Number(t?.price); at = t?.time; source = "coinbase"; }
    else { const [b, q] = symbol.split("/"), j = await getJson(`${ECB}/latest?base=${b}&symbols=${q}`); px = Number(j?.rates?.[q]); at = j?.date && `${j.date}T15:00:00Z`; source = "ecb"; }
    if (!(px > 0) || !Number.isFinite(px) || Number.isNaN(Date.parse(at))) throw bad("The data provider sent something that isn't a price.", 502);
    db.prepare("INSERT INTO market_quotes (symbol, price, currency, source, quoted_at, fetched_at) VALUES (?,?,?,?,?,?) ON CONFLICT(symbol) DO UPDATE SET price = excluded.price, quoted_at = excluded.quoted_at, fetched_at = excluded.fetched_at").run(symbol, px, symbol.split(/[-/]/)[1], source, new Date(at).toISOString(), now());
    return quoteView(symbol, db.prepare("SELECT * FROM market_quotes WHERE symbol = ?").get(symbol));
  } catch (e) { return quoteView(symbol, stored, e.expose ? e.message : "The latest price couldn't be read."); }
}
const sane = (b) => /^\d{4}-\d{2}-\d{2}$/.test(b[0]) && !Number.isNaN(Date.parse(b[0])) && b.slice(1, 5).every((x) => Number.isFinite(x) && x > 0) && b[2] >= b[3];
function save({ symbol, name = "", source, currency = "USD", bars, days = 1000 }) {
  bars = bars.filter(sane).sort((a, b) => (a[0] < b[0] ? -1 : 1)).filter((b, i, l) => !i || b[0] !== l[i - 1][0]);
  if (bars.length < 60) throw bad(`Only ${bars.length} usable days of data were found; at least 60 are needed.`);
  db.prepare(`INSERT INTO market_series (symbol, name, source, currency, bars, fetched_at, checked_at, days) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(symbol, source, interval) DO UPDATE SET bars = excluded.bars, fetched_at = excluded.fetched_at, checked_at = excluded.checked_at, error = NULL, days = MAX(days, excluded.days), name = excluded.name, currency = excluded.currency`).run(symbol, name, source, currency, JSON.stringify(bars), now(), now(), days);
  changed("trading");
  return series(db.prepare("SELECT id FROM market_series WHERE symbol = ? AND source = ?").get(symbol, source).id);
}
export function importCsv({ symbol, text, currency = "USD" }) {
  symbol = String(symbol || "").trim().toUpperCase().slice(0, 24);
  if (!symbol) throw bad("Give the data a name, such as the ticker.");
  const [head, ...lines] = String(text || "").trim().split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, "")));
  const col = (n) => head?.findIndex((h) => h.toLowerCase().replace(/[^a-z]/g, "") === n);
  const c = Object.fromEntries(["date", "open", "high", "low", "close", "volume"].map((n) => [n, col(n)]));
  if (c.date < 0 || c.close < 0) throw bad("The file needs a first row with at least Date and Close columns (and ideally Open, High, Low, Volume).");
  const bars = lines.slice(0, 20_000).map((l) => { const cl = Number(l[c.close]), v = (k) => (c[k] >= 0 && l[c[k]] !== "" ? Number(l[c[k]]) : cl); const d = Date.parse(l[c.date]); return Number.isNaN(d) ? null : [day(d), v("open"), v("high"), v("low"), cl, c.volume >= 0 ? Number(l[c.volume]) || 0 : 0]; }).filter(Boolean);
  return save({ symbol, source: "csv", currency: String(currency).toUpperCase().slice(0, 3), bars });
}
/** Repeatable random-walk data for trying the tools out. Always labelled as synthetic. */
export function synthetic({ seed = 1, days = 750, symbol = "TEST" } = {}) {
  let s = seed >>> 0 || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  let p = 100; const bars = [], start = Date.UTC(2023, 0, 2);
  for (let i = 0; i < days; i++) { const o = p * (1 + (rnd() - 0.5) * 0.006), c = o * (1 + (rnd() - 0.5) * 0.04 + 0.0004 + 0.004 * Math.sin(i / 45)); bars.push([day(start + i * 86400_000), o, Math.max(o, c) * (1 + rnd() * 0.01), Math.min(o, c) * (1 - rnd() * 0.01), c, Math.round(1000 + rnd() * 9000)].map((x) => (typeof x === "number" ? Math.round(x * 1e4) / 1e4 : x))); p = c; }
  return save({ symbol: `SYNTHETIC-${symbol}`, name: "Synthetic test data", source: "synthetic", currency: "USD", bars });
}
const meta = (r) => r && { id: r.id, symbol: r.symbol, name: r.name, source: r.source, sourceLabel: SOURCES[r.source].label, delay: SOURCES[r.source].delay, currency: r.currency, fetchedAt: r.fetched_at, kind: "historical" };
export function series(id, { bars = false } = {}) {
  const r = db.prepare("SELECT * FROM market_series WHERE id = ?").get(Number(id));
  if (!r) throw bad("No such data set.", 404);
  const b = JSON.parse(r.bars), missing = gaps(b, r.source);
  return { ...meta(r), count: b.length, from: b[0][0], to: b.at(-1)[0], last: b.at(-1)[4], freshness: freshness({ source: r.source, to: b.at(-1)[0], error: r.error, checkedAt: r.checked_at }), missing: { count: missing.length, days: missing.slice(-10) }, ...(bars ? { bars: b } : {}) };
}
export const allSeries = () => db.prepare("SELECT id FROM market_series ORDER BY source = 'synthetic', symbol").all().map((r) => series(r.id));
export function removeSeries(id) {
  if (db.prepare("SELECT 1 FROM paper_trades WHERE series_id = ?").get(Number(id))) throw bad("Paper trades use this data, so it can't be deleted.", 409);
  const ok = db.prepare("DELETE FROM market_series WHERE id = ?").run(Number(id)).changes > 0; changed("trading"); return ok;
}

// ---------------------------------------------------------------- Indicators (each value uses only bars up to its own)
export function sma(x, n) { const out = Array(x.length).fill(null); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= n) s -= x[i - n]; if (i >= n - 1) out[i] = s / n; } return out; }
export function rsi(x, n) {
  const out = Array(x.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < x.length; i++) { const d = x[i] - x[i - 1], u = Math.max(0, d), w = Math.max(0, -d); if (i <= n) { g += u / n; l += w / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; } if (i >= n) out[i] = l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l); }
  return out;
}
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
export const STRATEGIES = {
  sma_cross: { label: "Moving average crossover", about: "Holds while the fast average is above the slow one.", params: { fast: { label: "Fast average (days)", def: 20, min: 2, max: 200 }, slow: { label: "Slow average (days)", def: 50, min: 5, max: 400 } },
    signal(bars, p) { const c = bars.map((b) => b[4]), f = sma(c, p.fast), s = sma(c, p.slow); return (i) => (s[i] == null ? 0 : f[i] > s[i] ? 1 : 0); } },
  rsi_reversion: { label: "RSI mean reversion", about: "Buys after sharp falls and sells once the price recovers.", params: { period: { label: "RSI period (days)", def: 14, min: 2, max: 60 }, buy: { label: "Buy below", def: 30, min: 5, max: 50 }, sell: { label: "Sell above", def: 55, min: 40, max: 95 } },
    signal(bars, p) { const r = rsi(bars.map((b) => b[4]), p.period); return (i, held) => (r[i] == null ? 0 : held ? (r[i] > p.sell ? 0 : 1) : r[i] < p.buy ? 1 : 0); } },
  breakout: { label: "Channel breakout", about: "Buys a new high and sells a new low.", params: { entry: { label: "Highest of (days)", def: 40, min: 5, max: 250 }, exit: { label: "Lowest of (days)", def: 20, min: 3, max: 250 } },
    signal(bars, p) { return (i, held) => { if (i < p.entry) return 0; const prior = (n, k, f) => { let v = bars[i - 1][k]; for (let j = Math.max(0, i - n); j < i; j++) v = f(v, bars[j][k]); return v; }; return held ? (bars[i][4] < prior(p.exit, 3, Math.min) ? 0 : 1) : bars[i][4] > prior(p.entry, 2, Math.max) ? 1 : 0; }; } },
  buy_hold: { label: "Buy and hold", about: "Buys on the first day and keeps it. The benchmark to beat.", params: {}, signal: () => () => 1 },
};
export function cleanParams(kind, params = {}) {
  const s = STRATEGIES[kind];
  if (!s) throw bad("Choose one of the listed strategies.");
  const p = Object.fromEntries(Object.entries(s.params).map(([k, d]) => [k, int(params[k], d.min, d.max, d.def)]));
  if (kind === "sma_cross" && p.fast >= p.slow) throw bad("The fast average must be shorter than the slow one.");
  return p;
}
const num = (v, lo, hi, d) => { const n = Number(v); return v !== "" && v != null && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
export const cleanCosts = (c = {}) => ({ cash: num(c.cash, 100, 1e8, 10_000), feeBps: num(c.feeBps, 0, 500, 10), spreadBps: num(c.spreadBps, 0, 500, 5), slippageBps: num(c.slippageBps, 0, 500, 5), sizePct: num(c.sizePct, 1, 100, 100), stopPct: num(c.stopPct, 0, 90, 0), takePct: num(c.takePct, 0, 1000, 0) });

/**
 * Simulate bars[from..to). The signal seen at one day's close is acted on at the NEXT day's open, so a trade can never
 * use information from its own future. Stops are checked before targets inside a day: the worse outcome is assumed.
 */
export function simulate(bars, signal, cost, from = 0, to = bars.length) {
  const slip = (cost.spreadBps / 2 + cost.slippageBps) / 1e4, fee = cost.feeBps / 1e4;
  let cash = cost.cash, qty = 0, entry = null, want = 0, blocked = false, fees = 0;
  const equity = [], trades = [];
  const exit = (i, raw, why) => { const px = raw * (1 - slip), f = qty * px * fee; cash += qty * px - f; fees += f; trades.push({ ...entry, exit: bars[i][0], exitPrice: px, why, bars: i - entry.i, pnl: qty * px - f - entry.cost, ret: (qty * px - f) / entry.cost - 1 }); qty = 0; entry = null; };
  for (let i = from; i < to; i++) {
    const [d, o, , l, c] = bars[i], h = bars[i][2];
    if (i > from) {
      if (qty && !want) exit(i, o, "Signal");
      else if (!qty && want && !blocked) {
        const px = o * (1 + slip), spend = cash * (cost.sizePct / 100), q = spend / (px * (1 + fee));
        qty = q; cash -= spend; fees += q * px * fee;
        entry = { i, entry: d, entryPrice: px, qty: q, cost: spend, stop: cost.stopPct ? px * (1 - cost.stopPct / 100) : null, take: cost.takePct ? px * (1 + cost.takePct / 100) : null };
      }
      if (qty && entry.stop && l <= entry.stop) { exit(i, entry.i === i ? entry.stop : Math.min(o, entry.stop), "Stop"); blocked = true; }
      else if (qty && entry.take && h >= entry.take) { exit(i, entry.i === i ? entry.take : Math.max(o, entry.take), "Target"); blocked = true; }
    }
    equity.push([d, cash + qty * c]);
    want = signal(i, qty > 0 || blocked);
    if (!want) blocked = false;         // after a stop or target, wait for a fresh signal
  }
  if (qty) { exit(to - 1, bars[to - 1][4], "End of data"); equity[equity.length - 1][1] = cash; }
  return { equity, trades, fees, ...metrics(equity, trades, cost.cash) };
}
function metrics(eq, trades, start) {
  const end = eq.at(-1)?.[1] ?? start; let peak = start, dd = 0;
  for (const [, v] of eq) { peak = Math.max(peak, v); dd = Math.max(dd, 1 - v / peak); }
  const r = eq.slice(1).map((e, i) => e[1] / eq[i][1] - 1), mean = r.reduce((a, b) => a + b, 0) / (r.length || 1), sd = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, r.length - 1));
  const span = eq.length > 1 ? (Date.parse(eq.at(-1)[0]) - Date.parse(eq[0][0])) / (365.25 * 86400_000) : 0, perYear = span ? r.length / span : 252;
  const win = trades.filter((t) => t.pnl > 0), loss = trades.filter((t) => t.pnl <= 0), avg = (l) => (l.length ? l.reduce((a, t) => a + t.ret, 0) / l.length : null);
  const gw = win.reduce((a, t) => a + t.pnl, 0), gl = -loss.reduce((a, t) => a + t.pnl, 0);
  return { start, end, totalReturn: end / start - 1, cagr: span >= 0.25 && end > 0 ? (end / start) ** (1 / span) - 1 : null, maxDrawdown: dd, sharpe: sd ? (mean / sd) * Math.sqrt(perYear) : null, tradeCount: trades.length, winRate: trades.length ? win.length / trades.length : null, avgWin: avg(win), avgLoss: avg(loss), rewardRisk: win.length && loss.length && avg(loss) ? avg(win) / -avg(loss) : null, profitFactor: gl ? gw / gl : null };
}
const slim = (r) => { const { equity, trades, ...m } = r; void equity; void trades; return m; };
export function backtest(bars, kind, params, costs, split = 0.7) {
  const p = cleanParams(kind, params), c = cleanCosts(costs), cut = Math.floor(bars.length * Math.max(0.5, Math.min(0.9, split)));
  const make = (k, q) => STRATEGIES[k].signal(bars, q);
  const all = simulate(bars, make(kind, p), c), hold = simulate(bars, make("buy_hold", {}), { ...c, sizePct: 100, stopPct: 0, takePct: 0 });
  const inS = simulate(bars, make(kind, p), c, 0, cut), out = simulate(bars, make(kind, p), c, cut), outHold = simulate(bars, make("buy_hold", {}), { ...c, sizePct: 100, stopPct: 0, takePct: 0 }, cut);
  const warnings = [];
  if (all.tradeCount < 30) warnings.push(`Only ${all.tradeCount} trade${all.tradeCount === 1 ? "" : "s"}: too few to tell skill from luck.`);
  if (inS.totalReturn > 0 && out.totalReturn <= 0) warnings.push("It made money in the first part of the data and lost it in the part held back. That is the usual sign of a strategy fitted to the past.");
  if (all.totalReturn < hold.totalReturn) warnings.push("Simply buying and holding did better over the same period.");
  if (bars.length < 365) warnings.push("Less than a year of data.");
  if (!c.feeBps && !c.slippageBps) warnings.push("No fees or slippage are included, so real results would be worse.");
  return { kind, params: p, costs: c, splitDate: bars[cut][0], all: slim(all), benchmark: slim(hold), inSample: slim(inS), outOfSample: slim(out), outOfSampleBenchmark: slim(outHold), equity: all.equity, benchmarkEquity: hold.equity, trades: all.trades.map(({ i, cost, ...t }) => { void i; void cost; return t; }), warnings };
}
const strategyBase = crud("strategies", { entity: "trading", order: "id DESC",
  fields: { name: { type: "text", required: true, max: 120, label: "Name" }, kind: { type: "enum", values: Object.keys(STRATEGIES), required: true }, params: { type: "json", default: "{}" }, notes: { type: "text", max: 4000 } } });
export const strategies = {
  ...strategyBase,
  create: (d) => strategyBase.create({ ...d, params: cleanParams(d.kind, d.params) }),
  update: (id, d) => { const cur = strategyBase.get(id); return cur && strategyBase.update(id, d.params || d.kind ? { ...d, params: cleanParams(d.kind || cur.kind, d.params || cur.params) } : d); },
};
export function runBacktest({ strategyId = null, seriesId, kind, params, costs, split, runId = null }) {
  const st = strategyId ? strategies.get(strategyId) : null, sr = series(seriesId, { bars: true });
  const r = backtest(sr.bars, st?.kind || kind, st?.params || params, costs, split);
  r.data = { symbol: sr.symbol, source: sr.source, sourceLabel: sr.sourceLabel, from: sr.from, to: sr.to, days: sr.count, currency: sr.currency, missing: sr.missing.count };
  if (sr.freshness.state === "outdated") r.warnings.push(`These prices stop on ${sr.to}, ${sr.freshness.daysBehind} days short of the latest available.`);
  if (sr.missing.count) r.warnings.push(`${sr.missing.count} day${sr.missing.count === 1 ? " is" : "s are"} missing from the source's data. The test treats the days either side as neighbours.`);
  const id = db.prepare("INSERT INTO backtests (strategy_id, series_id, config, result, run_id) VALUES (?,?,?,?,?)").run(st?.id || null, sr.id, JSON.stringify({ kind: r.kind, params: r.params, costs: r.costs, split }), JSON.stringify(r), runId).lastInsertRowid;
  changed("trading");
  return { id: Number(id), ...r };
}
export const backtestList = (limit = 40) => db.prepare("SELECT id, strategy_id, series_id, result, run_id, at FROM backtests ORDER BY id DESC LIMIT ?").all(limit).map((b) => { const r = JSON.parse(b.result); return { id: b.id, strategyId: b.strategy_id, at: b.at, byAgent: !!b.run_id, kind: r.kind, label: STRATEGIES[r.kind].label, params: r.params, data: r.data, all: r.all, outOfSample: r.outOfSample, benchmark: r.benchmark, warnings: r.warnings }; });
export function backtestGet(id) { const b = db.prepare("SELECT * FROM backtests WHERE id = ?").get(Number(id)); if (!b) throw bad("No such backtest.", 404); return { id: b.id, at: b.at, seriesId: b.series_id, ...JSON.parse(b.result) }; }
export const backtestRemove = (id) => { const ok = db.prepare("DELETE FROM backtests WHERE id = ?").run(Number(id)).changes > 0; changed("trading"); return ok; };

// ---------------------------------------------------------------- Paper trading
const PAPER = { feeBps: 10, spreadBps: 5, slippageBps: 5 };
export function createAccount({ name = "Paper account", cash = 10_000, currency = "USD" } = {}) {
  const c = num(cash, 100, 1e8, 10_000);
  const id = db.prepare("INSERT INTO paper_accounts (name, currency, start_cash, cash) VALUES (?,?,?,?)").run(String(name).slice(0, 80) || "Paper account", String(currency).toUpperCase().slice(0, 3), c, c).lastInsertRowid;
  changed("trading"); return account(id);
}
export function account(id) {
  const a = db.prepare("SELECT * FROM paper_accounts WHERE id = ?").get(Number(id));
  if (!a) throw bad("No such paper account.", 404);
  const trades = db.prepare("SELECT t.*, s.symbol FROM paper_trades t JOIN market_series s ON s.id = t.series_id WHERE account_id = ? ORDER BY t.id").all(a.id), pos = new Map();
  let realised = 0;
  for (const t of trades) {
    const p = pos.get(t.series_id) || { seriesId: t.series_id, symbol: t.symbol, quantity: 0, cost: 0 };
    if (t.side === "buy") { p.quantity += t.quantity; p.cost += t.quantity * t.price + t.fee; }
    else { const part = t.quantity / p.quantity * p.cost; const gain = t.quantity * t.price - t.fee - part; t.pnl = gain; realised += gain; p.quantity -= t.quantity; p.cost -= part; }
    pos.set(t.series_id, p);
  }
  const positions = [...pos.values()].filter((p) => p.quantity > 1e-9).map((p) => { const s = series(p.seriesId), value = p.quantity * s.last; return { ...p, last: s.last, lastDate: s.to, value, unrealised: value - p.cost }; });
  const value = a.cash + positions.reduce((n, p) => n + p.value, 0);
  return { ...a, value, totalReturn: value / a.start_cash - 1, realised, positions, trades: trades.reverse() };
}
export const accounts = () => db.prepare("SELECT id FROM paper_accounts ORDER BY id").all().map((a) => account(a.id));
export const removeAccount = (id) => { const ok = db.prepare("DELETE FROM paper_accounts WHERE id = ?").run(Number(id)).changes > 0; changed("trading"); return ok; };
export function paperTrade(accountId, { seriesId, side, quantity, note = "" }) {
  const a = account(accountId), s = series(seriesId), q = Number(quantity);
  if (!["buy", "sell"].includes(side)) throw bad("Choose buy or sell.");
  if (!(q > 0) || !Number.isFinite(q)) throw bad("Enter a quantity above zero.");
  if (s.freshness.state === "outdated") throw bad(`The stored ${s.symbol} price is from ${s.to}, so this trade would use an old price. Refresh the prices first.`, 409);
  if (s.currency !== a.currency) throw bad(`This account is in ${a.currency} and ${s.symbol} is priced in ${s.currency}. Use an account in ${s.currency}.`);
  const slip = (PAPER.spreadBps / 2 + PAPER.slippageBps) / 1e4, price = s.last * (side === "buy" ? 1 + slip : 1 - slip), fee = q * price * PAPER.feeBps / 1e4;
  if (side === "buy" && q * price + fee > a.cash + 1e-6) throw bad(`That would cost ${(q * price + fee).toFixed(2)} ${a.currency}, and the account has ${a.cash.toFixed(2)}.`);
  const held = a.positions.find((p) => p.seriesId === s.id)?.quantity || 0;
  if (side === "sell" && q > held + 1e-9) throw bad(`The account holds ${held} of ${s.symbol}, so it can't sell ${q}. Short selling isn't supported.`);
  tx(() => {
    db.prepare("INSERT INTO paper_trades (account_id, series_id, side, quantity, quote, quote_date, price, fee, note) VALUES (?,?,?,?,?,?,?,?,?)").run(a.id, s.id, side, q, s.last, s.to, price, fee, String(note).slice(0, 1000));
    db.prepare("UPDATE paper_accounts SET cash = cash + ? WHERE id = ?").run(side === "buy" ? -(q * price + fee) : q * price - fee, a.id);
  });
  changed("trading");
  return account(a.id);
}
export const journal = crud("trading_journal", { entity: "trading", order: "id DESC", fields: { title: { type: "text", required: true, max: 200, label: "Title" }, body: { type: "text", max: 10_000 }, mood: { type: "text", max: 40 }, backtest_id: { type: "int" }, trade_id: { type: "int" }, author: { type: "text", max: 20, default: "user" } } });

/** Position size for a fixed risk per trade: quantity = (account × risk%) ÷ (entry − stop). */
export function positionSize({ account: acc, riskPct, entry, stop }) {
  const [a, r, e, s] = [acc, riskPct, entry, stop].map(Number);
  if (![a, r, e, s].every((x) => Number.isFinite(x) && x > 0)) throw bad("Fill in all four numbers.");
  if (s >= e) throw bad("For a long position the stop must be below the entry price.");
  if (r > 100) throw bad("Risk per trade can't be more than 100%.");
  const risk = a * r / 100, quantity = risk / (e - s);
  return { risk, quantity, cost: quantity * e, shareOfAccount: quantity * e / a, note: quantity * e > a ? "That is more than the account holds: the position would need borrowed money." : null };
}
