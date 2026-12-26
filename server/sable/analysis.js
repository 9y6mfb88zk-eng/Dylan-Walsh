// Market analysis worked out from stored daily prices: no AI, so the same data always gives the same answer and every
// figure can be checked. It describes the past and present. It doesn't predict, and says how little it can know.
import * as trading from "./trading.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const DAY = 86400_000, last = (a) => a.at(-1);
const quantile = (x, q) => { const s = [...x].sort((a, b) => a - b), i = (s.length - 1) * q, l = Math.floor(i); return s.length ? s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l) : null; };
const sd = (x) => { const m = x.reduce((a, b) => a + b, 0) / (x.length || 1); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1)); };

/** Change over a number of calendar days, whatever days the market trades. Null when the history is too short. */
export function change(bars, days) {
  const end = Date.parse(last(bars)[0]), want = end - days * DAY;
  let i = bars.length - 1; while (i >= 0 && Date.parse(bars[i][0]) > want) i--;
  return i < 0 || want - Date.parse(bars[i][0]) > 6 * DAY ? null : last(bars)[4] / bars[i][4] - 1;
}
/** Average true range: the usual size of a day's move. Needs real highs and lows. */
export function atr(bars, n = 14) {
  if (bars.length <= n || bars.slice(-n).every((b) => b[2] === b[3])) return null;
  const tr = bars.slice(1).map((b, i) => Math.max(b[2] - b[3], Math.abs(b[2] - bars[i][4]), Math.abs(b[3] - bars[i][4])));
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n; for (const t of tr.slice(n)) a = (a * (n - 1) + t) / n;
  return a;
}
/** Prices where the market turned before: local highs and lows of the last year, grouped when they are close together. */
export function levels(bars, { wing = 5, lookback = 365 } = {}) {
  const b = bars.slice(-lookback), price = last(bars)[4], pts = [];
  for (let i = wing; i < b.length - wing; i++) {
    const w = b.slice(i - wing, i + wing + 1);
    if (b[i][2] === Math.max(...w.map((x) => x[2]))) pts.push([b[i][2], b[i][0]]);
    if (b[i][3] === Math.min(...w.map((x) => x[3]))) pts.push([b[i][3], b[i][0]]);
  }
  pts.sort((a, c) => a[0] - c[0]);
  const width = Math.max(price * 0.004, (atr(bars) || price * sd(returns(b).slice(-60))) * 0.6), groups = [];
  for (const [p, d] of pts) { const g = last(groups); if (g && p - g.sum / g.n <= width) { g.sum += p; g.n++; if (d > g.last) g.last = d; } else groups.push({ sum: p, n: 1, last: d }); }
  const all = groups.map((g) => ({ price: g.sum / g.n, touches: g.n, last: g.last, distance: g.sum / g.n / price - 1 }));
  return { support: all.filter((g) => g.price < price).slice(-3).reverse(), resistance: all.filter((g) => g.price > price).slice(0, 3) };
}
const returns = (bars) => bars.slice(1).map((b, i) => b[4] / bars[i][4] - 1);

/** What happened after earlier days that looked like today. Matches are kept a full horizon apart so none is counted twice. */
export function similar(bars, { horizon = 20 } = {}) {
  const c = bars.map((b) => b[4]), s50 = trading.sma(c, 50), s200 = trading.sma(c, 200), r = trading.rsi(c, 14);
  const key = (i) => (s200[i] == null || r[i] == null ? null : [c[i] > s200[i], s50[i] > s200[i], r[i] < 30 ? 0 : r[i] < 50 ? 1 : r[i] < 70 ? 2 : 3].join());
  const now = key(c.length - 1); if (!now) return { horizon, count: 0, enough: false };
  const out = []; for (let i = 0; i < c.length - horizon; i++) if (key(i) === now) { out.push(c[i + horizon] / c[i] - 1); i += horizon - 1; }
  return { horizon, count: out.length, enough: out.length >= 8, median: quantile(out, 0.5), low: quantile(out, 0.1), high: quantile(out, 0.9), roseShare: out.length ? out.filter((x) => x > 0).length / out.length : null };
}

export function analyse(seriesId) {
  const s = trading.series(seriesId, { bars: true }), { bars } = s, c = bars.map((b) => b[4]), price = last(c), ret = returns(bars);
  const at = (n) => (c.length >= n ? last(trading.sma(c, n)) : null), sma20 = at(20), sma50 = at(50), sma200 = at(200), rsi14 = last(trading.rsi(c, 14));
  const year = bars.filter((b) => Date.parse(b[0]) > Date.parse(s.to) - 365 * DAY), span = (Date.parse(s.to) - Date.parse(s.from)) / DAY, perYear = ret.length / (span / 365.25);
  const vols = ret.map((_, i) => (i >= 19 ? sd(ret.slice(i - 19, i + 1)) * Math.sqrt(perYear) : null)).filter((x) => x != null), vol = last(vols);
  const high = Math.max(...year.map((b) => b[2])), low = Math.min(...year.map((b) => b[3])), up = [], down = [], pct = (x) => `${(Math.abs(x) * 100).toFixed(1)}%`;
  const say = (cond, yes, no) => (cond ? up : down).push(cond ? yes : no);
  if (sma200) say(price > sma200, `Price is ${pct(price / sma200 - 1)} above its 200-day average`, `Price is ${pct(price / sma200 - 1)} below its 200-day average`);
  if (sma50 && sma200) say(sma50 > sma200, "The 50-day average is above the 200-day average", "The 50-day average is below the 200-day average");
  if (sma50) say(price > sma50, "Price is above its 50-day average", "Price is below its 50-day average");
  const m = change(bars, 90); if (m != null) say(m > 0, `Up ${pct(m)} over 90 days`, `Down ${pct(m)} over 90 days`);
  const n = up.length + down.length, bias = !n ? "unclear" : up.length / n >= 0.75 ? "bullish" : down.length / n >= 0.75 ? "bearish" : "mixed";
  const notes = [];
  if (rsi14 >= 70) notes.push(`RSI is ${rsi14.toFixed(0)}: it has risen quickly, which can mean stretched rather than strong`);
  if (rsi14 <= 30) notes.push(`RSI is ${rsi14.toFixed(0)}: it has fallen quickly, which can mean stretched rather than finished falling`);
  const sim = similar(bars), rank = vols.filter((v) => v <= vol).length / vols.length;
  const limits = ["This describes what prices have already done. It can't tell you what they will do next."];
  if (s.freshness.state === "outdated") limits.unshift(`The prices stop on ${s.to}. Refresh them before relying on this.`);
  if (s.source === "synthetic") limits.unshift("This is made-up test data, not a real market.");
  if (!sma200) limits.push(`Only ${c.length} days are stored, too few for a 200-day average.`);
  if (s.source === "ecb") limits.push("One rate a day, so swings within a day aren't visible.");
  if (!sim.enough) limits.push(`Only ${sim.count} earlier period${sim.count === 1 ? "" : "s"} looked like this one: too few to learn from.`);
  if (s.missing.count) limits.push(`${s.missing.count} days are missing from the source.`);
  return {
    seriesId: s.id, symbol: s.symbol, name: s.name, currency: s.currency, close: price, closeDate: s.to,
    data: { source: s.sourceLabel, type: s.source === "synthetic" ? "Made-up daily prices" : "Historical daily closes, not live", from: s.from, to: s.to, days: s.count, loadedAt: s.fetchedAt, freshness: s.freshness, missing: s.missing.count },
    change: { day: change(bars, 1), week: change(bars, 7), month: change(bars, 30), quarter: m, year: change(bars, 365) },
    indicators: { sma20, sma50, sma200, rsi14, atr14: atr(bars), volatility: vol, volatilityRank: rank, high52: high, low52: low, belowHigh: price / high - 1 },
    levels: levels(bars), reading: { bias, for: up, against: down, notes }, similar: sim,
    method: ["Averages of 20, 50 and 200 daily closes", "RSI over 14 days", "Average true range over 14 days", "Volatility: 20 days of returns, scaled to a year", "Levels: turning points of the last year, grouped when close together", "Similar periods: same side of the 200-day average, same order of averages, same RSI band"],
    assumptions: ["Each signal counts the same. Three quarters must agree before the reading is called bullish or bearish.", "Daily closes are treated as tradable prices."],
    risks: [`On 1 day in 20 the price moved by more than ${pct(quantile(ret.map(Math.abs), 0.95))}.`, `Its largest one-day fall here was ${pct(Math.min(...ret))}.`, "News, thin trading and outages can move prices past any level or stop."],
    confidence: s.freshness.state === "outdated" || s.source === "synthetic" || c.length < 250 ? "low" : "limited", limits,
  };
}

/** The arithmetic of a trade you are only thinking about, and how often past prices reached a stop that far away. */
export function tradeRisk({ seriesId, side = "long", entry, stop, target = null, account = null, riskPct = 1, days = 20 }) {
  const s = trading.series(seriesId, { bars: true }), num = (v) => (v === "" || v == null ? null : Number(v)); entry = num(entry) ?? s.last; stop = num(stop); target = num(target); account = num(account); riskPct = num(riskPct) ?? 1;
  days = Math.max(1, Math.min(120, Math.round(Number(days) || 20)));
  if (!["long", "short"].includes(side)) throw bad("Choose long or short.");
  if (![entry, stop].every((x) => Number.isFinite(x) && x > 0)) throw bad("Give an entry price and a stop price above zero.");
  const dir = side === "long" ? 1 : -1, risk = (entry - stop) * dir;
  if (risk <= 0) throw bad(`For a ${side} trade the stop must be ${side === "long" ? "below" : "above"} the entry price.`);
  if (target != null && !((target - entry) * dir > 0)) throw bad(`For a ${side} trade the target must be ${side === "long" ? "above" : "below"} the entry price.`);
  if (account != null && !(account > 0)) throw bad("The account value must be above zero.");
  if (!(riskPct > 0 && riskPct <= 100)) throw bad("The share to risk must be between 0 and 100%.");
  const away = risk / entry, gain = target == null ? null : Math.abs(target / entry - 1), b = s.bars; let n = 0, stopped = 0, reached = 0;
  for (let i = 0; i + days < b.length; i++) {
    const p = b[i][4]; let hit = null;
    for (let j = i + 1; j <= i + days && !hit; j++) { const adverse = side === "long" ? 1 - b[j][3] / p : b[j][2] / p - 1, good = side === "long" ? b[j][2] / p - 1 : 1 - b[j][3] / p; if (adverse >= away) hit = "stop"; else if (gain != null && good >= gain) hit = "target"; }
    n++; if (hit === "stop") stopped++; if (hit === "target") reached++;
  }
  const reward = gain == null ? null : gain / away, a = atr(b), size = account ? trading.positionSize({ account, riskPct, entry: side === "long" ? entry : stop, stop: side === "long" ? stop : entry }) : null;
  const quantity = size?.quantity ?? null, warnings = [];
  if (a && risk < a) warnings.push(`The stop is closer than an ordinary day's move (${a.toPrecision(4)}), so normal movement could trigger it.`);
  if (reward != null && reward < 1) warnings.push("The possible loss is larger than the possible gain.");
  if (quantity && quantity * entry > account) warnings.push("That position is worth more than the account, so it would need borrowed money.");
  if (side === "short") warnings.push("A short position can lose more than its full value, because prices have no upper limit.");
  if (s.freshness.state === "outdated") warnings.push(`Based on prices that stop on ${s.to}.`);
  if (s.source === "synthetic") warnings.push("Based on made-up test data.");
  return { symbol: s.symbol, currency: s.currency, side, entry, stop, target, stopDistance: away, targetDistance: gain, rewardToRisk: reward, winsNeeded: reward == null ? null : 1 / (1 + reward), atrs: a ? risk / a : null, quantity, positionValue: quantity ? quantity * entry : null, lossAtStop: quantity ? quantity * risk : null,
    history: { days, periods: n, stopFirst: n ? stopped / n : null, targetFirst: n && gain != null ? reached / n : null, neither: n ? (n - stopped - reached) / n : null }, warnings, source: s.sourceLabel, dataTo: s.to,
    note: `In every ${days}-day stretch of the stored prices, SABLE counted whether the stop or the target came first. When both fell on one day the stop is assumed. This is a count of the past, not a probability for the future, and it leaves out fees.` };
}

/** One line per real market you follow: the raw material of a briefing. */
export function briefing() {
  const all = trading.allSeries().filter((s) => s.source !== "synthetic").map((s) => analyse(s.id));
  return { at: new Date().toISOString(), markets: all.map((a) => ({ seriesId: a.seriesId, symbol: a.symbol, name: a.name, currency: a.currency, close: a.close, closeDate: a.closeDate, freshness: a.data.freshness, change: a.change, bias: a.reading.bias, rsi: a.indicators.rsi14, volatilityRank: a.indicators.volatilityRank, support: a.levels.support[0] || null, resistance: a.levels.resistance[0] || null, notes: a.reading.notes })), source: "Worked out by SABLE from stored historical daily closes. Not live, and not advice." };
}
