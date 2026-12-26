// Final checks on money and the Trading Lab: every figure says where it comes from, subscriptions show their next payment and
// monthly total, projects have budgets with what is spent so far, and prices are always historical, delayed or live by name.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { startMock } from "./mock-upstream.js";
import { startPrices } from "./price-stand-in.js";
import { startServer, Device } from "./helpers.js";

const DAY = 864e5, SHOTS = process.env.SHOTS;
let chromium = null; try { ({ chromium } = createRequire(import.meta.url)("playwright")); await (await chromium.launch()).close(); } catch { chromium = null; }
let up, prices, srv, me, revenue, engine, trading, time;
const send = (p, body = {}, method = "POST") => me.call(p, { method, body }), get = async (p) => (await me.call(p)).data;
const made = async (p, body) => { const r = await send(p, body); assert.equal(r.status, 201, JSON.stringify(r.data)); return r.data; };
before(async () => {
  up = await startMock(); prices = await startPrices(); const env = { ...up.env, ...prices.env, JARVIS_TZ: "Europe/London", JARVIS_DEMO_FINANCE: "true", JARVIS_MARKET_REFRESH: "false" };
  Object.assign(process.env, prices.env, { JARVIS_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "sable-money-")), JARVIS_TZ: "Europe/London", JARVIS_MARKET_REFRESH: "false" });
  revenue = await import("../server/sable/revenue.js"); engine = await import("../server/finance/engine.js"); trading = await import("../server/sable/trading.js"); time = await import("../server/services/time.js");
  srv = await startServer(up, env, Number(process.env.PORT_FOR_TEST || 0)); me = new Device(srv.base); assert.equal((await send("/api/setup", { code: "SETUP-1234", password: "correct horse battery" })).status, 201);
});
after(async () => { await srv?.stop(); prices?.close(); up?.server.close(); });

test("the next payment date of a customer's subscription", () => {
  const next = (started, today, o = {}) => revenue.nextPayment({ started, interval: "month", status: "active", ...o }, today);
  assert.equal(next("2026-01-31", "2026-02-10"), "2026-02-28", "a 31st falls on the last day of a short month"); assert.equal(next("2026-01-31", "2026-03-01"), "2026-03-31", "and is a 31st again afterwards");
  assert.equal(next("2026-01-15", "2026-06-15"), "2026-06-15", "due today counts"); assert.equal(next("2026-01-15", "2026-06-16"), "2026-07-15"); assert.equal(next("2026-12-20", "2026-12-26"), "2027-01-20"); assert.equal(next("2027-03-01", "2026-12-26"), "2027-03-01", "not begun yet");
  assert.equal(next("2024-02-29", "2026-12-26", { interval: "year" }), "2027-02-28"); for (const status of ["trial", "paused", "cancelled"]) assert.equal(next("2026-01-01", "2026-12-26", { status }), null);
});
test("subscriptions: next payment and monthly total, for what customers pay you and for what you pay", async () => {
  const c = await made("/api/clients", { name: "Ada" }), today = time.localDate();
  await made("/api/subscriptions", { client_id: c.id, amount: 2000, started: today }); await made("/api/subscriptions", { client_id: c.id, amount: 12_000, interval: "year", started: today }); await made("/api/subscriptions", { client_id: c.id, amount: 9999, status: "paused", started: today });
  const l = await get("/api/subscriptions"), r = await get("/api/revenue"); assert.deepEqual(l.map((s) => s.next_payment).sort(), [today, today, null].sort()); assert.equal(r.mrr, 3000);
  // What you pay yourself, entered by hand, with no bank connected.
  const soon = time.addDays(today, 3), year = time.addDays(today, 200); await made("/api/finance/bills", { name: "Netflix", amount: 1099, frequency: "monthly", date: soon, category: "subscriptions" }); await made("/api/finance/bills", { name: "Domain name", amount: 1200, frequency: "yearly", date: year }); await made("/api/finance/bills", { name: "Cleaner", amount: 3000, frequency: "weekly", date: soon });
  assert.equal((await send("/api/finance/bills", { name: "Insurance", amount: 9000, frequency: "yearly" })).status, 400, "a yearly payment without a date could never be counted");
  const f = await get("/api/finance"), by = Object.fromEntries(f.repeating.items.map((i) => [i.name, i])); assert.equal(by.Netflix.next, soon); assert.equal(by["Domain name"].next, year); assert.equal(by.Cleaner.next, soon); assert.deepEqual(Object.values(by).map((i) => i.source), ["entered", "entered", "entered"]);
  assert.equal(f.repeating.monthlyTotal, 1099 + 100 + 13_000); const b = f.bills.find((x) => x.name === "Netflix");
  const keep = await send(`/api/finance/bills/${b.id}`, { ...b, amount: 1299 }, "PUT"); assert.equal(keep.data.category, "subscriptions"); assert.equal(keep.data.day_of_month, Number(soon.slice(8)));
});
test("a payment spotted in the transactions is not listed twice with the one you entered", () => {
  const now = new Date(), t = (id, days, amount, merchant, account_id) => ({ id, created: new Date(now - days * DAY).toISOString(), amount, merchant, account_id, category: "subscriptions" });
  const found = engine.detectSubscriptions([t(1, 62, -999, "Spotify", "a"), t(2, 32, -999, "Spotify", "a"), t(3, 2, -999, "Spotify", "a")], now); assert.equal(found.length, 1); assert.equal(found[0].account_id, "a"); assert.equal(engine.perMonth(1200, "yearly"), 100); assert.equal(engine.perMonth(1200, "weekly"), 5200);
});
test("a repeating payment isn't counted before the date it starts, and is on every one after it", () => {
  const at = (b, from, to) => engine.billOccurrences(b, new Date(`${from}T12:00:00Z`), new Date(`${to}T12:00:00Z`), "Europe/London"), weekly = { frequency: "weekly", weekday: 2, date: "2026-12-22" };
  assert.deepEqual(at(weekly, "2026-12-01", "2027-01-06"), ["2026-12-22", "2026-12-29", "2027-01-05"]); assert.deepEqual(at({ ...weekly, date: null }, "2026-12-01", "2026-12-10"), ["2026-12-01", "2026-12-08"]);
  assert.deepEqual(at({ frequency: "monthly", day_of_month: 31, date: "2027-01-31" }, "2026-12-01", "2027-03-05"), ["2027-01-31", "2027-02-28"]); assert.deepEqual(at({ frequency: "yearly", month: 3, day_of_month: 1, date: "2028-03-01" }, "2026-12-01", "2028-04-01"), ["2028-03-01"]); assert.deepEqual(at({ frequency: "once", date: "2026-11-01" }, "2026-12-01", "2027-01-01"), []);
});
test("a project's budget, against its recorded expenses and AI cost, is one figure on every page and refuses nonsense", async () => {
  const p = await made("/api/projects", { title: "Lamp shop" }), g = await made("/api/studio", { title: "Moon game", type: "web_game", budget: 5000 }), at = async (id) => (await get("/api/revenue")).projects.find((x) => x.id === id);
  assert.equal(await at(p.id), undefined); assert.equal((await send(`/api/revenue/project-budgets/${p.id}`, { pence: 10_000 }, "PUT")).status, 200); assert.deepEqual([(await at(p.id)).budget, (await at(p.id)).spent, (await at(p.id)).left], [10_000, 0, 10_000]);
  await made("/api/expenses", { description: "Wire", amount: 4200, date: "2026-12-01", project_id: p.id }); const { DatabaseSync } = await import("node:sqlite"), d = new DatabaseSync(path.join(srv.dataDir, "jarvis.db")); d.prepare("INSERT INTO ai_usage (purpose, scope, model, project_id, cost_micros) VALUES ('chat', 'interactive', 'x', ?, 1000000)").run(p.id); d.close();
  const x = await at(p.id); assert.ok(x.ai > 0); assert.equal(x.spent, 4200 + x.ai); assert.equal(x.left, 10_000 - x.spent); await made("/api/expenses", { description: "Bulbs", amount: 9000, date: "2026-12-02", project_id: p.id }); assert.ok((await at(p.id)).left < 0, "over budget is shown as it is");
  const studio = async () => (await get(`/api/studio/${g.id}`)); const pid = (await studio()).projectId; assert.equal((await at(pid)).budget, 5000, "a Studio project's own budget is used"); await send(`/api/revenue/project-budgets/${pid}`, { pence: 7000 }, "PUT"); assert.equal((await studio()).budget, 7000); await send(`/api/studio/${g.id}`, { budget: 6000 }, "PATCH"); assert.equal((await at(pid)).budget, 6000);
  for (const pence of ["lots", -1, true, [], { a: 1 }, 1e20]) assert.equal((await send(`/api/revenue/project-budgets/${p.id}`, { pence }, "PUT")).status, 400, JSON.stringify(pence)); assert.equal((await at(p.id)).budget, 10_000); assert.equal((await send("/api/revenue/project-budgets/9999", { pence: 1 }, "PUT")).status, 404);
  await send(`/api/revenue/project-budgets/${pid}`, { pence: null }, "PUT"); assert.equal(await at(pid), undefined, "blank means none"); assert.ok((await get("/api/revenue/audit")).some((a) => a.action === "finance.project_budget.updated"));
});
test("revenue, expenses, profit, invoices and AI spending add up, and say who recorded them", async () => {
  const c = (await get("/api/clients"))[0], i = await made("/api/invoices", { client_id: c.id, items: [{ description: "Website", quantity: 1, unit: 50_000 }] }); assert.equal((await send(`/api/invoices/${i.id}`, { status: "sent" }, "PATCH")).status, 200);
  assert.equal((await get("/api/revenue")).outstanding.pence, 50_000); const was = (await get("/api/revenue")).current; await send(`/api/invoices/${i.id}`, { status: "paid" }, "PATCH"); await made("/api/income", { amount: 2500, description: "Lamp" });
  const r = await get("/api/revenue"); assert.equal(r.current.gross - was.gross, 52_500); assert.equal(r.current.profit, r.current.net - r.current.expenses); assert.equal(r.current.aiSource, "metered");
  assert.deepEqual(r.sources.entered, { invoices: 1, income: 1, expenses: 2, subscriptions: 3 }); assert.equal(r.sources.metered.aiRequests, 1);
});

// ---------------------------------------------------------------- Trading
test("every listed market loads from the free sources; its latest price has its own time, goes stale in plain sight and never enters the daily history", async () => {
  const { markets } = await get("/api/trading/meta"); assert.ok(Object.keys(markets).filter((m) => m.includes("-")).length >= 3 && Object.keys(markets).filter((m) => m.includes("/")).length >= 3, "several of each kind");
  for (const symbol of Object.keys(markets)) {
    const s = await trading.fetchSeries(symbol), bars = JSON.stringify(trading.series(s.id, { bars: true }).bars), q = await trading.quote(symbol); assert.equal(s.kind, "historical"); assert.equal(s.currency, q.currency); assert.ok(q.quotedAt && q.source && q.text);
    if (symbol.includes("-")) { assert.equal(q.state, "live"); assert.ok(!bars.includes("110.5"), "the live price isn't in the history"); prices.tickerAt = new Date(Date.now() - 5 * 60_000).toISOString(); const old = await trading.quote(symbol, { maxAgeMs: 0 }); assert.equal(old.live, false); assert.match(old.text, /^Not live/); prices.tickerAt = null; }
    else { assert.equal(q.live, false, "a daily rate is never called live"); assert.match(q.text, /not live/i); }
    assert.equal(JSON.stringify(trading.series(s.id, { bars: true }).bars), bars);
  }
  prices.mode = "down"; const gone = await trading.quote("BTC-USD", { maxAgeMs: 0 }); assert.equal(gone.live, false); assert.match(gone.error, /couldn't be reached/); prices.mode = "ok";
});
test("the trade journal keeps, changes and deletes entries; the risk and size calculators give the right arithmetic", async () => {
  const j = await made("/api/trading/journal", { title: "Waited for the close", body: "No entry", mood: "calm" }); await send(`/api/trading/journal/${j.id}`, { body: "Entered late" }, "PATCH"); assert.equal((await get("/api/trading/journal"))[0].body, "Entered late");
  const size = (await send("/api/trading/position-size", { account: 10_000, riskPct: 1, entry: 50, stop: 45 })).data; assert.equal(size.risk, 100); assert.equal(size.quantity, 20); assert.equal(size.cost, 1000);
  const s = (await send("/api/trading/series/fetch", { symbol: "ETH-USD" })).data, k = (await send("/api/trading/risk", { seriesId: s.id, side: "long", entry: 100, stop: 95, target: 115, account: 10_000, riskPct: 1 })).data; assert.equal(k.rewardToRisk.toFixed(6), "3.000000"); assert.equal(k.winsNeeded.toFixed(6), "0.250000"); assert.equal(k.quantity, 20); assert.equal(k.lossAtStop, 100); assert.match(k.note, /not a probability for the future/);
  assert.equal((await send("/api/trading/risk", { seriesId: s.id, entry: 100, stop: 105 })).status, 400); assert.equal((await me.call(`/api/trading/journal/${j.id}`, { method: "DELETE" })).data.ok, true); assert.deepEqual(await get("/api/trading/journal"), []);
});

// ---------------------------------------------------------------- What the owner sees
test("the pages name the source of their figures, and set a budget and a subscription by clicking", { skip: chromium ? false : "no browser on this computer", timeout: 180_000 }, async () => {
  const browser = await chromium.launch(), errors = [];
  const open = async (q, size = [1440, 900]) => { const page = await (await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce" })).newPage(); page.on("pageerror", (e) => errors.push(e.message)); page.setDefaultTimeout(20_000); const [name, value] = me.cookie.split("="); await page.context().addCookies([{ name, value, url: srv.base }]); await page.goto(`${srv.base}/?${q}`); await page.waitForSelector("#view h2.title", { state: "attached" }); await page.waitForSelector(".boot2", { state: "detached" }); return page; };
  const shows = (page, sel, ...texts) => page.waitForFunction(([s, t]) => { const x = document.querySelector(s)?.innerText || ""; return t.every((y) => x.includes(y)); }, [sel, texts]).catch(async () => assert.fail(`${sel} should show ${texts.join(" and ")}: ${(await page.locator(sel).first().innerText().catch(() => "missing")).slice(0, 900)}`));
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
  try {
    const rev = await open("tab=revenue"); await shows(rev, "#rv", "Where these figures come from", "entered by you", "measured by SABLE", "There is no example data on this page"); await shot(rev, "revenue");
    await rev.click('[data-t="subscriptions"]'); await shows(rev, "#rv", "Next payment due", "£30.00", "£20.00 from Ada"); await shot(rev, "revenue-subs");
    await rev.click('[data-t="projects"]'); await shows(rev, "#rv", "Lamp shop", "£100.00", "over"); await rev.locator("tr", { hasText: "Lamp shop" }).locator("[data-e]").click(); await rev.fill('dialog input[name="b"]', "250"); await rev.click("dialog .btn.primary"); await shows(rev, "#rv", "£250.00"); await shot(rev, "revenue-projects");
    const fin = await open("tab=money&view=spending"); await shows(fin, "#fin", "Subscriptions and repeating payments", "Netflix", "entered by you", "Together, for each month", "£143.99"); await fin.click("#addSub"); await fin.fill('dialog input[name="name"]', "Music"); await fin.fill('dialog input[name="amount"]', "10"); await fin.fill('dialog input[name="date"]', time.addDays(time.localDate(), 5)); await fin.click("dialog .btn.primary"); await shows(fin, "#fin", "Music", "£153.99"); await shot(fin, "money-nobank");
    await fin.locator("li", { hasText: "Music" }).locator("[data-edit]").click(); await fin.fill('dialog input[name="amount"]', "11"); await fin.click("dialog .btn.primary"); await shows(fin, "#fin", "£154.99"); const music = (await get("/api/finance")).bills.find((b) => b.name === "Music"); assert.equal(music.category, "subscriptions"); assert.equal(music.next, time.addDays(time.localDate(), 5));
    // The bank stand-in, then the labelled test data: neither can be taken for the other or for what was typed.
    await made("/api/finance/manual", { amount: 1250, description: "Lunch", category: "food" }); up.state.monzoApproved = true; const state = new URL((await send("/api/finance/monzo/connect")).data.url).searchParams.get("state"); await me.call(`/oauth/monzo/callback?code=x&state=${state}`);
    const f = await get("/api/finance"); assert.ok(f.sources.bank >= 1); assert.equal(f.sources.entered, 1); assert.equal(f.sources.test, 0);
    await fin.reload(); await shows(fin, "#fin", "from your bank, 1 entered by you"); await fin.click('[data-fv="transactions"]'); await shows(fin, "#fin", "Lunch entered by you", "Anything not marked otherwise came from your bank"); await fin.click('[data-fv="overview"]'); await shows(fin, "#fin", "bank data"); await shot(fin, "money-bank");
    const { DatabaseSync } = await import("node:sqlite"), d = new DatabaseSync(path.join(srv.dataDir, "jarvis.db")); d.prepare("UPDATE connections SET last_sync_at = ? WHERE provider = 'monzo'").run(new Date(Date.now() - 3 * DAY).toISOString()); d.close(); await fin.reload(); await shows(fin, "#fin", "earlier bank data", "The bank figures were last updated");
    await send("/api/finance/disconnect", { provider: "monzo" }); assert.equal((await send("/api/finance/demo")).status, 200); await fin.reload(); await shows(fin, "#fin", "TEST DATA", "None of these figures are real"); await fin.click('[data-fv="transactions"]'); await shows(fin, "#fin", "Lunch entered by you", "Tesco TEST DATA");
    await send("/api/trading/series/fetch", { symbol: "BTC-USD" }); const tr = await open("tab=trading"); await shows(tr, "#tz", "Historical", "Live"); await shot(tr, "trading"); await tr.click('[data-t="journal"]'); await tr.click('[data-t="paper"]'); await shows(tr, "#tz", "Position size");
    for (const [q, n] of [["tab=revenue&view=projects", "phone-projects"], ["tab=revenue", "phone-revenue"], ["tab=revenue&view=subscriptions", "phone-subs"], ["tab=money&view=spending", "phone-spending"], ["tab=money", "phone-money"], ["tab=trading", "phone-trading"]]) { const p = await open(q, [390, 844]); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n} fits a phone`); await shot(p, n); await p.close(); }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
