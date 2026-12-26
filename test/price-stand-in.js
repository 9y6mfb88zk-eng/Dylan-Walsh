// Stand-ins for the two public price sources, answering in the documented shapes of the real ones. Set mode to
// "ok", "limited" (too many requests), "junk" (an answer that isn't price data) or "down" (no answer at all).
import http from "node:http";

const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10), weekday = (t) => ![0, 6].includes(new Date(t).getUTCDay());
export async function startPrices(over = {}) {
  const prices = { mode: "ok", hits: [], tickerAt: null, candle: () => [90, 120, 100, 110, 5], latestDay: () => { let t = Date.now() - DAY; while (!weekday(t)) t -= DAY; return iso(t); }, ...over };
  const server = http.createServer((req, res) => {
    prices.hits.push(req.url); const u = new URL(req.url, "http://x"), send = (v, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
    if (prices.mode === "down") return req.socket.destroy();
    if (prices.mode === "limited") return send({ message: "slow down" }, 429);
    if (prices.mode === "junk") return send({ message: "maintenance" });
    if (u.pathname.endsWith("/ticker")) return send({ price: "110.5", time: prices.tickerAt || new Date().toISOString() });
    if (u.pathname.endsWith("/latest")) return send({ base: "GBP", date: prices.latestDay(), rates: { [u.searchParams.get("symbols")]: 1.25 } });
    if (u.pathname.endsWith("/candles")) { const out = [], a = Date.parse(u.searchParams.get("start")), b = Date.parse(u.searchParams.get("end")); for (let t = Math.floor(b / DAY) * DAY; t >= a; t -= DAY) out.push([t / 1000, ...prices.candle(t)]); return send(out.slice(0, 300)); }
    const from = Date.parse(u.pathname.split("/").pop().replace("..", "")), rates = {}; for (let t = from; t < Date.now(); t += DAY) if (weekday(t)) rates[iso(t)] = { [u.searchParams.get("symbols")]: 1.25 };
    send({ base: u.searchParams.get("base"), rates });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${server.address().port}`;
  return Object.assign(prices, { env: { COINBASE_URL: base, FRANKFURTER_URL: `${base}/v1` }, close: () => server.close() });
}
