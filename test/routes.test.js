// Every address the server answers, read from the code itself so that a new one can't be forgotten: it must refuse
// strangers, refuse other websites, and be in API_DOCUMENTATION.md. Then the newest addresses, used the way the pages do.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startMock } from "./mock-upstream.js";
import { startPrices } from "./price-stand-in.js";
import { startServer, Device } from "./helpers.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), routes = [];
for (const f of [...fs.readdirSync(path.join(ROOT, "server/routes")).map((x) => `server/routes/${x}`), "server/index.js"]) {
  const s = fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const m of s.matchAll(/\b(?:router|app)\.(get|post|patch|put|delete)\(\s*"([^"]+)"/g)) routes.push([m[1].toUpperCase(), m[2]]);
  for (const m of s.matchAll(/\bmountCrud\(\w+,\s*"([^"]+)"/g)) routes.push(["GET", m[1]], ["POST", m[1]], ["GET", `${m[1]}/:id`], ["PATCH", `${m[1]}/:id`], ["DELETE", `${m[1]}/:id`]);
}
const api = routes.filter(([, p]) => p.startsWith("/api/")), url = (p) => p.replace(/\{\*\w+\}|\*\w+/g, "x").replace(/:\w+/g, "1");
/** Needed before anyone can be signed in; each has its own code or limit, tested in backend.test.js. */
const OPEN = new Set(["GET /api/session", "POST /api/setup", "POST /api/login", "POST /api/pair/redeem", "GET /api/health/ping"]);

let mock, prices, srv, me;
before(async () => { mock = await startMock(); prices = await startPrices(); srv = await startServer(mock, prices.env); me = new Device(srv.base); const r = await me.call("/api/setup", { method: "POST", body: { password: "correct horse battery", setupCode: "SETUP-1234", code: "SETUP-1234" } }); assert.ok(r.status < 300, JSON.stringify(r.data)); });
after(async () => { await srv?.stop(); mock?.server.close(); prices?.close(); });

test("nobody gets in without signing in, at any address", async () => {
  assert.ok(api.length > 300, `${api.length} addresses found`);
  const stranger = new Device(srv.base), let_in = [];
  for (const [m, p] of api) { if (OPEN.has(`${m} ${p}`)) continue; const r = await stranger.call(url(p), { method: m, body: m === "GET" ? undefined : {} }); if (r.status !== 401) let_in.push(`${m} ${p} ${r.status}`); }
  assert.deepEqual(let_in, []);
});
test("another website can't change anything through a signed-in browser", async () => {
  const let_in = [];
  for (const [m, p] of api) { if (m === "GET" || OPEN.has(`${m} ${p}`)) continue; const r = await me.call(url(p), { method: m, body: {}, csrf: false }); if (r.status !== 403) let_in.push(`${m} ${p} ${r.status}`); }
  assert.deepEqual(let_in, []);
});
test("every address is documented", () => {
  const doc = fs.readFileSync(path.join(ROOT, "API_DOCUMENTATION.md"), "utf8"), crud = new Set([...doc.matchAll(/^\| `([^`]+)` \| CRUD/gm)].map((m) => m[1]));
  assert.deepEqual([...new Set(api.map(([, p]) => p))].filter((p) => !doc.includes(`\`${p}\``) && !crud.has(p.replace(/\/:id$/, ""))), []);
});

test("content: written, planned, exported and turned into a project", async () => {
  const c = (await me.call("/api/content", { method: "POST", body: { title: "The last lighthouse keepers", format: "documentary", script: "one two three four" } })).data; assert.ok(c.id);
  assert.equal((await me.call(`/api/content/${c.id}`, { method: "PATCH", body: { publish_on: "2027-01-04" } })).data.publish_on, "2027-01-04");
  const md = await me.call(`/api/content/${c.id}/export.md`); assert.match(md.data.toString(), /# The last lighthouse keepers[\s\S]*one two three four/);
  assert.equal((await me.call(`/api/content/${c.id}/convert`, { method: "POST" })).status, 201); assert.equal((await me.call(`/api/content/${c.id}/convert`, { method: "POST" })).status, 409, "only once");
  assert.ok((await me.call("/api/projects")).data.some((p) => p.title === c.title)); assert.equal((await me.call("/api/content/999/convert", { method: "POST" })).status, 404); assert.ok((await me.call("/api/content/meta")).data.formats.documentary);
});
test("markets: analysis, risk, quote and refresh say where prices come from and how old they are", async () => {
  const s = (await me.call("/api/trading/series/fetch", { method: "POST", body: { symbol: "BTC-USD" } })).data; assert.equal(s.freshness.state, "current");
  const a = (await me.call(`/api/trading/analysis/${s.id}`)).data, text = JSON.stringify(a); assert.match(text, /Coinbase/); assert.ok(!/guarantee[ds]? (profit|return)/i.test(text));
  const risk = await me.call("/api/trading/risk", { method: "POST", body: { seriesId: s.id, side: "long", stop: s.last * 0.9, account: 10000, riskPct: 1 } }); assert.equal(risk.status, 200);
  assert.equal((await me.call("/api/trading/risk", { method: "POST", body: { seriesId: s.id, side: "long", stop: s.last * 1.1 } })).status, 400, "a stop on the wrong side");
  assert.equal((await me.call("/api/trading/quote?symbol=NOPE")).status, 400); assert.ok((await me.call("/api/trading/briefing")).status === 200);
  const made = (await me.call("/api/trading/series/synthetic", { method: "POST", body: {} })).data; assert.equal((await me.call("/api/trading/refresh", { method: "POST", body: { id: made.id } })).status, 400, "made-up prices can't be refreshed");
  assert.equal((await me.call("/api/trading/refresh", { method: "POST", body: { id: s.id } })).data.freshness.state, "current");
});
test("every kind of project starts with files that pass their own checks", async () => {
  const { types } = (await me.call("/api/studio/meta")).data; assert.ok(Object.keys(types).length >= 11, Object.keys(types).join());
  for (const [type, t] of Object.entries(types)) {
    const p = await me.call("/api/studio", { method: "POST", body: { title: `Try ${t.label}`, type, goal: "Something useful" } }); assert.equal(p.status, 201, `${type} ${JSON.stringify(p.data).slice(0, 200)}`);
    const c = (await me.call(`/api/studio/${p.data.id}/checks`, { method: "POST" })).data; assert.ok(c.ok, `${type}: ${JSON.stringify(c).slice(0, 600)}`);
  }
  assert.equal((await me.call("/api/studio", { method: "POST", body: { title: "x", type: "spaceship" } })).status, 400);
});
test("proposals are written, valued and followed up, and never sent by SABLE", async () => {
  const p = (await me.call("/api/proposals", { method: "POST", body: { title: "New website", amount: 120000 } })).data; assert.equal(p.status, "draft");
  assert.equal((await me.call(`/api/proposals/${p.id}`, { method: "PATCH", body: { status: "accepted" } })).data.status, "accepted"); assert.equal((await me.call(`/api/proposals/${p.id}`, { method: "PATCH", body: { amount: -5 } })).status, 400);
  assert.ok(!api.some(([, a]) => /send|email/i.test(a) && /proposal|invoice|client/.test(a)));
});
