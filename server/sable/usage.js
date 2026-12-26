// Metered AI spending. Every Claude request in SABLE goes through metered(): it checks the spending limits and that a
// person gave permission (server/ai/policy.js) before the request, and records the tokens Anthropic reports after it. Nothing here is estimated except the conversion
// to pounds and the price list below, and both are labelled that way in the interface.
import { AsyncLocalStorage } from "node:async_hooks";
import { db, getSettings, kvGet, kvSet } from "../db.js";
import { timed } from "../services/diagnostics.js";
import { changed } from "../realtime.js";
import { localParts, zonedToUtc } from "../services/time.js";
import { authorise, permits, noCredit, setNoCredit } from "../ai/policy.js";

/** US dollars per million tokens (= micro-dollars per token). Anthropic list prices, checked December 2026. */
export const PRICES_CHECKED = "2026-12";
const PRICES = [
  [/^claude-(fable|mythos)-5-2/, { in: 8, out: 40, read: 0.2 }],
  [/^claude-(fable|mythos)-5(-1)?$/, { in: 10, out: 50, read: 0.25 }],
  [/^claude-opus-5-[56]/, { in: 4, out: 20, read: 0.2 }],
  [/^claude-opus-(5|4-[678])/, { in: 5, out: 25, read: 0.5 }],
  [/^claude-sonnet-5-[56]/, { in: 2, out: 10, read: 0.1 }],
  [/^claude-sonnet-5/, { in: 2, out: 10, read: 0.2 }],
  [/^claude-sonnet-4/, { in: 3, out: 15, read: 0.3 }],
  // Haiku 5.5 costs more once the prompt passes 100K tokens.
  [/^claude-haiku-5-5/, { in: 0.1, out: 0.5, read: 0.01, longAfter: 100_000, long: { in: 0.5, out: 2.5, read: 0.05 } }],
  [/^claude-haiku-4/, { in: 1, out: 5, read: 0.1 }],
];
const UNKNOWN = { in: 10, out: 50, read: 1 };      // an unlisted model is counted at the dearest rate, never as free
const CACHE_WRITE = 1.25;
const SEARCH_MICROS = 10_000;                      // $10 per 1,000 web searches

export function priceOf(model) { const p = PRICES.find(([re]) => re.test(model))?.[1]; return { ...(p || UNKNOWN), known: !!p }; }

export function costMicros(model, u) {
  const p = priceOf(model);
  const prompt = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  const r = p.longAfter && prompt > p.longAfter ? p.long : p;
  return Math.ceil((u.input_tokens || 0) * r.in + (u.cache_creation_input_tokens || 0) * r.in * CACHE_WRITE
    + (u.cache_read_input_tokens || 0) * r.read + (u.output_tokens || 0) * r.out + (u.server_tool_use?.web_search_requests || 0) * SEARCH_MICROS);
}

// ---------------------------------------------------------------- Limits
export const sableSettings = () => getSettings().sable;
export const microsToPence = (m) => (m / 1e6) * sableSettings().usdToGbp * 100;
export const penceToMicros = (p) => Math.round((p / 100 / sableSettings().usdToGbp) * 1e6);

/** Work that runs without someone waiting for the answer. It has its own daily limit and obeys the emergency stop. */
const scopeOf = (purpose) => (/^(agent|idea|summary|briefing|research|ops-research)/.test(purpose) ? "background" : "interactive");

/** Start of the local day or month, as a UTC timestamp. */
function boundary(unit) { const p = localParts(); return zonedToUtc(p.y, p.m, unit === "month" ? 1 : p.d).toISOString(); }
const spent = (where, ...a) => db.prepare(`SELECT COALESCE(SUM(cost_micros),0) AS v FROM ai_usage WHERE ${where}`).get(...a).v;
export const spentThisMonth = () => spent("at >= ?", boundary("month"));
export const spentToday = (scope) => (scope ? spent("at >= ? AND scope = ?", boundary("day"), scope) : spent("at >= ?", boundary("day")));
export const spentByRun = (runId) => spent("run_id = ?", runId);
/** Conversation with Claude today: what it cost, plus the most that answers now being written could cost. */
export const chatToday = () => spent("at >= ? AND purpose = 'chat'", boundary("day")) + reservedFor((r) => r.purpose === "chat");
export const spentByPermit = (id) => spent("permit_id = ?", id);
/** A coordinated task and its steps share one limit, so splitting work up can never multiply what it may spend. */
export const spentByFamily = (rootId) => spent("run_id IN (SELECT id FROM agent_runs WHERE id = ? OR parent_id = ?)", rootId, rootId);

const limitError = (message, limit) => Object.assign(new Error(message), { status: 402, expose: true, code: "spending_limit", limit });
const gbp = (pence) => `£${(pence / 100).toFixed(2)}`;

// Requests in flight reserve their worst case, so several at once can't slip past a limit together.
const reserved = new Map();
const reservedFor = (f) => [...reserved.values()].filter(f).reduce((s, r) => s + r.micros, 0);

const context = new AsyncLocalStorage();
/** Attribute every AI call made inside fn to a run / project. */
export const withUsageContext = (ctx, fn) => context.run({ ...context.getStore(), ...ctx }, fn);

export const requestContext = () => context.getStore();

export const isHalted = () => kvGet("sable.halt", null);

function check({ scope, rootId, worst }) {
  const s = sableSettings();
  if (scope === "background" && isHalted()) throw Object.assign(new Error("The emergency stop is on, so background AI work is paused. Turn it off in Agents to continue."), { status: 423, expose: true, code: "halted" });
  if (spentThisMonth() + reservedFor(() => true) + worst > penceToMicros(s.monthlyCapPence))
    throw limitError(`This month's AI spending limit (${gbp(s.monthlyCapPence)}) would be exceeded, so nothing was sent. You can raise it in AI & costs.`, "month");
  if (spentToday() + reservedFor(() => true) + worst > penceToMicros(s.dailyCapPence))
    throw limitError(`Today's AI spending limit (${gbp(s.dailyCapPence)}) would be exceeded, so nothing was sent. It resets at midnight, or you can raise it in AI & costs.`, "today");
  if (scope === "background" && spentToday("background") + reservedFor((r) => r.scope === "background") + worst > penceToMicros(s.dailyBackgroundCapPence))
    throw limitError(`Today's limit for background AI work (${gbp(s.dailyBackgroundCapPence)}) would be exceeded. It resets at midnight, or you can raise it in AI & costs.`, "day");
  const budget = rootId && db.prepare("SELECT budget_micros AS b FROM agent_runs WHERE id = ?").get(rootId)?.b;
  if (budget != null && rootId && spentByFamily(rootId) + reservedFor((r) => r.rootId === rootId) + worst > budget)
    throw limitError(`This task's own spending limit (${gbp(microsToPence(budget))}) might be exceeded by its next step. You can raise the limit and resume.`, "run");
}

/** Rough upper bound for a request: characters/3 as input tokens, every allowed output token, every allowed search. */
export function worstCase(params) {
  const p = priceOf(params.model);
  const chars = JSON.stringify([params.system || "", params.messages || [], (params.tools || []).map((t) => t.input_schema ? t : t.name)]).length;
  const searches = (params.tools || []).reduce((n, t) => n + (/^web_search/.test(t.type || "") ? t.max_uses || 5 : 0), 0);
  // PDFs arrive as base64 text many times larger than their token count; cap that part at a full context.
  const input = Math.min(chars / 3, 300_000), r = p.longAfter && input > p.longAfter ? p.long : p;   // dearer above a certain length
  return Math.ceil(input * r.in + (params.max_tokens || 4096) * r.out + searches * SEARCH_MICROS);
}

/**
 * Run one Claude request under the spending limits and record what it cost.
 * call(params) must resolve to a message with .usage and .model. When it throws, onPartial() may return usage counted so far.
 */
export async function metered(purpose, params, call, { onPartial } = {}) {
  const ctx = context.getStore() || {};
  const scope = scopeOf(purpose), worst = worstCase(params), key = Symbol(purpose);
  check({ scope, rootId: ctx.rootId, worst });
  const permit = authorise({ purpose, params, worst, ctx, reservedForPermit: (id) => reservedFor((r) => r.permit === id) });
  reserved.set(key, { micros: worst, purpose, scope, rootId: ctx.rootId, permit });
  try {
    const msg = await timed("anthropic", { model: params.model, purpose }, () => call(params));
    if (msg?.usage) record({ purpose, scope, model: msg.model || params.model, usage: msg.usage, ctx, permit });
    setNoCredit(false);
    return msg;
  } catch (e) {
    const u = onPartial?.();
    if (u) record({ purpose, scope, model: params.model, usage: u, ctx, permit, partial: true });
    if (outOfCredit(e)) setNoCredit(true);
    throw e;
  } finally { reserved.delete(key); warnIfNear(); }
}

export const outOfCredit = (e) => /credit balance|purchase credits|insufficient credit/i.test(String(e?.message || ""));

function record({ purpose, scope, model, usage: u, ctx, permit = null, partial = false }) {
  const cost = costMicros(model, u);
  db.prepare(`INSERT INTO ai_usage (purpose, scope, model, run_id, project_id, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, web_searches, cost_micros, priced, partial, permit_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(purpose, scope, model, ctx.runId || null, ctx.projectId || null, u.input_tokens || 0, u.cache_creation_input_tokens || 0, u.cache_read_input_tokens || 0,
    u.output_tokens || 0, u.server_tool_use?.web_search_requests || 0, cost, priceOf(model).known ? 1 : 0, partial ? 1 : 0, permit || null);
  changed("usage");
}

function warnIfNear() {
  const s = sableSettings(), cap = penceToMicros(s.monthlyCapPence), month = boundary("month").slice(0, 10);
  if (!cap || spentThisMonth() < cap * 0.8 || kvGet("sable.capWarned") === month) return;
  kvSet("sable.capWarned", month);
  import("../services/notify.js").then(({ notify }) => notify({ kind: "system", title: "AI spending has passed 80% of this month's limit", body: "Open AI & costs for the breakdown.", url: "/?tab=usage", tag: "ai-cap" })).catch(() => {});
}

function byTask(since) {
  const runs = db.prepare(`SELECT COALESCE(r.parent_id, r.id) AS id, SUM(u.cost_micros) AS micros, COUNT(*) AS calls, MAX(u.at) AS at FROM ai_usage u JOIN agent_runs r ON r.id = u.run_id WHERE u.at >= ? GROUP BY COALESCE(r.parent_id, r.id)`).all(since)
    .map((r) => { const t = db.prepare("SELECT agent, objective, budget_micros AS b, status FROM agent_runs WHERE id = ?").get(r.id); return { kind: "task", id: r.id, name: t?.objective.slice(0, 120) || "A deleted task", agent: t?.agent, status: t?.status, allowedPence: t ? microsToPence(t.b) : null, pence: microsToPence(r.micros), calls: r.calls, at: r.at }; });
  const asks = db.prepare(`SELECT p.id, p.what, p.max_micros AS b, SUM(u.cost_micros) AS micros, COUNT(*) AS calls, MAX(u.at) AS at FROM ai_usage u JOIN ai_permits p ON p.id = u.permit_id WHERE u.at >= ? GROUP BY p.id`).all(since)
    .map((r) => ({ kind: "request", id: r.id, name: r.what, allowedPence: microsToPence(r.b), pence: microsToPence(r.micros), calls: r.calls, at: r.at }));
  return [...runs, ...asks].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60);
}

export function usageSummary() {
  const s = sableSettings(), month = boundary("month"), day = boundary("day");
  const group = (col) => db.prepare(`SELECT ${col} AS name, COUNT(*) AS calls, SUM(cost_micros) AS micros, SUM(input_tokens + cache_write_tokens + cache_read_tokens) AS input, SUM(output_tokens) AS output FROM ai_usage WHERE at >= ? GROUP BY ${col} ORDER BY micros DESC`).all(month)
    .map((r) => ({ ...r, pence: microsToPence(r.micros) }));
  const daily = db.prepare("SELECT substr(at,1,10) AS day, SUM(cost_micros) AS micros, COUNT(*) AS calls FROM ai_usage WHERE at >= ? GROUP BY day ORDER BY day").all(new Date(Date.now() - 30 * 86400_000).toISOString()).map((r) => ({ ...r, pence: microsToPence(r.micros) }));
  const m = spentThisMonth(), dayNo = Math.max(1, (Date.now() - Date.parse(month)) / 86400_000), days = new Date(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 0).getDate();
  const cache = db.prepare("SELECT COALESCE(SUM(cache_read_tokens),0) AS r, COALESCE(SUM(input_tokens + cache_write_tokens + cache_read_tokens),0) AS t FROM ai_usage WHERE at >= ?").get(month);
  return {
    month: { pence: microsToPence(m), usd: m / 1e6, capPence: s.monthlyCapPence, projectedPence: microsToPence((m / dayNo) * days) },
    today: { pence: microsToPence(spentToday()), capPence: s.dailyCapPence, backgroundPence: microsToPence(spentToday("background")), backgroundCapPence: s.dailyBackgroundCapPence, since: day },
    // Each task or question that spent something: what it was, what it was allowed, and what it really cost.
    byTask: byTask(month), permits: permits(30), noCreditSince: noCredit(),
    localAnswers: db.prepare("SELECT COUNT(*) AS n FROM api_calls WHERE provider = 'local' AND ok = 1 AND at >= ?").get(month).n,
    runCapPence: s.runCapPence, usdToGbp: s.usdToGbp, pricesChecked: PRICES_CHECKED,
    cacheHitRate: cache.t ? cache.r / cache.t : null,
    byPurpose: group("purpose"), byModel: group("model"), daily,
    byProject: db.prepare("SELECT p.id, p.title AS name, SUM(u.cost_micros) AS micros, COUNT(*) AS calls FROM ai_usage u JOIN projects p ON p.id = u.project_id GROUP BY p.id ORDER BY micros DESC LIMIT 20").all().map((r) => ({ ...r, pence: microsToPence(r.micros) })),
    unpriced: db.prepare("SELECT COUNT(*) AS n FROM ai_usage WHERE priced = 0 AND at >= ?").get(month).n,
    note: "Token counts are the ones Anthropic reports for each request. Costs are those counts at Anthropic's list prices, converted at the exchange rate you set. Your Anthropic invoice is the final figure.",
  };
}
