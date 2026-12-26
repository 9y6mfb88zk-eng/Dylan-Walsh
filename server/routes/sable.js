// SABLE platform API: agents, approvals, spending, opportunities, revenue, studio, market, trading.
import express from "express";
import { getSettings, updateSettings } from "../db.js";
import { auditFromReq } from "../security/audit.js";
import { rateLimit } from "../security/ratelimit.js";
import { changed } from "../realtime.js";
import { mountCrud } from "../services/crud.js";
import { invoices } from "../services/records.js";
import { brainReady } from "../brain.js";
import { config } from "../config.js";
import * as runs from "../sable/runs.js";
import * as approvals from "../sable/approvals.js";
import * as usage from "../sable/usage.js";
import * as opp from "../sable/opportunities.js";
import * as revenue from "../sable/revenue.js";
import * as studio from "../sable/studio.js";
import * as market from "../sable/market.js";
import * as trading from "../sable/trading.js";
import * as analysis from "../sable/analysis.js";
import * as media from "../sable/content.js";
import { capabilities } from "../sable/sandbox.js";
import { TYPES } from "../sable/templates.js";
import { describeAgents, AGENTS } from "../sable/agents.js";
import { needPermission, taskCovered } from "../ai/policy.js";
import { aiBrief } from "./ai.js";
import { TOOLS } from "../sable/tools.js";
import { startRun, mountBackground } from "../sable/service.js";
import { workerStatus } from "../sable/worker.js";

export const router = express.Router();
export const publicRouter = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);
const by = (req) => req.auth.deviceId;
const nf = (res) => res.status(404).json({ error: "Not found" });
const send = (res, v, status = 200) => (v ? res.status(status).json(v) : nf(res));

// ---------------------------------------------------------------- Generated sites
// These pages contain generated code. The sandbox directive gives them an origin of their own, so their scripts can't
// read SABLE's cookies, storage or API even though they share its address. Their network access is limited to their own files.
function serveSite(res, req, file, base) {
  if (!file) return res.status(404).type("text/plain").send("There's nothing at this address.");
  const own = `${req.protocol}://${req.get("host")}${base}`;
  res.setHeader("content-security-policy", `sandbox allow-scripts allow-forms allow-modals allow-pointer-lock; default-src 'none'; script-src ${own} 'unsafe-inline'; style-src ${own} 'unsafe-inline'; img-src ${own} data: blob:; media-src ${own} data: blob:; font-src ${own} data:; connect-src ${own}; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`);
  res.setHeader("x-frame-options", "SAMEORIGIN");
  res.setHeader("access-control-allow-origin", "*");          // needed because the sandboxed page has no origin; the files are what it is already showing
  res.setHeader("cache-control", "no-store");
  res.setHeader("referrer-policy", "no-referrer");
  res.type(file.type).send(file.body);
}
const rest = (req) => (Array.isArray(req.params.path) ? req.params.path.join("/") : req.params.path || "");
publicRouter.get(["/site/:slug", "/preview/:token"], (req, res, next) => (req.path.endsWith("/") ? next() : res.redirect(302, `${req.path}/`)));
publicRouter.get("/site/:slug/{*path}", rateLimit({ name: "site", limit: 300, windowMs: 60_000 }), wrap((req, res) => serveSite(res, req, studio.publishedFile(req.params.slug, rest(req)), `/site/${encodeURIComponent(req.params.slug)}/`)));
publicRouter.get("/preview/:token/{*path}", rateLimit({ name: "site", limit: 300, windowMs: 60_000 }), wrap((req, res) => serveSite(res, req, studio.previewFile(req.params.token, rest(req)), `/preview/${encodeURIComponent(req.params.token)}/`)));

// ---------------------------------------------------------------- Overview and settings
export const statusLine = () => ({ counts: runs.counts(), approvals: approvals.pendingCount(), halted: usage.isHalted(), phase: runs.currentPhase(), worker: workerStatus(), ai: brainReady(), engine: aiBrief() });
router.get("/api/sable/status", (_req, res) => res.json(statusLine()));
/** What the Command Centre shows about agents and the business, in one request. */
router.get("/api/sable/overview", (_req, res) => {
  const r = revenue.overview(), u = usage.usageSummary(), best = opp.list().find((o) => !["rejected", "converted"].includes(o.status) && o.overall != null);
  res.json({ ...statusLine(), runs: runs.list({ limit: 4 }), pending: approvals.list({ status: "pending" }).map((a) => ({ id: a.id, title: a.title, expiresAt: a.expiresAt })),
    revenue: { hasRecords: r.hasRecords, month: r.month, profit: r.current.profit, target: r.target.pence, fraction: r.target.fraction }, usage: { pence: u.month.pence, capPence: u.month.capPence }, best: best ? { id: best.id, title: best.title, overall: best.overall } : null });
});

const MONEY = { monthlyCapPence: [0, 1_000_000], dailyCapPence: [0, 1_000_000], dailyBackgroundCapPence: [0, 100_000], runCapPence: [1, 20_000], targetProfitPence: [0, 100_000_000] };
// An emptied box or a stray value is refused rather than read as £0 or 1p.
const amount = (v) => (typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN);
router.patch("/api/sable/settings", (req, res) => {
  const b = req.body || {}, p = {};
  for (const [k, [lo, hi]] of Object.entries(MONEY)) if (k in b) { const n = Math.round(amount(b[k])); if (!Number.isFinite(n) || n < lo || n > hi) return res.status(400).json({ error: `Enter an amount between £${(lo / 100).toFixed(2)} and £${(hi / 100).toLocaleString("en-GB")}.` }); p[k] = n; }
  if ("usdToGbp" in b) { const n = amount(b.usdToGbp); if (!(n >= 0.3 && n <= 2)) return res.status(400).json({ error: "The exchange rate should be the number of pounds in one dollar, such as 0.79." }); p.usdToGbp = n; }
  if ("concurrency" in b) p.concurrency = Math.max(1, Math.min(4, Math.round(Number(b.concurrency)) || 1));
  if ("approvalHours" in b) p.approvalHours = Math.max(1, Math.min(168, Math.round(Number(b.approvalHours)) || 24));
  if ("vatRegistered" in b) p.vatRegistered = b.vatRegistered === true;
  if (b.seller && typeof b.seller === "object") p.seller = Object.fromEntries(["name", "address", "email", "companyNumber", "taxNumber", "paymentDetails"].filter((k) => k in b.seller).map((k) => [k, String(b.seller[k] ?? "").trim().slice(0, k === "address" || k === "paymentDetails" ? 500 : 160)]));
  updateSettings({ sable: p });
  auditFromReq(req, "sable.settings", { keys: Object.keys(p) });
  changed("settings", "usage", "business");
  res.json(getSettings().sable);
});
router.get("/api/sable/usage", (_req, res) => res.json({ ...usage.usageSummary(), models: { chat: config.model, research: config.researchModel } }));

// ---------------------------------------------------------------- Agents
const LEVELS = [
  { level: 1, title: "On their own", items: ["Research and analysis", "Writing drafts", "Saving to your private records", "Writing code in an isolated workspace and testing it there"] },
  { level: 2, title: "Only after you approve that exact action", items: ["Publishing a site", "Adding to your Google calendar", "Making a task repeat, since it costs money each time"] },
  { level: 3, title: "Never: no tool for it exists", items: ["Moving money or making payments", "Placing trades", "Sending email or messages", "Buying or subscribing to anything", "Reading private accounts", "Running commands on your computer", "Changing SABLE's own code or settings"] },
];
router.get("/api/agents", (_req, res) => res.json({ agents: describeAgents().map((a) => ({ ...a, tools: a.tools.map((t) => ({ name: t, description: TOOLS[t].description, level: typeof TOOLS[t].level === "function" ? 2 : TOOLS[t].level })) })), levels: LEVELS, settings: { runCapPence: usage.sableSettings().runCapPence }, ...statusLine() }));
router.get("/api/runs", (req, res) => res.json(runs.list({ status: req.query.status, projectId: req.query.project, limit: Math.min(Number(req.query.limit) || 60, 200) })));
router.get("/api/runs/:id", (req, res) => send(res, runs.view(runs.rawRun(req.params.id), { full: true })));
router.post("/api/runs", rateLimit({ name: "runs", limit: 30, windowMs: 10 * 60_000 }), wrap((req, res) => {
  const b = req.body || {};
  const r = startRun({ agent: b.agent, objective: b.objective, context: b.context, module: b.module, projectId: b.projectId, studioId: b.studioId, subjectId: b.subjectId, opportunityId: b.opportunityId, permissionLevel: b.permissionLevel ?? 2, budgetPence: b.budgetPence, idempotencyKey: b.idempotencyKey });
  auditFromReq(req, "agent.started", { run: r.id, agent: r.agent });
  res.status(202).json(r);
}));
router.post("/api/runs/:id/pause", wrap((req, res) => res.json({ ok: runs.pause(req.params.id, { by: by(req) }) })));
router.post("/api/runs/:id/cancel", wrap((req, res) => res.json({ ok: runs.cancel(req.params.id, { by: by(req) }) })));
router.post("/api/runs/:id/resume", wrap((req, res) => {
  const r = runs.rawRun(req.params.id), root = r && runs.rawRun(r.parent_id || r.id), budget = req.body?.budgetPence ? runs.budgetOf(req.body.budgetPence) : root && Math.ceil(usage.microsToPence(root.budget_micros));
  // A task nobody has agreed to pay for yet asks here. Raising a task's limit asks again, because that is new money.
  if (r && ["paused", "failed"].includes(r.status) && AGENTS[r.agent]?.engine !== "local" && (!root.paid_ok || req.body?.budgetPence) && !taskCovered(budget)) needPermission({ purpose: `agent:${root.agent}`, what: `Continue a background task: ${AGENTS[root.agent]?.label || root.agent}`, reason: root.objective.slice(0, 200), maxPence: budget });
  const out = runs.resume(req.params.id, { by: by(req), budgetPence: req.body?.budgetPence });
  if (!root.paid_ok) runs.allowSpending(root.id);
  res.json(out);
}));
router.post("/api/runs/:id/answer", wrap((req, res) => res.json(runs.answer(req.params.id, req.body?.text, { by: by(req) }))));
router.delete("/api/runs/:id", wrap((req, res) => { runs.remove(req.params.id); auditFromReq(req, "agent.deleted", { run: req.params.id }); res.json({ ok: true }); }));
router.post("/api/agents/stop", wrap((req, res) => res.json(runs.halt({ by: by(req), reason: req.body?.reason }))));
router.post("/api/agents/release", wrap((req, res) => res.json(runs.unhalt({ by: by(req), resumeAll: req.body?.resumeAll === true }))));

mountBackground(router);
router.get("/api/approvals", (req, res) => res.json(approvals.list({ status: req.query.status === "all" ? "all" : "pending" })));
router.get("/api/approvals/:id", (req, res) => send(res, approvals.get(req.params.id)));
router.post("/api/approvals/:id", wrap((req, res) => res.json(approvals.decide(req.params.id, req.body?.decision, { deviceId: by(req), note: req.body?.note }))));

// ---------------------------------------------------------------- Opportunities
router.get("/api/opportunities/meta", (_req, res) => res.json({ criteria: opp.CRITERIA, sections: opp.REPORT_SECTIONS, types: TYPES }));
router.get("/api/opportunities", (req, res) => res.json(opp.list({ status: req.query.status })));
router.get("/api/opportunities/:id", (req, res) => send(res, opp.get(req.params.id)));
router.post("/api/opportunities", wrap((req, res) => res.status(201).json(opp.create(req.body))));
router.patch("/api/opportunities/:id", wrap((req, res) => res.json(opp.update(req.params.id, req.body))));
router.delete("/api/opportunities/:id", (req, res) => res.json({ ok: opp.remove(req.params.id) }));
router.post("/api/opportunities/:id/validation", wrap((req, res) => res.status(201).json(opp.addValidation(req.params.id, req.body))));
router.delete("/api/opportunities/validation/:vid", (req, res) => res.json({ ok: opp.removeValidation(req.params.vid) }));
router.post("/api/opportunities/:id/convert", wrap((req, res) => res.status(201).json(opp.convert(req.params.id, { type: req.body?.type || null }))));

// ---------------------------------------------------------------- Revenue Centre
router.get("/api/revenue", (_req, res) => res.json({ ...revenue.overview(), seller: usage.sableSettings().seller, categories: { income: revenue.INCOME_TAX, expense: revenue.EXPENSE_TAX } }));
router.get("/api/revenue/audit", (_req, res) => res.json(revenue.auditTrail()));
router.post("/api/revenue/cash", (req, res) => res.json(revenue.setCash(req.body?.pence ?? null)));
mountCrud(router, "/api/products", revenue.products);
mountCrud(router, "/api/subscriptions", revenue.subscriptions, { listFilters: ["status", "client_id"] });
mountCrud(router, "/api/income", revenue.income, { listFilters: ["project_id", "client_id", "kind"] });
router.get("/api/invoices/:id/print", (req, res) => {
  const i = invoices.get(req.params.id);
  if (!i) return nf(res);
  res.setHeader("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'");
  res.type("html").send(revenue.invoiceHtml(i));
});

// ---------------------------------------------------------------- Creation Studio
router.get("/api/studio/meta", wrap(async (_req, res) => res.json({ types: TYPES, sandbox: await capabilities() })));
router.get("/api/studio", (req, res) => res.json(studio.list({ game: req.query.game === undefined ? undefined : req.query.game === "1" })));
router.post("/api/studio", wrap((req, res) => { const b = req.body || {}; res.status(201).json(studio.create({ title: b.title, type: b.type, goal: b.goal, projectId: b.projectId, budget: b.budget, design: b.design })); }));
router.get("/api/studio/:id", wrap((req, res) => { const s = studio.get(req.params.id), figures = revenue.projectProfit().find((p) => p.id === s.projectId) || { revenue: 0, costs: 0, ai: 0, profit: 0 }; res.json({ ...s, figures, runs: runs.list({ projectId: s.projectId, limit: 20 }) }); }));
router.patch("/api/studio/:id", wrap((req, res) => res.json(studio.update(req.params.id, req.body || {}))));
router.delete("/api/studio/:id", wrap((req, res) => { if (req.body?.confirm !== "DELETE") return res.status(400).json({ error: "Confirmation missing" }); studio.remove(req.params.id); auditFromReq(req, "studio.deleted", { id: req.params.id }); res.json({ ok: true }); }));
router.get("/api/studio/:id/file", wrap((req, res) => res.json({ path: req.query.path, content: studio.readFile(req.params.id, req.query.path, req.query.version || null) })));
router.put("/api/studio/:id/files", express.json({ limit: "2mb" }), wrap((req, res) => res.json(studio.commit(req.params.id, req.body?.files || {}, { message: req.body?.message || "Edited in SABLE" }))));
router.get("/api/studio/:id/history", wrap((req, res) => res.json(studio.history(req.params.id))));
router.post("/api/studio/:id/restore", wrap((req, res) => res.json(studio.restore(req.params.id, req.body?.version))));
router.get("/api/studio/:id/checks", wrap((req, res) => res.json(studio.checks(req.params.id))));
router.post("/api/studio/:id/checks", rateLimit({ name: "checks", limit: 30, windowMs: 60_000 }), wrap(async (req, res) => res.json(await studio.runChecks(req.params.id))));
router.post("/api/studio/:id/publish", wrap((req, res) => { if (req.body?.confirm !== true) return res.status(400).json({ error: "Confirmation missing" }); const r = studio.publish(req.params.id, { slug: req.body?.slug }); auditFromReq(req, "studio.published", { id: req.params.id, path: r.path }); res.json(r); }));
router.post("/api/studio/:id/unpublish", wrap((req, res) => { auditFromReq(req, "studio.unpublished", { id: req.params.id }); res.json(studio.unpublish(req.params.id)); }));
router.get("/api/studio/:id/export.zip", wrap((req, res) => { const s = studio.get(req.params.id); res.setHeader("content-disposition", `attachment; filename="${studio.slugOf(s.title)}.zip"`); res.type("application/zip").send(studio.zip(s.id)); }));

// ---------------------------------------------------------------- Market Intelligence
mountCrud(router, "/api/market", market.subjects, { listFilters: ["kind"] });
router.get("/api/market/:id/full", (req, res) => send(res, market.subjects.full(req.params.id)));
router.post("/api/market/:id/research", rateLimit({ name: "runs", limit: 30, windowMs: 10 * 60_000 }), wrap((req, res) => {
  const s = market.subjects.get(req.params.id);
  if (!s) return nf(res);
  res.status(202).json(startRun({ agent: "market_intelligence", objective: market.brief(s), subjectId: s.id, permissionLevel: 1 }));
}));

// ---------------------------------------------------------------- Video and Content Studio
router.get("/api/content/meta", (_req, res) => res.json({ formats: media.FORMATS, statuses: media.STATUSES, parts: media.PARTS }));
mountCrud(router, "/api/content", media.content, { listFilters: ["status", "format"] });
router.post("/api/content/:id/convert", wrap((req, res) => res.status(201).json(media.convert(req.params.id))));
router.get("/api/content/:id/export.md", wrap((req, res) => { const m = media.markdown(req.params.id); res.setHeader("content-disposition", `attachment; filename="${studio.slugOf(m.name)}.md"`); res.type("text/markdown").send(m.text); }));

// ---------------------------------------------------------------- Trading Lab
router.get("/api/trading/briefing", (_req, res) => res.json(analysis.briefing()));
router.get("/api/trading/analysis/:id", wrap((req, res) => res.json(analysis.analyse(req.params.id))));
router.post("/api/trading/risk", wrap((req, res) => res.json(analysis.tradeRisk(req.body || {}))));
router.get("/api/trading/quote", rateLimit({ name: "quote", limit: 60, windowMs: 60_000 }), wrap(async (req, res) => res.json(await trading.quote(String(req.query.symbol || "")))));
router.post("/api/trading/refresh", rateLimit({ name: "mdata", limit: 12, windowMs: 60_000 }), wrap(async (req, res) => {
  const s = trading.series(req.body?.id); if (!["coinbase", "ecb"].includes(s.source)) return res.status(400).json({ error: "Only downloaded prices can be refreshed." });
  res.json(await trading.fetchSeries(s.symbol, { days: (s.freshness.daysBehind || 0) + 60 }));
}));
router.get("/api/trading/meta", (_req, res) => res.json({ strategies: Object.fromEntries(Object.entries(trading.STRATEGIES).map(([k, { signal, ...s }]) => { void signal; return [k, s]; })), markets: { ...trading.CRYPTO, ...trading.FX }, sources: trading.SOURCES }));
router.get("/api/trading/series", (_req, res) => res.json(trading.allSeries()));
router.get("/api/trading/series/:id", wrap((req, res) => res.json(trading.series(req.params.id, { bars: true }))));
router.delete("/api/trading/series/:id", wrap((req, res) => res.json({ ok: trading.removeSeries(req.params.id) })));
router.post("/api/trading/series/fetch", rateLimit({ name: "mdata", limit: 12, windowMs: 60_000 }), wrap(async (req, res) => res.json(await trading.fetchSeries(req.body?.symbol, { days: Number(req.body?.days) || 1000 }))));
router.post("/api/trading/series/synthetic", wrap((req, res) => res.json(trading.synthetic({ seed: Number(req.body?.seed) || 1 }))));
router.post("/api/trading/series/import", express.text({ type: "text/csv", limit: "3mb" }), wrap((req, res) => res.json(trading.importCsv({ symbol: req.query.symbol, currency: req.query.currency, text: req.body }))));
mountCrud(router, "/api/trading/strategies", trading.strategies);
mountCrud(router, "/api/trading/journal", trading.journal);
router.get("/api/trading/backtests", (_req, res) => res.json(trading.backtestList()));
router.get("/api/trading/backtests/:id", wrap((req, res) => res.json(trading.backtestGet(req.params.id))));
router.post("/api/trading/backtests", wrap((req, res) => res.status(201).json(trading.runBacktest(req.body || {}))));
router.delete("/api/trading/backtests/:id", (req, res) => res.json({ ok: trading.backtestRemove(req.params.id) }));
router.get("/api/trading/accounts", (_req, res) => res.json(trading.accounts()));
router.post("/api/trading/accounts", wrap((req, res) => res.status(201).json(trading.createAccount(req.body || {}))));
router.delete("/api/trading/accounts/:id", (req, res) => res.json({ ok: trading.removeAccount(req.params.id) }));
router.post("/api/trading/accounts/:id/trades", wrap((req, res) => res.status(201).json(trading.paperTrade(req.params.id, req.body || {}))));
router.post("/api/trading/position-size", wrap((req, res) => res.json(trading.positionSize(req.body || {}))));
