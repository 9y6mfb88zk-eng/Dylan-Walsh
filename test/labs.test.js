// SABLE workspaces (Business Lab, Content Studio, Game Studio) and the Trading Lab, against stand-in providers.
// Checks that AI work happens only on request, results are stored and labelled, and market data is real, sourced and read-only.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startMock } from "./mock-upstream.js";
import { startServer, Device, sleep } from "./helpers.js";
import { sma, ema, rsi, macd, bollinger, analyse } from "../public/js/sable/ta.js";
import { md } from "../public/js/sable/md.js";

let mock, srv, d;
before(async () => {
  mock = await startMock(); srv = await startServer(mock, {});
  d = new Device(srv.base);
  assert.equal((await d.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery" } })).status, 201);
});
after(async () => { await srv?.stop(); mock?.server.close(); });
const aiCalls = () => mock.log.anthropic.length;

test("SABLE stays on demand: the idea engine is off and nothing calls the AI while idle", async () => {
  const s = (await d.call("/api/settings")).data;
  assert.equal(s.ideas.enabled, false);
  const before = aiCalls();
  await d.call("/api/lab/items?workspace=business");
  await d.call("/api/lab/meta");
  await d.call("/api/markets/quotes");
  await d.call("/api/markets/history?type=crypto&id=bitcoin&days=180");
  await sleep(1500);
  assert.equal(aiCalls(), before, "browsing workspaces and markets makes no AI requests");
});

test("Business Lab: a brief becomes opportunity cards stored as drafts; save, compare and convert to a project", async () => {
  const before = aiCalls();
  const g = await d.call("/api/lab/business/generate", { method: "POST", body: { tool: "ideas", prompt: "cheap services in Cyprus", options: { count: 4 } } });
  assert.equal(g.status, 201);
  assert.equal(aiCalls(), before + 1, "exactly one AI request");
  const items = g.data.items;
  assert.equal(items.length, 4);
  assert.ok(items.every((i) => i.workspace === "business" && i.status === "draft" && i.kind === "card" && i.data.summary && i.data.facts.length));
  assert.ok(items.every((i) => i.data.score == null || (i.data.score >= 0 && i.data.score <= 100)));
  const prompt = JSON.stringify(mock.log.anthropic.at(-1));
  assert.match(prompt, /do not invent statistics/i, "the AI is told not to invent figures");
  assert.match(prompt, /cheap services in Cyprus/);

  assert.equal((await d.call(`/api/lab/items/${items[0].id}`, { method: "PATCH", body: { status: "saved" } })).data.status, "saved");
  assert.equal((await d.call(`/api/lab/items/${items[1].id}`, { method: "PATCH", body: { status: "saved" } })).data.status, "saved");
  const saved = (await d.call("/api/lab/items?workspace=business&status=saved")).data;
  assert.equal(saved.length, 2);

  const cmp = (await d.call("/api/lab/compare", { method: "POST", body: { ids: [items[0].id, items[1].id] } })).data;
  assert.equal(cmp.items.length, 2);
  assert.ok(cmp.criteria.every((c) => c.values.length === 2), "one value per option in every row");
  assert.ok(cmp.recommendation);
  assert.equal((await d.call("/api/lab/compare", { method: "POST", body: { ids: [items[0].id] } })).status, 400);

  const pr = (await d.call(`/api/lab/items/${items[0].id}/project`, { method: "POST" })).data;
  assert.ok(pr.project.id && pr.project.progress.total >= 2, "real project with tasks");
  assert.equal(pr.item.project_id, pr.project.id);
  const again = (await d.call(`/api/lab/items/${items[0].id}/project`, { method: "POST" })).data;
  assert.equal(again.existed, true, "converting twice doesn't duplicate the project");
  assert.ok((await d.call("/api/projects")).data.some((p) => p.id === pr.project.id));

  assert.equal((await d.call("/api/lab/business/clear-drafts", { method: "POST" })).data.removed, 2, "drafts cleared, saved kept");
  assert.equal((await d.call("/api/lab/items?workspace=business")).data.length, 2);
});

test("developing an item produces a linked document; game code and the content calendar work", async () => {
  const base = (await d.call("/api/lab/game/generate", { method: "POST", body: { tool: "concepts", prompt: "harbour co-op", options: { platform: "Roblox", count: 2 } } })).data.items[0];
  const code = (await d.call("/api/lab/game/generate", { method: "POST", body: { tool: "code", parentId: base.id, options: { platform: "Roblox" } } })).data.items[0];
  assert.equal(code.kind, "doc"); assert.equal(code.parent_id, base.id); assert.equal(code.data.code, true); assert.equal(code.data.language, "Luau");
  assert.match(JSON.stringify(mock.log.anthropic.at(-1)), /Platform: Roblox/);
  const kids = (await d.call(`/api/lab/items/${base.id}`)).data.children;
  assert.deepEqual(kids.map((k) => k.id), [code.id]);
  assert.equal((await d.call("/api/lab/game/generate", { method: "POST", body: { tool: "gdd" } })).status, 400, "item-only tools need an item");

  const cal = (await d.call("/api/lab/content/generate", { method: "POST", body: { tool: "calendar", prompt: "cooking", options: { platform: "TikTok", count: 3 } } })).data.items;
  assert.equal(cal.length, 3);
  assert.ok(cal.every((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.scheduled_for)), "calendar entries carry dates");
  const moved = (await d.call(`/api/lab/items/${cal[0].id}`, { method: "PATCH", body: { scheduled_for: "2031-02-03" } })).data;
  assert.equal(moved.scheduled_for, "2031-02-03");
  const edited = (await d.call(`/api/lab/items/${code.id}`, { method: "PATCH", body: { data: { body: "print('edited')" } } })).data;
  assert.equal(edited.data.body, "print('edited')"); assert.equal(edited.data.language, "Luau", "editing keeps the other fields");
});

test("validation: unknown workspaces and tools are refused; deep research cites the sources it found", async () => {
  assert.equal((await d.call("/api/lab/nowhere/generate", { method: "POST", body: { tool: "ideas", prompt: "x" } })).status, 400);
  assert.equal((await d.call("/api/lab/business/generate", { method: "POST", body: { tool: "nope", prompt: "x" } })).status, 400);
  assert.equal((await d.call("/api/lab/business/generate", { method: "POST", body: { tool: "ideas" } })).status, 400, "a brief is required");
  assert.equal((await d.call("/api/lab/items", { method: "POST", body: { workspace: "other", title: "x" } })).status, 400);
  const it = (await d.call("/api/lab/items", { method: "POST", body: { workspace: "business", title: "A note", data: { summary: "Research me" } } })).data;
  const r = (await d.call(`/api/lab/items/${it.id}/research`, { method: "POST" })).data;
  assert.ok(r.data.research.text && Array.isArray(r.data.research.sources));
  assert.ok(r.data.research.sources.every((s) => /^https?:/.test(s.url)));
});

test("Trading Lab: quotes and history carry their source and time; indicators match the maths; no trading endpoints", async () => {
  const q = (await d.call("/api/markets/quotes")).data;
  const btc = q.quotes.find((x) => x.id === "bitcoin");
  assert.equal(btc.price, 52000); assert.equal(btc.currency, "GBP"); assert.equal(btc.source, "CoinGecko"); assert.ok(btc.asOf);
  const fx = q.quotes.find((x) => x.id === "GBP/USD");
  assert.equal(fx.source, "European Central Bank via Frankfurter"); assert.ok(fx.price > 1 && fx.price < 2);
  const h = (await d.call("/api/markets/history?type=crypto&id=bitcoin&days=180")).data;
  assert.ok(h.points.length >= 180 && h.points.every((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.t)));
  assert.equal(new Set(h.points.map((p) => p.t)).size, h.points.length, "one point per day");
  assert.equal(h.analysis.points, h.points.length);
  assert.ok(Math.abs(h.analysis.sma20 - h.points.slice(-20).reduce((a, p) => a + p.v, 0) / 20) < 1e-6);
  const s = (await d.call("/api/markets/search?q=eurusd")).data;
  assert.deepEqual(s[0], { type: "fx", id: "EUR/USD", symbol: "EUR/USD", name: "EUR / USD" });
  const wl = (await d.call("/api/markets/watchlist", { method: "PUT", body: { list: [{ type: "crypto", id: "bitcoin", symbol: "btc", name: "Bitcoin" }, { type: "stock", id: "x" }] } })).data;
  assert.deepEqual(wl.map((a) => a.symbol), ["BTC"], "unknown asset types are dropped");
  for (const p of ["/api/markets/order", "/api/markets/trade", "/api/markets/buy"]) assert.equal((await d.call(p, { method: "POST", body: {} })).status, 404, `${p} doesn't exist`);
});

test("market analysis is one request, built on computed figures and the best-guess signal, with a buy/sell view that can't invent prices", async () => {
  const before = aiCalls();
  const a = (await d.call("/api/markets/analyse", { method: "POST", body: { type: "crypto", id: "bitcoin", symbol: "BTC", name: "Bitcoin" } })).data;
  assert.equal(aiCalls(), before + 1);
  assert.ok(a.headline && a.signals.length && a.facts.includes("RSI(14)"));
  assert.ok(a.view.call && a.view.buy && a.view.sell && a.view.wrong_if);
  assert.ok(a.guess && ["buy", "lean-buy", "wait", "lean-sell", "sell"].includes(a.guess.lean));
  const prompt = JSON.stringify(mock.log.anthropic.at(-1));
  assert.match(prompt, /Use ONLY the figures below/); assert.match(prompt, /best-guess signal/); assert.match(prompt, /Track record on this asset/);
  assert.match(prompt, /never invent a price/); assert.match(prompt, /never promise an outcome/);
  assert.equal(a.usedNews, false);
});

test("the chart's history carries SABLE's best guess (no AI) and news research happens only when asked, with sources", async () => {
  const before = aiCalls();
  const h = (await d.call("/api/markets/history?type=crypto&id=bitcoin&days=365")).data;
  assert.equal(aiCalls(), before, "the best guess costs no AI request");
  const g = h.guess;
  assert.ok(g && Number.isInteger(g.score) && g.score >= -100 && g.score <= 100);
  assert.ok(["low", "medium", "high"].includes(g.confidence) && g.note && g.parts.length >= 4);
  assert.ok(g.track.days > 0 && g.track.horizon === 14);
  const n = (await d.call("/api/markets/news", { method: "POST", body: { type: "crypto", id: "bitcoin", symbol: "BTC", name: "Bitcoin" } }));
  assert.equal(n.status, 200); assert.equal(aiCalls(), before + 1);
  assert.match(n.data.text, /What's happening/); assert.equal(n.data.sources[0].url, "https://example.org/btc-news");
  const again = (await d.call("/api/markets/news", { method: "POST", body: { type: "crypto", id: "bitcoin", symbol: "BTC", name: "Bitcoin" } })).data;
  assert.equal(again.cached, true); assert.equal(aiCalls(), before + 1, "a repeat within 20 minutes doesn't spend again");
  const a = (await d.call("/api/markets/analyse", { method: "POST", body: { type: "crypto", id: "bitcoin", symbol: "BTC", name: "Bitcoin" } })).data;
  assert.equal(a.usedNews, true);
  assert.match(JSON.stringify(mock.log.anthropic.at(-1)), /ETF inflows slowed/);
});

test("best guess: levels are consistent and the track record lowers confidence when the rule hasn't worked", async () => {
  const { signal, bestGuess, backtest } = await import("../public/js/sable/ta.js");
  const up = Array.from({ length: 365 }, (_, i) => 100 * 1.004 ** i * (1 + 0.02 * Math.sin(i / 3)));
  const s = signal(up);
  assert.ok(s.score >= 12, "a steady uptrend leans buy");
  const p = s.plan;
  assert.ok(p.stop < p.buyZone[0] && p.buyZone[0] <= p.buyZone[1] && p.buyZone[1] <= p.target, "stop < buy zone < target");
  assert.ok(p.reward >= 1.5 - 1e-9);
  const down = [...up].reverse(), sd = signal(down);
  assert.ok(sd.score <= -12 && sd.plan.sellZone[0] <= sd.plan.sellZone[1] && sd.plan.rebuy < sd.last && sd.plan.invalidation > sd.plan.sellZone[1]);
  assert.equal(signal(up.slice(0, 40)), null, "not enough history → no guess");
  // No look-ahead: the guess for day i is the same whether or not later prices exist.
  const cut = bestGuess(up.slice(0, 300)), cut2 = signal(up.slice(0, 300));
  assert.equal(cut.score, cut2.score);
  // Noise: whatever the lean, a rule with no edge must not be reported as confident.
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const walk = [100]; for (let i = 1; i < 365; i++) walk.push(walk[i - 1] * (1 + (rnd() - 0.5) * 0.06));
  const g = bestGuess(walk);
  const side = g.score >= 12 ? "buy" : g.score <= -12 ? "sell" : null;
  if (side && g.track[side].hit < 50) assert.equal(g.confidence, "low");
  assert.equal(backtest(walk).horizon, 14); assert.equal(backtest(walk, { year: 252 }).horizon, 10);
});

test("the assistant is SABLE, on the same engine, and can fill a workspace when asked", async () => {
  await d.call("/api/chat", { method: "POST", body: { text: "hello" } });
  const sys = JSON.stringify(mock.log.anthropic.at(-1).system);
  assert.match(sys, /You are SABLE/); assert.match(sys, /never start background work/);
  const tools = mock.log.anthropic.at(-1).tools.map((t) => t.name);
  assert.ok(tools.includes("workspace") && tools.includes("interface"));
});

test("technical analysis maths", () => {
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.deepEqual(sma(v, 3).slice(2, 5), [2, 3, 4]);
  assert.equal(ema(v, 3)[2], 2);
  const up = Array.from({ length: 30 }, (_, i) => 100 + i);
  assert.equal(rsi(up).at(-1), 100, "only gains → RSI 100");
  const flat = Array(40).fill(5);
  assert.equal(macd(flat).line.at(-1), 0);
  const b = bollinger(flat); assert.equal(b.up.at(-1), 5); assert.equal(b.lo.at(-1), 5);
  const r = analyse(Array.from({ length: 260 }, (_, i) => 100 * 1.01 ** i));
  assert.equal(r.trend, "uptrend"); assert.ok(r.notes.length);
  assert.equal(analyse([1, 2]).trend, "not enough history");
});

test("document Markdown is rendered safely", () => {
  const h = md("# Title\n\n<script>alert(1)</script> **bold** [x](javascript:alert(1)) [ok](https://example.org)\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```lua\nprint('<hi>')\n```");
  assert.ok(!/<script>/.test(h)); assert.match(h, /&lt;script&gt;/);
  assert.ok(!/href="javascript/.test(h)); assert.match(h, /href="https:\/\/example.org"/);
  assert.match(h, /<table>/); assert.match(h, /print\(&#39;&lt;hi&gt;&#39;\)|print\('&lt;hi&gt;'\)/);
});

test("a database with migration 011 recorded but lab_items missing is repaired on start (the 6.9 → 7.0 upgrade bug)", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const path = await import("node:path");
  const a = await startServer(mock, {});
  const dev = new Device(a.base);
  await dev.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery" } });
  await a.stop();
  const raw = new DatabaseSync(path.join(a.dataDir, "jarvis.db"));
  const cols = raw.prepare("PRAGMA table_info(tasks)").all().map((c) => c.name).join(",");
  raw.exec("DROP TABLE lab_items; DROP TABLE tasks;");
  raw.close();
  const b = await startServer(mock, { JARVIS_DATA_DIR: a.dataDir, NODE_ENV: "production", JARVIS_HOSTING: "laptop" });
  try {
    dev.base = b.base;
    assert.equal((await dev.call("/api/lab/items?workspace=business&status=draft,saved")).status, 200);
    assert.equal((await dev.call("/api/lab/items", { method: "POST", body: { workspace: "game", title: "Saved after repair" } })).status, 201);
    assert.equal((await dev.call("/api/tasks", { method: "POST", body: { title: "Task after repair" } })).status, 201);
    assert.match(b.output(), /recreated missing table\(s\): tasks, lab_items/);
  } finally { await b.stop(); }
  const chk = new DatabaseSync(path.join(a.dataDir, "jarvis.db"));
  assert.equal(chk.prepare("PRAGMA table_info(tasks)").all().map((c) => c.name).join(","), cols, "later ADD COLUMNs are re-applied");
  assert.deepEqual(chk.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='lab_items' ORDER BY name").all().map((r) => r.name), ["lab_items_parent", "lab_items_ws"]);
  chk.close();
});
