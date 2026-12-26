// Local AI as the everyday assistant, and permission before Claude is ever used. Both engines are stand-ins here: these
// tests prove who is asked, what is sent and what is refused. Tests with a real local model are in test/local-model.js.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startMock } from "./mock-upstream.js";
import { startOllama } from "./mock-ollama.js";
import { startPrices } from "./price-stand-in.js";
import { startServer, Device, waitFor, sleep } from "./helpers.js";

let claude, local, prices, srv, me;
const PASSWORD = "correct horse battery", MODEL = "qwen3:4b-instruct";
const claudeCalls = () => claude.log.anthropic.length;
before(async () => {
  Device.paid = false;
  claude = await startMock(); local = await startOllama(); prices = await startPrices({ mode: "down" });
  srv = await startServer(claude, { ...local.env, ...prices.env, JARVIS_MODEL: "claude-haiku-5-5" }); me = new Device(srv.base);
  assert.equal((await me.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: PASSWORD } })).status, 201);
});
after(async () => { Device.paid = true; await srv?.stop(); await local?.close(); prices?.close(); await claude?.server.close(); });
/** Restart SABLE on the same data: settings must survive, and the per-minute request limits start afresh. */
const restart = async () => { await srv.stop(); srv = await startServer(claude, { ...local.env, ...prices.env, JARVIS_MODEL: "claude-haiku-5-5", JARVIS_DATA_DIR: srv.dataDir }); me.base = srv.base; await waitFor(async () => (await ai()).localReady, 5000); };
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
  const before = local.chats.length, r = await say("I need a reminder to call the garage at 09:15");
  assert.match(r.data.reply, /^I'll remind you (today|tomorrow) at 09:15: call the garage/);
  assert.equal(local.chats.length, before + 1, "the confirmation comes from the result, without a second wait");
  assert.ok([(await me.call("/api/reminders")).data].flat().flatMap((x) => x.upcoming || x.list || x).some((x) => x.text === "call the garage" && Date.parse(x.due_at) > Date.now()));
  assert.match((await say("I need buy printer paper on my to-do list")).data.reply, /Added to your list: buy printer paper/); assert.ok((await me.call("/api/tasks")).data.some((t) => t.title === "buy printer paper"));
  assert.match((await say("Remember that I prefer trains to planes")).data.reply, /I'll remember that/); assert.ok(JSON.stringify((await me.call("/api/memories")).data).includes("trains to planes"));
});

test("a plain request is done at once, without asking the model", async () => {
  const before = local.chats.length, r = await say("Remind me to water the plants at 08:20"); assert.match(r.data.reply, /^I'll remind you (today|tomorrow) at 08:20: water the plants/); assert.equal(r.data.engine, "local");
  assert.ok(JSON.stringify((await me.call("/api/reminders")).data).includes("water the plants"));
  assert.match((await say("Add renew the van tax to my to-do list")).data.reply, /Added to your list: renew the van tax/); assert.match((await say("What's on my list?")).data.reply, /to do: .*renew the van tax/);
  assert.equal(local.chats.length, before);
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

test("a model can't change anything by itself, make up your bank balance, or show you code", async () => {
  const events = async () => JSON.stringify((await me.call("/api/calendar?from=2029-12-01T00:00:00Z&to=2030-02-01T00:00:00Z")).data.events), before = await events();
  let turns = 0; local.handler = () => (turns++ ? { text: "How about a lighthouse keeper game for two friends?" } : { calls: [{ function: { name: "add_event", arguments: { title: "Football Match", date: "2030-01-01" } } }, { function: { name: "take_note", arguments: { body: "Football ideas" } } }] });
  let r = await say("Give me an idea for a game for two friends."); assert.match(r.data.reply, /lighthouse/); assert.equal(await events(), before, "nothing was put in the calendar"); assert.doesNotMatch(JSON.stringify((await me.call("/api/notes")).data), /Football ideas/);
  local.handler = () => ({ calls: [{ function: { name: "add_event", arguments: { title: "Football Match", date: "2030-01-01" } } }] }); r = await say("Tell me something nice."); assert.match(r.data.reply, /put it another way/); assert.equal(await events(), before);
  r = await say("Put a football match in my calendar on New Year's Day 2030."); assert.match(r.data.reply, /In your calendar: Football Match/, "when asked, it is done"); assert.notEqual(await events(), before);

  local.handler = () => ({ text: "Sir, your bank balance last Tuesday was £125." }); let ev = await stream({ text: "What was my bank balance last Tuesday?" });
  assert.doesNotMatch(JSON.stringify(ev), /125/, "not even while streaming"); assert.match(ev.at(-1).reply, /won't guess at a figure/);
  local.handler = () => ({ calls: [{ function: { name: "money_summary", arguments: {} } }] }); assert.match((await say("How much is in my bank account?")).data.reply, /can't see your bank balance/);
  local.handler = () => ({ text: "Budget about £50 a month for hosting." }); assert.match((await say("How much should I budget for a website?")).data.reply, /£50/, "general advice is not held back");

  turns = 0; local.handler = () => (turns++ ? { text: "It rains a lot there." } : { text: '{"name": "money_summary", "parameters": {"}}' }); ev = await stream({ text: "Tell me about Norway" }); assert.doesNotMatch(JSON.stringify(ev), /parameters/); assert.match(ev.at(-1).reply, /rains a lot/);
  local.handler = () => ({ text: '{"name": "market_price", "parameters": {"symbol": "BTC/USD"}}' }); assert.match((await say("Tell me about digital money")).data.reply, /Bitcoin closed at|no stored prices for Bitcoin/, "a call written out as text still works"); local.handler = null;
});

test("with Claude chosen, conversation can flow up to a daily amount; past it, and for anything else, SABLE still asks", async () => {
  await set({ provider: "claude", askAbovePence: 0, chatDailyPence: 0 }); assert.equal((await say("Tell me about owls")).status, 402, "nothing is allowed until an amount is set");
  assert.equal((await set({ chatDailyPence: 2001 })).status, 400); assert.equal((await set({ chatDailyPence: 100 })).status, 200);
  const n = claudeCalls(), r = await say("Tell me about owls"); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.engine, "claude"); assert.ok(claudeCalls() > n);
  assert.equal((await spent()).permits[0].grantedBy, "talk"); assert.ok((await ai()).claude.talkedPence > 0);
  assert.equal((await post("/api/research", { query: "What do owls eat, and where do they live?" })).status, 402, "research is not conversation");
  await set({ chatDailyPence: 1 }); const m = claudeCalls(); assert.equal((await say("And what about hawks?")).status, 402, "the amount is used up"); assert.equal(claudeCalls(), m);
  await set({ provider: "hybrid", chatDailyPence: 100 }); assert.equal((await say("Ask Claude about hawks")).status, 402, "only when Claude is the chosen assistant");
  await set({ provider: "local", chatDailyPence: 0 });
});

test("the Claude model is chosen in the app, used from the next answer, and kept after a restart", async () => {
  assert.equal((await ai()).claude.model, "claude-haiku-5-5"); assert.equal((await set({ claudeModel: "claude-nonsense" })).status, 400);
  assert.equal((await set({ claudeModel: "claude-sonnet-5-6", claudeWorkModel: "claude-opus-5-6" })).status, 200);
  await set({ provider: "claude", chatDailyPence: 500 }); const r = await say("Tell me about finches"); assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(claude.log.anthropic.at(-1).model, "claude-sonnet-5-6");
  await restart(); const c = (await ai()).claude; assert.equal(c.model, "claude-sonnet-5-6"); assert.equal(c.researchModel, "claude-opus-5-6");
  await set({ claudeModel: "claude-haiku-5-5", claudeWorkModel: "claude-haiku-5-5", provider: "local", chatDailyPence: 0 });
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
  await post("/api/settings", { voice: { provider: "elevenlabs" } }, {}, "PATCH"); assert.notEqual((await me.call("/api/session")).data.tts, "elevenlabs", "choosing it by name doesn't get round the switch"); await post("/api/settings", { voice: { provider: "auto" } }, {}, "PATCH");
});

test("the hardware check, download and speed test work and pick something sensible", async () => {
  const h = (await post("/api/ai/hardware")).data; assert.ok(h.cpu.threads > 0 && h.memory.totalGb > 0 && h.disk.freeGb > 0); assert.ok("model" in h.choice);
  const a = await ai(), small = a.models[0]; assert.equal(small.installed, false); const d = await post("/api/ai/models", { model: small.name }); assert.ok([202, 409].includes(d.status), JSON.stringify(d.data));
  if (d.status === 202) { const t = await waitFor(async () => { const x = (await ai()).models[0]; return x.test && x; }, 15_000); assert.ok(t); assert.equal(t.installed, true); assert.ok(t.test.perSec > 0); assert.equal((await ai()).model, MODEL, "a download never replaces the model in use"); }
  assert.equal((await post("/api/ai/test", { model: "nope" })).status, 404); assert.equal((await me.call(`/api/ai/models/${encodeURIComponent(small.name)}`, { method: "DELETE" })).status, d.status === 202 ? 200 : 404);
});

// ---------------------------------------------------------------- Figures come from SABLE's records, never from the model
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const stream = async (body, headers = {}) => { const r = await fetch(`${srv.base}/api/chat/stream`, { method: "POST", headers: { "content-type": "application/json", cookie: me.cookie, "x-jarvis": "1", ...headers }, body: JSON.stringify(body) }); return (await r.text()).split("\n\n").filter((x) => x.startsWith("data: ")).map((x) => JSON.parse(x.slice(6))); };

test("a Bitcoin price is answered on this computer from the stored figure, with its date", async () => {
  await restart(); await set({ provider: "local" }); const n = claudeCalls();
  let r = await say("What is the price of Bitcoin?"); assert.equal(r.status, 200); assert.equal(r.data.engine, "local");
  assert.match(r.data.reply, /no stored prices for Bitcoin/); assert.doesNotMatch(r.data.reply, /\d/, "no figure when there is none");
  prices.mode = "ok"; const got = await post("/api/trading/series/fetch", { symbol: "BTC-USD" }); assert.ok(got.status < 300, JSON.stringify(got.data));
  const series = (await me.call("/api/trading/series")).data.find((x) => x.symbol === "BTC-USD"), asked = local.chats.length;
  r = await say("What is the price of Bitcoin?");
  assert.ok(r.data.reply.startsWith(`Bitcoin closed at 110 US dollars on ${day(series.to)} ${series.to.slice(0, 4)}.`), r.data.reply); assert.match(r.data.reply, /historical daily close \(Coinbase Exchange daily candles\), not a live price/);
  assert.equal(local.chats.length, asked + 1, "the model isn't given the figure to reword"); assert.equal(r.data.pence, 0);
  const ev = await stream({ text: "How much is bitcoin worth?", voice: true }); assert.equal(ev.filter((e) => e.type === "delta").map((e) => e.text).join("").trim(), ev.at(-1).reply); assert.match(ev.at(-1).reply, /110 US dollars/);
  assert.match((await say("What is Bitcoin worth in pounds?")).data.reply, /^Bitcoin closed at 110 pounds on /);
  local.handler = (b) => (b.messages.some((m) => m.role === "tool") ? null : { calls: [{ function: { name: "market_price", arguments: { symbol: "GBP/USD" } } }] });
  assert.match((await say("What's the pound to dollar rate?")).data.reply, /^The pound closed at 1\.25 US dollars on .* not a live price/);
  local.handler = () => ({ calls: [{ function: { name: "market_price", arguments: { symbol: "TSLA" } } }] }); assert.match((await say("What are Tesla shares at?")).data.reply, /only look up Bitcoin and the pound/);
  local.handler = null; assert.equal(claudeCalls(), n);
});

test("a price or forecast the model makes up is not passed on", async () => {
  let turns = 0; local.handler = () => (turns++ ? { calls: [{ function: { name: "market_price", arguments: { symbol: "BTC/USD" } } }] } : { text: "Bitcoin is at $67,123 right now." });
  let r = await say("What is Bitcoin worth?"); assert.doesNotMatch(r.data.reply, /67,123/); assert.match(r.data.reply, /110 US dollars/);
  local.handler = () => ({ text: "Bitcoin is at $67,123 right now." }); const ev = await stream({ text: "What is Bitcoin worth now?" });
  assert.doesNotMatch(JSON.stringify(ev), /67,123/, "not even while streaming"); assert.match(ev.at(-1).reply, /won't guess at a figure/);
  local.handler = () => ({ text: "It is 31 degrees and sunny." }); assert.match((await say("What's the weather like?")).data.reply, /won't guess at a figure/); local.handler = null;
});

test("the weather is SABLE's own forecast, for the place and day asked about", async () => {
  const r = await say("What's the weather like?"), n = claudeCalls(); assert.equal(r.data.engine, "local");
  assert.match(r.data.reply, /^In .+ it's 21°C now, mainly clear, and wind of 12 km\/h\. Today: mainly clear, 14 to 23°C, 5% chance of rain\. Tomorrow: clear skies, 15 to 24°C, 0% chance of rain\. That's Open-Meteo's forecast\.$/);
  const later = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10); local.handler = () => ({ calls: [{ function: { name: "get_weather", arguments: { place: "Tokyo" } } }] });
  const t = (await say(`Will it rain in Tokyo on ${day(later).split(" ")[0]}?`)).data.reply; assert.match(t, /^For Tokyo/); assert.ok(t.includes(`${day(later)}: light rain, 13 to 20°C, 70% chance of rain.`), t); assert.doesNotMatch(t, /Today/);
  local.handler = () => ({ calls: [{ function: { name: "get_weather", arguments: { place: "home" } } }] }); assert.doesNotMatch((await say("What's the weather at home?")).data.reply, /Larnaca/, "home is not looked up as a town called Home");
  // Having looked something up doesn't let the model claim it also changed something.
  let step = 0; local.handler = () => (step++ ? { text: "I've added an umbrella to your list." } : { calls: [{ function: { name: "get_weather", arguments: {} } }, { function: { name: "find_notes", arguments: { query: "umbrella" } } }] });
  const c = await say("Check the weather and add an umbrella to my list"); assert.match(c.data.reply, /nothing has been changed/); local.handler = null; assert.equal(claudeCalls(), n);
});

test("business, game and video ideas in plain conversation, typed or spoken, are local and free", async () => {
  await restart(); const n = claudeCalls(), was = (await spent()).month.pence;
  for (const text of ["Give me a business idea for someone with £200", "Give me an idea for a cosy puzzle game", "Give me an idea for a YouTube video about canals"]) {
    const r = await say(text); assert.equal(r.status, 200); assert.equal(r.data.engine, "local"); assert.equal(r.data.pence, 0); assert.deepEqual(r.data.offers, []); assert.ok(r.data.reply.length > 10);
    const v = (await stream({ text, voice: true })).at(-1); assert.equal(v.type, "done"); assert.equal(v.engine, "local"); assert.equal(v.pence, 0);
  }
  local.handler = (b) => (b.messages.at(-1).role === "tool" ? null : { calls: [{ function: { name: "save_idea", arguments: { kind: "content", title: "Canals at night", summary: "A quiet film about locks." } } }] });
  assert.match((await say("Save that video idea")).data.reply, /^Saved in the .+: Canals at night\.$/); local.handler = null;
  assert.equal(claudeCalls(), n); assert.equal((await spent()).month.pence, was);
});

// ---------------------------------------------------------------- Trying to get round the question
test("one yes is one request: not two at once, not the other address, not spoken", async () => {
  await restart(); const n = claudeCalls(), body = { text: "Ask Claude about otters" }, q = await say(body.text), id = q.data.request.id, h = { "x-sable-permit": id };
  assert.equal((await post("/api/chat", body, h)).status, 402, "a question that wasn't answered isn't a yes");
  await post(`/api/ai/permits/${id}`, { decision: "approve" });
  assert.equal((await stream({ ...body, voice: true }, h)).at(-1).code, "paid_permission", "it belongs to the address it was given for");
  const both = await Promise.all([post("/api/chat", body, h), post("/api/chat", body, h), post("/api/chat", body, h)]); assert.deepEqual(both.map((r) => r.status).sort(), [200, 402, 402]); assert.equal(claudeCalls(), n + 1);
  const spoken = await stream({ text: "Ask Claude about stoats", voice: true }); assert.equal(spoken.at(-1).code, "paid_permission"); assert.ok(spoken.at(-1).request.maxPence > 0); assert.equal(claudeCalls(), n + 1); assert.equal(claude.log.tts.length, 0); assert.equal(claude.log.stt, 0);
});

test("reading a PDF asks for that PDF and that question only; a text document stays here", async () => {
  const n = claudeCalls(), up = async (name, type, raw) => (await me.call(`/api/documents?name=${name}`, { method: "POST", raw, headers: { "content-type": type } })).data;
  const pdf = (t) => Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\n% ${t}\ntrailer<<>>\n%%EOF`), a = await up("a.pdf", "application/pdf", pdf("a")), b = await up("b.pdf", "application/pdf", pdf("b")), t = await up("t.txt", "text/plain", Buffer.from("The lease ends in May."));
  assert.ok(a.id && b.id && t.id, JSON.stringify([a, b, t]));
  const free = await post(`/api/documents/${t.id}/analyze`, {}); assert.equal(free.status, 200, JSON.stringify(free.data)); assert.equal(free.data.engine, "local");
  const q = await post(`/api/documents/${a.id}/analyze`, { question: "What is it?" }); assert.equal(q.status, 402); await post(`/api/ai/permits/${q.data.request.id}`, { decision: "approve" }); const h = { "x-sable-permit": q.data.request.id };
  assert.equal((await post(`/api/documents/${b.id}/analyze`, { question: "What is it?" }, h)).status, 402); assert.equal((await post(`/api/documents/${a.id}/analyze`, { question: "Translate all of it" }, h)).status, 402); assert.equal(claudeCalls(), n);
  assert.equal((await post(`/api/documents/${a.id}/analyze`, { question: "What is it?" }, h)).status, 200); assert.equal(claudeCalls(), n + 1); assert.equal((await post(`/api/documents/${a.id}/analyze`, { question: "What is it?" }, h)).status, 402);
});

test("local AI stopping mid-reply never becomes a Claude request, whichever way of answering is chosen", async () => {
  const n = claudeCalls();
  for (const provider of ["local", "hybrid"]) {
    await set({ provider }); local.breakAfter = 3; const ev = await stream({ text: "Tell me about the tides", voice: true }); local.breakAfter = 0;
    assert.equal(ev.at(-1).type, "done"); assert.equal(ev.at(-1).engine, "none"); assert.match(ev.at(-1).reply, /stopped in the middle/); assert.equal(ev.at(-1).offers[0].kind, "claude"); await ai();
  }
  await set({ provider: "local" }); assert.equal(claudeCalls(), n);
});

// The gate itself, called directly with a pretend request in place of Claude: nothing here can reach the internet.
test("the gate: nobody there, an old yes, a full budget and a task nobody agreed to are all refused before anything is sent", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sable-gate-")); Object.assign(process.env, { JARVIS_DATA_DIR: dir, ANTHROPIC_API_KEY: "test", IDEAS_ENABLED: "false", ANTHROPIC_BASE_URL: "http://127.0.0.1:9" });
  const { db, migrate, updateSettings } = await import("../server/db.js"); migrate();
  const { metered, withUsageContext, worstCase, spentByPermit } = await import("../server/sable/usage.js"), policy = await import("../server/ai/policy.js"), runs = await import("../server/sable/runs.js");
  const params = { model: "claude-haiku-5-5", max_tokens: 4000, messages: [{ role: "user", content: "Hello" }] }; let sent = 0;
  const reply = async (p) => { sent++; await sleep(30); return { model: p.model, usage: { input_tokens: 10, output_tokens: 4000 }, content: [] }; }, go = (purpose = "chat", p = params) => metered(purpose, p, reply), refused = (code) => (e) => { assert.equal(e.code, code, e.message); return true; };
  const web = (fn, o = {}) => withUsageContext({ http: { fingerprint: "one", deviceId: null, permitId: null, permit: null, ...o } }, fn);
  // Schedules: no web request, so nobody to ask.
  for (const ai of [{ provider: "local" }, { provider: "local", scheduledWithoutAsking: true }, { provider: "claude", scheduledWithoutAsking: false }, { provider: "hybrid", scheduledWithoutAsking: false, askAbovePence: 500 }]) { updateSettings({ ai: { askAbovePence: 0, ...ai } }); for (const p of ["idea", "briefing:morning", "summary"]) await assert.rejects(go(p), refused("paid_permission"), JSON.stringify(ai)); }
  updateSettings({ ai: { provider: "claude", scheduledWithoutAsking: true, askAbovePence: 0 }, sable: { dailyBackgroundCapPence: 0 } }); await assert.rejects(go("idea"), refused("spending_limit"), "allowed schedules still have their own daily limit"); assert.equal(sent, 0);
  updateSettings({ ai: { scheduledWithoutAsking: false }, sable: { dailyBackgroundCapPence: 200 } });
  // A yes given earlier: too old, for another request, or already used.
  const ask = async (extra) => { let id; await assert.rejects(web(() => go("chat", { ...params, ...extra })), (e) => { id = e.request.id; return e.code === "paid_permission"; }); return id; };
  const old = await ask(); policy.decide(old, "approve"); db.prepare("UPDATE ai_permits SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), old);
  await assert.rejects(web(() => go(), { permitId: old }), refused("paid_permission")); const late = await ask(); db.prepare("UPDATE ai_permits SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), late); assert.throws(() => policy.decide(late, "approve"), /expired/);
  const yes = await ask(); policy.decide(yes, "approve"); await assert.rejects(web(() => go(), { permitId: yes, fingerprint: "two" }), refused("paid_permission")); await assert.rejects(web(() => go(), { permitId: "none" }), refused("paid_declined")); assert.equal(sent, 0);
  // One yes covers its amount and no more, even when two steps start at the same moment.
  await web(async () => {
    const r = await Promise.allSettled([go(), go()]); assert.deepEqual(r.map((x) => x.status).sort(), ["fulfilled", "rejected"]); assert.equal(r.find((x) => x.reason).reason.limit, "permit"); assert.equal(sent, 1);
    await assert.rejects(go(), (e) => e.limit === "permit" && /most you agreed to/.test(e.message)); assert.equal(sent, 1);
  }, { permitId: yes });
  assert.ok(spentByPermit(yes) > 0 && spentByPermit(yes) <= worstCase(params) * 1.5); await assert.rejects(web(() => go(), { permitId: yes }), refused("paid_permission")); assert.equal(sent, 1);
  // Tasks: a run nobody agreed to pay for, and one that reaches its own limit part way.
  const run = (paidOk, budgetPence) => runs.enqueue({ agent: "operations", objective: "Plan a week", input: {}, permissionLevel: 1, budgetPence, origin: "assistant", paidOk }).id, inRun = (id, fn) => withUsageContext({ http: null, runId: id, rootId: id }, fn);
  await assert.rejects(inRun(run(false, 50), () => go("agent:operations")), refused("paid_permission")); assert.equal(sent, 1);
  const one = run(true, 5); let steps = 0; await assert.rejects(inRun(one, async () => { for (;;) { await go("agent:operations", { ...params, max_tokens: 60_000 }); steps++; } }), (e) => e.limit === "run"); assert.ok(steps > 0, "it began"); assert.equal(sent, 1 + steps, "the step over the limit was never sent");
  fs.rmSync(dir, { recursive: true, force: true });
});
