// Ideas and background work as a new owner meets them: the free AI on this computer, and no Claude key at all.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startMock } from "./mock-upstream.js";
import { startOllama } from "./mock-ollama.js";
import { startServer, Device, waitFor } from "./helpers.js";

let claude, local, srv, me;
const env = (dir) => ({ ...local.env, ANTHROPIC_API_KEY: "", ...(dir ? { JARVIS_DATA_DIR: dir } : {}) });
const post = (p, body = {}, method = "POST") => me.call(p, { method, body });
const run = async (id) => (await me.call(`/api/runs/${id}`)).data;
const until = (id, status, ms = 10_000) => waitFor(async () => { const r = await run(id); return r.status === status && r; }, ms);
const restart = async (signal = "SIGTERM") => { const gone = new Promise((r) => srv.proc.once("exit", r)); srv.proc.kill(signal); await gone; srv = await startServer(claude, env(srv.dataDir)); me.base = srv.base; };
before(async () => {
  Device.paid = false;
  claude = await startMock(); local = await startOllama(); srv = await startServer(claude, env()); me = new Device(srv.base);
  assert.equal((await me.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery" } })).status, 201);
  await me.call("/api/ai"); assert.equal((await post("/api/ai/settings", { model: "qwen3:4b-instruct" }, "PATCH")).status, 200);
});
after(async () => { Device.paid = true; await srv?.stop(); await local?.close(); await claude?.server.close(); });

test("a free draft remembers which ideas page asked for it, and is still there after a restart", async () => {
  const ids = {};
  for (const [module, objective] of [["business_research", "Business ideas for allotments"], ["game_design", "Roblox game ideas about tides"], ["content", "Video ideas about lighthouses"]]) {
    const r = await post("/api/runs", { agent: "draft", module, objective }); assert.equal(r.status, 202, JSON.stringify(r.data)); ids[module] = r.data.id;
  }
  for (const id of Object.values(ids)) { const r = await until(id, "completed"); assert.ok(r, "finished"); assert.ok(r.output.report.length > 40); assert.equal(r.verification.status, "none", "a draft is never shown as checked"); assert.equal(r.costPence, 0); }
  await restart();
  const list = (await me.call("/api/runs?limit=200")).data;
  for (const [module, id] of Object.entries(ids)) { const r = list.find((x) => x.id === id); assert.equal(r?.status, "completed"); assert.equal(r.agent, "draft"); assert.equal(r.input.module, module); assert.ok(r.summary, "the list carries the opening line that the Ideas page shows"); }
  assert.equal(claude.log.anthropic.length, 0);
});

test("a specialist without a Claude key says so and starts nothing", async () => {
  const before = (await me.call("/api/runs")).data.length;
  for (const agent of ["business_research", "game_design", "content", "developer", "orchestrator"]) { const r = await post("/api/runs", { agent, objective: "Find three ideas" }); assert.equal(r.status, 503); assert.match(r.data.error, /Claude API, which isn't set up/); assert.match(r.data.error, /free Drafting agent/); }
  assert.equal((await me.call("/api/runs")).data.length, before);
});

test("a draft waits, in plain words, while the local AI has a problem, and can be paused, resumed and cancelled", async () => {
  local.error = "engine broken";
  const { data: r } = await post("/api/runs", { agent: "draft", module: "content", objective: "Written once it works" });
  const w = await waitFor(async () => { const x = await run(r.id); return x.notBefore && x; }); assert.equal(w?.status, "queued"); assert.match(w.statusReason, /engine broken\. It will start by itself/);
  assert.equal((await post(`/api/runs/${r.id}/pause`)).data.ok, true); assert.equal((await run(r.id)).status, "paused");
  local.error = null; assert.equal((await post(`/api/runs/${r.id}/resume`)).status, 200); assert.ok(await until(r.id, "completed"));
  local.delay = 200; const { data: s } = await post("/api/runs", { agent: "draft", objective: "A slow one to stop" }); assert.ok(await until(s.id, "running")); assert.equal((await post(`/api/runs/${s.id}/cancel`)).data.ok, true); local.delay = 0;
  await waitFor(() => false, 600); const c = await run(s.id); assert.equal(c.status, "cancelled"); assert.equal(c.output, null);
});

test("a draft cut off by a crash is written after the restart", async () => {
  local.delay = 300; const { data: r } = await post("/api/runs", { agent: "draft", module: "game_design", objective: "A game idea interrupted by a power cut" }); assert.ok(await until(r.id, "running"));
  await restart("SIGKILL"); local.delay = 0;
  const done = await until(r.id, "completed", 15_000); assert.ok(done, "finished after the restart"); assert.equal(done.input.module, "game_design"); assert.equal(claude.log.anthropic.length, 0);
});

test("a project and an old conversation are there to carry on with after a restart", async () => {
  const p = (await post("/api/projects", { title: "Shed business", kind: "business", milestones: [{ title: "First shed", tasks: [{ title: "Buy wood" }] }] })).data;
  await post(`/api/projects/${p.id}`, { notes: "Ask about cedar" }, "PATCH");
  const old = (await post("/api/conversations")).data; assert.equal((await post("/api/chat", { text: "Tell me about pomegranates" })).status, 200);
  await post("/api/conversations"); await post("/api/chat", { text: "Something else" });
  await restart();
  const q = (await me.call("/api/projects")).data.find((x) => x.id === p.id); assert.equal(q.notes, "Ask about cedar"); assert.equal(q.milestones[0].tasks[0].title, "Buy wood");
  const found = (await me.call("/api/conversations?q=pomegranates")).data.list; assert.deepEqual(found.map((c) => c.id), [old.id]);
  assert.equal((await post(`/api/conversations/${old.id}/current`)).data.ok, true); await waitFor(async () => { await me.call("/api/ai"); return true; });
  await post("/api/chat", { text: "How do I plant them?" });
  assert.match(JSON.stringify(local.chats.at(-1).messages), /Tell me about pomegranates/); assert.equal((await me.call(`/api/conversations/${old.id}/messages`)).data.length, 4);
});
