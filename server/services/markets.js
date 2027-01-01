// Trading Lab market data — read-only, on request, from free public sources. SABLE never places trades.
//
//   Crypto: CoinGecko public API (no key; prices in GBP/USD, 24 h change, daily history).
//   Currencies: Frankfurter (European Central Bank reference rates; published once per working day, no key).
//
// Nothing is fetched in the background: data is requested when the Trading Lab is opened or refreshed, and cached
// briefly so switching back and forth doesn't repeat requests. If a source fails, the error is shown — no value is
// ever estimated or filled in.
import { config } from "../config.js";
import { kvGet, kvSet } from "../db.js";
import { timed } from "./diagnostics.js";

const CG = () => (process.env.COINGECKO_BASE || "https://api.coingecko.com/api/v3").replace(/\/$/, "");
const FX = () => (process.env.FRANKFURTER_BASE || "https://api.frankfurter.dev/v1").replace(/\/$/, "");
const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v;
  const v = await fn();
  cache.set(key, { at: Date.now(), v });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return v;
}
async function getJson(source, url) {
  return timed(source, { url: url.replace(/\?.*/, "") }, async () => {
    const name = source === "coingecko" ? "CoinGecko" : "Frankfurter";
    let r;
    try { r = await fetch(url, { headers: { accept: "application/json", "user-agent": "SABLE-OS (personal assistant)" }, signal: AbortSignal.timeout(12000) }); }
    catch (e) { throw bad(e.name === "TimeoutError" ? `${name} didn't respond in time.` : `Couldn't reach ${name} — check the internet connection.`, 502); }
    if (r.status === 429) throw bad(`${source === "coingecko" ? "CoinGecko" : "Frankfurter"} is rate-limiting requests — try again in a minute.`, 503);
    if (!r.ok) throw bad(`${source === "coingecko" ? "CoinGecko" : "Frankfurter"} returned HTTP ${r.status}.`, 502);
    return r.json();
  });
}

export const DEFAULT_WATCH = [
  { type: "crypto", id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { type: "crypto", id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { type: "crypto", id: "solana", symbol: "SOL", name: "Solana" },
  { type: "fx", id: "GBP/USD", symbol: "GBP/USD", name: "Pound / US dollar" },
  { type: "fx", id: "EUR/GBP", symbol: "EUR/GBP", name: "Euro / Pound" },
];
export const watchlist = {
  get: () => kvGet("markets.watchlist", DEFAULT_WATCH),
  set(list) {
    const clean = (Array.isArray(list) ? list : []).filter((a) => a && ["crypto", "fx"].includes(a.type) && a.id).slice(0, 24)
      .map((a) => ({ type: a.type, id: String(a.id).slice(0, 60), symbol: String(a.symbol || a.id).slice(0, 16).toUpperCase(), name: String(a.name || a.id).slice(0, 60) }));
    kvSet("markets.watchlist", clean);
    return clean;
  },
};
const FX_RE = /^([A-Z]{3})\/([A-Z]{3})$/;

/** Current quotes for a list of assets. Each quote carries its source and the time the source published it. */
export async function quotes(assets = watchlist.get()) {
  const crypto = assets.filter((a) => a.type === "crypto"), fx = assets.filter((a) => a.type === "fx" && FX_RE.test(a.id));
  const out = [], errors = [];
  if (crypto.length) {
    try {
      const ids = crypto.map((a) => a.id).join(",");
      const j = await cached(`cg:p:${ids}`, 60_000, () => getJson("coingecko", `${CG()}/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=gbp,usd&include_24hr_change=true&include_market_cap=true&include_last_updated_at=true`));
      for (const a of crypto) {
        const q = j[a.id];
        if (!q) { errors.push(`${a.name}: not found on CoinGecko`); continue; }
        out.push({ ...a, price: q.gbp, priceUsd: q.usd, currency: "GBP", change24h: q.gbp_24h_change ?? null, marketCap: q.gbp_market_cap ?? null, asOf: q.last_updated_at ? new Date(q.last_updated_at * 1000).toISOString() : null, source: "CoinGecko" });
      }
    } catch (e) { errors.push(`Crypto prices: ${e.message}`); }
  }
  for (const a of fx) {
    try {
      const [, base, quote] = a.id.match(FX_RE);
      const end = new Date(); const start = new Date(end - 10 * 86400_000);
      const j = await cached(`fx:q:${a.id}`, 30 * 60_000, () => getJson("frankfurter", `${FX()}/${start.toISOString().slice(0, 10)}..?from=${base}&to=${quote}`));
      const days = Object.keys(j.rates || {}).sort();
      if (!days.length) throw bad("no rates published");
      const last = j.rates[days.at(-1)][quote], prev = days.length > 1 ? j.rates[days.at(-2)][quote] : null;
      out.push({ ...a, price: last, currency: quote, change24h: prev ? ((last - prev) / prev) * 100 : null, changeLabel: "since previous ECB fixing", asOf: `${days.at(-1)}T16:00:00+01:00`, source: "European Central Bank via Frankfurter" });
    } catch (e) { errors.push(`${a.symbol}: ${e.message}`); }
  }
  return { quotes: out, errors, fetchedAt: new Date().toISOString() };
}

/** Daily history for one asset: [{ t: ISO date, v: close }]. */
export async function history(asset, days = 180) {
  days = Math.max(7, Math.min(365, Number(days) || 180));
  if (asset.type === "crypto") {
    const j = await cached(`cg:h:${asset.id}:${days}`, 15 * 60_000, () => getJson("coingecko", `${CG()}/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=gbp&days=${days}&interval=daily`));
    const pts = (j.prices || []).map(([ms, v]) => ({ t: new Date(ms).toISOString().slice(0, 10), v }));
    // CoinGecko appends the live price as a last point on the current day: keep one point per day (the latest).
    const byDay = new Map(); for (const p of pts) byDay.set(p.t, p.v);
    return { asset, currency: "GBP", points: [...byDay].map(([t, v]) => ({ t, v })), source: "CoinGecko", interval: "daily" };
  }
  const m = String(asset.id).match(FX_RE); if (!m) throw bad("Currency pairs look like GBP/USD.");
  const start = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const j = await cached(`fx:h:${asset.id}:${days}`, 60 * 60_000, () => getJson("frankfurter", `${FX()}/${start}..?from=${m[1]}&to=${m[2]}`));
  return { asset, currency: m[2], points: Object.keys(j.rates || {}).sort().map((t) => ({ t, v: j.rates[t][m[2]] })), source: "European Central Bank via Frankfurter", interval: "working days" };
}

/** Find a crypto asset by name or symbol (CoinGecko search). */
export async function search(q) {
  q = String(q || "").trim().slice(0, 40);
  if (q.length < 2) return [];
  const fx = q.toUpperCase().replace(/\s+/g, "").match(/^([A-Z]{3})\/?([A-Z]{3})$/);
  const out = fx ? [{ type: "fx", id: `${fx[1]}/${fx[2]}`, symbol: `${fx[1]}/${fx[2]}`, name: `${fx[1]} / ${fx[2]}` }] : [];
  try {
    const j = await cached(`cg:s:${q.toLowerCase()}`, 60 * 60_000, () => getJson("coingecko", `${CG()}/search?query=${encodeURIComponent(q)}`));
    // Established coins first (by market-cap rank), then unranked look-alike tokens, which CoinGecko mixes in freely.
    const coins = (j.coins || []).map((c) => ({ type: "crypto", id: c.id, symbol: String(c.symbol || "").toUpperCase(), name: c.name, rank: c.market_cap_rank ?? null }));
    coins.sort((x, y) => (x.rank ?? 1e9) - (y.rank ?? 1e9));
    out.push(...coins.slice(0, 8));
  } catch (e) { if (!out.length) throw e; }
  return out;
}
void config;
