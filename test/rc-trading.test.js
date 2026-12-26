// Prices, backtests and money, checked by value: what is stored and shown equals what the source sent or the owner typed,
// a failing source never costs the prices already stored, and a test on past prices can't see its own future.
// Runs against stand-ins for the two public price sources, whose every answer is known here.
import { test, before, after, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { startServer, Device } from "./helpers.js";
import { startMock } from "./mock-upstream.js";

const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10), weekday = (d) => ![0, 6].includes(new Date(d).getUTCDay());
/** Different every day, to the penny, so a shifted, repeated or rounded value can't pass. */
const candle = (d) => { const k = Date.parse(d) / DAY, c = +(60_000 + 9000 * Math.sin(k / 40) + (k * 7919 % 997) / 3).toFixed(2), o = +(c * 0.991).toFixed(2); return { o, h: +(Math.max(o, c) * 1.001).toFixed(2), l: +(Math.min(o, c) * 0.999).toFixed(2), c, v: k % 50 + 1 }; };
const rate = (d) => { const k = Date.parse(d) / DAY; return +(1.27 + 0.05 * Math.sin(k / 60) + (k * 31 % 17) / 5000).toFixed(4); };
const src = { mode: "ok", behind: 0, skip: new Set() };
const web = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"), send = (v, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(typeof v === "string" ? v : JSON.stringify(v)); }, fx = u.pathname.startsWith("/v1"), sym = u.searchParams.get("symbols"), end = Date.now() - src.behind * DAY;
  if (src.mode === "down") return q.socket.destroy();
  if (src.mode === "silent") return;
  if (src.mode === "refused") return send({ message: "slow down" }, 429);
  if (src.mode === "error") return send("oops", 500);
  if (src.mode === "page") return send("<html>maintenance</html>");
  if (src.mode === "shape") return send(fx ? { rates: { nonsense: { [sym]: 1.2 }, "2026-99-99": { [sym]: 1.2 } } } : [null, { a: 1 }, ["x"]]);
  if (src.mode === "zeros" || src.mode === "blanks") { const z = src.mode === "zeros" ? 0 : null, d = [1, 2, 3, 4, 5].map((i) => Date.now() - i * DAY); return send(fx ? { rates: Object.fromEntries(d.map((t) => [iso(t), { [sym]: z }])) } : d.map((t) => [Math.floor(t / DAY) * 86400, z, z, z, z, z])); }
  if (u.pathname.endsWith("/ticker")) return send({ price: "61234.56", time: new Date().toISOString() });
  if (u.pathname.endsWith("/latest")) { let t = end - DAY; while (!weekday(t)) t -= DAY; return send({ date: iso(t), rates: { [sym]: rate(iso(t)) } }); }
  if (fx) { const rates = {}; for (let t = Date.parse(u.pathname.split("/").pop().replace("..", "")); t < end - DAY; t += DAY) if (weekday(t) && !src.skip.has(iso(t))) rates[iso(t)] = { [sym]: rate(iso(t)) }; return send({ rates }); }
  const out = [], a = Date.parse(u.searchParams.get("start")), b = Math.min(end, Date.parse(u.searchParams.get("end")));
  for (let t = Math.floor(b / DAY) * DAY; t >= a; t -= DAY) if (!src.skip.has(iso(t))) { const x = candle(iso(t)); out.push([t / 1000, x.l, x.h, x.o, x.c, x.v]); }
  send(out);
});
// Looked for before any test is registered: the runner may otherwise finish, and close the stand-ins, while this waits.
let chromium = null; try { ({ chromium } = createRequire(import.meta.url)("playwright")); await (await chromium.launch()).close(); } catch { chromium = null; }
let trading, analysis, money, finance, records, db, updateSettings, time;
before(async () => {
  await new Promise((r) => web.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${web.address().port}`;
  Object.assign(process.env, { COINBASE_URL: base, FRANKFURTER_URL: `${base}/v1`, JARVIS_MARKET_REFRESH: "false", JARVIS_TZ: "Europe/London", JARVIS_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-rc-trading-")) }); delete process.env.ANTHROPIC_API_KEY;
  trading = await import("../server/sable/trading.js"); analysis = await import("../server/sable/analysis.js"); money = await import("../server/services/money.js"); finance = await import("../server/finance/service.js"); records = await import("../server/services/records.js"); time = await import("../server/services/time.js"); ({ db, updateSettings } = await import("../server/db.js"));
});
afterEach(() => { mock.restoreAll(); Object.assign(src, { mode: "ok", behind: 0, skip: new Set() }); });
after(() => { web.closeAllConnections(); web.close(); });
const stored = (id) => trading.series(id, { bars: true });

test("Bitcoin and the pound: every stored day equals the source's figure for that day, first load and refresh alike", async () => {
  src.behind = 6; src.skip = new Set([iso(Date.now() - 20 * DAY)]);
  const check = (s) => { for (const b of s.bars) { const x = candle(b[0]), r = rate(b[0]); assert.deepEqual(b.slice(1), s.source === "coinbase" ? [x.o, x.h, x.l, x.c, x.v] : [r, r, r, r, 0], `${s.symbol} ${b[0]}`); } assert.equal(s.last, s.source === "coinbase" ? candle(s.to).c : rate(s.to)); };
  const btc = await trading.fetchSeries("BTC-USD"), fx = await trading.fetchSeries("GBP/USD"); for (const s of [btc, fx]) { check(stored(s.id)); assert.equal(s.freshness.state, "outdated"); assert.match(s.freshness.text, new RegExp(`ends ${s.to}`)); assert.equal(s.kind, "historical"); }
  assert.equal(btc.missing.count, 1, "a day the source left out is reported"); assert.deepEqual(btc.missing.days, [...src.skip]); assert.ok(!stored(btc.id).bars.some((b) => src.skip.has(b[0])), "and never filled in");
  src.behind = 0; src.skip = new Set(); await trading.fetchSeries("BTC-USD", { days: 66 }); await trading.fetchSeries("GBP/USD", { days: 66 });
  for (const s of [btc, fx]) { const n = stored(s.id); check(n); assert.equal(n.from, s.from, "no history lost"); assert.equal(n.freshness.state, "current"); assert.equal(n.missing.count, 0, "the missing day is filled in once the source has it"); const a = analysis.analyse(s.id); assert.equal(a.close, n.last); assert.equal(a.closeDate, n.to); assert.match(a.data.type, /not live/); }
});
test("a source that refuses, fails, hangs or sends nonsense: a plain message, the old prices with their date, and a retry that works", async () => {
  const timeout = AbortSignal.timeout.bind(AbortSignal); mock.method(AbortSignal, "timeout", (ms) => { assert.ok(ms <= 30_000); return timeout(150); });
  const ids = trading.allSeries().map((s) => [s.id, s.symbol]);
  for (const mode of ["refused", "error", "page", "shape", "blanks", "zeros", "down", "silent"]) for (const [id, symbol] of ids) {
    const was = stored(id); src.mode = mode; await assert.rejects(() => trading.fetchSeries(symbol, { days: 60 }), (e) => { assert.ok(e.status >= 500 && e.expose, `${mode} ${symbol}: ${e.message}`); assert.match(e.message, /^The data provider /); return true; }, `${mode} ${symbol}`);
    const now = stored(id); assert.deepEqual(now.bars, was.bars, `${mode} ${symbol}`); assert.equal(now.to, was.to); assert.match(now.freshness.error, /^The data provider /); assert.equal(now.fetchedAt, was.fetchedAt, "not called newly loaded");
    src.mode = "ok"; assert.equal((await trading.fetchSeries(symbol, { days: 60 })).freshness.error, null, `${mode} ${symbol}: trying again works`);
  }
  src.mode = "zeros"; await assert.rejects(() => trading.fetchSeries("ETH-USD")); assert.ok(!trading.allSeries().some((s) => s.symbol === "ETH-USD"), "nothing is made up for a market never loaded");
});
test("a backtest can't see its own future, pays its costs, and gives the same answer twice", () => {
  const bars = stored(trading.allSeries().find((s) => s.symbol === "BTC-USD").id).bars, cut = 500, costs = { feeBps: 10, spreadBps: 5, slippageBps: 5 }, up = 1 + (5 / 2 + 5) / 1e4, down = 2 - up;
  for (const kind of ["sma_cross", "rsi_reversion", "breakout"]) {
    const a = trading.backtest(bars, kind, {}, costs); assert.deepEqual(a, trading.backtest(bars, kind, {}, costs)); assert.ok(a.all.tradeCount > 0, kind);
    // Trades happen at the open of the day after the signal, made worse by the spread and slippage.
    for (const t of a.trades) { assert.ok(Math.abs(t.entryPrice / (bars.find((b) => b[0] === t.entry)[1] * up) - 1) < 1e-9); if (t.why === "Signal") assert.ok(Math.abs(t.exitPrice / (bars.find((b) => b[0] === t.exit)[1] * down) - 1) < 1e-9); }
    // Change everything from one day's close on: nothing up to and including that day's trades may differ.
    const other = bars.map((b, i) => (i < cut ? b : i === cut ? [b[0], b[1], Math.max(b[2], b[4] * 3), b[3], b[4] * 3, b[5]] : [b[0], ...b.slice(1, 5).map((x) => x * (3 + i % 5)), b[5]])), z = trading.backtest(other, kind, {}, costs), day = bars[cut][0];
    const upTo = (r) => r.trades.flatMap((t) => [["in", t.entry, t.entryPrice], ...(t.why === "Signal" ? [["out", t.exit, t.exitPrice]] : [])]).filter((x) => x[1] <= day); assert.deepEqual(upTo(z), upTo(a), kind); assert.deepEqual(z.equity.slice(0, cut), a.equity.slice(0, cut), kind);
    const free = trading.backtest(bars, kind, {}, { feeBps: 0, spreadBps: 0, slippageBps: 0 }); assert.ok(free.all.totalReturn > a.all.totalReturn, "costs make the result worse"); assert.ok(a.all.fees > 0 && free.all.fees === 0); assert.ok(free.warnings.some((w) => /real results would be worse/.test(w)));
  }
  assert.deepEqual([trading.cleanCosts().feeBps, trading.cleanCosts().slippageBps], [10, 5], "costs are on unless switched off");
});
test("nothing in the Trading Lab can reach a broker", async () => {
  const files = ["trading.js", "analysis.js"].map((f) => fs.readFileSync(new URL(`../server/sable/${f}`, import.meta.url), "utf8")).join("\n"), urls = [...files.matchAll(/https?:\/\/[^\s"'`/]+/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(urls)].sort(), ["https://api.exchange.coinbase.com", "https://api.frankfurter.dev"]); assert.equal((files.match(/fetch\(/g) || []).length, 1, "one request function"); assert.doesNotMatch(files, /method:\s*["'](POST|PUT|DELETE)|authorization|api[-_]?key/i, "and it only reads, signed in to nothing");
});

test("money recorded for today counts today, whatever the hour, and each day stays in its own month", () => {
  updateSettings({ timezone: "Pacific/Auckland" });   // noon in London is already tomorrow there
  const today = time.localDate(), t = money.addManualTransaction({ amount: 1250, description: "Lunch", category: "food", date: today }); assert.ok(Date.parse(t.created) <= Date.now(), "not in the future"); assert.equal(time.localDate(new Date(t.created)), today);
  assert.equal(money.report().history.at(-1).spent, 1250);
  const old = money.addManualTransaction({ amount: 3005, description: "Train", category: "transport", date: "2026-07-31" }); assert.equal(time.localDate(new Date(old.created)), "2026-07-31", "the last day of a month is not moved into the next one");
  assert.throws(() => money.addManualTransaction({ amount: 1, date: "2026-02-31" }), /Invalid date/); assert.throws(() => money.addManualTransaction({ amount: 1, date: "soon" }), /Invalid date/);
  updateSettings({ timezone: "Europe/London" }); for (const x of [t, old]) money.removeManualTransaction(x.id);
});
test("with no bank, or none shared, balances are unknown rather than zero", () => {
  assert.equal(finance.overview().accounts.length, 0); assert.equal(finance.position().connected, false); assert.equal(money.report().netWorth, null); assert.equal(money.report().averages.spent, null);
  const c = db.prepare("INSERT INTO connections (provider, status) VALUES ('monzo', 'active')").run().lastInsertRowid; db.prepare("INSERT INTO fin_accounts (id, connection_id, name, type, balance, shared) VALUES ('a1', ?, 'Current', 'current', 50000, 1)").run(c);
  assert.equal(money.report().netWorth.total, 50000); finance.setShared("a1", false); assert.equal(money.report().netWorth, null); assert.equal(finance.position().connected, false); db.prepare("DELETE FROM connections WHERE id = ?").run(c); db.prepare("DELETE FROM fin_accounts WHERE id = 'a1'").run();
});
test("a one-off payment needs its date and a budget must be an amount", () => {
  assert.throws(() => finance.saveBill({ name: "Sofa", amount: 40000, frequency: "once" }), /date/); const b = finance.saveBill({ name: "Sofa", amount: 40000, frequency: "once", date: time.localDate() }); assert.equal(finance.position().commitments.total, 40000); finance.removeBill(b.id);
  for (const x of ["lots", -5, Infinity]) assert.throws(() => finance.setBudget("food", x), /amount/); finance.setBudget("food", 20000); assert.equal(finance.overview().budgets.food, 20000); finance.setBudget("food", null); assert.equal(finance.overview().budgets.food, undefined);
});

// ---------------------------------------------------------------- What the owner sees, in a real browser, before and after a restart
test("the pages show the source's figures with date and source, and money recorded by hand adds up after a restart", { skip: chromium ? false : "no browser on this computer", timeout: 180_000 }, async () => {
  const up = await startMock(), env = { JARVIS_TZ: "Europe/London", COINBASE_URL: process.env.COINBASE_URL, FRANKFURTER_URL: process.env.FRANKFURTER_URL }; let srv = await startServer(up, env); const { port, dataDir } = srv, browser = await chromium.launch();
  try {
    const me = new Device(srv.base); assert.equal((await me.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery", deviceName: "PC" } })).status, 201);
    src.behind = 4; for (const symbol of ["BTC-USD", "GBP/USD"]) assert.equal((await me.call("/api/trading/series/fetch", { method: "POST", body: { symbol } })).status, 200); src.behind = 0; src.mode = "down";
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" })).newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.setDefaultTimeout(30_000);
    const open = async (q) => { const [name, value] = me.cookie.split("="); await page.context().addCookies([{ name, value, url: srv.base }]); await page.goto(`${srv.base}/?${q}`); await page.waitForSelector("#view h2.title", { state: "attached" }); await page.waitForSelector(".boot2", { state: "detached" }); };
    const shows = (sel, ...texts) => page.waitForFunction(([s, t]) => { const x = document.querySelector(s)?.innerText || ""; return t.every((y) => x.includes(y)); }, [sel, texts]).catch(async () => assert.fail(`${sel} should show ${texts.join(" and ")}: ${(await page.locator(sel).first().innerText().catch(() => "missing")).slice(0, 600)}`));
    const S = (await me.call("/api/trading/series")).data, long = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }), figure = (s) => (s.source === "coinbase" ? candle(s.to).c.toLocaleString("en-GB", { minimumFractionDigits: 2 }) : rate(s.to).toFixed(4));
    await open("tab=trading");
    for (const s of S) {
      await shows(".tape", s.symbol, figure(s), `close, ${long(s.to)}`); await page.locator(".tape button", { hasText: s.symbol }).click(); await shows("#tz", `Closed at ${figure(s)} USD on ${long(s.to)}`, s.sourceLabel, "Historical", `Outdated: ends ${s.to}`);
      await page.locator("#tc details summary").click(); await page.waitForSelector("#tc tbody tr"); const rows = await page.locator("#tc tbody tr").evaluateAll((l) => l.map((r) => [...r.children].map((c) => c.textContent)));
      const want = (await me.call(`/api/trading/series/${s.id}`)).data.bars.filter((b) => Date.parse(b[0]) >= Date.parse(s.to) - 365 * DAY).map((b) => [long(b[0]), figure({ ...s, to: b[0] })]); assert.deepEqual(rows, want, `${s.symbol}: the chart's own figures`);
    }
    await page.click("#rfO"); await shows("#tz", "The last refresh", "The data provider couldn't be reached", "The prices shown are the ones stored before", `on ${long(S.find((s) => s.symbol === "GBP/USD").to)}`); assert.equal(await page.locator("#lq .ptag.live").count(), 0);
    src.mode = "ok"; await page.click("#rfO"); await shows("#tz", "Up to date"); assert.ok(!(await page.locator("#tz").innerText()).includes("last refresh"));
    // Money typed in by hand has its pages without a bank, and no balance is shown.
    for (const [amount, description, category, income] of [[1250, "Lunch", "food"], [10, "Mint", "shopping"], [20, "Gum", "shopping"], [123456, "Wages", "income", true]]) assert.equal((await me.call("/api/finance/manual", { method: "POST", body: { amount, description, category, income } })).status, 201);
    for (const [name, balance] of [["Card", 50010], ["Loan", 9995]]) assert.equal((await me.call("/api/debts", { method: "POST", body: { name, balance, apr: 0, min_payment: 1000 } })).status, 201);
    await srv.stop(); srv = await startServer(up, { ...env, JARVIS_DATA_DIR: dataDir }, port); await open("tab=money");
    await shows("#finExtra", "Total owed", "£600.05"); await page.click('[data-fv="transactions"]'); await shows("#fin", "recorded by hand", "4 transactions", "£1,234.56 in, £12.80 out"); await page.click('[data-fv="spending"]'); await shows("#fin", "£12.80", "£12.50", "£0.30");
    await page.click('[data-fv="income"]'); await shows("#fin", "£1,234.56", "+£1,221.76"); await page.click('[data-fv="savings"]'); await shows("#fin", "never guesses a balance"); assert.doesNotMatch(await page.locator("#fin").innerText(), /£/); assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.stop(); up.server.close(); }
});
