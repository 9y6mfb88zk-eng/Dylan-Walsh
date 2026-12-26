// Release checks for the server: nothing is lost in a crash, an upgrade or a restore; a server that can't start says why;
// strangers can't stop it; and no setting can be saved that would break a page.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { startMock } from "./mock-upstream.js";
import { startServer, Device, sleep, waitFor } from "./helpers.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), NODE = ["--disable-warning=ExperimentalWarning"], PASSWORD = "correct horse battery";
const MIGRATIONS = path.join(ROOT, "server/migrations"), FILES = fs.readdirSync(MIGRATIONS).sort(), LATEST = FILES.at(-1).split("_")[0];
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), "sable-rc-"));
let mock, srv, me;
const setup = async (s) => { const d = new Device(s.base), r = await d.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: PASSWORD } }); assert.equal(r.status, 201, JSON.stringify(r.data)); return d; };
before(async () => { mock = await startMock(); srv = await startServer(mock, { NODE_ENV: "production" }); me = await setup(srv); });
after(async () => { await srv?.stop(); mock?.server.close(); });
const kill = async (s) => { s.proc.kill("SIGKILL"); await waitFor(() => s.proc.signalCode, 5000); };
const look = (dir, fn, name = "jarvis.db") => { const d = new DatabaseSync(path.join(dir, name)); try { return fn(d); } finally { d.close(); } };
const sound = (dir, name) => look(dir, (d) => { assert.equal(d.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); assert.equal(d.prepare("PRAGMA foreign_key_check").all().length, 0); }, name);
/** Start the server and wait for it to give up. (Not spawnSync: that would stall this process's open connections.) */
const failToStart = (env) => new Promise((ok) => {
  const p = spawn(process.execPath, [...NODE, path.join(ROOT, "server/index.js")], { cwd: ROOT, env: { PATH: process.env.PATH, PORT: "0", HOST: "127.0.0.1", NODE_ENV: "production", IDEAS_ENABLED: "false", ...mock.env, ...env } });
  let text = ""; p.stdout.on("data", (d) => { text += d; }); p.stderr.on("data", (d) => { text += d; });
  const t = setTimeout(() => p.kill("SIGKILL"), 30_000); p.once("close", (code) => { clearTimeout(t); ok({ code, text }); });
});
const migrate = (dir, code = "") => spawnSync(process.execPath, [...NODE, "--input-type=module", "-e", `const m = await import(${JSON.stringify(path.join(ROOT, "server/db.js"))}); console.log(JSON.stringify(m.migrate())); ${code}`], { encoding: "utf8", env: { PATH: process.env.PATH, JARVIS_DATA_DIR: dir } });
/** A database as an older version left it: only the first `n` migrations, with some of the owner's records. */
function olderDatabase(dir, n) {
  look(dir, (d) => {
    d.exec("PRAGMA journal_mode = WAL; CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))");
    for (const f of FILES.slice(0, n)) { d.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8")); d.prepare("INSERT INTO schema_migrations (version) VALUES (?)").run(f.split("_")[0]); }
    for (let i = 0; i < 40; i++) d.prepare("INSERT INTO tasks (title) VALUES (?)").run(`Task ${i}`);
    d.prepare("INSERT INTO kv (k, v) VALUES ('settings', ?)").run(JSON.stringify({ units: "imperial", startup: { autoOpen: false } }));
  });
}
const tasksIn = (dir, name) => look(dir, (d) => d.prepare("SELECT COUNT(*) AS n FROM tasks").get().n, name);
const versionOf = (dir, name) => look(dir, (d) => d.prepare("SELECT MAX(version) AS v FROM schema_migrations").get().v, name);

// ---------------------------------------------------------------- Data
test("every older version upgrades with its records kept and a copy made first; a second start changes nothing", () => {
  for (let n = 3; n < FILES.length; n++) {
    const dir = folder(); olderDatabase(dir, n);
    const r = migrate(dir); assert.equal(r.status, 0, `from ${n}: ${r.stderr}`);
    assert.equal(versionOf(dir), LATEST); assert.equal(tasksIn(dir), 40); sound(dir);
    const copies = fs.readdirSync(path.join(dir, "backups")); assert.equal(copies.length, 1); assert.equal(versionOf(path.join(dir, "backups"), copies[0]), FILES[n - 1].split("_")[0]); assert.equal(tasksIn(path.join(dir, "backups"), copies[0]), 40);
    const again = migrate(dir); assert.equal(again.stdout.trim(), "[]"); assert.equal(fs.readdirSync(path.join(dir, "backups")).length, 1);
  }
});
test("an upgrade that fails half-way undoes that step, says so, keeps one copy however often it is tried, and then completes", async () => {
  const dir = folder(); olderDatabase(dir, 10);
  look(dir, (d) => d.exec("CREATE TABLE market_quotes (x)"));                      // in the way of migration 012
  fs.mkdirSync(path.join(dir, "backups")); fs.writeFileSync(path.join(dir, "backups", "pre-migration-011-cut-off.db.part"), "half a copy");
  for (let i = 0; i < 3; i++) { const r = await failToStart({ JARVIS_DATA_DIR: dir }); assert.equal(r.code, 1); assert.match(r.text, /SABLE can't start: The database upgrade 012\S+ failed and was undone/); assert.doesNotMatch(r.text, /\n\s+at /); }
  assert.equal(versionOf(dir), "011"); assert.equal(tasksIn(dir), 40);
  assert.equal(look(dir, (d) => d.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('market_series') WHERE name = 'days'").get().n), 0, "nothing of the failed step is left");
  const copies = fs.readdirSync(path.join(dir, "backups")); assert.equal(copies.length, 2, copies.join()); assert.ok(copies.every((f) => /^pre-migration-01[12]-.*\.db$/.test(f)), copies.join());
  look(dir, (d) => d.exec("DROP TABLE market_quotes"));
  assert.equal(migrate(dir).status, 0); assert.equal(versionOf(dir), LATEST); assert.equal(tasksIn(dir), 40); sound(dir);
});
test("stopped dead while saving: everything confirmed is there afterwards, and interrupted research says it failed", async () => {
  const dir = folder(); let s = await startServer(mock, { JARVIS_DATA_DIR: dir }), d = await setup(s); const kept = [];
  look(dir, (x) => x.prepare("INSERT INTO research (query, status) VALUES ('Interrupted', 'running')").run());
  const save = async (w) => { for (let i = 0; ; i++) { try { const r = await d.call("/api/tasks", { method: "POST", body: { title: `w${w}-${i}` } }); if (r.status === 201) kept.push(r.data.title); } catch { return; } } };
  const writers = [0, 1, 2, 3].map(save); await sleep(700); await kill(s); await Promise.all(writers);
  assert.ok(kept.length > 20, `${kept.length} saved`); 
  s = await startServer(mock, { JARVIS_DATA_DIR: dir }); d.base = s.base;
  const there = new Set((await d.call("/api/tasks")).data.map((t) => t.title)); assert.deepEqual(kept.filter((t) => !there.has(t)), []);
  const r = (await d.call("/api/research")).data[0]; assert.equal(r.status, "failed"); assert.match(r.error, /restarted while this was running/);
  await s.stop(); sound(dir);
});
test("a backup copied over the database after an abrupt stop is what SABLE opens, undamaged", async () => {
  const dir = folder(); let s = await startServer(mock, { JARVIS_DATA_DIR: dir }), d = await setup(s);
  for (let i = 0; i < 30; i++) await d.call("/api/tasks", { method: "POST", body: { title: `Before ${i}` } });
  const made = await d.call("/api/jobs/backup", { method: "POST", body: {} }); assert.equal(made.status, 200);
  for (let i = 0; i < 60; i++) await d.call("/api/notes", { method: "POST", body: { title: `After ${i}`, body: "x".repeat(3000) } });
  await d.call("/api/tasks", { method: "POST", body: { title: "After" } });
  await kill(s); assert.ok(fs.statSync(path.join(dir, "jarvis.db-wal")).size > 0, "an abrupt stop leaves changes beside the database");
  fs.copyFileSync(path.join(dir, "backups", made.data.file), path.join(dir, "jarvis.db"));
  s = await startServer(mock, { JARVIS_DATA_DIR: dir }); d.base = s.base;
  const tasks = (await d.call("/api/tasks")).data; assert.equal(tasks.length, 30); assert.ok(!tasks.some((t) => t.title === "After")); assert.equal((await d.call("/api/notes")).data.length, 0);
  await kill(s); s = await startServer(mock, { JARVIS_DATA_DIR: dir }); d.base = s.base; assert.equal((await d.call("/api/tasks")).data.length, 30, "an ordinary abrupt stop afterwards loses nothing"); await s.stop(); sound(dir);
  assert.ok(fs.readdirSync(dir).some((f) => /before-restore/.test(f)), "the old changes are set aside, not deleted");
});

// ---------------------------------------------------------------- Starting
test("when it can't start it says why in plain words and stops, leaving the data alone", async () => {
  const plain = (r, what) => { assert.equal(r.code, 1, r.text); assert.match(r.text, what); assert.doesNotMatch(r.text, /\n\s+at |node:/, "no program trace"); };
  const file = path.join(folder(), "a-file"); fs.writeFileSync(file, "x");
  plain(await failToStart({ JARVIS_DATA_DIR: path.join(file, "data") }), /SABLE can't start: SABLE can't read or write its data folder/);
  const bad = folder(), junk = Buffer.alloc(9000, 7); fs.writeFileSync(path.join(bad, "jarvis.db"), junk); fs.mkdirSync(path.join(bad, "backups")); fs.writeFileSync(path.join(bad, "backups", "jarvis-2026-12-01.db"), "");
  plain(await failToStart({ JARVIS_DATA_DIR: bad }), /database file is damaged[\s\S]*Newest backup: .*jarvis-2026-12-01\.db/); assert.deepEqual(fs.readFileSync(path.join(bad, "jarvis.db")), junk);
  const held = folder(); migrate(held); const lock = new DatabaseSync(path.join(held, "jarvis.db")); lock.exec("PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; UPDATE kv SET v = v; COMMIT");
  try { plain(await failToStart({ JARVIS_DATA_DIR: held }), /Another program is using SABLE's database/); } finally { lock.close(); }
});
test("a second copy on the same port stops with a clear message and doesn't touch the first one's work", async () => {
  look(srv.dataDir, (x) => x.prepare("INSERT INTO research (query, status) VALUES ('Still going', 'running')").run());
  const r = await failToStart({ PORT: String(srv.port), JARVIS_DATA_DIR: srv.dataDir });
  assert.equal(r.code, 1, r.text); assert.match(r.text, new RegExp(`already using port ${srv.port}`)); assert.doesNotMatch(r.text, /\n\s+at /);
  assert.equal((await me.call("/api/research")).data.find((x) => x.query === "Still going").status, "running"); assert.equal((await me.call("/api/health/ping")).status, 200);
});
test("a database held by another program gives a clear answer, and saving works again afterwards", async () => {
  const other = new DatabaseSync(path.join(srv.dataDir, "jarvis.db")); other.exec("BEGIN IMMEDIATE");
  let r; try { r = await me.call("/api/tasks", { method: "POST", body: { title: "While locked" } }); } finally { other.exec("ROLLBACK"); other.close(); }
  assert.equal(r.status, 503); assert.match(r.data.error, /Another program is using SABLE's database/);
  assert.equal((await me.call("/api/tasks", { method: "POST", body: { title: "After the lock" } })).status, 201);
});

// ---------------------------------------------------------------- Strangers
const raw = (p, headers, method = "GET", body, base = srv.base) => new Promise((ok) => { const q = http.request(base + p, { method, headers }); q.on("error", (e) => ok({ status: 0, text: e.message })); q.on("upgrade", (_r, s) => { s.destroy(); ok({ status: 101 }); }); q.on("response", (r) => { let t = ""; r.on("data", (c) => { t += c; }).on("end", () => ok({ status: r.statusCode, text: t })); }); q.end(body); });
const upgrade = (h, base) => raw("/ws", { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", ...h }, "GET", undefined, base);
test("malformed sign-in cookies and origins are refused, and can't stop the server", async () => {
  assert.equal((await raw("/api/session", { cookie: "jarvis_session=%" })).status, 200); assert.equal((await raw("/api/tasks", { cookie: "jarvis_session=%" })).status, 401);
  assert.equal((await upgrade({ cookie: "jarvis_session=%" })).status, 401);
  assert.equal((await raw("/api/tasks", { cookie: me.cookie, origin: "null", "x-jarvis": "1", "content-type": "application/json" }, "POST", "{}")).status, 403);
  await sleep(200); assert.equal(srv.proc.exitCode, null, srv.output().slice(-600));
});
test("a live connection from a page with no origin is refused, and an oversized message only closes its own connection", async () => {
  const s = await startServer(mock), d = await setup(s);
  try {
    assert.equal((await upgrade({ cookie: d.cookie, origin: "null" }, s.base)).status, 403);
    const ws = await d.ws(); ws.on("error", () => {}); const closed = new Promise((r) => ws.once("close", r)); ws.send("x".repeat(300 * 1024)); await closed;
    await sleep(200); assert.equal(s.proc.exitCode, null, s.output().slice(-600)); assert.equal((await d.call("/api/health/ping")).status, 200);
  } finally { await s.stop(); }
});
test("guessing the password from a signed-in page is limited as well", async () => {
  const s = await startServer(mock), d = await setup(s), codes = [];
  for (let i = 0; i < 10; i++) codes.push((await d.call(["/api/password", "/api/recovery-codes"][i % 2], { method: "POST", body: { current: "wrong guess", password: "wrong guess", next: "something long enough" } })).status);
  assert.deepEqual(codes, [...Array(8).fill(401), 429, 429]);
  assert.equal((await d.call("/api/account/delete", { method: "POST", body: { confirm: "DELETE MY ACCOUNT", password: PASSWORD } })).status, 429); assert.equal((await d.call("/api/tasks")).status, 200);
  await s.stop();
});
test("nothing outside the app's own files is served, large bodies are refused, and secrets stay out of answers, exports and logs", async () => {
  for (const p of ["/..%2f..%2fpackage.json", "/%2e%2e/%2e%2e/etc/passwd", "/js/..%5c..%5cpackage.json", "/%00"]) { const r = await raw(p, {}); assert.ok(r.status >= 400 || /^<!doctype html>/i.test(r.text), p); }
  for (const p of ["/site/x/..%2f..%2f..%2fsecret.key", "/preview/x/..%2f..%2fjarvis.db"]) assert.equal((await raw(p, {})).status, 404, p);
  assert.equal((await me.call("/api/alarms/sounds/..%2f..%2fjarvis.db/file")).status, 404);
  assert.equal((await raw("/api/login", { "content-type": "application/json", "x-jarvis": "1" }, "POST", JSON.stringify({ password: "x".repeat(300_000) }))).status, 413);
  await me.call("/api/globalops/keys", { method: "PATCH", body: { nasaKey: "nasa-secret-key-value" } });
  const seen = [JSON.stringify((await me.call("/api/export")).data), JSON.stringify((await me.call("/api/health")).data), JSON.stringify((await me.call("/api/diagnostics/logs")).data), srv.output()].join("\n");
  for (const secret of [PASSWORD, "nasa-secret-key-value", "scrypt$", me.cookie.split("=")[1], ...Object.entries(mock.env).filter(([k]) => /KEY|SECRET|TOKEN$/.test(k)).map(([, v]) => v)]) assert.ok(!seen.includes(secret), `found ${secret.slice(0, 6)}…`);
});

// ---------------------------------------------------------------- Settings
test("a bad setting is refused and changes nothing", async () => {
  const was = (await me.call("/api/settings")).data;
  for (const b of [{ home: null }, { home: { lat: 120, lon: 0 } }, { home: { lat: null, lon: 0 } }, { voice: null }, { voice: "x" }, { voice: { timeoutSec: "soon" } }, { ideas: { everyMinutes: "abc" } }, { finance: { buffer: "NaN" } }, { finance: { buffer: null } }, { finance: { buffer: -5 } }, { units: "furlongs" }, { units: 4 },
    { profile: null }, { appearance: 5 }, { notifications: [] }, { briefing: { time: "" } }, { briefing: { sections: null } }, { timezone: "" }, { timezone: 7 }, { interface: 5 }, { startup: null }, { memory: { mode: {} } }]) {
    const r = await me.call("/api/settings", { method: "PATCH", body: b }); assert.equal(r.status, 400, JSON.stringify(b)); assert.ok(r.data.error);
  }
  const odd = await me.call("/api/settings", { method: "PATCH", raw: '{"sable":{"monthlyCapPence":999999},"ai":{"provider":"claude"},"made":1,"voice":{"made":{"up":1},"__proto__":{"x":1}},"ideas":{"extra":true}}', headers: { "content-type": "application/json" } });
  assert.equal(odd.status, 200); assert.deepEqual((await me.call("/api/settings")).data, was, "unknown settings, and limits on another page, are left alone");
  assert.equal((await me.call("/api/settings", { method: "PATCH", body: { ideas: { everyMinutes: -5 } } })).data.ideas.everyMinutes, 30);
  assert.equal((await me.call("/api/home")).status, 200);
});
test("spending limits only take real amounts", async () => {
  const was = (await me.call("/api/settings")).data.sable;
  for (const v of [-1, "NaN", null, true, [], "", "1e99", {}]) for (const k of ["monthlyCapPence", "dailyCapPence", "runCapPence", "usdToGbp"]) assert.equal((await me.call("/api/sable/settings", { method: "PATCH", body: { [k]: v } })).status, 400, `${k} ${JSON.stringify(v)}`);
  assert.deepEqual((await me.call("/api/settings")).data.sable, was);
});
test("settings damaged by an earlier version don't stop any page", async () => {
  const dir = folder(); let s = await startServer(mock, { JARVIS_DATA_DIR: dir }); const d = await setup(s); await s.stop();
  look(dir, (x) => x.prepare("INSERT INTO kv (k, v) VALUES ('settings', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(JSON.stringify({ units: "imperial", timezone: "", voice: null, home: null, briefing: "x", ideas: [1], sable: null, ai: null })));
  s = await startServer(mock, { JARVIS_DATA_DIR: dir }); d.base = s.base;
  const v = (await d.call("/api/settings")).data; assert.equal(v.units, "imperial"); assert.equal(v.timezone, "Europe/Nicosia"); assert.equal(v.sable.monthlyCapPence, 3000, "the usual limits apply"); assert.equal(v.ai.provider, "local");
  assert.equal((await d.call("/api/home")).status, 200); await s.stop();
});
test("your data: the download has your video plans and spending decisions, and “Delete everything” leaves no projects or plans behind", async () => {
  await me.call("/api/content", { method: "POST", body: { title: "Lighthouse film", format: "documentary" } }); await me.call("/api/projects", { method: "POST", body: { title: "Secret project" } });
  const { tables } = (await me.call("/api/export")).data; assert.equal(tables.content_items[0].title, "Lighthouse film"); assert.ok(Array.isArray(tables.ai_permits));
  const r = await me.call("/api/data/wipe", { method: "POST", body: { scope: "everything", confirm: "DELETE" } }); assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual((await me.call("/api/projects")).data, []); assert.equal(look(srv.dataDir, (x) => x.prepare("SELECT COUNT(*) AS n FROM content_items").get().n), 0);
  assert.equal(look(path.join(srv.dataDir, "backups"), (x) => x.prepare("SELECT COUNT(*) AS n FROM content_items").get().n, r.data.backup), 1, "a copy was made first");
});
