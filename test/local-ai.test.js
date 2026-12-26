// Local AI as the everyday assistant, and permission before Claude is ever used. Both engines are stand-ins here: these
// tests prove who is asked, what is sent and what is refused. Tests with a real local model are in test/local-model.js.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startMock } from "./mock-upstream.js";
import { startOllama } from "./mock-ollama.js";
import { startServer, Device, waitFor, sleep } from "./helpers.js";

let claude, local, srv, me;
const PASSWORD = "correct horse battery", MODEL = "qwen3:4b";
const claudeCalls = () => claude.log.anthropic.length;
before(async () => {
  Device.paid = false;
  claude = await startMock(); local = await startOllama();
  srv = await startServer(claude, { ...local.env, JARVIS_MODEL: "claude-haiku-5-5" }); me = new Device(srv.base);
  assert.equal((await me.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: PASSWORD } })).status, 201);
});
after(async () => { Device.paid = true; await srv?.stop(); await local?.close(); await claude?.server.close(); });
/** Restart SABLE on the same data: settings must survive, and the per-minute request limits start afresh. */
const restart = async () => { await srv.stop(); srv = await startServer(claude, { ...local.env, JARVIS_MODEL: "claude-haiku-5-5", JARVIS_DATA_DIR: srv.dataDir }); me.base = srv.base; await waitFor(async () => (await ai()).localReady, 5000); };
const post = (p, body = {}, headers = {}, method = "POST") => me.call(p, { method, body, headers });
const set = (b) => post("/api/ai/settings", b, {}, "PATCH");
const say = (text, o = {}, headers) => post("/api/chat", { text, ...o }, headers);
const ai = async () => (await me.call("/api/ai")).data;
const spent = async () => (await me.call("/api/sable/usage")).data;
/** Say yes to the question an answer carried, the way the page does, and send the same request again. */
const agree = async (path, body, r) => { assert.equal(r.status, 402, JSON.stringify(r.data)); const id = r.data.request.id; assert.equal((await post(`/api/ai/permits/${id}`, { decision: "approve" })).status, 200); return [await post(path, body, { "x-sable-permit": id }), id]; };

test("a new SABLE uses local AI, and says plainly when no model is set up", async () => {
  const a = await ai();
  assert.equal(a.provider, "local"); assert.equal(a.active, "none"); assert.match(a.localProblem, /No local model/);
  const n = claudeCalls(), r = await say("Hello there");
  assert.equal(r.status, 402); assert.equal(r.data.code, "paid_permission"); assert.match(r.data.request.reason, /No local model/); assert.ok(r.data.request.maxPence > 0);
  assert.equal(claudeCalls(), n, "Claude wasn't used in its place");
  const m = (await me.call(`/api/conversations/${(await me.call("/api/conversations")).data.current}/messages`)).data; assert.equal(m.length, 0, "nothing was saved for a message that wasn't sent");
  assert.equal((await set({ model: "qwen3:8b" })).status, 400, "a model that isn't here can't be chosen");
  assert.equal((await set({ model: MODEL })).status, 200);
  assert.equal((await ai()).active, "local");
});

test("everyday conversation, ideas and history run locally, and cost nothing", async () => {
  const n = claudeCalls();
  for (let i = 0; i < 12; i++) { const r = await say(["Good morning", "What makes a good pub quiz question?", "Give me a business idea", "Give me an idea for a short horror game"][i % 4]); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.engine, "local"); assert.equal(r.data.pence, 0); assert.ok(r.data.reply.length > 10); assert.doesNotMatch(r.data.reply, /\*\*/, "no markdown is read aloud"); }
  assert.equal(claudeCalls(), n, "no request reached Claude");
  const u = await spent(); assert.equal(u.month.pence, 0); assert.ok(u.localAnswers >= 12);
  const id = (await me.call("/api/conversations")).data.current, m = (await me.call(`/api/conversations/${id}/messages`)).data;
  assert.equal(m.length, 24); assert.equal(JSON.parse(m.at(-1).meta).engine, "local"); assert.equal(JSON.parse(m.at(-1).meta).model, MODEL);
  const body = local.chats.filter((c) => c.tools).at(-1); assert.ok(body.messages.length > 6, "earlier turns are given to the model"); assert.equal(body.think, false);
});

test("tasks, reminders and memory really happen, and their dates are worked out by SABLE", async () => {
  const before = local.chats.length, r = await say("Remind me to call the garage at 09:15");
  assert.match(r.data.reply, /^I'll remind you (today|tomorrow) at 09:15: call the garage/);
  assert.equal(local.chats.length, before + 1, "the confirmation comes from the result, without a second wait");
  assert.ok([(await me.call("/api/reminders")).data].flat().flatMap((x) => x.upcoming || x.list || x).some((x) => x.text === "call the garage" && Date.parse(x.due_at) > Date.now()));
  assert.match((await say("Add buy printer paper to my to-do list")).data.reply, /Added to your list: buy printer paper/); assert.ok((await me.call("/api/tasks")).data.some((t) => t.title === "buy printer paper"));
  assert.match((await say("Remember that I prefer trains to planes")).data.reply, /I'll remember that/); assert.ok(JSON.stringify((await me.call("/api/memories")).data).includes("trains to planes"));
});

test("SABLE doesn't let the model claim something it didn't do", async () => {
  const n = (await me.call("/api/tasks")).data.length, r = await say("Add it and pretend");
  assert.match(r.data.reply, /haven't managed to do that, so nothing has been changed/); assert.equal((await me.call("/api/tasks")).data.length, n);
});

test("the streamed reply names its engine first and arrives in pieces", async () => {
  const res = await fetch(`${srv.base}/api/chat/stream`, { method: "POST", headers: { "content-type": "application/json", cookie: me.cookie, "x-jarvis": "1" }, body: JSON.stringify({ text: "Tell me about foxes" }) });
  const ev = (await res.text()).split("\n\n").filter((x) => x.startsWith("data: ")).map((x) => JSON.parse(x.slice(6)));
  assert.equal(ev[0].type, "engine"); assert.equal(ev[0].engine, "local"); assert.ok(ev.filter((e) => e.type === "delta").length > 5); assert.equal(ev.at(-1).engine, "local");
  assert.equal(ev.filter((e) => e.type === "delta").map((e) => e.text).join("").trim(), ev.at(-1).reply);
});

test("ideas, briefings, proposals and text documents are written locally", async () => {
  const n = claudeCalls(), idea = await post("/api/ideas/generate"); assert.equal(idea.status, 201, JSON.stringify(idea.data)); assert.equal(idea.data.title, "Local words");
  const b = await me.call("/api/briefing"); assert.equal(b.status, 200); assert.ok(b.data.text.length > 20);
  const p = (await post("/api/proposals", { title: "New website", amount: 50000 })).data, d = await post(`/api/proposals/${p.id}/draft`); assert.equal(d.status, 200, JSON.stringify(d.data)); assert.match(d.data.body, /Local answer/);
  assert.equal(claudeCalls(), n);
});

test("Claude is asked for by name, priced first, and only used after a yes", async () => {
  const n = claudeCalls(), body = { text: "Ask Claude what makes a contract valid" }, q = await say(body.text);
  assert.equal(q.status, 402); assert.match(q.data.request.what, /makes a contract valid/); assert.match(q.data.request.text, /can't cost more than/); assert.equal(claudeCalls(), n, "nothing was sent while asking");
  const [r, id] = await agree("/api/chat", body, q);
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.engine, "claude"); assert.equal(claudeCalls(), n + 1);
  // One yes covers one request.
  assert.equal((await post("/api/chat", body, { "x-sable-permit": id })).status, 402, "it can't be used twice"); assert.equal(claudeCalls(), n + 1);
  const u = await spent(), p = u.permits.find((x) => x.id === id); assert.equal(p.status, "used"); assert.equal(p.grantedBy, "person"); assert.ok(p.costPence > 0 && p.costPence <= p.maxPence);
  assert.ok(u.byTask.some((t) => t.kind === "request" && t.id === id), "it is in the list of what cost money");
  assert.equal((await say("And what about a verbal one?")).data.engine, "local", "the next message is local again");
});

test("an approval can't be moved to another request, another device, or approved after a no", async () => {
  const n = claudeCalls(), a = (await say("Ask Claude about foxes")).data.request.id;
  await post(`/api/ai/permits/${a}`, { decision: "approve" });
  assert.equal((await post("/api/chat", { text: "Ask Claude to write a novel" }, { "x-sable-permit": a })).status, 402);
  assert.equal((await post("/api/research", { query: "foxes" }, { "x-sable-permit": a })).status, 402);
  const other = new Device(srv.base); await other.call("/api/login", { method: "POST", body: { password: PASSWORD } });
  assert.equal((await other.call("/api/chat", { method: "POST", body: { text: "Ask Claude about foxes" }, headers: { "x-sable-permit": a } })).status, 402);
  const b = (await say("Ask Claude about badgers")).data.request.id;
  assert.equal((await other.call(`/api/ai/permits/${b}`, { method: "POST", body: { decision: "approve" } })).status, 403);
  await post(`/api/ai/permits/${b}`, { decision: "decline" }); assert.equal((await post(`/api/ai/permits/${b}`, { decision: "approve" })).status, 410);
  assert.equal((await new Device(srv.base).call(`/api/ai/permits/${b}`, { method: "POST", body: { decision: "approve" } })).status, 401);
  assert.equal(claudeCalls(), n);
});

test("settings and history survive a restart", async () => { await restart(); const a = await ai(); assert.equal(a.provider, "local"); assert.equal(a.model, MODEL); assert.equal(a.active, "local"); });

test("when the local AI stops, SABLE says so, offers Claude and waits", async () => {
  const n = claudeCalls(); local.breakAfter = 3;
  const cut = await say("Tell me a long story"); assert.match(cut.data.reply, /stopped in the middle/); assert.equal(cut.data.offers[0].kind, "claude"); local.breakAfter = 0;
  local.error = "model requires more system memory (5.6 GiB) than is available (2.1 GiB)";
  assert.match((await say("Hello again")).data.reply, /hasn't enough free memory/); local.error = null;
  const port = local.port; await local.close(); await sleep(50);
  const r = await say("Are you there now?"); assert.equal(r.status, 402); assert.match(r.data.request.reason, /isn't running/); assert.equal(claudeCalls(), n, "it never switched by itself");
  // Everything that needs no AI still works.
  assert.equal((await post("/api/tasks", { title: "Works without AI" })).status, 201); assert.ok((await me.call("/api/briefing")).data.text.startsWith("Good "));
  local = await startOllama({ port }); assert.ok(await waitFor(async () => (await ai()).active === "local", 8000)); assert.equal((await say("Back again?")).data.engine, "local");
});

test("models that run on Ollama's own servers are never treated as local", async () => {
  local.models.push("big-model:480b-cloud"); const a = await ai();
  assert.ok(!JSON.stringify(a.installed).includes("cloud")); assert.equal((await set({ model: "big-model:480b-cloud" })).status, 400); assert.equal((await post("/api/ai/models", { model: "big-model:480b-cloud" })).status, 400);
});

test("web research and agents ask first; the assistant and schedules can only leave them waiting", async () => {
  const n = claudeCalls(), q = await post("/api/research", { query: "Community gardens" }); assert.equal(q.status, 402); assert.equal(q.data.request.maxPence, 100); assert.equal((await me.call("/api/research")).data.length, 0);
  const body = { agent: "operations", objective: "Plan the week ahead", budgetPence: 30 }, a = await post("/api/runs", body); assert.equal(a.status, 402); assert.equal(a.data.request.maxPence, 30); assert.equal((await me.call("/api/runs")).data.length, 0);
  // Started by a routine: saved, but nothing is spent until someone agrees.
  const rt = await post("/api/routines", { name: "Weekly plan", schedule: { type: "manual" }, actions: [{ type: "agent_task", agent: "operations", objective: "Plan my week", budgetPence: 25 }] }); assert.ok(rt.status < 300, JSON.stringify(rt.data));
  await post(`/api/routines/${rt.data.id}/run`); const run = await waitFor(async () => (await me.call("/api/runs")).data[0]); assert.equal(run.status, "waiting_approval"); await sleep(1500); assert.equal(claudeCalls(), n, "nothing was sent while it waited");
  const ap = (await me.call("/api/approvals")).data.find((x) => x.runId === run.id); assert.match(ap.title, /£0\.25/);
  await post(`/api/approvals/${ap.id}`, { decision: "approve" });
  const done = await waitFor(async () => { const r = (await me.call(`/api/runs/${run.id}`)).data; return r.status === "completed" && r; }, 15_000); assert.ok(done); assert.ok(claudeCalls() > n); assert.ok(done.costPence <= 25);
  // A no ends it.
  await sleep(100); await post(`/api/routines/${rt.data.id}/run`); const second = await waitFor(async () => (await me.call("/api/runs")).data.find((r) => r.id !== run.id && r.status === "waiting_approval"), 3000);
  if (second) { const m = claudeCalls(), ap2 = (await me.call("/api/approvals")).data.find((x) => x.runId === second.id); await post(`/api/approvals/${ap2.id}`, { decision: "reject" }); assert.equal((await me.call(`/api/runs/${second.id}`)).data.status, "cancelled"); assert.equal(claudeCalls(), m); }
});

test("a paused or halted task can't be woken into spending without agreement", async () => {
  const rt = (await post("/api/routines", { name: "Another plan", schedule: { type: "manual" }, actions: [{ type: "agent_task", agent: "operations", objective: "Plan my month", budgetPence: 25 }] })).data, n = claudeCalls();
  await post(`/api/routines/${rt.id}/run`); const run = await waitFor(async () => (await me.call("/api/runs")).data.find((r) => r.objective === "Plan my month"));
  await post(`/api/runs/${run.id}/pause`); assert.equal((await post(`/api/runs/${run.id}/resume`)).status, 402); await post("/api/agents/stop"); await post("/api/agents/release", { resumeAll: true }); await sleep(1500); assert.equal(claudeCalls(), n);
  await post(`/api/runs/${run.id}/cancel`);
});

test("free drafting works in the background, and waits by itself when the local AI is off", async () => {
  const n = claudeCalls(), r = await post("/api/runs", { agent: "draft", objective: "Draft a script outline for a video about lighthouses" }); assert.equal(r.status, 202, JSON.stringify(r.data));
  const v = await waitFor(async () => { const x = (await me.call(`/api/runs/${r.data.id}`)).data; return x.status === "completed" && x; }, 8000); assert.ok(v); assert.equal(v.costPence, 0); assert.match(v.verification.checks[0].name, /for free/); assert.equal(claudeCalls(), n);
  const port = local.port; await local.close(); const w = await post("/api/runs", { agent: "draft", objective: "Draft something else entirely" });
  const q = await waitFor(async () => { const x = (await me.call(`/api/runs/${w.data.id}`)).data; return x.statusReason && /start by itself/.test(x.statusReason) && x; }, 8000); assert.ok(q, "it says what it is waiting for"); assert.equal(q.status, "queued");
  local = await startOllama({ port }); await waitFor(async () => (await ai()).active === "local", 8000); await post(`/api/runs/${w.data.id}/cancel`);
});

test("choosing Claude still asks every time, unless the user sets an amount", async () => {
  await restart(); await set({ provider: "claude" }); let n = claudeCalls();
  assert.equal((await ai()).active, "claude"); assert.equal((await say("Hello Claude")).status, 402); assert.equal(claudeCalls(), n);
  assert.equal((await set({ askAbovePence: 501 })).status, 400); await set({ askAbovePence: 20 });
  const r = await say("Hello Claude"); assert.equal(r.status, 200); assert.equal(r.data.engine, "claude"); assert.equal((await spent()).permits[0].grantedBy, "rule");
  await sleep(400); n = claudeCalls(); assert.equal((await post("/api/research", { query: "Something bigger" })).status, 402, "larger work still asks"); assert.equal(claudeCalls(), n);
  // The amount means nothing once local AI is chosen again.
  await set({ provider: "local" }); assert.equal((await say("Ask Claude something small")).status, 402); assert.equal((await say("Hello")).data.engine, "local"); await set({ askAbovePence: 0 });
});

test("hybrid answers locally, and offers Claude for harder questions without using it", async () => {
  await set({ provider: "hybrid" }); const n = claudeCalls();
  assert.equal((await say("How are you?")).data.offers.length, 0);
  const r = await say("Compare a limited company with being a sole trader in depth"); assert.equal(r.data.engine, "local"); assert.equal(r.data.offers[0].kind, "claude"); assert.equal(claudeCalls(), n);
  assert.equal((await say(r.data.offers[0].text, { engine: "claude" })).status, 402, "pressing the offer asks, with the price"); await set({ provider: "local" });
});

test("daily and monthly budgets stop Claude even after a yes; local AI carries on", async () => {
  await restart();
  for (const [k, re] of [["dailyCapPence", /Today's AI spending limit/], ["monthlyCapPence", /This month's AI spending limit/]]) {
    const was = { dailyCapPence: 500, monthlyCapPence: 3000 }[k]; await post("/api/sable/settings", { [k]: 0 }, {}, "PATCH");
    const n = claudeCalls(), body = { text: `Ask Claude about ${k}` }, [r] = await agree("/api/chat", body, await say(body.text)); assert.equal(r.status, 402); assert.equal(r.data.code, "spending_limit"); assert.match(r.data.error, re); assert.equal(claudeCalls(), n);
    assert.equal((await say("Still there?")).data.engine, "local"); await post("/api/sable/settings", { [k]: was }, {}, "PATCH");
  }
});

test("running out of Claude credit: said plainly, answered locally, and never topped up", async () => {
  claude.state.anthropicError = { status: 400, body: { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits." } } };
  const body = { text: "Ask Claude about lighthouses" }, [r] = await agree("/api/chat", body, await say(body.text)); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.engine, "local"); assert.match(r.data.reply, /^Claude has no credit left/);
  assert.ok((await ai()).claude.noCreditSince); const run = { agent: "operations", objective: "Plan something with no credit", budgetPence: 20 }, [a] = await agree("/api/runs", run, await post("/api/runs", run));
  const p = await waitFor(async () => { const x = (await me.call(`/api/runs/${a.data.id}`)).data; return x.status === "paused" && x; }, 8000); assert.match(p.statusReason, /no credit left/);
  claude.state.anthropicError = null; const again = { text: "Ask Claude about lighthouses again" }, [ok] = await agree("/api/chat", again, await say(again.text)); assert.equal(ok.data.engine, "claude"); assert.equal((await ai()).claude.noCreditSince, null, "cleared once it works again");
});

test("cloud voices and paid memory search stay off until they are turned on", async () => {
  const s = (await me.call("/api/session")).data; assert.notEqual(s.tts, "elevenlabs"); assert.equal(claude.log.tts.length, 0);
  await set({ paidVoice: true }); assert.equal((await me.call("/api/session")).data.tts, "elevenlabs"); await set({ paidVoice: false });
});

test("the hardware check, download and speed test work and pick something sensible", async () => {
  const h = (await post("/api/ai/hardware")).data; assert.ok(h.cpu.threads > 0 && h.memory.totalGb > 0 && h.disk.freeGb > 0); assert.ok("model" in h.choice);
  const a = await ai(), small = a.models[0]; assert.equal(small.installed, false); const d = await post("/api/ai/models", { model: small.name }); assert.ok([202, 409].includes(d.status), JSON.stringify(d.data));
  if (d.status === 202) { const t = await waitFor(async () => { const x = (await ai()).models[0]; return x.test && x; }, 15_000); assert.ok(t); assert.equal(t.installed, true); assert.ok(t.test.perSec > 0); assert.equal((await ai()).model, MODEL, "a download never replaces the model in use"); }
  assert.equal((await post("/api/ai/test", { model: "nope" })).status, 404); assert.equal((await me.call(`/api/ai/models/${encodeURIComponent(small.name)}`, { method: "DELETE" })).status, d.status === 202 ? 200 : 404);
});
