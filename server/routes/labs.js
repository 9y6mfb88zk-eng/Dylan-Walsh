// SABLE workspaces and the Trading Lab. Every AI action here runs only when the user asks (no schedules).
import express from "express";
import { z } from "zod";
import { rateLimit } from "../security/ratelimit.js";
import { auditFromReq } from "../security/audit.js";
import { lab, meta, generate, deepResearch, compare, toProject } from "../services/lab.js";
import * as markets from "../services/markets.js";
import { structured, brainReady, friendlyAiError } from "../brain.js";
import { analyse } from "../../public/js/sable/ta.js";

export const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => next(e.status ? e : friendlyAiError(e)));
const aiLimit = rateLimit({ name: "lab-ai", limit: 30, windowMs: 10 * 60_000 });

// ---------------------------------------------------------------- Workspaces
router.get("/api/lab/meta", (req, res) => res.json(meta()));
router.get("/api/lab/items", (req, res) => res.json(lab.list({ workspace: req.query.workspace, status: req.query.status, kind: req.query.kind, parentId: req.query.parent, limit: req.query.limit })));
router.get("/api/lab/items/:id", (req, res) => { const it = lab.get(req.params.id); it ? res.json({ ...it, children: lab.list({ parentId: it.id, status: "draft,saved" }) }) : res.status(404).json({ error: "Not found" }); });
router.post("/api/lab/items", (req, res) => res.status(201).json(lab.create({ ...(req.body || {}), status: req.body?.status === "draft" ? "draft" : "saved" })));
router.patch("/api/lab/items/:id", (req, res) => { const it = lab.update(req.params.id, req.body || {}); it ? res.json(it) : res.status(404).json({ error: "Not found" }); });
router.delete("/api/lab/items/:id", (req, res) => { auditFromReq(req, "lab.delete", { id: Number(req.params.id) }); res.json({ ok: lab.remove(req.params.id) }); });
router.post("/api/lab/:workspace/clear-drafts", (req, res) => res.json({ removed: lab.clearDrafts(req.params.workspace) }));
router.post("/api/lab/:workspace/generate", aiLimit, wrap(async (req, res) => {
  const b = req.body || {};
  res.status(201).json({ items: await generate({ workspace: req.params.workspace, tool: b.tool, prompt: b.prompt, options: b.options || {}, parentId: b.parentId || null }) });
}));
router.post("/api/lab/items/:id/research", rateLimit({ name: "lab-research", limit: 8, windowMs: 10 * 60_000 }), wrap(async (req, res) => res.json(await deepResearch(req.params.id))));
router.post("/api/lab/compare", aiLimit, wrap(async (req, res) => res.json(await compare(req.body?.ids || []))));
router.post("/api/lab/items/:id/project", aiLimit, wrap(async (req, res) => res.json(await toProject(req.params.id))));

// ---------------------------------------------------------------- Trading Lab (read-only market data)
router.get("/api/markets/watchlist", (req, res) => res.json(markets.watchlist.get()));
router.put("/api/markets/watchlist", (req, res) => res.json(markets.watchlist.set(req.body?.list)));
router.get("/api/markets/quotes", wrap(async (req, res) => res.json(await markets.quotes())));
router.get("/api/markets/search", wrap(async (req, res) => res.json(await markets.search(req.query.q))));
const assetFrom = (q) => ({ type: q.type === "fx" ? "fx" : "crypto", id: String(q.id || ""), symbol: String(q.symbol || q.id || ""), name: String(q.name || q.id || "") });
router.get("/api/markets/history", wrap(async (req, res) => {
  const h = await markets.history(assetFrom(req.query), req.query.days);
  res.json({ ...h, analysis: analyse(h.points.map((p) => p.v), { year: h.asset.type === "fx" ? 252 : 365 }) });
}));
const Summary = z.object({
  headline: z.string(), summary: z.string(),
  signals: z.array(z.object({ label: z.string(), tone: z.enum(["blue", "gold", "green", "red"]), detail: z.string() })),
  risks: z.array(z.string()), watch: z.array(z.string()),
});
const fmt = (x, d = 2) => (x == null ? "n/a" : Number(x).toFixed(d));
/** An AI market summary written ONLY from the numbers computed here (one request, when the user asks). */
router.post("/api/markets/analyse", aiLimit, wrap(async (req, res) => {
  if (!brainReady()) return res.status(503).json({ error: "The AI isn't set up yet — add an Anthropic key in API keys." });
  const asset = assetFrom(req.body || {});
  const h = await markets.history(asset, req.body?.days || 180);
  const a = analyse(h.points.map((p) => p.v), { year: asset.type === "fx" ? 252 : 365 });
  const facts = `Asset: ${asset.name} (${asset.symbol}), quoted in ${h.currency}. Source: ${h.source}, ${h.interval} closes, ${a.points} points from ${h.points[0]?.t} to ${h.points.at(-1)?.t}.
Last close: ${fmt(a.last, 4)}. Change: 7 days ${fmt(a.change.d7)}%, 30 days ${fmt(a.change.d30)}%, 90 days ${fmt(a.change.d90)}%.
Period high ${fmt(a.high, 4)}, low ${fmt(a.low, 4)}. SMA20 ${fmt(a.sma20, 4)}, SMA50 ${fmt(a.sma50, 4)}, SMA200 ${fmt(a.sma200, 4)}.
RSI(14) ${fmt(a.rsi14, 1)}. MACD ${fmt(a.macd, 5)} vs signal ${fmt(a.macdSignal, 5)} (histogram ${fmt(a.macdHist, 5)}).
Bollinger(20,2) ${fmt(a.bbLower, 4)} – ${fmt(a.bbUpper, 4)}. 30-day annualised volatility ${fmt(a.volatility30, 1)}%.
Nearest swing support ${fmt(a.support, 4)}, resistance ${fmt(a.resistance, 4)}. Rule-based read-out: ${a.trend}; ${a.notes.map((n) => n.text).join("; ")}.`;
  const out = await structured("markets:analyse", Summary, `You are SABLE, the user's AI operating system, writing a concise technical-analysis briefing for their research notes.
Use ONLY the figures below — do not add prices, news, events or numbers that aren't here. Describe what the indicators show, in plain English, with appropriate uncertainty.
This is research, not financial advice: never tell the user to buy or sell, never predict a price. headline: one sentence. summary: 3–5 sentences. signals: 3–6 items (tone green = constructive, red = weak, gold = caution, blue = neutral). risks: 2–4 short items. watch: 2–4 levels or conditions worth watching, taken from the figures.

${facts}`, { effort: "low", maxTokens: 3000 });
  if (!out) return res.status(422).json({ error: "The AI declined to summarise this." });
  auditFromReq(req, "markets.analyse", { asset: asset.id });
  res.json({ ...out, facts, analysis: a, asOf: h.points.at(-1)?.t, source: h.source, currency: h.currency });
}));
