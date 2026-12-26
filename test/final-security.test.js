// Final security checks, each done for real against a running SABLE: getting back in, leaving for good, backups, secrets at
// rest and in logs, and what happens when an outside service is away. The services are stand-ins that never leave this computer.
import test, { after, before, mock as fake } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { startMock } from "./mock-upstream.js";
import { startServer, Device, waitFor } from "./helpers.js";

const DAY = 864e5, PASSWORD = "correct horse battery", NEW = "another long password", folder = () => fs.mkdtempSync(path.join(os.tmpdir(), "sable-final-")), posix = process.platform !== "win32";
const setup = async (s, password = PASSWORD) => { const d = new Device(s.base), r = await d.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password } }); assert.equal(r.status, 201, JSON.stringify(r.data)); return d; };
const post = (d, p, body = {}, method = "POST") => d.call(p, { method, body });
const look = (dir, fn, name = "jarvis.db") => { const d = new DatabaseSync(path.join(dir, name)); try { d.exec("PRAGMA busy_timeout = 5000"); return fn(d); } finally { d.close(); } };
const tablesOf = (d) => d.prepare("PRAGMA table_list").all().filter((t) => t.schema === "main" && ["table", "virtual"].includes(t.type) && !/^sqlite_/.test(t.name)).map((t) => t.name);
const everyFile = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name));
const holds = (dir, text) => everyFile(dir).filter((f) => fs.readFileSync(f).includes(text)).map((f) => path.relative(dir, f));

/** Bank, calendar, weather, prices and Claude in one, answering properly or failing in the chosen way. Tokens are secrets. */
const S = { access: "bankAccessMARK71f3", refresh: "bankRefreshMARK71f3", calendar: "calendarMARK71f3" };
async function startServices() {
  const at = { mode: "ok", hits: 0, events: [{ id: "g1", status: "confirmed", summary: "Dentist", start: { dateTime: new Date(Date.now() + DAY).toISOString() }, end: { dateTime: new Date(Date.now() + DAY + 36e5).toISOString() } }] };
  const server = http.createServer((q, r) => {
    at.hits++; const p = new URL(q.url, "http://x").pathname, send = (v, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(typeof v === "string" ? v : JSON.stringify(v)); };
    q.resume();
    if (at.mode === "silent") return; if (at.mode === "refused") return q.socket.destroy(); if (at.mode === "error") return send({ message: "oops" }, 500); if (at.mode === "limited") return send({ message: "slow down" }, 429);
    if (at.mode === "junk") return send("<html>maintenance</html>"); if (at.mode === "empty") return send({});
    if (p.endsWith("/oauth2/token")) return send({ access_token: S.access, refresh_token: S.refresh, expires_in: 21600, user_id: "u" });
    if (p.endsWith("/token")) return send({ access_token: S.calendar, refresh_token: `${S.calendar}r`, expires_in: 3600 });
    if (p.endsWith("/accounts")) return send({ accounts: [{ id: "acc", type: "uk_retail", closed: false }] }); if (p.endsWith("/balance")) return send({ balance: 12345, total_balance: 12345, currency: "GBP" });
    if (p.endsWith("/pots")) return send({ pots: [] }); if (p.endsWith("/transactions")) return send({ transactions: [{ id: "t1", created: new Date().toISOString(), amount: -500, description: "TEA", merchant: null, settled: true }] });
    if (p.endsWith("/events")) return send({ items: at.events });
    send({ message: "not here" }, 404);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${server.address().port}`;
  return Object.assign(at, { close: () => { server.closeAllConnections(); server.close(); }, env: { MONZO_API_URL: `${url}/monzo`, MONZO_AUTH_URL: `${url}/a`, GOOGLE_AUTH_URL: `${url}/a`, GOOGLE_TOKEN_URL: `${url}/google/token`, GOOGLE_API_URL: `${url}/google`, MONZO_CLIENT_ID: "m", MONZO_CLIENT_SECRET: "bankClientMARK71f3", GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "googleClientMARK71f3",
    OPEN_METEO_URL: `${url}/weather`, GEOCODE_URL: `${url}/places`, COINBASE_URL: `${url}/coins`, FRANKFURTER_URL: `${url}/rates` } });
}
const connect = async (d, which) => {
  const go = await post(d, which === "monzo" ? "/api/finance/monzo/connect" : "/api/calendar/google/connect"), state = new URL(go.data.url).searchParams.get("state");
  const r = await d.call(`/oauth/${which}/callback?code=c&state=${state}`); assert.equal(r.status, 302, String(r.data)); assert.doesNotMatch(r.headers.get("location"), /error/);
};
let up, web;
before(async () => { up = await startMock(); web = await startServices(); });
after(() => { web?.close(); up?.server.close(); });

// ---------------------------------------------------------------- Getting back in
test("a recovery code works once, signs every device out at once, and guesses are limited", async () => {
  const s = await startServer(up, { NODE_ENV: "production" }), laptop = await setup(s), phone = new Device(s.base), thief = new Device(s.base);
  try {
    assert.equal((await post(phone, "/api/login", { password: PASSWORD })).status, 200);
    const { codes } = (await post(laptop, "/api/recovery-codes", { password: PASSWORD })).data; assert.equal(new Set(codes).size, 8);
    await post(phone, "/api/push/subscribe", { endpoint: "https://push.example/phone", keys: { p256dh: "x", auth: "y" } });
    const pair = (await post(phone, "/api/pair/create")).data, live = await phone.ws(), closed = new Promise((r) => { live.once("close", () => r(true)); setTimeout(() => r(false), 3000).unref(); });
    const back = new Device(s.base); assert.equal((await post(back, "/api/recover", { code: codes[0], password: NEW })).status, 200);
    for (const d of [laptop, phone]) assert.equal((await d.call("/api/tasks")).status, 401, "signed out"); assert.equal((await back.call("/api/tasks")).status, 200);
    assert.equal(await closed, true, "its live connection is closed too, so it hears nothing more");
    assert.equal(look(s.dataDir, (x) => x.prepare("SELECT COUNT(*) AS n FROM push_subs").get().n), 0, "and it gets no more notifications");
    assert.equal((await post(thief, "/api/pair/redeem", { shortCode: pair.shortCode })).status, 403, "a pairing code made before can't let it back in");
    assert.equal((await post(new Device(s.base), "/api/login", { password: PASSWORD })).status, 401, "the old password is finished"); assert.equal((await post(new Device(s.base), "/api/login", { password: NEW })).status, 200);
    const tries = []; for (const code of [codes[0], "AAAA-BBBB-CCCC-DDDD", "", { a: 1 }, codes[1]]) tries.push((await post(thief, "/api/recover", { code, password: NEW })).status);
    assert.deepEqual(tries, [401, 401, 401, 401, 429], "used once only; then a wait, even with a right code"); assert.equal((await back.call("/api/recovery-codes")).data.left, 7);
  } finally { await s.stop(); }
});
test("signing one device out closes its live connection and drops its pairing code; changing the password does so for all others", async () => {
  const s = await startServer(up), me = await setup(s), phone = new Device(s.base), tablet = new Device(s.base);
  try {
    const p = (await post(phone, "/api/login", { password: PASSWORD })).data.device.id; await post(tablet, "/api/login", { password: PASSWORD });
    const ends = (ws) => new Promise((r) => { ws.once("close", () => r(true)); setTimeout(() => r(false), 3000).unref(); }), a = ends(await phone.ws()), b = ends(await tablet.ws()), mine = await me.ws(), code = (await post(phone, "/api/pair/create")).data.shortCode;
    await me.call(`/api/devices/${p}`, { method: "DELETE" }); assert.equal(await a, true); assert.equal((await post(new Device(s.base), "/api/pair/redeem", { shortCode: code })).status, 403);
    assert.equal((await tablet.call("/api/tasks")).status, 200); assert.equal((await post(me, "/api/password", { current: PASSWORD, next: NEW })).status, 200); assert.equal(await b, true); assert.equal((await tablet.call("/api/tasks")).status, 401);
    assert.equal(mine.readyState, 1, "your own connection stays"); mine.close();
  } finally { await s.stop(); }
});

// ---------------------------------------------------------------- Leaving for good
test("deleting the account empties every table there is, and every file, key and backup SABLE keeps", async () => {
  const MARK = "deleteMeMARK9c2e", s = await startServer(up, { ...web.env }), me = await setup(s), dir = s.dataDir;
  try {
    await connect(me, "monzo"); await post(me, "/api/globalops/keys", { nasaKey: `${MARK}key` }, "PATCH"); await post(me, "/api/recovery-codes", { password: PASSWORD });
    await me.call(`/api/documents?name=${MARK}.txt`, { method: "POST", raw: MARK, headers: { "content-type": "text/plain" } });
    // One marked record in every table the database has, whatever tables those are.
    const names = look(dir, (d) => { d.exec("PRAGMA foreign_keys = OFF; PRAGMA ignore_check_constraints = ON"); const all = tablesOf(d).filter((t) => t !== "schema_migrations");
      for (const t of all) { const c = d.prepare(`PRAGMA table_info("${t}")`).all().filter((x, i, l) => !(x.pk && /INT/i.test(x.type) && l.filter((y) => y.pk).length === 1)); if (t === "kv") { d.prepare("INSERT INTO kv (k, v) VALUES (?, ?)").run(MARK, JSON.stringify(MARK)); continue; } d.prepare(`INSERT INTO "${t}" (${c.map((x) => `"${x.name}"`).join()}) VALUES (${c.map(() => "?").join()})`).run(...c.map((x) => (/INT|REAL/i.test(x.type) ? 1 : `${MARK} ${x.name}`))); }
      return all; });
    assert.ok(names.length > 60, `${names.length} tables`);
    assert.equal((await post(me, "/api/jobs/backup")).status, 200); assert.ok(holds(dir, MARK).some((f) => f.startsWith("backups")), "the backup really holds it");
    for (const f of ["studio/1/index.html", "sounds/a.wav", "documents/b.txt", "tiles/roads/1/1/1.png", "jarvis.db.before-restore-1"]) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), MARK); }
    const began = new Date().toISOString(), r = await post(me, "/api/account/delete", { password: PASSWORD, confirm: "DELETE MY ACCOUNT" }); assert.equal(r.status, 200, JSON.stringify(r.data));
    const left = look(dir, (d) => tablesOf(d).filter((t) => t !== "schema_migrations").map((t) => [t, d.prepare(`SELECT * FROM "${t}"`).all()]).filter(([, rows]) => rows.length));
    // The timers go on running. One may already have noted that it ran, since the deletion, with nothing but counts in it.
    const ranSince = ([t, rows]) => t === "service_status" && rows.every((x) => x.last_run >= began && !x.last_error && /^(\{("\w+":\d+,?)*\})?$/.test(x.detail || ""));
    assert.deepEqual(left.filter((x) => x[0] !== "kv" && !ranSince(x)), [], "only an empty SABLE is left"); assert.doesNotMatch(JSON.stringify(left), new RegExp(`${MARK}|globalops|bank`));
    for (const word of [MARK, S.access, "scrypt$"]) assert.deepEqual(holds(dir, word), [], `no file holds ${word}`); assert.ok(!fs.existsSync(path.join(dir, "backups")), "backups are gone as well");
    assert.equal((await me.call("/api/tasks")).status, 401); assert.equal((await me.call("/api/session")).data.setupComplete, false);
    const next = await setup(s, NEW); assert.deepEqual((await next.call("/api/tasks")).data, []); assert.equal((await post(next, "/api/globalops/keys", { nasaKey: "fresh" }, "PATCH")).status, 200, "a new key is made for the next owner");
  } finally { await s.stop(); }
});

// ---------------------------------------------------------------- Backup and going back to it
test("a backup made while SABLE runs holds every record, and opens elsewhere with the same data", async () => {
  const s = await startServer(up, web.env), me = await setup(s), get = async (d) => { const out = {}; for (const p of ["/api/tasks", "/api/notes", "/api/income", "/api/expenses", "/api/projects", "/api/trading/journal", "/api/finance/transactions"]) out[p] = (await d.call(p)).data; out.keys = (await post(d, "/api/globalops/keys", {}, "PATCH")).data; return out; };
  let two;
  try {
    await connect(me, "monzo"); await post(me, "/api/globalops/keys", { nasaKey: "k-123" }, "PATCH");
    const project = (await post(me, "/api/projects", { title: "Lamp shop", tasks: [{ title: "Find a supplier" }] })).data.id;
    for (let i = 0; i < 25; i++) { await post(me, "/api/tasks", { title: `Task ${i} – ünï £` }); await post(me, "/api/notes", { title: `Note ${i}`, body: "x".repeat(2000) }); }
    await post(me, "/api/income", { amount: 12_345, description: "Lamp", project_id: project }); await post(me, "/api/expenses", { amount: 678, description: "Wire", date: "2026-12-01", project_id: project }); await post(me, "/api/trading/journal", { title: "First entry", body: "Waited" });
    const writing = Promise.all(Array.from({ length: 20 }, (_, i) => post(me, "/api/notes", { title: `During ${i}` }))), made = await post(me, "/api/jobs/backup"); await writing; assert.equal(made.status, 200);
    const was = await get(me), again = await post(me, "/api/jobs/backup"), file = path.join(s.dataDir, "backups", again.data.file);
    const rows = (d, t) => d.prepare(`SELECT * FROM "${t}"`).all(), now = look(s.dataDir, (d) => Object.fromEntries(tablesOf(d).map((t) => [t, rows(d, t)]))), copy = look(path.dirname(file), (d) => { assert.equal(d.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); return Object.fromEntries(tablesOf(d).map((t) => [t, rows(d, t)])); }, path.basename(file));
    for (const t of Object.keys(now)) if (!["kv", "service_status", "sessions", "devices"].includes(t)) assert.deepEqual(copy[t], now[t], t);
    const dir = folder(); fs.copyFileSync(file, path.join(dir, "jarvis.db")); fs.copyFileSync(path.join(s.dataDir, "secret.key"), path.join(dir, "secret.key"));
    two = await startServer(up, { ...web.env, JARVIS_DATA_DIR: dir }); const back = new Device(two.base); assert.equal((await post(back, "/api/login", { password: PASSWORD })).status, 200, "the same password");
    assert.deepEqual(await get(back), was); assert.equal((was.keys.keys || was.keys).nasaKey, true, "a stored key still opens"); assert.deepEqual((await post(back, "/api/finance/sync")).data.errors, 0, "the bank link still opens");
  } finally { await two?.stop(); await s.stop(); }
});

// ---------------------------------------------------------------- Secrets
test("no password, key, sign-in, recovery code, bank token or message reaches the logs, diagnostics or an error answer", async () => {
  const secret = { password: "passwordMARK71f3 long", anthropic: "sk-ant-MARK71f3", eleven: "elevenMARK71f3", openai: "openaiMARK71f3", home: "homeMARK71f3", nasa: "nasaMARK71f3", message: "privateMessageMARK71f3" };
  const claude = http.createServer((q, r) => { q.resume(); r.writeHead(500, { "content-type": "application/json" }); r.end('{"type":"error","error":{"type":"api_error","message":"overloaded"}}'); }); await new Promise((ok) => claude.listen(0, "127.0.0.1", ok));
  const s = await startServer(up, { ...web.env, NODE_ENV: "production", ANTHROPIC_API_KEY: secret.anthropic, ANTHROPIC_BASE_URL: `http://127.0.0.1:${claude.address().port}`, ELEVENLABS_API_KEY: secret.eleven, OPENAI_API_KEY: secret.openai, HOME_ASSISTANT_URL: "http://127.0.0.1:9", HOME_ASSISTANT_TOKEN: secret.home });
  const errors = [], note = (r) => { if (r.status >= 400) errors.push(JSON.stringify(r.data)); return r; };
  try {
    const me = await setup(s, secret.password); await post(me, "/api/globalops/keys", { nasaKey: secret.nasa }, "PATCH"); await connect(me, "monzo"); await connect(me, "google");
    const { codes } = (await post(me, "/api/recovery-codes", { password: secret.password })).data; secret.code = codes[1]; secret.codePlain = codes[1].replaceAll("-", "");
    // Every way of going wrong while holding a secret.
    for (const mode of ["error", "limited", "junk", "empty", "refused"]) { web.mode = mode; for (const p of ["/api/finance/sync", "/api/calendar/google/sync"]) note(await post(me, p)); note(await me.call("/api/weather?lat=1&lon=2")); } web.mode = "ok";
    const chat = note(await post(me, "/api/chat", { text: `${secret.message} please` })); assert.ok(chat.status >= 400, "Claude was down");
    note(await post(new Device(s.base), "/api/login", { password: `${secret.password}x` })); note(await post(new Device(s.base), "/api/recover", { code: `${secret.code}`, password: "short" })); note(await post(me, "/api/password", { current: `${secret.password}x`, next: secret.password }));
    note(await post(me, "/api/smarthome/refresh")); note(await post(me, "/api/smarthome/sync"));
    for (const p of ["/api/login", "/api/recover"]) note(await new Device(s.base).call(p, { method: "POST", raw: `{"password": ${secret.password}}`, headers: { "content-type": "application/json" } }));
    secret.session = me.cookie.split("=")[1]; note(await me.call(`/api/nothing?token=${secret.session}`)); Object.assign(secret, S);
    const say = async (p) => JSON.stringify((await me.call(p)).data), tables = ["error_log", "audit_log", "api_calls", "service_status", "diag_history", "diagnostic_runs", "activity"];
    const seen = { "server log": s.output(), "error answers": errors.join("\n"), diagnostics: (await Promise.all(["/api/diagnostics", "/api/diagnostics/logs", "/api/diagnostics/history", "/api/diagnostics/runs", "/api/diagnostics/ai", "/api/health", "/api/audit", "/api/awareness"].map(say))).join("\n"), ...look(s.dataDir, (d) => Object.fromEntries(tables.map((t) => [t, JSON.stringify(d.prepare(`SELECT * FROM ${t}`).all())]))) };
    assert.ok(errors.length > 12, `${errors.length} error answers looked at`); assert.ok(JSON.parse(seen.api_calls).some((x) => !x.ok), "the failed Claude request is in the log");
    for (const [where, text] of Object.entries(seen)) for (const [what, value] of Object.entries({ ...secret, passwordStart: "passwordM", clientSecret: "bankClientMARK71f3" })) assert.ok(!text.includes(value), `${what} found in ${where}: …${text.slice(Math.max(0, text.indexOf(value) - 120), text.indexOf(value) + 30)}`);
    const all = JSON.stringify((await me.call("/api/export")).data); for (const [what, value] of Object.entries(secret)) if (what !== "message") assert.ok(!all.includes(value), `${what} in your data download`);
    // At rest: a copy of the folder alone gives none of these away.
    for (const [what, value] of Object.entries(secret)) if (what !== "message") assert.deepEqual(holds(s.dataDir, value), [], `${what} is readable on disk`);
    const enc = look(s.dataDir, (d) => d.prepare("SELECT access_token_enc AS a, refresh_token_enc AS r FROM connections WHERE access_token_enc IS NOT NULL").all()); assert.equal(enc.length, 2); for (const c of enc) assert.ok([c.a, c.r].every((x) => /^v1:/.test(x)));
  } finally { web.mode = "ok"; await s.stop(); claude.close(); }
});
test("the data folder's files can be read by their owner only, also those an earlier version left open", { skip: posix ? false : "Windows protects the user's folder instead" }, async () => {
  const dir = folder(), first = await startServer(up, { JARVIS_DATA_DIR: dir }); await setup(first); await first.stop();
  for (const f of ["jarvis.db", "secret.key"]) if (fs.existsSync(path.join(dir, f))) fs.chmodSync(path.join(dir, f), 0o644); fs.mkdirSync(path.join(dir, "documents"), { recursive: true }); fs.chmodSync(path.join(dir, "documents"), 0o755);
  const s = await startServer(up, { JARVIS_DATA_DIR: dir }), me = new Device(s.base);
  try {
    await post(me, "/api/login", { password: PASSWORD }); await post(me, "/api/jobs/backup"); await post(me, "/api/globalops/keys", { nasaKey: "k" }, "PATCH"); await post(me, "/api/data/wipe", { scope: "notes", confirm: "DELETE" }); await me.call("/api/documents?name=a.txt", { method: "POST", raw: "hello", headers: { "content-type": "text/plain" } });
    const files = everyFile(dir); assert.ok(files.some((f) => f.endsWith("-wal")) && files.some((f) => /backups/.test(f)) && files.some((f) => /pre-delete/.test(f)) && files.some((f) => /documents/.test(f)), files.join());
    for (const f of files) assert.equal(fs.statSync(f).mode & 0o077, 0, f); for (const d of ["backups", "documents"]) assert.equal(fs.statSync(path.join(dir, d)).mode & 0o077, 0, d);
  } finally { await s.stop(); }
});

// ---------------------------------------------------------------- When an outside service is away
const PLAIN = /couldn't be reached|didn't answer in time|having problems|limiting|couldn't read|an error|isn't (price data|a price)|incomplete|Claude|Anthropic/;
test("weather, prices, bank, calendar and Claude: each failure is explained, nothing kept is lost, and it works again afterwards", async () => {
  const s = await startServer(up, { ...web.env, NODE_ENV: "production", ANTHROPIC_BASE_URL: web.env.MONZO_API_URL.replace("/monzo", "/claude") }), me = await setup(s);
  try {
    await connect(me, "monzo"); await connect(me, "google"); const events = async () => (await me.call("/api/calendar")).data.events.map((e) => e.title), balance = async () => (await me.call("/api/finance")).data.accounts[0]?.balance;
    assert.deepEqual(await events(), ["Dentist"]); assert.equal(await balance(), 12345);
    for (const mode of ["refused", "error", "limited", "junk", "empty"]) {
      web.mode = mode; const fails = { weather: await me.call("/api/weather?lat=5&lon=5"), places: mode === "empty" ? null : await me.call("/api/geocode?q=Larnaca"), calendar: await post(me, "/api/calendar/google/sync"), prices: await post(me, "/api/trading/series/fetch", { symbol: "ETH-USD" }) };
      for (const [what, r] of Object.entries(fails)) if (r) { assert.ok([502, 503].includes(r.status), `${mode} ${what}: ${r.status} ${JSON.stringify(r.data)}`); assert.match(r.data.error, PLAIN, `${mode} ${what}`); assert.doesNotMatch(r.data.error, /fetch failed|undefined|JSON|aborted|unexpected went wrong/i); }
      const q = (await me.call("/api/trading/quote?symbol=BTC-USD")).data; assert.equal(q.price, null); assert.equal(q.state, "unavailable"); assert.match(q.error, PLAIN);
      assert.equal((await post(me, "/api/finance/sync")).data.errors, 1); const f = (await me.call("/api/finance")).data, c = f.connections[0]; assert.match(c.last_error, PLAIN, `${mode} bank`); assert.equal(c.status, "active", "no need to sign in to the bank again"); assert.equal(await balance(), 12345, `${mode}: the last balance stays`); assert.deepEqual(await events(), ["Dentist"], `${mode}: appointments stay`);
      if (["error", "limited", "refused"].includes(mode)) { const a = await post(me, "/api/chat", { text: `Hello ${mode}` }); assert.ok([402, 502, 503].includes(a.status), `${a.status}`); assert.match(a.data.error, PLAIN); assert.doesNotMatch(a.data.error, /unexpected went wrong/); }
      assert.equal(s.proc.exitCode, null);
    }
    web.mode = "ok"; assert.equal((await post(me, "/api/finance/sync")).data.errors, 0); assert.equal((await me.call("/api/finance")).data.connections[0].last_error, null); assert.equal((await post(me, "/api/calendar/google/sync")).status, 200);
    web.events = []; await post(me, "/api/calendar/google/sync"); assert.deepEqual(await events(), [], "an empty calendar, when Google really says so, is believed");
  } finally { web.mode = "ok"; await s.stop(); }
});
test("a service that never answers: SABLE stops waiting and says so", async () => {
  Object.assign(process.env, web.env, { JARVIS_DATA_DIR: folder(), JARVIS_MARKET_REFRESH: "false" }); const wait = AbortSignal.timeout.bind(AbortSignal); fake.method(AbortSignal, "timeout", (ms) => { assert.ok(ms <= 20_000, `${ms}`); return wait(120); });
  const weather = await import("../server/integrations/weather.js"), monzo = await import("../server/integrations/monzo.js"), google = await import("../server/integrations/google.js"), trading = await import("../server/sable/trading.js");
  web.mode = "silent";
  try {
    for (const [what, go] of Object.entries({ weather: () => weather.getWeather({ lat: 1, lon: 1 }), places: () => weather.geocode("x"), bank: () => monzo.listAccounts("t"), bankSignIn: () => monzo.refreshTokens("t"), calendar: () => google.listEvents("t", "a", "b"), calendarSignIn: () => google.refresh("t") })) await assert.rejects(go, (e) => { assert.match(e.message, /didn't answer in time/, what); assert.ok(e.expose && e.status === 502); return true; });
    await assert.rejects(() => trading.fetchSeries("BTC-USD"), /couldn't be reached/); assert.equal((await trading.quote("BTC-USD")).state, "unavailable");
  } finally { web.mode = "ok"; fake.restoreAll(); }
});

// ---------------------------------------------------------------- What people type
test("wrong or hostile input to sign-in, money, calendar and record pages is refused in plain words, never a fault", async () => {
  const s = await startServer(up, { NODE_ENV: "production" }), me = await setup(s), odd = [{}, { title: "x".repeat(5000), start: "soon", end: "later" }, { name: { a: 1 }, amount: "lots", date: "2026-99-99", id: "'; DROP TABLE users; --" }, { title: null, start: null, amount: null, code: [], password: {}, pence: "NaN" }, { title: ["a"], recurrence: "{", start: 9e99, items: "x", amount: -1, date: [], pence: -5 }, []];
  const calls = [["POST", "/api/calendar"], ["PATCH", "/api/calendar/1"], ["POST", "/api/finance/bills"], ["PUT", "/api/finance/bills/x"], ["PUT", "/api/finance/budgets/food"], ["PATCH", "/api/finance/accounts/x"], ["PATCH", "/api/finance/transactions/x"], ["PUT", "/api/revenue/project-budgets/1"], ["PUT", "/api/revenue/project-budgets/x"], ["POST", "/api/finance/manual"], ["POST", "/api/tasks"], ["POST", "/api/reminders"], ["POST", "/api/projects"],
    ["POST", "/api/notes"], ["POST", "/api/income"], ["POST", "/api/expenses"], ["POST", "/api/subscriptions"], ["POST", "/api/invoices"], ["POST", "/api/clients"], ["POST", "/api/debts"], ["POST", "/api/savings-goals"], ["POST", "/api/goals"], ["POST", "/api/habits"], ["POST", "/api/memories"], ["POST", "/api/trading/journal"], ["POST", "/api/trading/risk"], ["POST", "/api/trading/position-size"], ["POST", "/api/trading/accounts"], ["PATCH", "/api/devices/x"], ["POST", "/api/password"], ["POST", "/api/account/delete"], ["POST", "/api/push/subscribe"], ["POST", "/api/pending/x"]];
  try {
    const bad = []; const see = (r, what) => { if (r.status >= 500) bad.push(`${what} → ${r.status} ${JSON.stringify(r.data)}`); };
    for (const [method, p] of calls) for (const body of odd) see(await me.call(p, { method, body }), `${method} ${p} ${JSON.stringify(body).slice(0, 70)}`);
    for (const p of ["/api/calendar?from=soon&to=x", "/api/calendar/conflicts?start=a&end=b", "/api/calendar/conflicts", "/api/finance/transactions?limit=x", "/api/finance/transactions?limit=-5", "/api/audit?limit=x", "/api/projects/x", "/api/tasks?project=x", "/api/trading/series/x", "/api/trading/quote?symbol=__proto__", "/api/history?limit=x&before=%00"]) see(await me.call(p), `GET ${p}`);
    const door = new Device(s.base); for (const p of ["/api/login", "/api/pair/redeem", "/api/recover", "/api/setup"]) for (const body of odd) see(await post(door, p, body), `${p} ${JSON.stringify(body).slice(0, 60)}`);
    assert.deepEqual(bad, []); assert.equal((await me.call("/api/tasks")).status, 200); assert.equal(await waitFor(() => s.proc.exitCode === null, 100), true);
  } finally { await s.stop(); }
});
