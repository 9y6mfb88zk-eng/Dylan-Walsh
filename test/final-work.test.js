// Background work while the owner is away: working hours, a time limit, sleep, free drafts in several steps, what was
// missed, and the workflows from an idea to a tested build. Stand-ins only: nothing here is a real AI.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { startMock } from "./mock-upstream.js";
import { startOllama } from "./mock-ollama.js";
import { startServer, Device, waitFor, sleep } from "./helpers.js";
import { ideasIn, sortDraft } from "../public/js/views/agents.js";
import { readList, shapeOf } from "../server/sable/draft.js";
import { promptFor } from "../public/js/views/studio.js";

let claude, local, srv, me;
const env = (dir) => ({ ...local.env, SABLE_BEAT_MS: "200", ...(dir ? { JARVIS_DATA_DIR: dir } : {}) });
const post = (p, body = {}, method = "POST") => me.call(p, { method, body });
const run = async (id) => (await me.call(`/api/runs/${id}`)).data;
const until = async (id, status, ms = 20_000) => { const r = await waitFor(async () => { const x = await run(id); return x.status === status && x; }, ms); assert.ok(r, `${id} never became ${status}: ${r ? "" : JSON.stringify(await run(id)).slice(0, 600)}`); return r; };
const restart = async (signal = "SIGTERM") => { const gone = new Promise((r) => srv.proc.once("exit", r)); srv.proc.kill(signal); await gone; srv = await startServer(claude, env(srv.dataDir)); me.base = srv.base; };
const sql = (f) => { const d = new DatabaseSync(path.join(srv.dataDir, "jarvis.db")); try { d.exec("PRAGMA busy_timeout = 3000"); return f(d); } finally { d.close(); } };
const limits = (body) => post("/api/agents/limits", body, "PATCH");
const drafted = async (objective, extra = {}) => { const r = await post("/api/runs", { agent: "draft", objective, ...extra }); assert.equal(r.status, 202, JSON.stringify(r.data)); return r.data; };
/** The drafting requests since the nth chat. The server also sends the model a one-word warm-up of its own, at any moment. */
const drafting = (n = 0) => local.chats.slice(n).filter((c) => c.messages.at(-1).content.startsWith("The request:"));
/** Working hours that are closed now, whatever time the test runs. The time zone is set to UTC below. */
const closed = () => { const h = new Date().getUTCHours(), f = (n) => `${String((h + n) % 24).padStart(2, "0")}:00`; return { from: f(3), to: f(5) }; };

/** Answers each drafting step as a model would, so the steps can be told apart. */
const steps = (b) => {
  const q = b.messages.at(-1).content;
  if (/^List exactly/m.test(q)) return { text: "Here you go:\n1. **Tide Pool**: rooms flood and drain.\n2. Lantern Post - deliver letters in the dark.\n3) Moss Garden: slow growing walls.\n4. Bell Tower: ring to freeze time.\n5. Paper Boats: fold a fleet." };
  if (/^Plan it before writing/m.test(q)) return { text: "- Opening\n- Middle\n- End" };
  if (/You are a strict editor/.test(q)) return { text: "- Tide Pool: say how long a tide lasts." };
  if (/An editor's notes/.test(q)) return { text: `${q.split("draft:\n\n")[1].split("\n\nAn editor's notes")[0]}\n- **Improved:** yes, after the review.` };
  if (/^Write up/m.test(q)) return { text: `Sure!\n${[...q.matchAll(/^- (.+?):/gm)].map((m) => `## ${m[1]}\n- **What it is:** A game called ${m[1]}.\n- **What the player does over and over:** Walk, wait, choose.\n- **The first playable version:** One room.`).join("\n\n")}` };
  if (/Now write only/i.test(q)) return { text: [...q.matchAll(/^## (.+)$/gm)].map((m) => `## ${m[1]}\nWords for ${m[1].toLowerCase()} that are long enough to be useful.`).join("\n\n") };
  return { text: "The main point comes first. Then the rest of the piece follows it in full." };
};

before(async () => {
  Device.paid = false;
  claude = await startMock(); local = await startOllama(); srv = await startServer(claude, env()); me = new Device(srv.base);
  assert.equal((await post("/api/setup", { code: "SETUP-1234", password: "correct horse battery" })).status, 201);
  assert.equal((await post("/api/settings", { timezone: "UTC" }, "PATCH")).status, 200);
  await me.call("/api/ai"); assert.equal((await post("/api/ai/settings", { model: "qwen3:4b-instruct" }, "PATCH")).status, 200);
  local.handler = steps;
});
after(async () => { Device.paid = true; await srv?.stop(); await local?.close(); await claude?.server.close(); });

test("a free draft plans, writes, reviews and improves, says nothing was looked up, and costs nothing", async () => {
  const n = local.chats.length, r = await until((await drafted("Create five original game ideas")).id, "completed");
  const asked = drafting(n).map((c) => c.messages.at(-1).content);
  assert.equal(asked.length, 6, "one plan, two parts, one review, two improvements"); assert.match(asked[0], /List exactly 5/); assert.match(asked[1], /Tide Pool: rooms flood/); assert.doesNotMatch(asked[1], /Bell Tower/, "each request holds only a few ideas"); assert.match(asked[3], /strict editor/); assert.match(asked[4], /say how long a tide lasts/);
  assert.ok(drafting(n).every((c) => c.options.num_predict <= 1800), "each step is short enough for a small model");
  assert.equal((r.output.report.match(/^## /gm) || []).length, 5); assert.match(r.output.report, /Improved/); assert.doesNotMatch(r.output.report, /Sure!/); assert.match(r.output.report, /Nothing was looked up on the web/);
  assert.match(r.output.summary, /^5 game ideas: Tide Pool, Lantern Post/); assert.equal(r.costPence, 0); assert.equal(r.verification.status, "none"); assert.ok(r.verification.checks.some((c) => /No game has been built or tested/.test(c.name)));
  assert.ok(["Planned 5 ideas", "Wrote part 1 of 2", "Reviewed its own draft", "Improved part 2 of 2"].every((t) => r.events.some((e) => e.message.startsWith(t))));
  const script = await until((await drafted("Write a YouTube script about lighthouses")).id, "completed"); assert.match(script.output.report, /## Script\n/); assert.match(script.output.report, /## Production plan\n/); assert.equal(script.output.draft.shape, "script");
  const plan = await until((await drafted("Write a business plan for a bicycle repair van")).id, "completed"); assert.match(plan.output.report, /## Start-up costs/); assert.match(drafting().at(-1).messages[0].content, /£100 to £500/); assert.match(drafting().at(-1).messages[0].content, /ordinary dropshipping and basic AI agencies/);
  const many = await until((await drafted("Give me 20 unique Roblox game ideas")).id, "completed"); assert.match(many.output.next_steps[0], /You asked for 20\. A free draft writes up to 10/);
  assert.equal(claude.log.anthropic.length, 0);
});

test("a request is understood, and a small model's loose lists are read", () => {
  for (const [q, kind, shape, want] of [["Create five original game ideas", "game", "ideas", 5], ["Give me 20 unique Roblox game ideas", "game", "ideas", 10], ["Generate ideas for a small business", "business", "ideas", 3], ["Write a YouTube script about bees", "content", "script"], ["Plan six months of videos with dates", "content", "channel"], ["Write a business plan for a bakery", "business", "business"], ["Create a game design document for a maze", "game", "design"], ["Write a prompt for Claude to add a menu", "other", "prompt"], ["Rewrite this politely: I can't come", "other", "text"]]) { const s = shapeOf(q); assert.deepEqual([s.kind, s.shape, s.want], [kind, shape, want], q); }
  // What qwen3:1.7b really wrote: it copied the words "Short name" in place of a name.
  assert.deepEqual(readList("1. Short name: A digital puzzle game where players must arrange old maps.  \n2. Short name: A board game about building a town on stilts.", 3).map((x) => [x.title, x.line.slice(0, 9)]), [["", "A digital"], ["", "A board g"]]);
  assert.deepEqual(readList("1. Name: Sea Glass: collect fragments\n2. **Clockwork Birds** - build them\n3. Sea Glass: again", 3), [{ title: "Sea Glass", line: "collect fragments" }, { title: "Clockwork Birds", line: "build them" }]);
});

test("a rewrite that is cut short or loses parts is not used", async () => {
  local.handler = (b) => (/An editor's notes/.test(b.messages.at(-1).content) ? { text: "Shorter." } : steps(b));
  const r = await until((await drafted("Two game ideas about rain")).id, "completed"); local.handler = steps;
  assert.match(r.output.report, /What the player does/); assert.doesNotMatch(r.output.report, /Shorter/); assert.ok(r.events.some((e) => /as first written: the rewrite was worse/.test(e.message)));
});

test("killed half way, a draft continues from its last saved step and repeats none", async () => {
  const n = local.chats.length; local.handler = (b) => { if (/strict editor/.test(b.messages.at(-1).content)) local.delay = 400; return steps(b); };
  const { id } = await drafted("Create five original game ideas about caves"); assert.ok(await waitFor(async () => (await run(id)).progress?.done === 3, 10_000)); await sleep(300);
  await restart("SIGKILL"); local.delay = 0; local.handler = steps;
  await until(id, "completed"); const asked = drafting(n).map((c) => c.messages.at(-1).content);
  assert.equal(asked.filter((q) => /^List exactly/m.test(q)).length, 1); assert.equal(asked.filter((q) => /^Write up/m.test(q)).length, 2, "the finished parts were not written again");
});

test("a draft can be kept as an opportunity, a game or a video", async () => {
  const r = await until((await drafted("Create five original game ideas")).id, "completed"), ideas = ideasIn(r); assert.equal(ideas.length, 5); assert.equal(ideas[1].title, "Lantern Post");
  const g = sortDraft("game", ideas[1].text); assert.match(g.fields.pitch, /called Lantern Post/); assert.match(g.fields.core_loop, /Walk, wait/);
  const s = await post("/api/studio", { title: ideas[1].title, type: "web_game", goal: g.fields.pitch, design: g.fields }); assert.equal(s.status, 201); assert.equal((await me.call(`/api/studio/${s.data.id}`)).data.design.core_loop, "Walk, wait, choose.");
  const b = sortDraft("business", "- **Who pays, and for what problem:** Cyclists with no time.\n- **Start-up cost, adding up its parts:** £320: tools £200, van sign £120.\n- **Odd thing:** kept"); assert.equal(b.fields["report.costs"], "£320: tools £200, van sign £120."); assert.match(b.rest, /Odd thing: kept/);
  const q = sortDraft("game", "What it is: A puzzle game about a labyrinth.  \nWhat the player does over and over: Solve puzzles and avoid traps.  \nMain risk: Later levels: too hard.").fields; assert.equal(q.pitch, "A puzzle game about a labyrinth."); assert.match(q.core_loop, /^Solve puzzles and avoid traps\./, "as qwen3:1.7b writes it, without bullet points");
  const o = await post("/api/opportunities", { title: "Bike van", summary: "x", target_customer: b.fields.target_customer, report: { costs: b.fields["report.costs"] }, evidence: [{ claim: "Nothing was looked up", kind: "unverified" }] }); assert.equal(o.status, 201); assert.match(o.data.report.costs, /£320/);
  const c = await post(`/api/opportunities/${o.data.id}/convert`, { type: null }); assert.ok(c.data.projectId);
  const v = sortDraft("content", (await until((await drafted("Write a YouTube script about bells")).id, "completed")).output.report); assert.ok(v.fields.script && v.fields.production && v.fields.titles);
  const m = await post("/api/content", { title: "Bells", format: "youtube", ...v.fields }); assert.equal(m.status, 201); assert.match(m.data.production, /production plan/);
});

test("working hours hold new tasks back, say when they start, and Run now goes ahead", async () => {
  assert.equal((await limits({ from: "22:00", to: "" })).status, 400); assert.equal((await limits({ from: "9pm", to: "07:00" })).status, 400);
  const h = closed(); assert.equal((await limits(h)).data.from, h.from);
  const a = await drafted("Wait for the evening"), b = await drafted("Start me now"); assert.equal(a.status, "queued"); assert.match(a.statusReason, /Waiting for your working hours\. It will start on .+ at \d\d:00/); assert.equal(new Date(a.startsAt).toISOString().slice(11, 16), h.from);
  await sleep(2500); assert.equal((await run(a.id)).status, "queued", "nothing starts outside the hours"); assert.equal((await run(a.id)).startedAt, null);
  assert.equal((await post(`/api/runs/${b.id}/resume`)).status, 200); assert.ok((await until(b.id, "completed")).events.some((e) => /You asked for it to start now/.test(e.message))); assert.equal((await run(a.id)).status, "queued");
  await restart(); await me.call("/api/ai"); assert.equal((await me.call("/api/agents")).data.worker.limits.from, h.from); await sleep(1200); assert.equal((await run(a.id)).status, "queued", "the hours still hold after a restart");
  await limits({ from: "", to: "" }); const done = await until(a.id, "completed"); assert.equal(done.startsAt, null);
});

test("Run now never gets round the question about cost", async () => {
  await limits(closed()); const ask = { agent: "operations", objective: "Plan my week" }, p = await post("/api/runs", ask); assert.equal(p.status, 402);
  await post(`/api/ai/permits/${p.data.request.id}`, { decision: "approve" }); const r = await me.call("/api/runs", { method: "POST", body: ask, headers: { "x-sable-permit": p.data.request.id } }); assert.equal(r.status, 202, JSON.stringify(r.data)); assert.ok(r.data.startsAt);
  sql((d) => d.prepare("UPDATE agent_runs SET paid_ok = 0 WHERE id = ?").run(r.data.id));
  assert.equal((await post(`/api/runs/${r.data.id}/resume`)).status, 409); assert.equal(sql((d) => d.prepare("SELECT paid_ok FROM agent_runs WHERE id = ?").get(r.data.id)).paid_ok, 0); assert.equal(claude.log.anthropic.length, 0);
  await post(`/api/runs/${r.data.id}/cancel`); await limits({ from: "", to: "" });
});

test("a task pauses at the owner's time limit with its progress saved, and Resume gives it the time again", async () => {
  assert.equal((await limits({ minutes: 0 })).status, 400); assert.equal((await limits({ minutes: 1.5 })).status, 400); assert.equal((await limits({ minutes: 1 })).data.minutes, 1);
  local.delay = 60; const { id } = await drafted("Create five original game ideas about snow"); assert.ok(await waitFor(async () => (await run(id)).progress?.done >= 1, 15_000));
  sql((d) => d.prepare("UPDATE agent_runs SET since_ms = 59900, worked_ms = 59900 WHERE id = ?").run(id));
  const p = await until(id, "paused"); assert.match(p.statusReason, /Reached your time limit of 1 minute .*progress is saved/); assert.ok(p.workedMs >= 60_000); assert.ok(p.progress.done >= 1);
  const n = local.chats.length; await sleep(700); assert.equal(drafting(n).length, 0, "the model is left alone after the pause");
  local.delay = 0; assert.equal((await post(`/api/runs/${id}/resume`)).status, 200); const r = await until(id, "completed"); assert.ok(r.workedMs >= 60_000, "the total is kept"); assert.equal(r.events.filter((e) => /^Planned/.test(e.message)).length, 1);
  assert.equal((await limits({ minutes: "" })).data.minutes, null);
});

test("time asleep is written down and never counted as work", { skip: process.platform === "win32" && "a process can't be frozen this way on Windows" }, async () => {
  await post("/api/agents/away/seen", { until: new Date().toISOString() }); local.delay = 60;
  const { id } = await drafted("Create five original game ideas about sleep"); assert.ok(await waitFor(async () => { const r = await run(id); return r.status === "running" && r.workedMs > 0; }, 10_000));
  srv.proc.kill("SIGSTOP"); await sleep(4500); srv.proc.kill("SIGCONT"); await sleep(500); local.delay = 0;
  const r = await until(id, "completed"); assert.ok(r.events.some((e) => /The computer was asleep, or SABLE was held up, for .* isn't counted/.test(e.message)));
  const wall = Date.parse(r.finishedAt) - Date.parse(r.startedAt); assert.ok(wall > 4500); assert.ok(r.workedMs < wall - 3500, `worked ${r.workedMs} of ${wall}`);
  assert.ok((await me.call("/api/agents/away")).data.idleMs > 3000);
});

test("while you were away: what finished, failed and waits, until you say you have seen it", async () => {
  await post("/api/agents/away/seen", { until: new Date().toISOString() }); assert.equal((await me.call("/api/agents/away")).data.total, 0);
  const a = await drafted("One that finishes"); await until(a.id, "completed");
  local.handler = () => ({ text: "No." }); const b = await drafted("One that fails"); await until(b.id, "failed"); local.handler = steps;
  const rt = (await post("/api/routines", { name: "Weekly", schedule: { type: "manual" }, actions: [{ type: "agent_task", agent: "operations", objective: "One that waits", budgetPence: 25 }] })).data; await post(`/api/routines/${rt.id}/run`);
  local.delay = 100; const c = await drafted("One I cancelled"); await post(`/api/runs/${c.id}/cancel`); local.delay = 0;
  const w = await waitFor(async () => { const x = (await me.call("/api/agents/away")).data; return x.waiting.length && x; }); assert.deepEqual([w.finished.map((r) => r.id), w.stopped.map((r) => r.id), w.waiting.map((r) => r.objective)], [[a.id], [b.id], ["One that waits"]]); assert.ok(w.finished[0].summary);
  await restart(); assert.equal((await me.call("/api/agents/away")).data.total, 3, "still there after a restart"); await sleep(20);
  assert.equal((await post("/api/agents/away/seen", { until: "tomorrow" })).status, 400); await post("/api/agents/away/seen", { until: new Date().toISOString() }); assert.equal((await me.call("/api/agents/away")).data.total, 0);
  assert.equal((await new Device(srv.base).call("/api/agents/away")).status, 401); await post(`/api/runs/${w.waiting[0].id}/cancel`);
});

test("every task says where it runs, what it needs and whether it costs money", async () => {
  const list = (await me.call("/api/runs")).data, d = list.find((r) => r.agent === "draft"), o = list.find((r) => r.agent === "operations");
  assert.deepEqual([d.runs.place, d.runs.internet, d.runs.paid], ["local", false, false]); assert.match(d.runs.needs, /has to be on and awake/);
  assert.deepEqual([o.runs.place, o.runs.internet, o.runs.paid], ["claude", true, true]); assert.match(o.runs.needs, /on and awake: SABLE saves each step here/);
});

// ---------------------------------------------------------------- Workflows, with the stand-in for Claude
const turn = (b) => ({ used: b.messages.filter((m) => m.role === "assistant").flatMap((m) => m.content.filter((c) => c.type === "tool_use").map((c) => c.name)), results: b.messages.filter((m) => m.role === "user" && Array.isArray(m.content)).flatMap((m) => m.content.filter((c) => c.type === "tool_result")) });
const tool = (h, ...calls) => h.msg(calls.map(([name, input]) => ({ type: "tool_use", id: h.id(), name, input })), "tool_use");
const done = { summary: "Done as asked.", report: "It is saved.", statements: [], confidence: "medium", next_steps: [] };
const goPaid = async (body) => { await post("/api/ai/settings", { provider: "claude", askAbovePence: 500 }, "PATCH"); const r = await post("/api/runs", { permissionLevel: 1, ...body }); assert.equal(r.status, 202, JSON.stringify(r.data)); return r.data.id; };

test("business: find opportunities, research one, save it and make it a project", async () => {
  const meta = (await me.call("/api/opportunities/meta")).data, none = Object.fromEntries(Object.keys(meta.criteria).map((k) => [k, null])), sect = Object.fromEntries(Object.keys(meta.sections).map((k) => [k, null]));
  const save = (id, title, demand) => ["save_opportunity", { id, title, summary: "s", target_customer: "c", problem: "p", revenue_model: "r", scores: { ...none, demand: { score: demand, why: "w", basis: "estimate", sources: [] } }, evidence: [], report: { ...sect, costs: "£180: tools £120, insurance £60" } }];
  let sys = ""; claude.state.agent = (b, h) => { sys = JSON.stringify(b.system); const { used, results } = turn(b); if (!used.length) return tool(h, save(null, "Weak idea", 2), save(null, "Strong idea", 9)); const id = JSON.parse(results[1].content).id; if (used.length === 2) return tool(h, ["read_opportunity", { id }], save(id, "Strong idea", 8), ["start_project", { id, type: "website" }]); return tool(h, ["submit_result", done]); };
  const r = await until(await goPaid({ agent: "business_research", objective: "Generate opportunities, research one, save it and create a project" }), "completed");
  assert.match(sys, /£100 to £500/); assert.match(sys, /ordinary dropshipping and basic AI agencies unless you retrieved evidence/);
  const l = (await me.call("/api/opportunities")).data.filter((o) => /idea$/.test(o.title)); assert.deepEqual(l.map((o) => o.title), ["Strong idea", "Weak idea"], "ranked, and updated rather than saved twice"); assert.equal(l[0].status, "converted"); assert.equal(l[0].project, "Strong idea");
  assert.deepEqual(r.tools.filter((t) => t.tool !== "submit_result").map((t) => t.status), ["ok", "ok", "ok", "ok", "ok"]);
});

test("game: a concept, its design document and a playable build in one project, passed by its own checks", async () => {
  const design = Object.fromEntries(["pitch", "audience", "core_loop", "controls", "progression", "art", "revenue", "difference"].map((k) => [k, `About the ${k}`]));
  claude.state.plan = { approach: "Design, then build", steps: [{ key: "design", agent: "game_design", objective: "Concept and design document", depends_on: [] }, { key: "build", agent: "developer", objective: "Build the first playable version", depends_on: ["design"] }] };
  claude.state.agent = (b, h) => {
    const { used, results } = turn(b), sys = JSON.stringify(b.system || "");
    if (/# Game design/.test(sys)) {
      if (!used.length) return tool(h, ["save_game_concept", { title: "Tide Bell", platform: "web_game", genre: "Puzzle", summary: "Ring the bell", design, evidence: [] }]);
      if (used.length === 1) return tool(h, ["update_game_design", { genre: null, design: { ...design, core_loop: "Ring, wait, cross" } }], ["write_files", { files: [{ path: "docs/design.md", content: "# Tide Bell\n" }], message: "Design document" }]);
      return tool(h, ["submit_result", { ...done, report: JSON.stringify(results.map((r) => !!r.is_error)) }]);
    }
    if (/# Software development/.test(sys)) return !used.length ? tool(h, ["read_file", { path: "docs/design.md" }]) : used.length === 1 ? tool(h, ["write_files", { files: [{ path: "docs/NOTES.md", content: "# Notes\n\nBuilt the bell.\n" }], message: "Notes" }], ["run_checks", {}]) : tool(h, ["submit_result", done]);
    return tool(h, ["submit_result", done]);
  };
  const r = await until(await goPaid({ agent: "orchestrator", objective: "Generate a concept, create a design document and build a playable prototype" }), "completed", 40_000); claude.state.agent = claude.state.plan = null;
  const games = (await me.call("/api/studio?game=1")).data.filter((g) => g.title === "Tide Bell"); assert.equal(games.length, 1, "the build went into the same game"); const g = (await me.call(`/api/studio/${games[0].id}`)).data;
  assert.equal(g.design.core_loop, "Ring, wait, cross"); assert.ok(["docs/design.md", "docs/NOTES.md", "engine.js"].every((f) => g.fileList.some((x) => x.path === f))); assert.equal(g.checks.ok, true); assert.equal(g.checks.current, true); assert.equal(r.verification.status, "passed");
  const kid = await run(r.children.find((c) => c.stepKey === "build").id), kept = kid.verification.checks.find((c) => /version from before this task is kept/.test(c.name)); assert.match(kept.detail, /Version \d+/); assert.ok(kid.tools.every((t) => t.status === "ok"));
  await post(`/api/studio/${g.id}/restore`, { version: Number(kept.detail.match(/\d+/)[0]) }); assert.ok(!(await me.call(`/api/studio/${g.id}`)).data.fileList.some((f) => f.path === "docs/NOTES.md"), "what was there before can be brought back");
  assert.match((await me.call(`/api/studio/${g.id}/file?path=README.md`)).data.content, /## Putting it online/);
});

test("a prompt for Claude carries the project's goal, files, rules and failing checks", () => {
  const t = promptFor({ title: "Tide Bell", typeLabel: "Browser game", type: "web_game", goal: "Ring it", design: { core_loop: "Ring, wait", cover: "4" }, fileList: [{ path: "engine.js" }], lastChecks: { ok: false, current: true, results: [{ name: "Tests: a", ok: false, detail: "1 failed" }] } }, "Add a level");
  for (const x of [/Add a level/, /Ring it/, /engine\.js/, /Tests: a: 1 failed/, /docs\/NOTES\.md/, /If you couldn't run them, say so/]) assert.match(t, x); assert.doesNotMatch(t, /Cover/);
});
