// SABLE workspaces: Business Lab, Content Studio and Game Studio (Trading Lab notes are stored here too).
//
// Everything is generated ON REQUEST through the same AI engine and model as the assistant (brain.structured /
// brain.webResearch) — there are no background jobs here and nothing runs unless the user presses a button or asks.
// Results are stored as drafts so a refresh never loses them; the user saves, compares, develops, schedules or turns
// them into projects. One card shape serves every tool, so every workspace renders and compares the same way.
import { z } from "zod";
import crypto from "node:crypto";
import { db, getSettings } from "../db.js";
import { changed } from "../realtime.js";
import { structured, webResearch, brainReady } from "../brain.js";
import { projects } from "./work.js";
import { config } from "../config.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const TONES = ["blue", "gold", "purple", "green", "red"];
const BASES = ["verified", "estimate", "assumption", "prediction", "recommendation"];

// ---------------------------------------------------------------- Shapes the AI fills in
const Card = z.object({
  title: z.string(),
  summary: z.string(),
  tag: z.string(),
  tone: z.enum(["blue", "gold", "purple", "green", "red"]),
  score: z.number().nullable(),
  facts: z.array(z.object({ label: z.string(), value: z.string(), basis: z.enum(["verified", "estimate", "assumption", "prediction", "recommendation"]) })),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
  date: z.string().nullable(),
  next: z.string(),
});
const Cards = z.object({ cards: z.array(Card) });
const Doc = z.object({ title: z.string(), body: z.string(), language: z.string().nullable() });
const Compare = z.object({
  summary: z.string(),
  criteria: z.array(z.object({ name: z.string(), values: z.array(z.string()), best: z.number().nullable() })),
  recommendation: z.string(),
});
const Plan = z.object({
  title: z.string(), goal: z.string(),
  milestones: z.array(z.object({ title: z.string(), tasks: z.array(z.object({ title: z.string(), priority: z.number() })) })),
});

// ---------------------------------------------------------------- Workspaces and their tools
// mode: cards (a set of glass cards) or doc (a long document the user can edit).
// from: "prompt" (needs a brief), "item" (develops an existing card), "either".
const PLATFORM_CONTENT = ["YouTube (long-form)", "Documentary", "YouTube Shorts", "TikTok"];
const PLATFORM_GAME = ["Roblox", "Indie PC", "Browser", "Mobile"];
export const WORKSPACES = {
  business: {
    label: "Business Lab",
    tools: {
      ideas: { label: "Opportunities", mode: "cards", from: "either", count: 4, tone: "gold",
        ask: "business opportunities",
        spec: `Each card is one distinct business opportunity. tone "gold" (use "red" only if the main point is a serious risk). score = your honest 0–100 opportunity score.
facts (in this order): Customer · Problem · Revenue model · Price point · Startup cost · First revenue (how soon) · Risk level.
sections, exactly these headings in this order: "Customer problem" (who has it and how they cope today), "Competition" (the kinds of alternatives that exist; name specific companies only if you're sure they exist, and never call a market unsaturated without evidence), "Pricing" (what to charge and why), "Revenue" (a simple month-by-month picture for the first year, marked as estimates), "Risks", "Next steps" (three concrete steps). next = one concrete action for this week.` },
      market: { label: "Market research", mode: "cards", from: "either", count: 5,
        ask: "a market research briefing",
        spec: `Cards, in this order: "Market overview" (blue), "Customer problems" (blue), "Trends" (blue), "Opportunities" (gold), "Risks & barriers" (red).
facts: the most useful figures, each marked "(estimate)" unless it is well established. sections: the detail. score: null.` },
      competitors: { label: "Competitor scan", mode: "cards", from: "either", count: 5, tone: "blue",
        ask: "the main competitors",
        spec: `One card per real, well-known competitor or alternative (say "category of alternative" if no specific company is certain). tone "blue".
facts: Positioning · Pricing (or "not public") · Strengths · Weaknesses. sections: "How to compete". score: null.` },
      pricing: { label: "Pricing & costs", mode: "cards", from: "either", count: 4,
        ask: "pricing, startup costs and revenue models",
        spec: `Cards: "Pricing options" (gold), "Startup costs" (blue, itemised in facts), "Revenue model scenarios" (green, conservative/likely/optimistic in facts, marked as estimates), "Financial risks" (red).` },
      plan: { label: "Business plan", mode: "doc", from: "either",
        spec: "A practical business plan in Markdown: summary, problem, customer, solution, market, competition, business model and pricing, go-to-market, operations, costs and a 12-month plan, risks and mitigations, next 30 days. Mark estimates as estimates." },
    },
  },
  content: {
    label: "Content Studio",
    options: { platform: PLATFORM_CONTENT },
    tools: {
      ideas: { label: "Video ideas", mode: "cards", from: "either", count: 5, tone: "purple",
        ask: "video ideas",
        spec: `One card per video idea for the chosen platform. tone "purple". score = your honest 0–100 potential.
facts: Platform · Format · Length · Audience · Hook (first 5 seconds). sections: "Outline", "Why it could appeal" (the human reason people would click and stay — never invent view counts or audience statistics), "Thumbnail concept". next = first production step.` },
      niche: { label: "Niche research", mode: "cards", from: "either", count: 4, tone: "blue",
        ask: "content niches",
        spec: `One card per niche. facts: Audience · Competition level · Monetisation · Content gap. sections: "Angle to own", "Example videos". score = 0–100 fit.` },
      competitors: { label: "Competitor channels", mode: "cards", from: "either", count: 4, tone: "blue",
        ask: "competitor channels and what they do well",
        spec: `One card per well-known creator or channel type in the space (say "type of channel" when unsure of a specific one — never invent subscriber counts). facts: Style · Upload pattern · What works · Gap you can fill.` },
      titles: { label: "Titles & thumbnails", mode: "cards", from: "either", count: 5, tone: "purple",
        ask: "title and thumbnail concepts",
        spec: `Each card: title = the video title. facts: Thumbnail text · Visual · Emotion · Colour. sections: "Why it works". score = 0–100 click potential (your judgement).` },
      calendar: { label: "Content calendar", mode: "cards", from: "either", count: 8, tone: "purple",
        ask: "a publishing calendar",
        spec: `One card per planned upload over the coming weeks, starting after today. date = the planned publish date as YYYY-MM-DD. facts: Platform · Format · Length. sections: "Outline". Keep a realistic cadence for one person.` },
      script: { label: "Script", mode: "doc", from: "either",
        spec: "A complete, speakable script in Markdown: title, hook (0:00–0:15), sections with timestamps, narration in full sentences, [B-ROLL: …] and [ON SCREEN: …] notes, a natural call to action and an ending. Length to suit the platform." },
      storyboard: { label: "Storyboard", mode: "doc", from: "item",
        spec: "A storyboard in Markdown as a table: shot number, time, shot type, visual, audio/narration, on-screen text. Then a short list of shots to capture." },
      production: { label: "Production plan", mode: "doc", from: "item",
        spec: "A production plan in Markdown: pre-production checklist, equipment (what's essential vs nice to have), shooting schedule, editing steps, publishing checklist, and a simple budget marked as estimates." },
    },
  },
  game: {
    label: "Game Studio",
    options: { platform: PLATFORM_GAME },
    tools: {
      concepts: { label: "Game concepts", mode: "cards", from: "either", count: 4, tone: "blue",
        ask: "game concepts",
        spec: `One card per game concept for the chosen platform. tone "blue" (or "purple" for a strongly narrative/artistic concept). score = 0–100 potential for a small team.
facts: Platform · Genre · Core loop · Session length · Monetisation · Scope (small/medium/large). sections: "Hook", "Why players might enjoy it" (the feeling it gives and who it's for — no invented player numbers), "Mechanics", "Progression". next = the first prototype step.` },
      monetisation: { label: "Monetisation research", mode: "cards", from: "either", count: 4,
        ask: "monetisation strategies",
        spec: `One card per strategy (e.g. premium, cosmetics, battle pass, game passes, ads). tone "gold", or "red" if it risks being predatory or against platform rules. facts: Fit · Revenue potential (estimate) · Player goodwill · Platform rules. sections: "How to do it fairly".` },
      characters: { label: "Characters", mode: "cards", from: "item", count: 4, tone: "purple",
        ask: "characters",
        spec: `One card per character. facts: Role · Ability · Personality · Silhouette. sections: "Backstory", "Visual design", "Gameplay use".` },
      mechanics: { label: "Mechanics & progression", mode: "doc", from: "item",
        spec: "Mechanics and progression in Markdown: core loop, controls, systems, progression curve (with a table of levels/unlocks), economy, difficulty, retention hooks, what to prototype first." },
      gdd: { label: "Game design document", mode: "doc", from: "item",
        spec: "A game design document in Markdown: overview, pillars, target players, core loop, mechanics, progression, content, characters, art and audio direction, UI/UX, monetisation, technical notes, scope and milestones, risks." },
      devplan: { label: "Development plan", mode: "doc", from: "item",
        spec: "A development plan in Markdown: phases (prototype, vertical slice, alpha, beta, launch) with goals, tasks, rough durations for a solo developer or small team, tools, testing and launch checklist." },
      code: { label: "Starter code", mode: "doc", from: "item", code: true,
        spec: "Working starter code for the core mechanic. Roblox → Luau (say which Script/LocalScript and where it goes); Browser → a single self-contained HTML file with JavaScript; Indie PC or Mobile → Godot 4 GDScript (say which node it attaches to). Put the code in body only — comments explain setup. language = the language name." },
    },
  },
};
export const meta = () => Object.fromEntries(Object.entries(WORKSPACES).map(([k, w]) => [k, { label: w.label, options: w.options || {}, tools: Object.fromEntries(Object.entries(w.tools).map(([t, d]) => [t, { label: d.label, mode: d.mode, from: d.from }])) }]));

// ---------------------------------------------------------------- Store
const parse = (r) => r && { ...r, data: JSON.parse(r.data || "{}") };
export const lab = {
  list({ workspace, status, kind, parentId, limit = 200 } = {}) {
    const w = [], a = [];
    if (workspace) { w.push("workspace = ?"); a.push(workspace); }
    if (status) { const s = String(status).split(","); w.push(`status IN (${s.map(() => "?").join(",")})`); a.push(...s); }
    else { w.push("status != 'archived'"); }
    if (kind) { w.push("kind = ?"); a.push(kind); }
    if (parentId) { w.push("parent_id = ?"); a.push(Number(parentId)); }
    return db.prepare(`SELECT * FROM lab_items ${w.length ? `WHERE ${w.join(" AND ")}` : ""} ORDER BY updated_at DESC, id DESC LIMIT ?`).all(...a, Math.min(500, Number(limit) || 200)).map(parse);
  },
  get(id) { return parse(db.prepare("SELECT * FROM lab_items WHERE id = ?").get(Number(id))); },
  create({ workspace, kind = "note", tool = "manual", title, data = {}, status = "saved", tone = null, parent_id = null, batch = null, scheduled_for = null }) {
    if (!["business", "content", "game", "trading"].includes(workspace)) throw bad("Unknown workspace");
    title = clean(title, 200); if (!title) throw bad("A title is required");
    const r = db.prepare("INSERT INTO lab_items (workspace, kind, tool, title, data, status, tone, parent_id, batch, scheduled_for) VALUES (?,?,?,?,?,?,?,?,?,?)")
      .run(workspace, kind, tool, title, JSON.stringify(data).slice(0, 400_000), status, TONES.includes(tone) ? tone : null, parent_id, batch, isoDay(scheduled_for));
    changed("lab");
    return lab.get(r.lastInsertRowid);
  },
  update(id, patch = {}) {
    const cur = lab.get(id); if (!cur) return null;
    const data = patch.data ? { ...cur.data, ...patch.data } : cur.data;
    db.prepare("UPDATE lab_items SET title = ?, data = ?, status = ?, tone = ?, scheduled_for = ?, updated_at = datetime('now') WHERE id = ?").run(
      patch.title !== undefined ? clean(patch.title, 200) || cur.title : cur.title,
      JSON.stringify(data).slice(0, 400_000),
      ["draft", "saved", "archived"].includes(patch.status) ? patch.status : cur.status,
      patch.tone !== undefined ? (TONES.includes(patch.tone) ? patch.tone : null) : cur.tone,
      patch.scheduled_for !== undefined ? isoDay(patch.scheduled_for) : cur.scheduled_for, cur.id);
    changed("lab");
    return lab.get(cur.id);
  },
  remove(id) { const ok = db.prepare("DELETE FROM lab_items WHERE id = ?").run(Number(id)).changes > 0; changed("lab"); return ok; },
  clearDrafts(workspace) { const n = db.prepare("DELETE FROM lab_items WHERE workspace = ? AND status = 'draft'").run(workspace).changes; changed("lab"); return n; },
};
function isoDay(v) { const s = String(v || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; }

// ---------------------------------------------------------------- Generation (on request only)
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: getSettings().timezone });
function preamble() {
  const s = getSettings();
  return `You are SABLE, the user's personal AI operating system, working as their ${"business director, researcher and creative production coordinator"}.
The user lives in ${s.home?.place || "the UK"}; use GBP (£) unless they say otherwise. Today is ${today()}.
Be specific, practical and honest. Write like a sharp, experienced person — no filler, no hype, no robotic phrasing.
Truthfulness: do not invent statistics, company facts, prices, subscriber counts or sources. Never claim a market is unsaturated, growing or in high demand without evidence, and never invent audience or player numbers: say what would need checking instead. Keep verified facts, estimates, assumptions, predictions and recommendations clearly distinct. When a figure comes from general knowledge rather than a verified source, mark it "(estimate)". You have NOT searched the web in this step — never claim you have.`;
}
const describe = (it) => {
  if (!it) return "";
  const d = it.data || {};
  return [`Title: ${it.title}`, d.summary && `Summary: ${d.summary}`, ...(d.facts || []).map((f) => `${f.label}: ${f.value}`), ...(d.sections || []).map((s) => `${s.heading}: ${s.body}`), d.body && `Document:\n${String(d.body).slice(0, 6000)}`].filter(Boolean).join("\n");
};

export async function generate({ workspace, tool, prompt = "", options = {}, parentId = null, projectId = null } = {}) {
  const W = WORKSPACES[workspace], T = W?.tools?.[tool];
  if (!T) throw bad("Unknown workspace tool");
  if (!brainReady()) throw bad("The AI isn't set up yet — add an Anthropic key in API keys.", 503);
  prompt = clean(prompt, 2000);
  const parent = parentId ? lab.get(parentId) : null;
  if (parentId && !parent) throw bad("That item no longer exists", 404);
  if (!prompt && !parent) throw bad(T.from === "item" ? "Open a saved idea first, then develop it from there." : "Tell SABLE what to work on.");
  const platform = options.platform && (W.options?.platform || []).includes(options.platform) ? options.platform : null;
  const count = Math.max(1, Math.min(8, Number(options.count) || T.count || 4));
  const brief = [
    preamble(),
    `Workspace: ${W.label}. Task: ${T.label}.`,
    platform && `Platform: ${platform}.`,
    prompt && `The user's brief: ${prompt}`,
    parent && `Build on this existing item:\n${describe(parent)}`,
    T.mode === "cards"
      ? `Produce ${count} cards of ${T.ask}.${T.tone ? ` Default tone "${T.tone}".` : ""}\n${T.spec}\nEvery fact has a basis: "verified" only for well-established, checkable facts (you have not searched the web here, so use it sparingly); "estimate" for figures from general knowledge; "assumption" for things taken as given that the user should check; "prediction" for what might happen; "recommendation" for your advice. tag = a 1–3 word category label. date = null unless the task asks for dates. Keep summary to two sentences; facts values short; each section 1–4 sentences.`
      : `Write the document.\n${T.spec}\ntitle = a clear document title. body = the full document${T.code ? " (code only, with explanatory comments)" : " in Markdown"}.${T.code ? "" : " language = null."}`,
  ].filter(Boolean).join("\n\n");
  const out = await structured(`lab:${workspace}:${tool}`, T.mode === "cards" ? Cards : Doc, brief, { effort: "medium", maxTokens: T.mode === "doc" ? 20000 : 9000 });
  if (!out) throw bad("The AI declined that request. Try rephrasing the brief.", 422);
  const batch = crypto.randomBytes(6).toString("hex");
  const meta = { prompt, platform, parentTitle: parent?.title || null, generatedAt: new Date().toISOString() };
  let rows;
  if (T.mode === "cards") {
    rows = (out.cards || []).slice(0, count).map((c) => lab.create({
      workspace, kind: "card", tool, status: "draft", batch, parent_id: parent?.id || null, title: c.title || "Untitled",
      tone: TONES.includes(c.tone) ? c.tone : T.tone || "blue", scheduled_for: c.date,
      data: { summary: clean(c.summary, 1200), tag: clean(c.tag, 40), score: Number.isFinite(c.score) ? Math.max(0, Math.min(100, Math.round(c.score))) : null,
        facts: (c.facts || []).slice(0, 8).map((f) => ({ label: clean(f.label, 40), value: clean(f.value, 300), basis: BASES.includes(f.basis) ? f.basis : "estimate" })),
        sections: (c.sections || []).slice(0, 6).map((s) => ({ heading: clean(s.heading, 80), body: clean(s.body, 2000) })), next: clean(c.next, 300), ...meta },
    }));
  } else {
    rows = [lab.create({ workspace, kind: "doc", tool, status: "draft", batch, parent_id: parent?.id || null, title: out.title || T.label, tone: workspace === "business" ? "gold" : workspace === "content" ? "purple" : "blue",
      data: { body: String(out.body || "").slice(0, 200_000), language: out.language || null, code: !!T.code, ...meta } })];
  }
  // Work developed from a project's idea (or asked for from inside a project) belongs to that project.
  const pid = Number(projectId) || parent?.project_id || null;
  if (pid && projects.get(pid)) {
    db.prepare(`UPDATE lab_items SET project_id = ?, status = 'saved' WHERE id IN (${rows.map(() => "?").join(",")})`).run(pid, ...rows.map((r) => r.id));
    db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(pid);
    changed("lab", "projects");
    rows = rows.map((r) => lab.get(r.id));
  }
  return rows;
}

/** Deep research on one card, with web search and real cited sources (several AI requests; on request only). */
export async function deepResearch(id) {
  const it = lab.get(id); if (!it) throw bad("Not found", 404);
  if (!brainReady()) throw bad("The AI isn't set up yet — add an Anthropic key in API keys.", 503);
  if (!config.webSearch) throw bad("Web search is turned off (JARVIS_WEB_SEARCH=false), so SABLE can't verify this against sources.");
  const focus = { business: "market size and trends, real competitors and their pricing, customer problems and evidence of demand, realistic startup costs, revenue models, regulation and risks",
    content: "how similar videos and channels perform, audience demand, competition, monetisation and what makes this format succeed",
    game: "similar games and how they performed, player expectations, platform rules, monetisation norms and development scope",
    trading: "recent news and context for this asset" }[it.workspace];
  const r = await webResearch(`${preamble()}\n\nResearch this thoroughly using web search, then write a concise, well-structured report (Markdown headings, short paragraphs) covering ${focus}. Compare sources, note disagreements and uncertainty, cite sources for factual claims, and end with a short, honest verdict. Do not invent anything.\n\n${describe(it)}`);
  return lab.update(it.id, { data: { research: { text: r.text, sources: r.sources.slice(0, 20), at: new Date().toISOString() } } });
}

/** Compare 2–4 items side by side (one AI request). */
export async function compare(ids = []) {
  const items = [...new Set(ids.map(Number))].slice(0, 4).map((i) => lab.get(i)).filter(Boolean);
  if (items.length < 2) throw bad("Choose at least two items to compare.");
  if (!brainReady()) throw bad("The AI isn't set up yet — add an Anthropic key in API keys.", 503);
  const out = await structured("lab:compare", Compare, `${preamble()}\n\nCompare these ${items.length} options for the user, honestly and concretely. criteria: 5–8 rows (e.g. demand, competition, startup cost, time to first revenue, risk, fit for a solo founder — adapt to the kind of item); values has exactly one short entry per option in the order given; best = the 0-based index of the strongest option for that row, or null if tied/unclear. recommendation: which to pursue and why, in 2–4 sentences.\n\n${items.map((it, i) => `Option ${i + 1}:\n${describe(it)}`).join("\n\n")}`, { effort: "medium", maxTokens: 6000 });
  if (!out) throw bad("The AI declined that comparison.", 422);
  return { items: items.map((i) => ({ id: i.id, title: i.title, tone: i.tone })), ...out, criteria: out.criteria.map((c) => ({ ...c, values: items.map((_, i) => c.values[i] ?? "—") })) };
}

// Production stages used as milestones when a game or video idea becomes a project.
const STAGES = {
  game: ["Concept", "Prototype", "Vertical slice", "Alpha", "Beta", "Launch"],
  content: ["Research", "Script", "Pre-production", "Filming", "Editing", "Publishing"],
  business: ["Validate", "Set up", "Launch", "First customers", "Grow"],
};
/** Turn an item into a real project with milestones and first tasks (one AI request). */
export async function toProject(id) {
  const it = lab.get(id); if (!it) throw bad("Not found", 404);
  if (it.project_id && projects.get(it.project_id)) return { item: it, project: projects.get(it.project_id), existed: true };
  if (!brainReady()) throw bad("The AI isn't set up yet — add an Anthropic key in API keys.", 503);
  const plan = await structured("lab:project", Plan, `${preamble()}\n\nTurn this into a practical project plan: a short title, a one-sentence goal, ${STAGES[it.workspace] ? `milestones that are exactly these production stages in this order: ${STAGES[it.workspace].join(", ")}` : "3–5 milestones in order"}, each with 2–5 concrete tasks (priority 1 = high, 2 = normal, 3 = low). Realistic for one person.\n\n${describe(it)}`, { effort: "medium", maxTokens: 6000 });
  if (!plan) throw bad("The AI declined to plan that.", 422);
  const kind = { business: "business", content: it.tool === "niche" || it.tool === "competitors" ? "channel" : "video", game: "game", trading: "research" }[it.workspace] || "plan";
  const p = projects.create({ title: plan.title || it.title, goal: plan.goal, kind, milestones: (plan.milestones || []).map((m) => ({ title: m.title, tasks: (m.tasks || []).map((t) => ({ title: t.title, priority: [1, 2, 3].includes(t.priority) ? t.priority : 2 })) })) });
  db.prepare("UPDATE lab_items SET project_id = ?, status = CASE WHEN status = 'draft' THEN 'saved' ELSE status END, updated_at = datetime('now') WHERE id = ?").run(p.id, it.id);
  if (p.milestones[0]) db.prepare("UPDATE projects SET stage = ? WHERE id = ?").run(p.milestones[0].title.slice(0, 60), p.id);
  // Carry the idea's earlier work (documents developed from it) into the project too.
  db.prepare("UPDATE lab_items SET project_id = ? WHERE parent_id = ? AND project_id IS NULL").run(p.id, it.id);
  changed("lab");
  return { item: lab.get(it.id), project: projects.get(p.id), existed: false };
}
