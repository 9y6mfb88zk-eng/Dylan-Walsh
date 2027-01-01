// SABLE workspaces and the Trading Lab. Every AI action here runs only when the user asks (no schedules).
import express from "express";
import { z } from "zod";
import { rateLimit } from "../security/ratelimit.js";
import { auditFromReq } from "../security/audit.js";
import { lab, meta, generate, deepResearch, compare, toProject } from "../services/lab.js";
import * as markets from "../services/markets.js";
import { structured, brainReady, friendlyAiError, webResearch } from "../brain.js";
import { analyse, bestGuess, withLive } from "../../public/js/sable/ta.js";
import { config } from "../config.js";
import { db } from "../db.js";
import { changed } from "../realtime.js";
import { projects } from "../services/work.js";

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
  res.status(201).json({ items: await generate({ workspace: req.params.workspace, tool: b.tool, prompt: b.prompt, options: b.options || {}, parentId: b.parentId || null, projectId: b.projectId || null }) });
}));
router.post("/api/lab/items/:id/research", rateLimit({ name: "lab-research", limit: 8, windowMs: 10 * 60_000 }), wrap(async (req, res) => res.json(await deepResearch(req.params.id))));
router.post("/api/lab/compare", aiLimit, wrap(async (req, res) => res.json(await compare(req.body?.ids || []))));
// Link an existing item to a project (or unlink with projectId null) — no AI involved.
router.put("/api/lab/items/:id/project", (req, res) => {
  const it = lab.get(req.params.id); if (!it) return res.status(404).json({ error: "Not found" });
  const pid = req.body?.projectId == null ? null : Number(req.body.projectId);
  if (pid && !projects.get(pid)) return res.status(404).json({ error: "That project no longer exists." });
  db.prepare("UPDATE lab_items SET project_id = ?, status = CASE WHEN ? IS NOT NULL THEN 'saved' ELSE status END, updated_at = datetime('now') WHERE id = ?").run(pid, pid, it.id);
  changed("lab", "projects");
  res.json(lab.get(it.id));
});
router.post("/api/lab/items/:id/project", aiLimit, wrap(async (req, res) => res.json(await toProject(req.params.id))));

// ---------------------------------------------------------------- Trading Lab (read-only market data)
router.get("/api/markets/watchlist", (req, res) => res.json(markets.watchlist.get()));
router.put("/api/markets/watchlist", (req, res) => res.json(markets.watchlist.set(req.body?.list)));
router.get("/api/markets/quotes", wrap(async (req, res) => res.json(await markets.quotes())));
router.get("/api/markets/search", wrap(async (req, res) => res.json(await markets.search(req.query.q))));
const assetFrom = (q) => ({ type: q.type === "fx" ? "fx" : "crypto", id: String(q.id || ""), symbol: String(q.symbol || q.id || ""), name: String(q.name || q.id || "") });
router.get("/api/markets/history", wrap(async (req, res) => {
  const h = await markets.history(assetFrom(req.query), req.query.days);
  const v = h.points.map((p) => p.v), year = h.asset.type === "fx" ? 252 : 365;
  res.json({ ...h, analysis: analyse(v, { year }), guess: bestGuess(v, { year }) });
}));
const Summary = z.object({
  headline: z.string(), summary: z.string(),
  view: z.object({ call: z.string(), buy: z.string(), sell: z.string(), wrong_if: z.string() }),
  signals: z.array(z.object({ label: z.string(), tone: z.enum(["blue", "gold", "green", "red"]), detail: z.string() })),
  risks: z.array(z.string()), watch: z.array(z.string()),
});
const fmt = (x, d = 2) => (x == null ? "n/a" : Number(x).toFixed(d));
/** An AI market summary written ONLY from the numbers computed here (one request, when the user asks). */
// ---------------------------------------------------------------- What's happening: web news research, only when asked
const NEWS = new Map();
const newsKey = (a) => `${a.type}:${a.id}`.toLowerCase();
router.post("/api/markets/news", aiLimit, wrap(async (req, res) => {
  if (!brainReady()) return res.status(503).json({ error: "The AI isn't set up yet — add an Anthropic key in API keys." });
  if (!config.webSearch) return res.status(400).json({ error: "Web search is turned off (JARVIS_WEB_SEARCH=false), so SABLE can't look up the news." });
  const asset = assetFrom(req.body || {});
  if (!asset.id) return res.status(400).json({ error: "Choose an asset first." });
  const cached = NEWS.get(newsKey(asset));
  if (cached && !req.body?.fresh && Date.now() - cached.at < 20 * 60_000) return res.json({ ...cached, cached: true });
  const today = new Date().toISOString().slice(0, 10);
  const what = asset.type === "fx" ? `the ${asset.name} exchange rate (${asset.symbol})` : `${asset.name} (${asset.symbol}) cryptocurrency`;
  const r = await webResearch(`Today is ${today}. Using web search, find out what has been happening with ${what} over roughly the last two weeks, and anything scheduled in the next two weeks that could move it (e.g. central bank decisions, data releases, upgrades, regulation, ETF flows, big unlocks).
Write a short briefing for a private investor in British English with these Markdown headings: "What's happening" (3–6 bullet points, most important first, each with its date), "Coming up" (dated bullets, or say nothing notable was found), "What it could mean" (2–4 sentences: your honest best guess of how this news could push the price in the next few weeks, and how sure you are).
Rules: only state facts your sources support, and date them; if sources disagree, say so; do not quote a current price unless a source gives it with a date; do not invent events; if you find little, say so briefly.`, { maxUses: 6 });
  if (!r.text) return res.status(502).json({ error: "The news search didn't return anything. Try again in a moment." });
  const out = { asset, text: r.text, sources: r.sources.slice(0, 12), at: Date.now() };
  NEWS.set(newsKey(asset), out);
  auditFromReq(req, "markets.news", { asset: asset.id });
  res.json(out);
}));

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
  const live = Number(req.body?.live);
  const g = bestGuess(withLive(h.points.map((p) => p.v), live), { year: asset.type === "fx" ? 252 : 365 });
  const money = (x) => fmt(x, a.last < 10 ? 4 : 2);
  const P = g?.plan || {};
  const guessFacts = !g ? "Best-guess signal: not enough history." : `SABLE's rule-based best guess (horizon ${g.horizon}): ${g.label}, score ${g.score} on a -100 (sell) to +100 (buy) scale, confidence ${g.confidence}.
Why: ${g.parts.map((p) => `${p.label}: ${p.text}`).join("; ")}.
${Number.isFinite(live) && g.last === live ? `Levels are measured from the live price ${money(live)}. ` : ""}Levels: ${P.buyZone ? `buy zone ${money(P.buyZone[0])}–${money(P.buyZone[1])}, first target ${money(P.target)}, stop ${money(P.stop)} (reward:risk ${fmt(P.reward, 1)}:1)` : P.sellZone ? `sell zone ${money(P.sellZone[0])}–${money(P.sellZone[1])}, possible re-buy near ${money(P.rebuy)}, view wrong above ${money(P.invalidation)}` : `buy below ${money(P.buyBelow)}, sell above ${money(P.sellAbove)}`}.
Track record on this asset over this history (${g.track.horizon}-point horizon): buy signals ${g.track.buy.n} (right ${g.track.buy.hit ?? "n/a"}%), sell signals ${g.track.sell.n} (right ${g.track.sell.hit ?? "n/a"}%); price rose from ${g.track.base.up}% of all days. ${g.note}`;
  const n = NEWS.get(newsKey(asset));
  const newsFacts = n && Date.now() - n.at < 6 * 3600_000 ? `\n\nRecent news the user asked SABLE to research (web search, ${new Date(n.at).toISOString()}):\n${n.text.slice(0, 6000)}` : "";
  const out = await structured("markets:analyse", Summary, `You are SABLE, the user's AI operating system, writing a concise technical-analysis briefing for their research notes.
Use ONLY the figures below${newsFacts ? " and the researched news included with them" : ""} — do not add prices, news, events or numbers that aren't here. Describe what the indicators show, in plain English, with appropriate uncertainty.
The user has asked for SABLE's honest best guess on when to buy and sell. Give it in "view", built on the best-guess signal, its levels and its track record below: call = one or two sentences with the lean and how confident SABLE is (say plainly when the track record is weak); buy = when and at what price buying would make sense (use only the levels given); sell = when to take profit or get out (levels given); wrong_if = what would prove the view wrong. It is a best guess from past prices${newsFacts ? " and the news below" : ""}, not a certainty: never promise an outcome, never invent a price, level or event, and keep the uncertainty clear. headline: one sentence. summary: 3–5 sentences. signals: 3–6 items (tone green = constructive, red = weak, gold = caution, blue = neutral). risks: 2–4 short items. watch: 2–4 levels or conditions worth watching, taken from the figures.

${facts}

${guessFacts}${newsFacts}`, { effort: "low", maxTokens: 4000 });
  if (!out) return res.status(422).json({ error: "The AI declined to summarise this." });
  auditFromReq(req, "markets.analyse", { asset: asset.id });
  res.json({ ...out, facts, analysis: a, guess: g, usedNews: !!newsFacts, asOf: h.points.at(-1)?.t, source: h.source, currency: h.currency });
}));
