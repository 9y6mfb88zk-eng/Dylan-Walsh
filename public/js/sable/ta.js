// Technical analysis, computed locally from real price history (no service, no AI): moving averages, RSI, MACD,
// Bollinger Bands, volatility, support/resistance and a plain-English trend read-out. Shared by the Trading Lab page
// and the server (which passes these exact numbers to the AI when the user asks for a summary).
// Every function takes an array of closes (oldest first) and returns values aligned to it (null until defined).

export function sma(v, n) {
  const out = new Array(v.length).fill(null); let s = 0;
  for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}
export function ema(v, n) {
  const out = new Array(v.length).fill(null), k = 2 / (n + 1);
  let prev = null;
  for (let i = 0; i < v.length; i++) {
    if (i === n - 1) { prev = v.slice(0, n).reduce((a, b) => a + b, 0) / n; out[i] = prev; }
    else if (i >= n) { prev = v[i] * k + prev * (1 - k); out[i] = prev; }
  }
  return out;
}
/** Wilder's RSI. */
export function rsi(v, n = 14) {
  const out = new Array(v.length).fill(null);
  if (v.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; if (d >= 0) gain += d; else loss -= d; }
  gain /= n; loss /= n;
  out[n] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = n + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    gain = (gain * (n - 1) + Math.max(0, d)) / n; loss = (loss * (n - 1) + Math.max(0, -d)) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}
export function macd(v, fast = 12, slow = 26, signal = 9) {
  const f = ema(v, fast), s = ema(v, slow);
  const line = v.map((_, i) => (f[i] != null && s[i] != null ? f[i] - s[i] : null));
  const start = line.findIndex((x) => x != null);
  const sig = new Array(v.length).fill(null);
  if (start >= 0) { const e = ema(line.slice(start), signal); e.forEach((x, i) => { sig[start + i] = x; }); }
  return { line, signal: sig, hist: line.map((x, i) => (x != null && sig[i] != null ? x - sig[i] : null)) };
}
export function bollinger(v, n = 20, k = 2) {
  const mid = sma(v, n);
  const up = new Array(v.length).fill(null), lo = new Array(v.length).fill(null);
  for (let i = n - 1; i < v.length; i++) {
    const w = v.slice(i - n + 1, i + 1), m = mid[i];
    const sd = Math.sqrt(w.reduce((a, x) => a + (x - m) ** 2, 0) / n);
    up[i] = m + k * sd; lo[i] = m - k * sd;
  }
  return { mid, up, lo };
}
/** Annualised volatility from daily log returns (365 days for crypto, 252 for currencies). */
export function volatility(v, days = 30, year = 365) {
  const w = v.slice(-days - 1);
  if (w.length < 3) return null;
  const r = w.slice(1).map((x, i) => Math.log(x / w[i]));
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(year) * 100;
}
/** Recent swing lows / highs (local extremes over ±k points) nearest the latest price. */
export function levels(v, k = 5) {
  const lows = [], highs = [];
  for (let i = k; i < v.length - k; i++) {
    const w = v.slice(i - k, i + k + 1);
    if (v[i] === Math.min(...w)) lows.push(v[i]);
    if (v[i] === Math.max(...w)) highs.push(v[i]);
  }
  const last = v.at(-1);
  return { support: lows.filter((x) => x < last).sort((a, b) => b - a)[0] ?? null, resistance: highs.filter((x) => x > last).sort((a, b) => a - b)[0] ?? null };
}
const pct = (a, b) => (a != null && b ? ((a - b) / b) * 100 : null);
/** Everything at once, plus a factual read-out (no predictions, no advice). */
export function analyse(closes, { year = 365 } = {}) {
  const v = closes.filter((x) => Number.isFinite(x));
  const n = v.length, last = v.at(-1);
  const s20 = sma(v, 20), s50 = sma(v, 50), s200 = sma(v, 200), r = rsi(v), m = macd(v), b = bollinger(v);
  const at = (a) => a.at(-1) ?? null;
  const out = {
    points: n, last,
    change: { d7: pct(last, v[n - 8]), d30: pct(last, v[n - 31]), d90: pct(last, v[n - 91]) },
    sma20: at(s20), sma50: at(s50), sma200: at(s200), rsi14: at(r),
    macd: at(m.line), macdSignal: at(m.signal), macdHist: at(m.hist),
    bbUpper: at(b.up), bbLower: at(b.lo), volatility30: volatility(v, 30, year),
    high: n ? Math.max(...v) : null, low: n ? Math.min(...v) : null, ...levels(v),
  };
  const notes = [];
  if (out.sma50 != null) notes.push(last > out.sma50 ? { tone: "green", text: "Price is above its 50-day average" } : { tone: "red", text: "Price is below its 50-day average" });
  if (out.sma50 != null && out.sma200 != null) notes.push(out.sma50 > out.sma200 ? { tone: "green", text: "50-day average is above the 200-day (longer-term uptrend)" } : { tone: "red", text: "50-day average is below the 200-day (longer-term downtrend)" });
  if (out.rsi14 != null) notes.push(out.rsi14 >= 70 ? { tone: "gold", text: `RSI ${out.rsi14.toFixed(0)} — overbought territory` } : out.rsi14 <= 30 ? { tone: "gold", text: `RSI ${out.rsi14.toFixed(0)} — oversold territory` } : { tone: "blue", text: `RSI ${out.rsi14.toFixed(0)} — neutral range` });
  if (out.macdHist != null) notes.push(out.macdHist > 0 ? { tone: "green", text: "MACD above its signal line (momentum improving)" } : { tone: "red", text: "MACD below its signal line (momentum weakening)" });
  if (out.bbUpper != null && (last > out.bbUpper || last < out.bbLower)) notes.push({ tone: "gold", text: last > out.bbUpper ? "Trading above the upper Bollinger Band" : "Trading below the lower Bollinger Band" });
  const up = notes.filter((x) => x.tone === "green").length, down = notes.filter((x) => x.tone === "red").length;
  out.trend = !notes.length ? "not enough history" : up > down + 1 ? "uptrend" : down > up + 1 ? "downtrend" : "mixed";
  out.notes = notes;
  return out;
}

// ---------------------------------------------------------------- SABLE's best guess
// A rule-based lean (buy ↔ sell) from six indicators, with price levels sized to how much the asset normally moves,
// and a check of how that same rule would have done over the history supplied. Everything comes from past closes:
// it can't see news, and it is a best guess for the next one to three weeks, not a forecast or financial advice.
const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));
export const LEANS = [
  { at: 35, key: "buy", label: "Buy" }, { at: 12, key: "lean-buy", label: "Lean buy" },
  { at: -12, key: "wait", label: "Wait" }, { at: -35, key: "lean-sell", label: "Lean sell" }, { at: -Infinity, key: "sell", label: "Sell" },
];
export function signal(closes, { year = 365 } = {}) {
  const v = closes.filter((x) => Number.isFinite(x) && x > 0);
  if (v.length < 60) return null;
  const a = analyse(v, { year });
  if (a.sma50 == null || a.volatility30 == null) return null;
  const last = a.last, m = macd(v), hist = m.hist, prevHist = hist.at(-2);
  const b = bollinger(v), up = b.up.at(-1), lo = b.lo.at(-1);
  const parts = [];
  const add = (key, label, value, weight, text) => parts.push({ key, label, value: Math.round(clamp(value) * 100) / 100, weight, text });
  const d50 = (last / a.sma50 - 1) * 100;
  add("trend", "Price vs 50-day average", d50 / 5, 1.5, `${Math.abs(d50).toFixed(1)}% ${d50 >= 0 ? "above" : "below"} its 50-day average`);
  if (a.sma200 != null) {
    const d = (a.sma50 / a.sma200 - 1) * 100;
    add("long", "Long-term trend", d / 5, 1.5, `50-day average ${Math.abs(d).toFixed(1)}% ${d >= 0 ? "above" : "below"} the 200-day (${d >= 0 ? "uptrend" : "downtrend"})`);
  }
  if (a.macdHist != null && prevHist != null) {
    const rising = a.macdHist > prevHist;
    add("momentum", "Momentum (MACD)", a.macdHist > 0 ? (rising ? 1 : 0.5) : (rising ? -0.5 : -1), 1,
      `MACD ${a.macdHist > 0 ? "above" : "below"} its signal line and ${rising ? "improving" : "weakening"}`);
  }
  if (a.rsi14 != null) {
    const r = a.rsi14;
    add("rsi", "RSI 14", r <= 30 ? 1 : r >= 70 ? -1 : r < 45 ? 0.3 : r > 60 ? -0.3 : 0, 1,
      r <= 30 ? `RSI ${r.toFixed(0)}: oversold, bounces are common from here` : r >= 70 ? `RSI ${r.toFixed(0)}: overbought, pullbacks are common from here` : `RSI ${r.toFixed(0)}: neutral`);
  }
  if (up != null && up > lo) {
    const pb = (last - lo) / (up - lo);
    add("bands", "Bollinger position", pb < 0.05 ? 1 : pb > 0.95 ? -1 : (0.5 - pb) * 0.6, 0.5,
      pb < 0.05 ? "At or below the lower band (stretched down)" : pb > 0.95 ? "At or above the upper band (stretched up)" : `${Math.round(pb * 100)}% of the way up its Bollinger range`);
  }
  if (a.change.d30 != null) add("roc", "30-day change", a.change.d30 / 15, 1, `${a.change.d30 >= 0 ? "+" : ""}${a.change.d30.toFixed(1)}% over 30 days`);
  const W = parts.reduce((s, p) => s + p.weight, 0);
  const score = Math.round((parts.reduce((s, p) => s + p.value * p.weight, 0) / W) * 100);
  const lean = LEANS.find((l) => score >= l.at);
  const dir = Math.sign(score);
  const agree = dir ? parts.filter((p) => Math.sign(p.value) === dir).reduce((s, p) => s + p.weight, 0) / W : 0;
  const confidence = Math.abs(score) >= 50 && agree >= 0.75 ? "high" : Math.abs(score) >= 25 && agree >= 0.6 ? "medium" : "low";

  // Levels, sized by the typical daily move (30-day volatility) and anchored to recent swing lows/highs.
  const move = last * (a.volatility30 / 100) / Math.sqrt(year);
  const S = a.support != null && a.support > last - 8 * move ? a.support : last - 3 * move;
  const R = a.resistance != null && a.resistance < last + 8 * move ? a.resistance : last + 3 * move;
  let plan;
  if (score >= 12) {
    const buyLow = Math.max(S, last - 2 * move), stop = Math.max(Math.min(S, buyLow) - move, last - 4 * move);
    const target = Math.max(R, last + 1.5 * (last - stop));   // the nearest resistance, or at least 1.5× the risk
    plan = { buyZone: [buyLow, last], target, stop, reward: (target - last) / (last - stop) };
  } else if (score <= -12) {
    plan = { sellZone: [last, Math.min(R, last + 2 * move)], rebuy: S, invalidation: Math.max(R, last + 2 * move) + move };
  } else {
    plan = { buyBelow: S, sellAbove: R };
  }
  return { score, lean: lean.key, label: lean.label, confidence, agree: Math.round(agree * 100), parts, plan, move, last, horizon: year === 252 ? "1–2 weeks" : "1–3 weeks" };
}

/** How the same rule would have done on this history: at each past day, the lean it gave, then the price `horizon` points later. */
export function backtest(closes, { year = 365, horizon = year === 252 ? 10 : 14, step = 1 } = {}) {
  const v = closes.filter((x) => Number.isFinite(x) && x > 0);
  const buys = { n: 0, right: 0, sum: 0 }, sells = { n: 0, right: 0, sum: 0 }, all = { n: 0, up: 0, sum: 0 };
  for (let i = 59; i + horizon < v.length; i += step) {
    const s = signal(v.slice(0, i + 1), { year });
    if (!s) continue;
    const fwd = (v[i + horizon] / v[i] - 1) * 100;
    all.n++; all.sum += fwd; if (fwd > 0) all.up++;
    if (s.score >= 12) { buys.n++; buys.sum += fwd; if (fwd > 0) buys.right++; }
    else if (s.score <= -12) { sells.n++; sells.sum += fwd; if (fwd < 0) sells.right++; }
  }
  const rate = (x) => (x.n ? Math.round((x.right / x.n) * 100) : null), avg = (x) => (x.n ? Math.round((x.sum / x.n) * 10) / 10 : null);
  return { horizon, days: all.n,
    buy: { n: buys.n, hit: rate(buys), avg: avg(buys) }, sell: { n: sells.n, hit: rate(sells), avg: avg(sells) },
    base: { up: all.n ? Math.round((all.up / all.n) * 100) : null, avg: avg(all) } };
}

/** The signal plus its track record on this asset, with confidence lowered when the rule hasn't actually worked here. */
export function bestGuess(closes, { year = 365 } = {}) {
  const s = signal(closes, { year });
  if (!s) return null;
  const track = backtest(closes, { year });
  const side = s.score >= 12 ? "buy" : s.score <= -12 ? "sell" : null;
  const order = ["low", "medium", "high"];
  let confidence = s.confidence, note = "";
  if (side) {
    const t = track[side], base = side === "buy" ? track.base.up : track.base.up == null ? null : 100 - track.base.up;
    if (t.n < 15) { confidence = order[Math.min(order.indexOf(confidence), 1)]; note = `Only ${t.n} similar ${side} signals in this history, too few to judge how reliable it is.`; }
    const any = side === "buy" ? `the price rose over ${track.horizon} days from ${base}% of all days` : `the price fell over ${track.horizon} days from ${base}% of all days`;
    if (t.hit < 50) { confidence = "low"; note = `On this asset the ${side} signal was right only ${t.hit}% of the time over the past year (${t.n} signals), worse than a coin flip, so treat it lightly.`; }
    else if (base != null && t.hit <= base + 2) { confidence = "low"; note = `The ${side} signal was right ${t.hit}% of the time over the past year, but ${any}, so the signal itself added little.`; }
    else if (t.hit >= 60 && base != null && t.hit >= base + 8) note = `On this asset the ${side} signal was right ${t.hit}% of the time over the past year (${t.n} signals), against ${base}% for picking any day.`;
    else { confidence = order[Math.min(order.indexOf(confidence), 1)]; note = `On this asset the ${side} signal was right ${t.hit}% of the time over the past year (${t.n} signals), against ${base}% for picking any day: a small edge at best.`; }
  } else note = "The indicators disagree, so there's no clear edge either way right now. Waiting for a better price is the usual move.";
  return { ...s, rawConfidence: s.confidence, confidence, track, note };
}

/** Closes with the latest close replaced by the live price, so levels are measured from where the price is now.
 * Ignored when it's missing or implausible (more than 30% away from the last close). */
export function withLive(closes, live) {
  const v = closes.slice(), last = v.at(-1);
  if (Number.isFinite(live) && live > 0 && last && Math.abs(live / last - 1) < 0.3) v[v.length - 1] = live;
  return v;
}
