// Project continuity: a studio idea becomes a project that keeps its own conversation and material, survives a restart,
// and is deleted cleanly.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startMock } from "./mock-upstream.js";
import { startServer, Device } from "./helpers.js";

let mock, srv, d;
before(async () => {
  mock = await startMock(); srv = await startServer(mock, {});
  d = new Device(srv.base);
  await d.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery" } });
});
after(async () => { await srv?.stop(); mock?.server.close(); });
const lastSystem = () => JSON.stringify(mock.log.anthropic.at(-1).system);

test("an opportunity becomes a project, and talking inside it continues that exact opportunity; it survives a restart; deleting is clean", async () => {
  const gen = (await d.call("/api/lab/business/generate", { method: "POST", body: { tool: "ideas", prompt: "services in Cyprus", options: { count: 2 } } })).data.items;
  const idea = gen[0];
  assert.ok(idea.data.facts.every((f) => ["verified", "estimate", "assumption", "prediction", "recommendation"].includes(f.basis)), "every fact carries an evidence label");
  const genPrompt = JSON.stringify(mock.log.anthropic.at(-1));
  assert.match(genPrompt, /Customer problem/); assert.match(genPrompt, /never call a market unsaturated without evidence/);

  const r = (await d.call(`/api/lab/items/${idea.id}/project`, { method: "POST" })).data;
  const pid = r.project.id;
  assert.equal(r.project.kind, "business");
  assert.ok(r.project.stage, "the project starts at its first stage");
  assert.match(JSON.stringify(mock.log.anthropic.at(-1)), /Validate, Set up, Launch/, "business plans use production stages");

  const mainBefore = (await d.call("/api/conversations")).data;
  const c1 = await d.call("/api/chat", { method: "POST", body: { text: "What should I do first on this?", projectId: pid } });
  assert.equal(c1.status, 200, JSON.stringify(c1.data));
  const sys = lastSystem();
  assert.match(sys, /PROJECT CONTEXT/); assert.match(sys, new RegExp(idea.title)); assert.match(sys, /Customer/);
  assert.match(sys, new RegExp(`project_id ${pid}`));

  // Work developed from the idea joins the project automatically.
  const dev = (await d.call("/api/lab/business/generate", { method: "POST", body: { tool: "pricing", parentId: idea.id } })).data.items;
  assert.ok(dev.every((x) => x.project_id === pid && x.status === "saved"));

  const ctx = (await d.call(`/api/projects/${pid}/context`)).data;
  assert.equal(ctx.messages.filter((m) => m.role === "user").length, 1);
  assert.ok(ctx.items.length >= 1 + dev.length);
  // The main chat's current conversation is untouched by the project conversation.
  const mainAfter = (await d.call("/api/conversations")).data;
  assert.equal(mainAfter.current, mainBefore.current);

  // Restart the server on the same data: the project, its conversation and material are all still there.
  const dataDir = srv.dataDir; await srv.stop();
  srv = await startServer(mock, { JARVIS_DATA_DIR: dataDir }); d.base = srv.base;
  const after1 = (await d.call(`/api/projects/${pid}/context`)).data;
  assert.equal(after1.messages.length, ctx.messages.length);
  await d.call("/api/chat", { method: "POST", body: { text: "And after that?", projectId: pid } });
  const msgs = JSON.stringify(mock.log.anthropic.at(-1).messages);
  assert.match(msgs, /What should I do first on this\?/, "the earlier project conversation is carried into the next turn");

  // Edit and delete.
  assert.equal((await d.call(`/api/projects/${pid}`, { method: "PATCH", body: { stage: "Set up", notes: "Name: VillaReady" } })).data.stage, "Set up");
  assert.equal((await d.call(`/api/projects/${pid}`, { method: "DELETE" })).data.ok, true);
  assert.equal((await d.call(`/api/projects/${pid}/context`)).status, 404);
  const kept = (await d.call(`/api/lab/items/${idea.id}`)).data;
  assert.equal(kept.project_id, null, "the original idea stays in its studio, unlinked");
  assert.equal((await d.call("/api/chat", { method: "POST", body: { text: "hi", projectId: pid } })).status, 404);
});

test("a game concept becomes a staged game project", async () => {
  const c = (await d.call("/api/lab/game/generate", { method: "POST", body: { tool: "concepts", prompt: "cosy fishing", options: { platform: "Roblox", count: 1 } } })).data.items[0];
  const r = (await d.call(`/api/lab/items/${c.id}/project`, { method: "POST" })).data;
  assert.equal(r.project.kind, "game");
  assert.match(JSON.stringify(mock.log.anthropic.at(-1)), /Concept, Prototype, Vertical slice, Alpha, Beta, Launch/);
  const link = await d.call(`/api/lab/items/${c.id}/project`, { method: "PUT", body: { projectId: null } });
  assert.equal(link.data.project_id, null);
});
