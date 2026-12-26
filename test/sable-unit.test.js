// SABLE engines, tested directly against a fresh database: money, queue rules, approvals, limits, scoring, trading, workspaces.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startPrices } from "./price-stand-in.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sable-unit-"));
Object.assign(process.env, { JARVIS_DATA_DIR: dir, ANTHROPIC_API_KEY: "test", IDEAS_ENABLED: "false" });
const prices = await startPrices({ latestDay: () => trading.expectedDay("ecb") });
Object.assign(process.env, prices.env);
const { db, migrate, updateSettings, getSettings } = await import("../server/db.js");
migrate();
// These tests call the engines directly, with nobody at a page to ask, so the owner has allowed scheduled Claude work.
updateSettings({ ai: { provider: "claude", scheduledWithoutAsking: true } });
const { clients, invoices, expenses } = await import("../server/services/records.js");
const usage = await import("../server/sable/usage.js");
const runs = await import("../server/sable/runs.js");
const approvals = await import("../server/sable/approvals.js");
const revenue = await import("../server/sable/revenue.js");
const opp = await import("../server/sable/opportunities.js");
const market = await import("../server/sable/market.js");
const trading = await import("../server/sable/trading.js");
const analysis = await import("../server/sable/analysis.js");
const media = await import("../server/sable/content.js");
const studio = await import("../server/sable/studio.js");
const { TOOLS, calc, definitions, levelOf } = await import("../server/sable/tools.js");
const { AGENTS, COMMON_TOOLS } = await import("../server/sable/agents.js");
const { checkPlan, checkStatements } = await import("../server/sable/worker.js");
const { localDate, addDays } = await import("../server/services/time.js");
after(() => { prices.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const today = localDate(), month = today.slice(0, 7);
const run = (o = {}) => runs.enqueue({ agent: "operations", objective: "Plan the week", ...o });

// ---------------------------------------------------------------- Spending
test("cost is worked out per token type and search, and unknown models are never treated as free", () => {
  assert.equal(usage.costMicros("claude-opus-5-5", { input_tokens: 1000, output_tokens: 1000 }), 4000 + 20000);
  assert.equal(usage.costMicros("claude-opus-5-5", { cache_read_input_tokens: 1000, server_tool_use: { web_search_requests: 2 } }), 200 + 20000);
  assert.equal(usage.costMicros("claude-haiku-5-5", { input_tokens: 10_000, output_tokens: 1000 }), 1000 + 500);
  const p = usage.priceOf("claude-future-9");
  assert.equal(p.known, false); assert.ok(p.out >= 20, "unknown models are priced high, not at zero");
});
test("each limit stops a request before it is sent, and requests in flight count", async () => {
  let sent = 0;
  const params = { model: "claude-opus-5-5", max_tokens: 1000, messages: [{ role: "user", content: "hi" }] };          // worst case about 2 cents
  const reply = async () => { sent++; return { model: "claude-opus-5-5", usage: { input_tokens: 10, output_tokens: 10 } }; };
  await usage.metered("chat", params, reply);
  assert.equal(sent, 1); assert.equal(usage.spentThisMonth(), 240);
  updateSettings({ sable: { monthlyCapPence: 1 } });
  await assert.rejects(usage.metered("chat", params, reply), (e) => e.code === "spending_limit" && e.limit === "month");
  updateSettings({ sable: { monthlyCapPence: 3000, dailyBackgroundCapPence: 1 } });
  await assert.rejects(usage.metered("agent:qa", params, reply), (e) => e.limit === "day");
  await usage.metered("chat", params, reply);
  assert.equal(sent, 2, "the background limit doesn't stop your own chat");
  // Two at once: only one fits, so the second must be refused while the first is still running.
  updateSettings({ sable: { dailyBackgroundCapPence: 3 } });
  let release; const gate = new Promise((r) => { release = r; });
  const first = usage.metered("agent:qa", params, async () => { await gate; return reply(); });
  await assert.rejects(usage.metered("agent:qa", params, reply), (e) => e.limit === "day");
  release(); await first;
  updateSettings({ sable: { dailyBackgroundCapPence: 500 } });
});
test("a failed or interrupted reply still records the tokens it used", async () => {
  const before = usage.spentThisMonth();
  await assert.rejects(usage.metered("chat", { model: "claude-opus-5-5", max_tokens: 10, messages: [] }, async () => { throw new Error("cut off"); }, { onPartial: () => ({ input_tokens: 1000, output_tokens: 0 }) }), /cut off/);
  assert.equal(usage.spentThisMonth() - before, 4000);
});
test("a coordinated task and its steps share one limit", async () => {
  const parent = run({ agent: "orchestrator", budgetPence: 5 }), child = run({ parentId: parent.id });
  db.prepare("INSERT INTO ai_usage (purpose, scope, model, run_id, cost_micros) VALUES ('agent:x','background','claude-opus-5-5',?,?)").run(child.id, usage.penceToMicros(4.5));
  await assert.rejects(usage.withUsageContext({ runId: parent.id, rootId: parent.id }, () => usage.metered("agent:x", { model: "claude-opus-5-5", max_tokens: 1000, messages: [] }, async () => assert.fail("must not be sent"))), (e) => e.limit === "run");
  runs.cancel(parent.id);
  assert.equal(runs.rawRun(child.id).status, "cancelled", "steps are cancelled with their parent");
});

// ---------------------------------------------------------------- Queue
test("a run only moves along allowed paths, and one key can't start two", () => {
  const a = run({ idempotencyKey: "k1" });
  assert.equal(run({ idempotencyKey: "k1" }).id, a.id);
  assert.equal(runs.move(a.id, "completed"), null, "queued can't jump to completed");
  const c = runs.claim("host:1:a");
  assert.equal(c.id, a.id); assert.equal(runs.claim("host:1:b"), null, "a second worker can't take the same run");
  assert.equal(runs.patch(a.id, "host:1:b", { steps: 9 }), false, "nor write to it");
  assert.ok(runs.pause(a.id)); assert.equal(runs.move(a.id, "completed", { from: "running" }), null, "a paused run can't be completed by a late worker");
  runs.resume(a.id); runs.cancel(a.id);
  assert.throws(() => runs.resume(a.id), /Only a paused or failed/);
  for (const [from, tos] of Object.entries(runs.TRANSITIONS)) for (const t of tos) assert.ok(runs.TRANSITIONS[t], `${from} → ${t}`);
});
test("a run left behind by a dead worker is picked up again, then given up after repeated crashes", () => {
  const a = run(), dead = `${process.env.HOSTNAME || "host"}:999999:dead`;
  for (let i = 1; i <= 3; i++) {
    assert.equal(runs.claim(dead)?.id, a.id);
    runs.patch(a.id, dead, { checkpoint: JSON.stringify({ messages: [i] }) });
    runs.recover();
    const r = runs.rawRun(a.id);
    assert.equal(r.status, i < 3 ? "queued" : "failed"); assert.match(r.checkpoint, new RegExp(String(i)), "its progress is kept");
  }
  runs.remove(a.id);
});
test("a step waits for the steps it needs, and fails if one of them does", () => {
  const p = run({ agent: "orchestrator" }), a = run({ parentId: p.id, stepKey: "a" }), b = run({ parentId: p.id, stepKey: "b", dependsOn: [a.id] });
  runs.move(p.id, "running");
  assert.equal(runs.claim("w:1:1").id, a.id); assert.equal(runs.claim("w:1:1"), null);
  runs.move(a.id, "failed"); runs.claim("w:1:1");
  assert.equal(runs.rawRun(b.id).status, "failed"); assert.match(runs.rawRun(b.id).error, /did not complete/);
  runs.cancel(p.id);
});
test("the emergency stop pauses work, blocks new AI calls and keeps every record", async () => {
  const a = run(), events = db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n;
  runs.halt();
  assert.equal(runs.rawRun(a.id).status, "paused");
  await assert.rejects(usage.metered("agent:x", { model: "claude-opus-5-5", max_tokens: 10, messages: [] }, async () => assert.fail("sent")), (e) => e.code === "halted");
  assert.throws(() => runs.resume(a.id), /emergency stop/);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n > events);
  assert.equal(runs.unhalt({ resumeAll: true }).resumed, 1); assert.equal(runs.rawRun(a.id).status, "queued");
  runs.cancel(a.id);
});
test("a plan is limited to six known steps and can't depend on itself", () => {
  const p = checkPlan({ approach: "x", steps: [{ key: "A", agent: "qa", objective: "one thing", depends_on: ["b", "a"] }, { key: "b", agent: "qa", objective: "two things", depends_on: ["A", "missing"] }, ...Array.from({ length: 9 }, () => ({ key: "b", agent: "qa", objective: "more", depends_on: [] }))] });
  assert.equal(p.steps.length, 6); assert.deepEqual(p.steps[0].depends_on, []); assert.deepEqual(p.steps[1].depends_on, ["a"]);
  assert.equal(new Set(p.steps.map((s) => s.key)).size, 6);
  assert.throws(() => checkPlan({ steps: [] }), /No plan/);
});

// ---------------------------------------------------------------- Permissions and approvals
test("every agent's tools exist, no Level 3 tool does, and outward actions need approval", () => {
  for (const [k, a] of Object.entries(AGENTS)) for (const t of [...a.tools, ...COMMON_TOOLS]) assert.ok(TOOLS[t], `${k}: ${t}`);
  for (const [n, t] of Object.entries(TOOLS)) { const l = typeof t.level === "function" ? 2 : t.level; assert.ok([1, 2].includes(l), n); if (l === 2) assert.ok(t.approval, `${n} explains itself for approval`); }
  assert.doesNotMatch(Object.keys(TOOLS).join(" "), /transfer|pay|trade|order|send|shell|exec|delete_run|approve|setting/);
  assert.equal(levelOf("publish_site", {}), 2); assert.equal(levelOf("schedule_agent_task", {}), 2);
  for (const d of definitions(Object.keys(TOOLS))) { assert.equal(d.input_schema.type, "object"); assert.equal(d.input_schema.additionalProperties, false, d.name); }
});
test("an approval covers one exact action, once, and expires", () => {
  const r = run(), ask = (id, payload = { slug: "a", version: 1 }) => approvals.request({ run: { ...r, id: r.id, agent: "developer" }, toolUseId: id, action: "publish_site", payload, title: "Publish", reason: "x", consequences: "y" });
  const a = ask("t1");
  assert.equal(ask("t1").id, a.id, "asking again doesn't create a second request");
  assert.throws(() => approvals.consume(a.id, "publish_site", { slug: "a", version: 1 }), /pending/);
  approvals.decide(a.id, "approve");
  assert.throws(() => approvals.consume(a.id, "publish_site", { slug: "a", version: 2 }), /doesn't match/);
  assert.throws(() => approvals.consume(a.id, "create_event", { slug: "a", version: 1 }), /doesn't match/);
  approvals.consume(a.id, "publish_site", { version: 1, slug: "a" });
  assert.throws(() => approvals.consume(a.id, "publish_site", { slug: "a", version: 1 }), /can't be used/);
  const b = ask("t2");
  db.prepare("UPDATE approvals SET expires_at = '2020-01-01T00:00:00Z' WHERE id = ?").run(b.id);
  assert.throws(() => approvals.decide(b.id, "approve"), /expired/);
  const c = ask("t3"); approvals.decide(c.id, "reject", { note: "not now" });
  assert.throws(() => approvals.decide(c.id, "approve"), /already rejected/);
  runs.cancel(r.id);
});
test("labels the tools don't support are corrected", () => {
  const r = run();
  db.prepare("INSERT INTO run_sources (run_id, url, title) VALUES (?, 'https://real.example/page', 'Real')").run(r.id);
  db.prepare("INSERT INTO run_tool_calls (tool_use_id, run_id, tool, input, level, status) VALUES ('q1', ?, 'run_checks', '{}', 1, 'ok')").run(r.id);
  const s = (label, sources = [], tool = "") => checkStatements(r, [{ text: "x", label, sources, tool }])[0].label;
  assert.equal(s("external", ["http://real.example/page/#top"]), "external"); assert.equal(s("external", ["https://fake.example"]), "unverified");
  assert.equal(s("verified", [], "run_checks"), "verified"); assert.equal(s("verified", [], "publish_site"), "unverified"); assert.equal(s("verified", ["https://real.example/page"], ""), "external");
  runs.cancel(r.id);
});
test("sums are exact and nothing is evaluated as code", () => {
  assert.equal(calc("(49 - 15) * 12"), 408); assert.equal(calc("£1,200 * 20%"), 240); assert.equal(calc("0.1 + 0.2"), 0.3); assert.equal(calc("2^3^2"), 512); assert.equal(calc("-2^2"), -4);
  for (const bad of ["process.exit()", "1/0", "2 +", "(1", "1 2", "a"]) assert.throws(() => calc(bad), undefined, bad);
});

// ---------------------------------------------------------------- Money
test("revenue, profit, recurring revenue, churn and project profit add up", () => {
  const c = clients.create({ name: "Harbour Gym" }), p = Number(db.prepare("INSERT INTO projects (title) VALUES ('Gym page')").run().lastInsertRowid);
  updateSettings({ sable: { vatRegistered: true, seller: { name: "Test Trader" } } });
  const inv = invoices.create({ client_id: c.id, project_id: p, items: [{ description: "Design", quantity: 2, unit: 25_000 }], tax_rate: 20 });
  assert.equal(inv.subtotal, 50_000); assert.equal(inv.tax_amount, 10_000); assert.equal(inv.total, 60_000);
  assert.equal(revenue.overview().current.gross, 0, "an unpaid invoice isn't revenue");
  invoices.update(inv.id, { status: "sent" }); assert.equal(revenue.overview().outstanding.pence, 60_000);
  invoices.update(inv.id, { status: "paid" });
  revenue.income.create({ date: today, amount: 10_000, description: "Sale" }); revenue.income.create({ date: today, amount: 2_000, kind: "refund", description: "Refund" });
  expenses.create({ date: today, amount: 5_000, description: "Hosting", project_id: p });
  const o = revenue.overview(), m = o.current;
  assert.equal(m.gross, 60_000, "VAT isn't revenue"); assert.equal(m.net, 58_000); assert.equal(m.expenses, 5_000 + m.aiCosts); assert.equal(m.profit, 53_000 - m.aiCosts);
  assert.equal(revenue.projectProfit().find((x) => x.id === p).profit, 45_000);
  // The real AI bill replaces the metered estimate instead of being added to it.
  expenses.create({ date: today, amount: 900, description: "Anthropic", tax_category: "ai_api" });
  assert.equal(revenue.monthFigures(month).profit, 58_000 - 5_000 - 900);
  const started = addDays(`${month}-01`, -20);
  revenue.subscriptions.create({ client_id: c.id, amount: 2_000, started });
  const yearly = revenue.subscriptions.create({ client_id: c.id, amount: 12_000, interval: "year", started }), trial = revenue.subscriptions.create({ client_id: c.id, amount: 9_999, status: "trial", started });
  assert.equal(revenue.overview().mrr, 3_000); assert.equal(revenue.overview().arr, 36_000); assert.ok(trial.id);
  revenue.subscriptions.update(yearly.id, { status: "cancelled" });
  assert.deepEqual(revenue.overview().churn, { rate: 0.5, lost: 1, atStart: 2 }); assert.equal(revenue.overview().mrr, 2_000);
  assert.equal(revenue.overview().cash.pence, null, "cash stays blank until you enter it");
});
test("invoice numbers never repeat, and issued invoices can't be rewritten or deleted", () => {
  const c = clients.list()[0], mk = () => invoices.create({ client_id: c.id, items: [{ description: "x", quantity: 1, unit: 100 }] });
  const a = mk(); invoices.remove(a.id); const b = mk(); assert.notEqual(a.number, b.number);
  invoices.update(b.id, { status: "sent" });
  assert.throws(() => invoices.update(b.id, { items: [{ description: "y", quantity: 1, unit: 1 }] }), (e) => e.status === 409);
  assert.throws(() => invoices.remove(b.id), (e) => e.status === 409);
  const html = revenue.invoiceHtml({ ...invoices.get(b.id), notes: "<script>alert(1)</script>" });
  assert.doesNotMatch(html, /<script>/); assert.doesNotMatch(html, /undefined|null/);
});

// ---------------------------------------------------------------- Opportunities and market
test("opportunity scores are weighted over what was scored, and evidence is counted separately", () => {
  assert.equal(opp.score({ demand: { score: 10, basis: "evidence" } }).overall, 100);
  const s = opp.score({ demand: { score: 10, basis: "evidence" }, willingness: { score: 5, basis: "guess" } });
  assert.equal(s.overall, Math.round((180 + 80) / 34 * 100) / 10); assert.equal(s.scores.willingness.basis, "assumption"); assert.ok(Math.abs(s.evidenced - 0.18) < 1e-9);
  assert.equal(opp.score({}).overall, null); assert.equal(Object.values(opp.CRITERIA).reduce((n, c) => n + c.weight, 0), 100);
  const o = opp.create({ title: "Gym page", summary: "x" }), conv = opp.convert(o.id, { type: "website" });
  assert.ok(conv.project_id || conv.projectId || conv.opportunity?.project_id, JSON.stringify(conv).slice(0, 200));
});
test("market findings keep their history", () => {
  const s = market.subjects.create({ name: "ExampleGym" });
  market.saveFindings(s.id, { summary: "one" }, null); market.saveFindings(s.id, { summary: "two" }, null);
  const f = market.subjects.full(s.id);
  assert.equal(f.profile.summary, "two"); assert.equal(f.snapshots.length, 2);
  assert.throws(() => market.subjects.create({ name: "x", url: "javascript:alert(1)" }));
});

// ---------------------------------------------------------------- Trading
const DAY = 86400_000, bar = (i, o, c) => [new Date(Date.UTC(2020, 0, 1) + i * DAY).toISOString().slice(0, 10), o, Math.max(o, c), Math.min(o, c), c, 0];
test("backtests act the day after a signal, pay costs and never see the future", () => {
  // Flat, then a jump on day 3. Buying after day 1's close must fill at day 2's open.
  const bars = [bar(0, 100, 100), bar(1, 100, 100), bar(2, 110, 120), bar(3, 130, 130)];
  const r = trading.simulate(bars, (i) => (i >= 1 ? 1 : 0), trading.cleanCosts({ cash: 1000, feeBps: 0, spreadBps: 0, slippageBps: 0 }));
  assert.ok(Math.abs(r.totalReturn - (130 / 110 - 1)) < 1e-9, `return ${r.totalReturn}`);
  const costly = trading.simulate(bars, (i) => (i >= 1 ? 1 : 0), trading.cleanCosts({ cash: 1000, feeBps: 100, spreadBps: 0, slippageBps: 0 }));
  assert.ok(costly.totalReturn < r.totalReturn);
  // Changing tomorrow must never change a decision already made: same bars up to a point, different afterwards.
  const s = trading.series(trading.synthetic({ seed: 3 }).id, { bars: true }).bars, cut = 400, other = s.map((b, i) => (i > cut ? [b[0], b[1] * 3, b[2] * 3, b[3] * 3, b[4] * 3, b[5]] : b));
  for (const [k, st] of Object.entries(trading.STRATEGIES)) { const p = trading.cleanParams(k), a = st.signal(s, p), b = st.signal(other, p); for (let i = 0; i <= cut; i++) for (const held of [false, true]) assert.equal(a(i, held), b(i, held), `${k} day ${i}`); }
});
test("backtests hold data back, warn about weak evidence and can be saved", () => {
  const sr = trading.allSeries()[0], r = trading.runBacktest({ seriesId: sr.id, kind: "sma_cross", params: { fast: 20, slow: 50 }, costs: {} });
  assert.ok(r.outOfSample && r.inSample && r.outOfSampleBenchmark); assert.ok(r.splitDate > sr.from && r.splitDate < sr.to);
  assert.ok(r.all.maxDrawdown >= 0 || r.all.maxDrawdown <= 0); assert.ok(r.warnings.length > 0); assert.equal(trading.backtestGet(r.id).kind, "sma_cross");
  assert.match(JSON.stringify(r.data), /synthetic/);
  assert.throws(() => trading.cleanParams("sma_cross", { fast: 50, slow: 20 }), /shorter/);
});
test("paper accounts can't overspend, sell what they don't hold, or lose track of cash", () => {
  const sr = trading.allSeries()[0], a = trading.createAccount({ cash: 1000, currency: sr.currency }), q = 500 / sr.last;
  assert.throws(() => trading.paperTrade(a.id, { seriesId: sr.id, side: "sell", quantity: 1 }), /can't sell/);
  assert.throws(() => trading.paperTrade(a.id, { seriesId: sr.id, side: "buy", quantity: q * 3 }), /would cost/);
  trading.paperTrade(a.id, { seriesId: sr.id, side: "buy", quantity: q });
  const end = trading.paperTrade(a.id, { seriesId: sr.id, side: "sell", quantity: q });
  assert.equal(end.positions.length, 0); assert.ok(end.cash < 1000 && end.cash > 990, "a round trip costs the spread and fees"); assert.ok(Math.abs(end.cash - 1000 - end.realised) < 1e-6);
  assert.equal(trading.positionSize({ account: 10_000, riskPct: 1, entry: 100, stop: 95 }).quantity, 20);
  assert.throws(() => trading.positionSize({ account: 10_000, riskPct: 1, entry: 100, stop: 105 }), /below/);
});
test("price files are checked before they are saved", () => {
  const rows = Array.from({ length: 80 }, (_, i) => bar(i, 10 + i, 11 + i).slice(0, 5).join(","));
  const s = trading.importCsv({ symbol: "MINE", text: `Date,Open,High,Low,Close\n${rows.join("\n")}` });
  assert.equal(s.count, 80);
  assert.throws(() => trading.importCsv({ symbol: "BAD", text: "Date,Open,High,Low,Close\n2020-01-01,a,b,c,d" }));
});

// ---------------------------------------------------------------- Workspaces
test("a workspace keeps versions, restores them, and refuses paths outside itself", async () => {
  const s = studio.create({ title: "Test site", type: "website", goal: "Test" });
  for (const p of ["../x", "/etc/passwd", "a/../../b", "a\\..\\b", ".env", ""]) assert.throws(() => studio.cleanPath(p), undefined, p);
  const v1 = studio.get(s.id).head;
  studio.commit(s.id, { "note.txt": "one" }, { message: "add" });
  assert.equal(studio.readFile(s.id, "note.txt"), "one");
  studio.restore(s.id, v1); assert.throws(() => studio.readFile(s.id, "note.txt")); assert.ok(studio.history(s.id).length >= 3, "restoring adds a version instead of erasing one");
  const ok = await studio.runChecks(s.id); assert.equal(ok.ok, true, JSON.stringify(ok.results.filter((r) => !r.ok)));
  studio.commit(s.id, { "app.js": "const = ;" }); const bad = await studio.runChecks(s.id); assert.equal(bad.ok, false);
  studio.commit(s.id, { "app.js": 'const k = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789";' }); assert.equal((await studio.runChecks(s.id)).ok, false, "a leaked key fails the checks");
});
test("project tests run sealed off from SABLE's files, network and secrets", async () => {
  const s = studio.create({ title: "Hostile", type: "website", goal: "Test" });
  studio.commit(s.id, { "tests/escape.test.mjs": `import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
    test("no files outside", () => assert.throws(() => fs.readFileSync(${JSON.stringify(path.join(dir, "jarvis.db"))})));
    test("no writing", () => assert.throws(() => fs.writeFileSync("x.txt", "x")));
    test("no secrets", () => assert.equal(process.env.ANTHROPIC_API_KEY, undefined));
    test("no network", async () => { await assert.rejects(async () => { await fetch("http://127.0.0.1:1/"); }); });
    test("no processes", async () => { let cp; try { cp = await import("node:child_process"); } catch { return; } assert.throws(() => cp.execSync("id")); });` });
  const r = await studio.runChecks(s.id);
  assert.equal(r.ok, true, r.log);
});

test("price downloads read each source's own column order, page through long histories and drop today's unfinished day", async () => {
  const c = await trading.fetchSeries("BTC-USD", { days: 700 }), bars = trading.series(c.id, { bars: true }).bars, last = bars.at(-1);
  assert.deepEqual(last.slice(1), [100, 120, 90, 110, 5], "open, high, low, close, volume"); assert.ok(last[0] < new Date().toISOString().slice(0, 10));
  assert.ok(bars.length >= 695 && new Set(bars.map((b) => b[0])).size === bars.length, `${bars.length} days, none twice`); assert.equal(c.source, "coinbase"); assert.equal(c.currency, "USD");
  assert.ok(prices.hits.filter((h) => h.includes("candles")).length >= 3);
  const f = await trading.fetchSeries("GBP/USD", { days: 365 }); assert.equal(f.source, "ecb"); assert.equal(f.last, 1.25); assert.match(f.delay, /./);
  prices.mode = "limited"; await assert.rejects(() => trading.fetchSeries("BTC-USD")); prices.mode = "ok";
  await assert.rejects(() => trading.fetchSeries("MADE-UP"), /listed markets/);
});
test("prices say whether they are current, and a failed refresh keeps the old ones and says why", async () => {
  // Sources publish on their own calendars: weekends and bank holidays aren't "missing" for the ECB.
  const at = (s) => Date.parse(s);
  assert.equal(trading.expectedDay("ecb", at("2026-12-26T12:00:00Z")), "2026-12-24"); assert.equal(trading.expectedDay("ecb", at("2026-12-21T12:00:00Z")), "2026-12-18"); assert.equal(trading.expectedDay("ecb", at("2026-12-21T18:00:00Z")), "2026-12-21");
  assert.equal(trading.expectedDay("ecb", at("2026-04-06T20:00:00Z")), "2026-04-02", "Good Friday and Easter Monday"); assert.equal(trading.expectedDay("coinbase", at("2026-12-26T01:00:00Z")), "2026-12-24"); assert.equal(trading.expectedDay("coinbase", at("2026-12-26T03:00:00Z")), "2026-12-25");
  assert.equal(trading.freshness({ source: "coinbase", to: "2026-12-20" }, at("2026-12-26T03:00:00Z")).daysBehind, 5); assert.equal(trading.freshness({ source: "synthetic", to: "2020-01-01" }).state, "synthetic");
  prices.mode = "ok"; const s = await trading.fetchSeries("BTC-USD", { days: 700 }); assert.equal(s.freshness.state, "current"); assert.equal(s.kind, "historical"); assert.equal(s.missing.count, 0);
  // Cut ten days off the end: it is outdated, a pretend trade is refused, and refreshing fills in only what is new.
  const cut = (n) => { const b = JSON.parse(db.prepare("SELECT bars FROM market_series WHERE id = ?").get(s.id).bars); db.prepare("UPDATE market_series SET bars = ?, checked_at = NULL WHERE id = ?").run(JSON.stringify(b.slice(0, -n)), s.id); };
  cut(10); const old = trading.series(s.id); assert.equal(old.freshness.state, "outdated"); assert.equal(old.freshness.daysBehind, 10);
  const acc = trading.createAccount({ cash: 10_000 }); assert.throws(() => trading.paperTrade(acc.id, { seriesId: s.id, side: "buy", quantity: 1 }), /old price/);
  prices.mode = "limited"; assert.equal((await trading.refreshDue())[0].ok, false); const failed = trading.series(s.id); assert.equal(failed.count, old.count, "nothing lost"); assert.match(failed.freshness.error, /limiting/);
  prices.mode = "ok"; assert.deepEqual(await trading.refreshDue(), [], "not tried again straight away");
  prices.mode = "limited"; assert.equal((await trading.refreshDue(Date.now() + 6 * 60_000)).find((r) => r.symbol === "BTC-USD").ok, false, "after a failure it tries again in five minutes"); prices.mode = "ok";
  const hits = prices.hits.length; assert.equal((await trading.refreshDue(Date.now(), { starting: true })).find((r) => r.symbol === "BTC-USD").ok, true, "and at once when SABLE starts"); const fresh = trading.series(s.id);
  assert.equal(fresh.count, s.count); assert.equal(fresh.freshness.state, "current"); assert.equal(fresh.freshness.error, null); assert.equal(prices.hits.length - hits, 1, "one small request, not the whole history");
  assert.equal(trading.paperTrade(acc.id, { seriesId: s.id, side: "buy", quantity: 1 }).positions.length, 1);
  prices.mode = "junk"; await assert.rejects(() => trading.fetchSeries("BTC-USD"), /isn't price data/); await assert.rejects(() => trading.fetchSeries("GBP/USD"), /isn't price data/); assert.equal(trading.series(s.id).count, s.count); prices.mode = "ok";
  assert.deepEqual(trading.gaps([["2026-01-01"], ["2026-01-02"], ["2026-01-05"]], "coinbase"), ["2026-01-03", "2026-01-04"]); assert.deepEqual(trading.gaps([["2026-01-02"], ["2026-01-05"]], "ecb"), []);
});
test("a latest price is only called live when it is", async () => {
  prices.mode = "ok"; const q = await trading.quote("BTC-USD"); assert.equal(q.state, "live"); assert.equal(q.price, 110.5);
  const fx = await trading.quote("GBP/USD"); assert.equal(fx.live, false); assert.equal(fx.state, "daily"); assert.match(fx.text, /not live/);
  prices.mode = "limited"; const old = await trading.quote("BTC-USD", { maxAgeMs: 0 }); assert.equal(old.live, false); assert.equal(old.state, "outdated"); assert.equal(old.price, 110.5); assert.match(old.error, /limiting/);
  const none = await trading.quote("SOL-USD"); assert.equal(none.price, null); assert.equal(none.state, "unavailable"); prices.mode = "ok";
  prices.tickerAt = "2026-01-01T00:00:00Z"; assert.equal((await trading.quote("ETH-USD")).state, "outdated", "a price the exchange gave long ago"); prices.tickerAt = null;
});
test("market analysis: figures that can be checked by hand, honest limits, and the risk of a pretend trade", () => {
  const day = (i) => new Date(Date.UTC(2023, 0, 1) + i * 86400_000).toISOString().slice(0, 10), csv = (f, n) => `Date,Open,High,Low,Close\n${Array.from({ length: n }, (_, i) => { const c = f(i); return `${day(i)},${c},${c * 1.01},${c * 0.99},${c}`; }).join("\n")}`;
  const up = analysis.analyse(trading.importCsv({ symbol: "UP", text: csv((i) => 100 + i, 400) }).id);
  assert.equal(up.close, 499); assert.equal(up.indicators.sma20, 489.5); assert.equal(up.indicators.sma200, 399.5); assert.equal(up.indicators.rsi14, 100); assert.equal(up.reading.bias, "bullish"); assert.equal(up.reading.against.length, 0);
  assert.ok(Math.abs(up.change.week - (499 / 492 - 1)) < 1e-12, "a week is seven days, not five rows"); assert.ok(Math.abs(up.change.year - (499 / 134 - 1)) < 1e-12);
  assert.ok(up.limits.some((l) => /can't tell you/.test(l)) && up.data.type.includes("not live") && up.confidence !== "high");
  const down = analysis.analyse(trading.importCsv({ symbol: "DOWN", text: csv((i) => 1000 - i, 400) }).id); assert.equal(down.reading.bias, "bearish");
  const wave = trading.importCsv({ symbol: "WAVE", text: csv((i) => 100 + 10 * Math.sin((i * Math.PI) / 20), 410) }), w = analysis.analyse(wave.id);
  assert.ok(w.levels.support.some((l) => Math.abs(l.price / (90 * 0.99) - 1) < 0.01 && l.touches >= 5), JSON.stringify(w.levels)); assert.ok(w.levels.resistance.some((l) => Math.abs(l.price / (110 * 1.01) - 1) < 0.01));
  const short = analysis.analyse(trading.importCsv({ symbol: "SHORT", text: csv((i) => 100 + i, 80) }).id); assert.equal(short.indicators.sma200, null); assert.equal(short.similar.enough, false); assert.equal(short.confidence, "low");
  const t = analysis.tradeRisk({ seriesId: wave.id, entry: 100, stop: 95, target: 110, account: 10_000, riskPct: 1 }); assert.ok(Math.abs(t.rewardToRisk - 2) < 1e-9); assert.ok(Math.abs(t.winsNeeded - 1 / 3) < 1e-9); assert.ok(Math.abs(t.quantity - 20) < 1e-9 && Math.abs(t.lossAtStop - 100) < 1e-9); assert.ok(Math.abs(t.history.stopFirst + t.history.targetFirst + t.history.neither - 1) < 1e-9);
  const s = analysis.tradeRisk({ seriesId: wave.id, side: "short", entry: 100, stop: 105, account: 10_000 }); assert.equal(s.lossAtStop, 100); assert.ok(s.warnings.some((x) => /no upper limit/.test(x)));
  assert.throws(() => analysis.tradeRisk({ seriesId: wave.id, entry: 100, stop: 105 }), /below/); assert.throws(() => analysis.tradeRisk({ seriesId: wave.id, entry: 100, stop: 95, target: 90 }), /above/);
});
test("content: parts, measured scripts, projects and export", () => {
  const c = media.content.create({ title: "Lighthouses", titles: "1. Short one\n- " + "x".repeat(70), script: "# Opening\nNARRATOR: [Sea] The light went out.\n(pause) It never came back." });
  assert.equal(c.measures.words, 8); assert.equal(c.measures.titles[0].text, "Short one"); assert.equal(c.measures.titles[1].long, true); assert.ok(c.measures.missing.includes("Thumbnail idea"));
  assert.throws(() => media.content.create({ title: "" }), /required/); assert.throws(() => media.content.update(c.id, { status: "viral" }), /must be one of/);
  const p = media.convert(c.id); assert.ok(p.projectId); assert.equal(p.content.project_id, p.projectId); assert.throws(() => media.convert(c.id), /already/); assert.match(media.markdown(c.id).text, /## Script/);
});
void getSettings;
