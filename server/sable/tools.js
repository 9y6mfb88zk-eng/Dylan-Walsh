// Agent tools. Each has a strict schema and a permission level decided here, never by the model:
//   Level 1  runs on its own: research, drafts, internal records, code in an isolated workspace
//   Level 2  needs your approval of that exact action first
//   Level 3  is not available: no tool for it exists
import { z } from "zod";
import { db, getSettings } from "../db.js";
import { tasks, reminders, projects } from "../services/work.js";
import * as calendar from "../services/calendar.js";
import { notes, invoices, clients, expenses } from "../services/records.js";
import { connections } from "../services/oauth.js";
import { audit } from "../security/audit.js";
import * as studio from "./studio.js";
import * as opp from "./opportunities.js";
import * as market from "./market.js";
import * as revenue from "./revenue.js";
import * as trading from "./trading.js";
import * as analysis from "./analysis.js";
import * as media from "./content.js";
import { TYPES } from "./templates.js";
import { workspaceOf, setWorkspace } from "./agents.js";
import { sableSettings } from "./usage.js";

const S = (max) => z.string().max(max);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD");
const gbp = (p) => `£${(p / 100).toFixed(2)}`;
const need = (v, m) => { if (!v) throw new Error(m); return v; };
const ws = (ctx) => need(workspaceOf(ctx.run), "This task has no workspace yet. Create one with create_workspace.");

/** Addresses this run really retrieved. Anything else can't be cited. */
export const knownSources = (runId) => new Map(db.prepare("SELECT url, title, retrieved_at FROM run_sources WHERE run_id = ?").all(runId).map((s) => [norm(s.url), s]));
export const norm = (u) => String(u || "").trim().replace(/^http:/, "https:").replace(/#.*$/, "").replace(/\/$/, "").toLowerCase();

/** Keep a claim's source only if this run really opened that page. */
function sourced(evidence, runId, corrected) {
  const known = knownSources(runId);
  return evidence.map((e) => {
    const src = known.get(norm(e.url));
    if (e.kind === "external" && !src) { corrected.push(`"${e.claim.slice(0, 60)}": its source wasn't retrieved in this task, so it is marked unverified`); return { ...e, kind: "unverified", url: null }; }
    return { ...e, url: src ? src.url : null, retrieved_at: src?.retrieved_at };
  });
}
const EVIDENCE = z.array(z.strictObject({ claim: S(600), url: S(600).nullable(), kind: z.enum(["external", "estimate", "assumption"]) })).max(30);
const GAME_DESIGN = z.strictObject(Object.fromEntries(Object.entries({ pitch: "The game in one sentence", audience: "Who plays it, and what else they play", core_loop: "What the player does over and over", controls: "Controls", progression: "Progression and difficulty", art: "Look, sound and assets needed", revenue: "How it could make money", difference: "The closest existing games and what is different" }).map(([k, d]) => [k, S(4000).nullable().describe(d)])));
const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ""));

const LABELS = ["verified", "external", "estimate", "assumption", "recommendation", "unverified"];
export const ResultSchema = z.strictObject({
  summary: S(1200).describe("The outcome in one to four sentences, readable on its own"),
  report: S(40_000).describe("The full result in Markdown. Empty when the summary says it all"),
  statements: z.array(z.strictObject({ text: S(600), label: z.enum(LABELS), sources: z.array(S(600)).max(6).describe("Addresses of pages you retrieved in this task, for external statements"), tool: S(60).describe("For verified statements: the tool that confirmed it. Otherwise empty") })).max(30).describe("The statements that matter most, each labelled honestly"),
  confidence: z.enum(["high", "medium", "low"]),
  next_steps: z.array(S(300)).max(8),
});

export const TOOLS = {
  // ---------------------------------------------------------------- Every agent
  ask_user: { level: 1, special: true, description: "Ask the user one question and wait for the answer. Only for something essential you can't look up or decide.", schema: z.strictObject({ question: S(1000) }) },
  submit_result: { level: 1, special: true, description: "Hand in the finished work. Call once, at the end.", schema: ResultSchema },
  create_tasks: {
    level: 1, description: "Add tasks to the user's task list, in this task's project if it has one.",
    schema: z.strictObject({ tasks: z.array(z.strictObject({ title: S(300), due: date.nullable(), priority: z.number().int().min(1).max(3).describe("1 is high") })).min(1).max(15) }),
    run: ({ tasks: list }, { run }) => ({ created: list.map((t) => tasks.add({ title: t.title, due: t.due, priority: t.priority, projectId: run.project_id || undefined, source: "agent" })).map((t) => ({ id: t.id, title: t.title })) }),
  },
  save_note: { level: 1, description: "Save a note or longer document to the user's notes.", schema: z.strictObject({ title: S(200), body: S(20_000) }), run: ({ title, body }) => { const n = notes.create({ title, body, tags: "agent" }); return { saved: true, id: n.id }; } },

  // ---------------------------------------------------------------- Research
  save_opportunity: {
    level: 1, description: "Save a business opportunity with scores and evidence. SABLE calculates the overall score. Give an id to update one that exists.",
    schema: z.strictObject({
      id: z.number().int().nullable(), title: S(200), summary: S(3000), target_customer: S(1000), problem: S(2000), revenue_model: S(1000),
      scores: z.strictObject(Object.fromEntries(Object.entries(opp.CRITERIA).map(([k, c]) => [k, z.strictObject({ score: z.number().min(0).max(10), why: S(600), basis: z.enum(["evidence", "estimate", "assumption"]), sources: z.array(S(600)).max(6) }).nullable().describe(`${c.label}. 10 = ${c.good}. null when you have no grounds`)]))),
      evidence: EVIDENCE,
      report: z.strictObject(Object.fromEntries(Object.entries(opp.REPORT_SECTIONS).map(([k, l]) => [k, S(6000).nullable().describe(l)]))),
    }),
    run(d, { run }) {
      const known = knownSources(run.id), corrected = [];
      for (const [k, s] of Object.entries(d.scores)) {
        if (!s) { delete d.scores[k]; continue; }
        s.sources = s.sources.filter((u) => known.has(norm(u)));
        if (s.basis === "evidence" && !s.sources.length) { s.basis = "assumption"; corrected.push(`${k}: no retrieved page supports it, so it is recorded as an assumption`); }
      }
      d.evidence = sourced(d.evidence, run.id, corrected);
      const { id, ...data } = d, o = id ? opp.update(id, data) : opp.create(data, { runId: run.id, origin: "agent" });
      return { saved: true, id: o.id, overall_score: o.overall, share_backed_by_evidence: Math.round(o.evidenced * 100) / 100, corrected };
    },
  },
  list_opportunities: { level: 1, readOnly: true, description: "The opportunities already saved, so you don't repeat them.", schema: z.strictObject({}), run: () => opp.list().slice(0, 40).map((o) => ({ id: o.id, title: o.title, status: o.status, score: o.overall, summary: o.summary.slice(0, 200) })) },
  read_opportunity: { level: 1, readOnly: true, description: "One saved opportunity in full.", schema: z.strictObject({ id: z.number().int() }), run: ({ id }) => need(opp.get(id), "No such opportunity.") },
  start_project: {
    level: 1, description: "Turn a saved opportunity into a project with its first tasks, and a workspace with a working starter if you give a type. Only when the user asked for a project.",
    schema: z.strictObject({ id: z.number().int(), type: z.enum(Object.keys(TYPES)).nullable().describe("What will be built, or null to plan it only") }),
    run({ id, type }, { run }) { const r = opp.convert(id, { type }); if (r.studioId && !workspaceOf(run)) setWorkspace(run, r.studioId); return { created: true, project_id: r.projectId, workspace: r.studioId }; },
  },
  list_market_subjects: { level: 1, readOnly: true, description: "The competitors, markets and topics the user follows, with the latest findings.", schema: z.strictObject({}), run: () => market.subjects.list().map((s) => ({ id: s.id, kind: s.kind, name: s.name, url: s.url, last_checked: s.last_checked_at, latest: s.profile })) },
  save_market_findings: {
    level: 1, description: "Save findings about a competitor, market or topic. Use subject_id for one the user already follows, or give a name to follow a new one.",
    schema: z.strictObject({ subject_id: z.number().int().nullable(), kind: z.enum(["competitor", "market", "topic"]), name: S(160), url: S(400).nullable(), summary: S(3000),
      prices: z.array(z.strictObject({ item: S(200), price: S(100), source: S(600) })).max(20), strengths: z.array(S(300)).max(10), weaknesses: z.array(S(300)).max(10),
      developments: z.array(z.strictObject({ what: S(400), when: S(40), source: S(600) })).max(15), not_found: z.array(S(300)).max(10) }),
    run(d, { run }) {
      const known = knownSources(run.id), dropped = [];
      const keep = (l, name) => l.filter((x) => { if (known.has(norm(x.source))) return true; dropped.push(name(x)); return false; }).map((x) => ({ ...x, source: known.get(norm(x.source)).url, retrieved_at: known.get(norm(x.source)).retrieved_at }));
      const f = { summary: d.summary, prices: keep(d.prices, (x) => x.item), developments: keep(d.developments, (x) => x.what), strengths: d.strengths, weaknesses: d.weaknesses, not_found: d.not_found, sources: [...known.values()].slice(0, 30) };
      const id = d.subject_id || market.subjects.create({ kind: d.kind, name: d.name, url: /^https?:/.test(d.url || "") ? d.url : "" }).id;
      need(market.subjects.get(id), "No such subject.");
      market.saveFindings(id, f, run.id);
      return { saved: true, subject_id: id, left_out_because_the_source_was_not_retrieved: dropped };
    },
  },

  // ---------------------------------------------------------------- Games
  save_game_concept: {
    level: 1, description: "Save a new game idea to the Game Studio, with a workspace and starter files for its platform.",
    schema: z.strictObject({ title: S(200), platform: z.enum(Object.keys(TYPES).filter((k) => TYPES[k].game)), genre: S(80), summary: S(2000), design: GAME_DESIGN, evidence: EVIDENCE }),
    run(d, { run }) {
      if (studio.list({ game: true }).some((g) => g.title.toLowerCase() === d.title.trim().toLowerCase())) throw new Error("There is already a game with that name. Choose another, or update that one in its own task.");
      const corrected = [], evidence = sourced(d.evidence, run.id, corrected), p = studio.create({ title: d.title, type: d.platform, goal: d.summary, design: { ...given(d.design), genre: d.genre, evidence } });
      // A game the user chose for this task stays its game. Otherwise the newest concept is, so its design can follow at once.
      const own = workspaceOf(run), mine = !own || db.prepare("SELECT 1 FROM run_tool_calls WHERE run_id = ? AND tool = 'save_game_concept' AND status = 'ok' AND json_extract(result, '$.id') = ?").get(run.id, own);
      if (mine) setWorkspace(run, p.id);
      return { saved: true, id: p.id, title: p.title, platform: p.typeLabel, this_task_now_works_on: mine ? p.title : studio.get(own).title, corrected };
    },
  },
  update_game_design: {
    level: 1, idempotent: true, description: "Fill in this task's game design. Fields left null stay as they are.", schema: z.strictObject({ genre: S(80).nullable(), design: GAME_DESIGN }),
    run(d, ctx) { const p = studio.get(ws(ctx)); studio.update(p.id, { design: { ...p.design, ...given(d.design), ...given({ genre: d.genre }) } }); return { saved: true, filled_in: Object.keys(given(d.design)) }; },
  },

  // ---------------------------------------------------------------- Video and content
  save_content: {
    level: 1, description: "Save a video or content idea, or add to one. Give an id to update it; fields left null stay as they are.",
    schema: z.strictObject({ id: z.number().int().nullable(), title: S(200).nullable(), format: z.enum(Object.keys(media.FORMATS)).nullable(), status: z.enum(["idea", "research", "script", "production", "ready"]).nullable(), publish_on: date.nullable(),
      ...Object.fromEntries(Object.entries(media.PARTS).filter(([k]) => k !== "results").map(([k, l]) => [k, S(["script", "storyboard", "outline", "production"].includes(k) ? 60_000 : 6000).nullable().describe(k === "titles" ? "Title options, one per line" : l)])), evidence: EVIDENCE }),
    run(d, { run }) {
      const { id, evidence, ...rest } = d, corrected = [], ev = sourced(evidence, run.id, corrected), data = given(rest), was = id ? need(media.content.get(id), "No such content.") : null;
      if (!was && !data.title) throw new Error("New content needs a title.");
      const c = was ? media.content.update(id, data, { runId: run.id, evidence: [...was.evidence, ...ev] }) : media.content.create(data, { runId: run.id, evidence: ev });
      return { saved: true, id: c.id, script_words: c.measures.words, spoken_minutes: Math.round(c.measures.seconds / 6) / 10, titles_over_60_characters: c.measures.titles.filter((t) => t.long).map((t) => t.text), still_missing: c.measures.missing, corrected };
    },
  },
  list_content: { level: 1, readOnly: true, description: "The content already saved, with status and dates.", schema: z.strictObject({}), run: () => media.content.list().slice(0, 60).map((c) => ({ id: c.id, title: c.title, format: c.format, status: c.status, publish_on: c.publish_on, premise: c.premise.slice(0, 200) })) },
  read_content: { level: 1, readOnly: true, description: "One piece of content in full.", schema: z.strictObject({ id: z.number().int() }), run: ({ id }) => need(media.content.get(id), "No such content.") },

  // ---------------------------------------------------------------- Software
  create_workspace: {
    level: 1, description: "Create a new project with a workspace and starter files, when this task doesn't have one.",
    schema: z.strictObject({ title: S(200), type: z.enum(Object.keys(TYPES)), goal: S(2000) }),
    run(d, { run }) {
      if (workspaceOf(run)) throw new Error("This task already has a workspace.");
      const p = studio.create({ ...d, projectId: run.project_id && !db.prepare("SELECT 1 FROM studio_projects WHERE project_id = ?").get(run.project_id) ? run.project_id : null });
      setWorkspace(run, p.id);
      return { created: true, workspace: p.id, files: p.fileList.map((f) => f.path) };
    },
  },
  list_files: { level: 1, readOnly: true, description: "The workspace's files.", schema: z.strictObject({}), run: (_, ctx) => ({ files: studio.files(ws(ctx)).map((f) => ({ path: f.path, bytes: f.size })), project: (({ title, typeLabel, goal, design }) => ({ title, type: typeLabel, goal, design }))(studio.get(ws(ctx))) }) },
  read_file: { level: 1, readOnly: true, description: "Read one file in the workspace.", schema: z.strictObject({ path: S(160) }), run: ({ path }, ctx) => studio.readFile(ws(ctx), path) },
  write_files: {
    level: 1, idempotent: true, description: "Create files or replace them completely. All the files in one call become one version.",
    schema: z.strictObject({ files: z.array(z.strictObject({ path: S(160), content: S(400_000) })).min(1).max(30), message: S(200).describe("What changed, in a few words") }),
    run({ files, message }, ctx) {
      if (ctx.run.agent === "qa" && files.some((f) => !/^tests\//.test(studio.cleanPath(f.path)))) throw new Error("Quality assurance can only write files under tests/.");
      if (ctx.run.agent === "game_design" && files.some((f) => !/^docs\/.+\.md$/.test(studio.cleanPath(f.path)))) throw new Error("Game design can only write Markdown files under docs/.");
      const c = studio.commit(ws(ctx), Object.fromEntries(files.map((f) => [f.path, f.content])), { message, author: ctx.run.agent, runId: ctx.run.id });
      return { saved: files.map((f) => f.path), version: c.id };
    },
  },
  edit_file: {
    level: 1, description: "Replace one exact piece of text in a file. The text must appear exactly once.", schema: z.strictObject({ path: S(160), find: S(50_000).min(1), replace: S(100_000), message: S(200) }),
    run({ path, find, replace, message }, ctx) {
      const src = studio.readFile(ws(ctx), path), n = src.split(find).length - 1;
      if (n !== 1) throw new Error(n ? `That text appears ${n} times in ${path}. Include more of the surrounding lines.` : `That text isn't in ${path}. Read the file again.`);
      return { saved: path, version: studio.commit(ws(ctx), { [path]: src.replace(find, () => replace) }, { message, author: ctx.run.agent, runId: ctx.run.id }).id };
    },
  },
  delete_file: { level: 1, description: "Delete a file. Earlier versions keep it, so this can be undone.", schema: z.strictObject({ path: S(160), message: S(200) }), run: ({ path, message }, ctx) => ({ deleted: path, version: studio.commit(ws(ctx), { [path]: null }, { message, author: ctx.run.agent, runId: ctx.run.id }).id }) },
  run_checks: {
    level: 1, idempotent: true, description: "Check every file (syntax, links, page basics, leaked keys) and run the project's tests in a sandbox.", schema: z.strictObject({}),
    async run(_, ctx) { const c = await studio.runChecks(ws(ctx), { runId: ctx.run.id, signal: ctx.signal }); return { all_passed: c.ok, results: c.results, test_output: c.log.slice(0, 15_000) }; },
  },
  publish_site: {
    level: 2, description: "Publish the current version at an address anyone who can reach this SABLE server can open without signing in.", schema: z.strictObject({ slug: S(50).describe("Last part of the address, such as my-site"), reason: S(500) }),
    approval: (d, ctx) => { const p = studio.get(ws(ctx)); return { title: `Publish “${p.title}” at /site/${studio.slugOf(d.slug)}/`, payload: { workspace: p.id, version: p.head, slug: studio.slugOf(d.slug) }, consequences: "Anyone who can reach this SABLE server will be able to open the page without signing in. Only this version is published; later changes need a new approval.", costNote: "No charge", reversible: true }; },
    run: (_, ctx) => studio.publish(ctx.payload.workspace, { slug: ctx.payload.slug, commitId: ctx.payload.version }),
  },

  // ---------------------------------------------------------------- Finance
  get_financials: { level: 1, readOnly: true, description: "The Revenue Centre's figures, calculated from the user's records, with definitions. Money is in pence.", schema: z.strictObject({}), run: () => revenue.overview() },
  list_financial_records: {
    level: 1, readOnly: true, description: "The user's financial records of one kind. Money is in pence.", schema: z.strictObject({ kind: z.enum(["income", "expenses", "invoices", "subscriptions", "products", "customers"]) }),
    run: ({ kind }) => ({ income: () => revenue.income.list(), expenses: () => expenses.list(), invoices: () => invoices.list().map(({ seller, ...i }) => { void seller; return i; }), subscriptions: () => revenue.subscriptions.list(), products: () => revenue.products.list(), customers: () => clients.list().map((c) => ({ id: c.id, name: c.name, company: c.company, stage: c.stage, value: c.value })) })[kind]().slice(0, 200),
  },
  calculate: { level: 1, readOnly: true, description: "Work out an arithmetic expression exactly: numbers, + - * / ^ % and brackets.", schema: z.strictObject({ expression: S(400) }), run: ({ expression }) => ({ expression, result: calc(expression) }) },
  draft_invoice: {
    level: 1, description: "Prepare a draft invoice for an existing customer. It is never sent. Prices in pence.", schema: z.strictObject({ client_id: z.number().int(), items: z.array(z.strictObject({ description: S(200), quantity: z.number().positive(), unit: z.number().int().min(0) })).min(1).max(30), notes: S(2000) }),
    run(d, { run }) { need(clients.get(d.client_id), "No such customer."); const i = invoices.create({ client_id: d.client_id, items: d.items, notes: d.notes, project_id: run.project_id, status: "draft" }); audit("finance.invoice.drafted", { id: i.id, run: run.id }); return { draft: true, id: i.id, number: i.number, total: gbp(i.total) }; },
  },

  // ---------------------------------------------------------------- Trading research
  list_market_data: { level: 1, readOnly: true, description: "Saved price histories, and the markets that can be fetched.", schema: z.strictObject({}), run: () => ({ saved: trading.allSeries(), can_fetch: { ...trading.CRYPTO, ...trading.FX } }) },
  fetch_market_data: { level: 1, idempotent: true, description: "Download daily history for one listed market.", schema: z.strictObject({ symbol: z.enum([...Object.keys(trading.CRYPTO), ...Object.keys(trading.FX)]), days: z.number().int().min(60).max(2000) }), run: ({ symbol, days }) => trading.fetchSeries(symbol, { days }) },
  analyse_market: { level: 1, readOnly: true, description: "Work out averages, RSI, volatility, support and resistance, a reading for and against, and what followed similar periods, from stored daily prices. Exact and repeatable.", schema: z.strictObject({ series_id: z.number().int() }), run: ({ series_id }) => analysis.analyse(series_id) },
  latest_price: { level: 1, readOnly: true, description: "The latest price for one listed market. Says whether it is live. Currencies have one rate a day.", schema: z.strictObject({ symbol: z.enum([...Object.keys(trading.CRYPTO), ...Object.keys(trading.FX)]) }), run: ({ symbol }) => trading.quote(symbol) },
  assess_risk: { level: 1, readOnly: true, description: "The risk of a hypothetical trade: distance to the stop, reward to risk, size, and how often past prices reached the stop or target first. Nothing is traded.", schema: z.strictObject({ series_id: z.number().int(), side: z.enum(["long", "short"]), entry: z.number().positive().nullable().describe("null for the last close"), stop: z.number().positive(), target: z.number().positive().nullable(), account: z.number().positive().nullable(), risk_pct: z.number().positive().max(100), days: z.number().int().min(1).max(120) }), run: (d) => analysis.tradeRisk({ seriesId: d.series_id, side: d.side, entry: d.entry, stop: d.stop, target: d.target, account: d.account, riskPct: d.risk_pct, days: d.days }) },
  list_strategies: { level: 1, readOnly: true, description: "Strategy types with their settings, and saved strategies.", schema: z.strictObject({}), run: () => ({ types: Object.fromEntries(Object.entries(trading.STRATEGIES).map(([k, s]) => [k, { about: s.about, settings: s.params }])), saved: trading.strategies.list() }) },
  save_strategy: { level: 1, description: "Save a strategy with fixed settings.", schema: z.strictObject({ name: S(120), kind: z.enum(Object.keys(trading.STRATEGIES)), params: z.record(z.string(), z.number()), notes: S(3000) }), run: (d) => trading.strategies.create(d) },
  run_backtest: {
    level: 1, description: "Test a strategy on saved data. Signals act the next day; the last 30% of the data is held back and reported separately. Costs in basis points.",
    schema: z.strictObject({ series_id: z.number().int(), kind: z.enum(Object.keys(trading.STRATEGIES)), params: z.record(z.string(), z.number()), fee_bps: z.number().min(0).max(500), spread_bps: z.number().min(0).max(500), slippage_bps: z.number().min(0).max(500), stop_pct: z.number().min(0).max(90), size_pct: z.number().min(1).max(100) }),
    run(d, { run }) { const { equity, benchmarkEquity, trades, ...r } = trading.runBacktest({ seriesId: d.series_id, kind: d.kind, params: d.params, costs: { feeBps: d.fee_bps, spreadBps: d.spread_bps, slippageBps: d.slippage_bps, stopPct: d.stop_pct, sizePct: d.size_pct }, runId: run.id }); void equity; void benchmarkEquity; return { ...r, last_trades: trades.slice(-8) }; },
  },
  write_journal: { level: 1, description: "Add an entry to the trading journal.", schema: z.strictObject({ title: S(200), body: S(8000), backtest_id: z.number().int().nullable() }), run: (d) => ({ saved: true, id: trading.journal.create({ ...d, author: "agent" }).id }) },

  // ---------------------------------------------------------------- Operations
  get_workload: { level: 1, readOnly: true, description: "Open tasks, projects, reminders and the next two weeks' calendar.", schema: z.strictObject({}), run: () => ({ timezone: getSettings().timezone, now: new Date().toISOString(), tasks: tasks.list().slice(0, 60).map((t) => ({ id: t.id, title: t.title, due: t.due, priority: t.priority, project_id: t.project_id })), projects: projects.list({ includeDone: false }).slice(0, 30).map((p) => ({ id: p.id, title: p.title, goal: p.goal, progress: p.progress })), reminders: reminders.upcoming().slice(0, 20).map((r) => ({ text: r.text, at: r.due_at })), events: calendar.list(new Date().toISOString(), new Date(Date.now() + 14 * 86400_000).toISOString()).slice(0, 60).map((e) => ({ title: e.title, start: e.start, end: e.end })) }) },
  create_reminder: { level: 1, description: "Set a reminder.", schema: z.strictObject({ text: S(300), at: S(40).describe("ISO 8601 with UTC offset") }), run: ({ text, at }) => { if (!(Date.parse(at) > Date.now())) throw new Error("The time must be in the future."); const r = reminders.add({ text, due_at: new Date(at).toISOString() }); return { created: true, id: r.id }; } },
  create_event: {
    // With Google Calendar connected, an event leaves SABLE, so it needs approval.
    level: () => (connections.get("google") ? 2 : 1), description: "Add an event to the calendar.", schema: z.strictObject({ title: S(200), start: S(40).describe("ISO 8601 with UTC offset"), end: S(40), location: S(200), notes: S(2000), reason: S(500) }),
    approval: (d) => ({ title: `Add “${d.title}” to your Google calendar`, payload: { title: d.title, start: d.start, end: d.end, location: d.location, notes: d.notes }, consequences: "The event is added to your connected Google calendar. Nobody is invited.", costNote: "No charge", reversible: true }),
    run: async (d, ctx) => { const { reason, ...ev } = ctx.payload || d; void reason; const e = await calendar.create(ev); return { created: true, id: e.id, start: e.start }; },
  },
  draft_message: { level: 1, description: "Write an email or message for the user to send themselves. It is saved to notes, not sent.", schema: z.strictObject({ to: S(200), subject: S(200), body: S(10_000) }), run: ({ to, subject, body }) => { const n = notes.create({ title: `Draft: ${subject}`, body: `To: ${to}\nSubject: ${subject}\n\n${body}`, tags: "draft, agent" }); return { saved_as_draft: true, sent: false, id: n.id }; } },
  schedule_agent_task: {
    level: 2, description: "Make an agent task repeat. The user must approve, because it spends money each time.", schema: z.strictObject({ name: S(80), agent: z.enum(["business_research", "market_intelligence", "finance", "operations"]), objective: S(500), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), days: z.array(z.number().int().min(0).max(6)).min(1).max(7).describe("0 is Sunday"), reason: S(500) }),
    approval: (d) => { const cap = sableSettings().runCapPence, n = new Set(d.days).size; return { title: `Repeat “${d.name}” ${n === 7 ? "every day" : `${n} day${n === 1 ? "" : "s"} a week`} at ${d.time}`, payload: { name: d.name, agent: d.agent, objective: d.objective, time: d.time, days: [...new Set(d.days)].sort(), budgetPence: cap }, consequences: "SABLE will run this by itself until you switch it off in Automations.", costNote: `Up to ${gbp(cap)} each time, so at most ${gbp(Math.round(cap * n * 52 / 12))} a month`, reversible: true }; },
    async run(_, ctx) { const { routines } = await import("../services/automations.js"), p = ctx.payload; const r = routines.create({ name: p.name, description: "Repeating agent task, approved by you", schedule: { type: "custom", time: p.time, days: p.days }, actions: [{ type: "agent_task", agent: p.agent, objective: p.objective, budgetPence: p.budgetPence }] }); return { scheduled: true, id: r.id, next: r.next_local }; },
  },
};

/** A small arithmetic parser, so the model's sums are exact and nothing is ever evaluated as code. */
export function calc(src) {
  if (/[\d.]\s+[\d.]/.test(String(src))) throw new Error("There's a space inside a number, or an operator is missing.");
  const t = String(src).replace(/[,£$€\s]/g, "").match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[-+*/^%()]/gi) || [];
  if (t.join("") !== String(src).replace(/[,£$€\s]/g, "")) throw new Error("Only numbers, + - * / ^ % and brackets can be used.");
  let i = 0;
  const atom = () => { const k = t[i++]; if (k === "(") { const v = add(); if (t[i++] !== ")") throw new Error("A bracket isn't closed."); return v; } if (k === "-") return -pow(); if (k === "+") return pow(); const n = Number(k); if (k === undefined || Number.isNaN(n)) throw new Error("The sum isn't complete."); return n; };
  const pct = () => { let v = atom(); while (t[i] === "%") { i++; v /= 100; } return v; };
  const pow = () => { const b = pct(); if (t[i] === "^") { i++; return b ** pow(); } return b; };
  const mul = () => { let v = pow(); while (t[i] === "*" || t[i] === "/") { const o = t[i++], r = pow(); if (o === "/" && r === 0) throw new Error("That divides by zero."); v = o === "*" ? v * r : v / r; } return v; };
  const add = () => { let v = mul(); while (t[i] === "+" || t[i] === "-") v = t[i++] === "+" ? v + mul() : v - mul(); return v; };
  const v = add();
  if (i < t.length) throw new Error("The sum isn't written correctly.");
  if (!Number.isFinite(v)) throw new Error("The result is too large.");
  return Math.round(v * 1e10) / 1e10;
}
/** Tool definitions for the Claude API. */
export const definitions = (names) => names.map((name) => { const { $schema, ...input_schema } = z.toJSONSchema(TOOLS[name].schema, { io: "input" }); void $schema; return { name, description: TOOLS[name].description, input_schema, eager_input_streaming: true }; });
export const levelOf = (name, input) => { const l = TOOLS[name].level; return typeof l === "function" ? l(input) : l; };
