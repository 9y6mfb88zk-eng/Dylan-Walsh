// Who answers, and who is allowed to spend. Local AI is the everyday assistant. A Claude request needs permission that a
// signed-in person gave: for this one request, for this one task's budget, or a rule they set in AI & costs. The check
// itself is authorise(), called by metered() for every Claude request, so no agent, model or route can go round it.
import { db, getSettings, kvGet, kvSet } from "../db.js";
import { randomId, sha256 } from "../security/crypto.js";
import { audit } from "../security/audit.js";
import { config, CLAUDE_MODELS, applyModels, startModel } from "../config.js";
import { changed } from "../realtime.js";
import * as ollama from "./ollama.js";
import { microsToPence, penceToMicros, requestContext, spentByPermit, chatToday, worstCase, priceOf } from "../sable/usage.js";

export const PROVIDERS = { local: "Local AI", claude: "Claude API", hybrid: "Automatic hybrid" };
export const aiSettings = () => getSettings().ai;
export const claudeReady = () => !!config.anthropicKey;
const PERMIT_MINUTES = 15;
const now = () => new Date().toISOString();
const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });

/** What each kind of AI work is, whether the local model can do it, and what it needs. This is also what the page shows. */
export const FEATURES = [
  { id: "chat", label: "Everyday conversation, typed or spoken", re: /^chat/, local: true, note: "Ordinary questions, chat, and business, game and video ideas." },
  { id: "tasks", label: "Tasks, reminders, alarms, notes and calendar by asking", re: /^$/, local: true, note: "The reminders themselves are kept by SABLE and need no AI." },
  { id: "summary", label: "Conversation history and its summaries", re: /^summary/, local: true },
  { id: "briefing", label: "Morning, evening and weekly briefings", re: /^briefing/, local: true, note: "With no AI at all they are read out as plain facts. News headlines need Claude." },
  { id: "idea", label: "The daily business idea", re: /^idea/, local: true, note: "Written from general knowledge. It isn't checked against today's market." },
  { id: "draft", label: "Background drafting (ideas, plans, scripts, summaries)", re: /^draft/, local: true },
  { id: "proposal", label: "Client proposals", re: /^proposal/, local: true },
  { id: "document", label: "Reading a text document", re: /^document$/, local: true, note: "Long ones are read in part, and SABLE says so. PDFs need Claude." },
  { id: "trip", label: "Trip plans and situation report summaries", re: /^(wayfinder-plan|situation-report)/, local: true },
  { id: "pdf", label: "Reading PDFs", re: /^document-pdf/, local: false, why: "The local AI can't read PDF pages." },
  { id: "research", label: "Web research, comparisons and research dossiers", re: /^(research|ops-research|dossier)/, local: false, why: "It needs to search the web and read sources, which the local AI can't do." },
  { id: "agents", label: "Specialist agents: market research, game and software building, testing, finance and trading research", re: /^agent/, local: false, why: "It takes many careful steps with tools, which a model small enough for this computer can't do reliably." },
];
const featureOf = (purpose) => FEATURES.find((f) => f.re.test(purpose) && f.id !== "tasks") || { id: purpose, label: purpose, local: false, why: "Only Claude can do this." };
export const canBeLocal = (purpose) => featureOf(purpose).local;

/**
 * Which engine should do this. Never "claude" as a stand-in for a local model that isn't running: in that case it is null,
 * with the reason, and the caller may offer Claude and wait for an answer.
 */
export async function engineFor(purpose) {
  const provider = aiSettings().provider, f = featureOf(purpose);
  if (f.local) await ollama.current();
  const local = f.local && ollama.ready();
  if (provider === "claude" && claudeReady()) return { engine: "claude", reason: "You chose the Claude API." };
  if (local) return { engine: "local", reason: null };
  if (f.local) return { engine: null, reason: ollama.why(), canAsk: claudeReady() };
  return claudeReady() ? { engine: "claude", reason: f.why } : { engine: null, reason: `${f.why} It uses the Claude API, which isn't set up. You can add a key in API keys if you want it.`, canAsk: false };
}

// ---------------------------------------------------------------- Permission to spend
const gbp = (pence) => (pence < 1 ? "less than 1p" : pence < 100 ? `${Math.ceil(pence)}p` : `£${(pence / 100).toFixed(2)}`);
/** What requests like this have really cost, or null when there is too little to go on. */
function typical(purpose, model) {
  const r = db.prepare("SELECT AVG(c) AS a, COUNT(*) AS n FROM (SELECT SUM(cost_micros) AS c FROM ai_usage WHERE purpose = ? AND model LIKE ? AND partial = 0 GROUP BY COALESCE(permit_id, id) ORDER BY MAX(id) DESC LIMIT 30)").get(purpose, `${model}%`);
  return r.n >= 3 ? Math.ceil(r.a) : null;
}
/** With no history: this prompt, plus an ordinary-length answer. */
function guess(params) {
  if (!params) return null;
  const p = priceOf(params.model), chars = JSON.stringify([params.system || "", params.messages || [], params.tools || []]).length;
  const input = Math.min(chars / 4, 300_000), r = p.longAfter && input > p.longAfter ? p.long : p;
  return Math.ceil(input * r.in + Math.min(500, params.max_tokens || 500) * r.out);
}
const view = (r) => r && { id: r.id, purpose: r.purpose, what: r.what, reason: r.reason, model: r.model, estimatePence: r.estimate_micros == null ? null : +microsToPence(r.estimate_micros).toFixed(4), maxPence: +microsToPence(r.max_micros).toFixed(4), status: r.status, grantedBy: r.granted_by, createdAt: r.created_at, decidedAt: r.decided_at, expiresAt: r.expires_at,
  text: `${r.estimate_micros == null ? "" : `Usually ${microsToPence(r.estimate_micros) < 1 ? "" : "about "}${gbp(microsToPence(r.estimate_micros))}. `}It can't cost more than ${gbp(microsToPence(r.max_micros))}.` };

function create({ purpose, what, reason, model, estimate, max, http, status = "pending", grantedBy = null }) {
  const id = randomId();
  db.prepare("INSERT INTO ai_permits (id, purpose, what, reason, model, estimate_micros, max_micros, fingerprint, device_id, status, granted_by, decided_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, purpose, String(what).slice(0, 200), reason ? String(reason).slice(0, 300) : null, model, estimate == null ? null : Math.min(estimate, max), max, http.fingerprint, http.deviceId || null, status, grantedBy, grantedBy ? now() : null, new Date(Date.now() + PERMIT_MINUTES * 60_000).toISOString());
  return db.prepare("SELECT * FROM ai_permits WHERE id = ?").get(id);
}
export function paidError(request, message) {
  return Object.assign(new Error(message || `This would use the Claude API, which costs money, so SABLE is asking first. ${request ? view(request).text : ""}`.trim()), { status: 402, expose: true, code: "paid_permission", request: view(request) });
}
/** Use the approval that came with this web request, once. */
function claim(http) {
  if (http.permit) return http.permit;
  if (!http.permitId) return null;
  const r = db.prepare("SELECT * FROM ai_permits WHERE id = ?").get(String(http.permitId));
  if (!r || r.status !== "approved" || r.expires_at < now() || r.fingerprint !== http.fingerprint || (r.device_id && r.device_id !== http.deviceId)) return null;
  if (!db.prepare("UPDATE ai_permits SET status = 'used' WHERE id = ? AND status = 'approved'").run(r.id).changes) return null;
  return (http.permit = r.id);
}
/** The amount below which the user has said not to ask. Only applies when they chose Claude or hybrid. */
const ruleMicros = () => (aiSettings().provider === "local" ? 0 : penceToMicros(aiSettings().askAbovePence || 0));

/** Conversation the owner said may go ahead without asking, until this much has been spent on it today. Only when they chose Claude. */
const talkFreely = (purpose, max) => purpose === "chat" && aiSettings().provider === "claude" && chatToday() + max <= penceToMicros(aiSettings().chatDailyPence || 0);

/**
 * Called before work the user asked for on a page. Returns quietly when it may go ahead, otherwise throws an error that
 * carries the question to ask them. Calling it early means they are asked before anything is saved or started.
 */
export function needPermission({ purpose, what, reason, params, maxPence, model = params?.model || config.model, optional = false }) {
  if (!claudeReady()) throw bad("This uses the Claude API, which isn't set up. Add an Anthropic key in API keys if you want it.", 503);
  const http = requestContext()?.http;
  const max = Math.max(1000, maxPence != null ? penceToMicros(maxPence) : Math.ceil(worstCase(params) * 1.5));
  if (!http) { if (unattendedAllowed()) return; throw paidError(null, "This would use the Claude API, which costs money, and nobody was here to ask."); }
  if (claim(http)) return;
  if (http.permitId === "none") throw Object.assign(bad("This needs Claude, and you chose not to use it. Nothing was sent and nothing was spent.", 409), { code: "paid_declined" });
  const seen = typical(purpose, model), estimate = seen ?? guess(params), f = featureOf(purpose);
  if (max <= ruleMicros()) { http.permit = create({ purpose, what, reason: "Under the amount you set", model, estimate, max, http, status: "used", grantedBy: "rule" }).id; return; }
  if (talkFreely(purpose, max)) { http.permit = create({ purpose, what, reason: "Inside your daily amount for conversation", model, estimate, max, http, status: "used", grantedBy: "talk" }).id; return; }
  const e = paidError(create({ purpose, what, reason: reason || (f.local ? null : f.why), model, estimate, max, http }));
  if (optional) e.request.optional = true;            // the page can carry on without the AI part
  throw e;
}
/**
 * Decide who does a piece of work, asking first if it has to be Claude. Returns "local" or "claude"; otherwise throws,
 * either with the question for the user or with a plain reason why it can't be done.
 */
export async function askFirst(purpose, what, o = {}) {
  const c = await engineFor(purpose);
  if (c.engine === "local") return "local";
  if (!c.engine && !c.canAsk) throw Object.assign(bad(c.reason, 503), { code: "no_ai" });
  needPermission({ purpose, what, reason: c.engine ? null : c.reason, ...o });
  return "claude";
}
/** Scheduled work with nobody waiting. Off unless the user turned it on, and then held to the daily background limit. */
export const unattendedAllowed = () => aiSettings().provider !== "local" && aiSettings().scheduledWithoutAsking === true;

/** The gate. Returns the id of the permission used, or throws. */
export function authorise({ purpose, params, worst, ctx, reservedForPermit }) {
  const http = ctx.http, permit = http && claim(http);
  if (permit) {
    const r = db.prepare("SELECT max_micros AS m FROM ai_permits WHERE id = ?").get(permit);
    if (spentByPermit(permit) + reservedForPermit(permit) + worst > r.m) throw Object.assign(new Error(`This request has reached the most you agreed to (${gbp(microsToPence(r.m))}), so SABLE stopped there.`), { status: 402, expose: true, code: "spending_limit", limit: "permit" });
    return permit;
  }
  if (ctx.rootId) {
    if (db.prepare("SELECT paid_ok AS ok FROM agent_runs WHERE id = ?").get(ctx.rootId)?.ok) return null;          // its own budget is checked separately
    throw paidError(null, "This task needs your OK before it spends anything on Claude.");
  }
  if (!http) { if (unattendedAllowed()) return null; throw paidError(null, "This would use the Claude API, which costs money, and nobody was here to ask."); }
  needPermission({ purpose, what: featureOf(purpose).label, params });
  return http.permit;
}

/** A person's answer. Only the signed-in route calls this. */
export function decide(id, decision, { deviceId } = {}) {
  const r = db.prepare("SELECT * FROM ai_permits WHERE id = ?").get(String(id));
  if (!r) throw bad("No such request.", 404);
  if (!["approve", "decline"].includes(decision)) throw bad("Answer approve or decline.");
  if (r.device_id && r.device_id !== deviceId) throw bad("That question was asked on another device.", 403);
  if (r.status !== "pending" || r.expires_at < now()) throw bad("That question has expired. Ask again.", 410);
  const to = decision === "approve" ? "approved" : "declined";
  db.prepare("UPDATE ai_permits SET status = ?, granted_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'").run(to, to === "approved" ? "person" : null, now(), r.id);
  audit(`ai.spend_${to}`, { deviceId, permit: r.id, purpose: r.purpose, maxPence: +microsToPence(r.max_micros).toFixed(2) });
  changed("usage");
  return view(db.prepare("SELECT * FROM ai_permits WHERE id = ?").get(r.id));
}
/** What the user was asked, what they said and what it really cost. */
export const permits = (limit = 40) => db.prepare("SELECT * FROM ai_permits WHERE status != 'pending' OR expires_at < ? ORDER BY created_at DESC LIMIT ?").all(now(), limit)
  .map((r) => ({ ...view(r), status: r.status === "pending" || (r.status === "approved" && r.expires_at < now()) ? "expired" : r.status, costPence: microsToPence(spentByPermit(r.id)) }));

/** May a task the user starts here begin without asking? (Its whole budget counts, not just its first step.) */
export const taskCovered = (budgetPence, { scheduled = false } = {}) => (scheduled ? unattendedAllowed() : penceToMicros(budgetPence) <= ruleMicros());

export const fingerprint = (req) => sha256(`${req.method}\n${req.originalUrl}\n${req.path.startsWith("/api/chat") ? String(req.body?.text || "").trim() : Buffer.isBuffer(req.body) ? req.body.length : JSON.stringify(req.body ?? null)}`);
/** Express middleware: remember which request this is, and any approval it brought. */
export const permitContext = (run) => (req, _res, next) => run({ http: { fingerprint: fingerprint(req), deviceId: req.auth?.deviceId || null, permitId: String(req.get("x-sable-permit") || "").slice(0, 64) || null, permit: null } }, next);

// ---------------------------------------------------------------- Credit
export const noCredit = () => kvGet("ai.noCredit", null);
export const setNoCredit = (on) => { const was = noCredit(); if (!!was === !!on) return; kvSet("ai.noCredit", on ? now() : null); changed("ai"); };

export function saveSettings(b, { deviceId } = {}) {
  const p = {};
  if ("provider" in b) { if (!PROVIDERS[b.provider]) throw bad("Choose Local AI, Claude API or Automatic hybrid."); if (b.provider === "claude" && !claudeReady()) throw bad("The Claude API isn't set up. Add an Anthropic key first."); p.provider = b.provider; }
  if ("askAbovePence" in b) { const n = Math.round(Number(b.askAbovePence)); if (!(n >= 0 && n <= 500)) throw bad("Enter an amount between £0 and £5."); p.askAbovePence = n; }
  if ("chatDailyPence" in b) { const n = Math.round(Number(b.chatDailyPence)); if (!(n >= 0 && n <= 2000)) throw bad("Enter an amount between £0 and £20."); p.chatDailyPence = n; }
  for (const k of ["claudeModel", "claudeWorkModel"]) if (k in b) { if (!CLAUDE_MODELS.some((m) => m.id === b[k])) throw bad("Choose one of the listed Claude models."); p[k] = b[k]; p.claudeBase = startModel(); }
  if (p.claudeBase) { const s = aiSettings(), same = s.claudeBase === p.claudeBase; for (const [k, now] of [["claudeModel", config.model], ["claudeWorkModel", config.researchModel]]) p[k] ??= (same && s[k]) || now; applyModels(p); }
  if ("contextTokens" in b) { const n = Number(b.contextTokens); if (![4096, 8192, 16384].includes(n)) throw bad("Choose one of the listed sizes."); p.contextTokens = n; }
  for (const k of ["scheduledWithoutAsking", "keepReady", "paidVoice", "offers"]) if (k in b) p[k] = b[k] === true;
  if ("model" in b) { const m = b.model == null ? null : String(b.model).slice(0, 120); if (m && ollama.isCloudModel(m)) throw bad("That model runs on Ollama's servers, not on this computer."); if (m && !ollama.has(m)) throw bad("That model isn't on this computer yet. Download it first."); p.model = m; }
  audit("ai.settings", { deviceId, ...p });
  return p;
}
