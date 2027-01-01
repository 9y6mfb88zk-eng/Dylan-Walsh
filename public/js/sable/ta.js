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
