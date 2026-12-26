// Installs SABLE with its real installer on Windows and uses the installed program from start to finish.
//   node test/windows-installed-e2e.js fresh    a clean computer: install, every page, real prices, background work,
//                                               a crash, a price source that fails, limits, approvals, uninstall
//   node test/windows-installed-e2e.js upgrade  version 6.9 (called JARVIS) with an account and data, then this version over it
// Claude is a stand-in (nothing is spent). Prices come from the real public sources. Results, pictures and logs go to
// desktop/dist/installed-<phase>/. It changes the computer it runs on, so it only runs where CI or SABLE_TEST_INSTALL is set.
import { execFileSync, execSync } from "node:child_process";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startMock } from "../../test/mock-upstream.js";
import { startOllama } from "../../test/mock-ollama.js";
import { Device, sleep } from "../../test/helpers.js";
import { runJourney, PASSWORD } from "../../test/journey-steps.js";
import { heySable } from "./hey-sable-steps.js";

const here = path.dirname(fileURLToPath(import.meta.url)), phase = process.argv[2] || "fresh", VERSION = JSON.parse(fs.readFileSync(path.join(here, "..", "package.json"), "utf8")).version;
if (process.platform !== "win32" || !(process.env.CI || process.env.SABLE_TEST_INSTALL)) { console.error("Runs on Windows test machines only."); process.exit(2); }
let pw; try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }

const out = path.join(here, "..", "dist", `installed-${phase}`); fs.mkdirSync(out, { recursive: true });
const results = [], errors = [];
const save = () => fs.writeFileSync(path.join(out, "results.json"), JSON.stringify({ phase, version: VERSION, at: new Date().toISOString(), passed: results.filter((r) => r.ok).length, total: results.length, results }, null, 2));
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail: String(detail).slice(0, 600) }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${String(detail).slice(0, 300)})` : ""}`); save(); };
const until = async (fn, ms = 30_000, step = 300) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch {} await sleep(step); } return null; };
const ps = (script) => { const t = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 60_000 }).trim(); return t; };
const psJson = (script) => { const t = ps(`@(${script}) | ConvertTo-Json -Depth 3 -Compress`); const v = t ? JSON.parse(t) : []; return Array.isArray(v) ? v : [v]; };

const installed = () => psJson("Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match 'SABLE|JARVIS' } | Select-Object DisplayName,DisplayVersion,DisplayIcon,UninstallString,QuietUninstallString,Publisher");
const shortcuts = () => psJson("Get-ChildItem ([Environment]::GetFolderPath('Desktop')),([Environment]::GetFolderPath('Programs')) -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'SABLE|JARVIS' } | ForEach-Object { [pscustomobject]@{ Name=$_.Name; Target=(New-Object -ComObject WScript.Shell).CreateShortcut($_.FullName).TargetPath } }");
const processes = (dir) => psJson("Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath } | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath,CommandLine").filter((p) => p.ExecutablePath.toLowerCase().startsWith(dir.toLowerCase()));
const listening = (port) => psJson(`Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object LocalAddress,OwningProcess`);
function install(file) { const t = Date.now(); execFileSync(file, ["/S"], { timeout: 600_000 }); return Math.round((Date.now() - t) / 1000); }
/** The folder of the installed program, from what Windows itself has recorded about it. */
const exeOf = (entry, name) => { const icon = String(entry?.DisplayIcon || "").replace(/,\d+$/, "").replace(/"/g, ""), dir = path.dirname(icon || String(entry?.UninstallString || "").replace(/^"|".*$/g, "")); return path.join(dir, name); };

const local = await startOllama({ models: [] }), mock = await startMock(), { NODE_EXTRA_CA_CERTS, OPENAI_API_KEY, ...upstreams } = mock.env;
let app = null, exe = null, DIR = null;
// Windows stops drawing a window that another one covers, and on a test machine the console may; the first argument keeps it drawn.
/** Starts the installed program the way Windows would, and returns its window once SABLE's own server has opened in it. */
async function launch(extra = {}, more = []) {
  app = await pw._electron.launch({ executablePath: exe, args: ["--disable-features=CalculateNativeWinOcclusion", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...more], timeout: 90_000, env: { ...process.env, ...upstreams, ...local.env, NODE_EXTRA_CA_CERTS, IDEAS_ENABLED: "false", REMINDER_POLL_SECONDS: "1", ...extra } });
  const page = await until(() => app.windows().find((w) => /^http:\/\/localhost:\d+/.test(w.url())), 90_000); if (!page) throw new Error(`No SABLE window. Windows: ${app.windows().map((w) => w.url()).join(", ")}`);
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebGL|GPU|GL Driver|WebSocket/.test(m.text()) && errors.push(m.text())); page.setDefaultTimeout(20_000);
  return page;
}
const quit = async () => { const done = new Promise((r) => app.process().once("exit", () => r(true))); await app.evaluate(({ ipcMain }) => ipcMain.emit("jarvis:quit")).catch(() => {}); const ok = await Promise.race([done, sleep(15_000).then(() => false)]); if (!ok) kill(); return ok; };
/** Ends every SABLE process at once, as a crash or a power cut would. */
const kill = () => { try { execFileSync("taskkill", ["/F", "/T", "/PID", String(app.process().pid)], { stdio: "ignore" }); } catch {} for (const p of processes(DIR)) try { process.kill(p.ProcessId); } catch {} };
/** Everything needed to understand a window that is stuck, printed, because the pictures can't be opened from everywhere. */
async function explain(P) {
  const within = (p, ms = 8000) => Promise.race([Promise.resolve(p).catch((e) => `error: ${e.message.slice(0, 200)}`), sleep(ms).then(() => "no answer")]), say = (n, v) => console.log(`  [stuck] ${n}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
  say("page", await within(P.evaluate(async () => { let frames = 0; const count = () => { frames++; requestAnimationFrame(count); }; requestAnimationFrame(count); const t = performance.now(); await new Promise((r) => setTimeout(r, 2000)); return { url: location.href, size: [innerWidth, innerHeight], hidden: document.hidden, focus: document.hasFocus(), framesIn2s: frames, twoSecondsTook: Math.round(performance.now() - t), age: Math.round(performance.now()), boot: document.querySelector(".boot2")?.className, steps: window.__jarvisBoot?.steps, lines: window.__jarvisBoot?.lines?.map((l) => [l.key, l.status, l.ms]), entered: window.__jarvisBoot?.enteredMs, core: ((r) => r && [r.width, r.height])(document.querySelector("#core")?.getBoundingClientRect()), auth: !!document.querySelector("#auth:not([hidden])"), text: document.body.innerText.slice(0, 300) }; }), 15_000));
  say("window", await within(app.evaluate(({ BrowserWindow, screen }) => ({ screen: screen.getPrimaryDisplay().size, wins: BrowserWindow.getAllWindows().map((w) => ({ url: w.webContents.getURL().slice(0, 60), visible: w.isVisible(), minimized: w.isMinimized(), focused: w.isFocused(), bounds: w.getBounds() })) }))));
  for (const p of ["/api/health/ping", "/api/session"]) { const t = Date.now(); say(p, `${await within(fetch(new URL(p, P.url().replace("localhost", "127.0.0.1"))).then((r) => r.status))} in ${Date.now() - t} ms`); }
  try { say("busiest", ps("$a=@{}; Get-Process | ForEach-Object { $a[$_.Id]=$_.CPU }; Start-Sleep 2; (Get-Process | ForEach-Object { [pscustomobject]@{ n=$_.ProcessName; id=$_.Id; pct=[math]::Round(($_.CPU-$a[$_.Id])/2*100) } } | Sort-Object pct -Descending | Select-Object -First 8 | ForEach-Object { \"$($_.n) $($_.id) $($_.pct)%\" }) -join '; '").slice(0, 600)); } catch (e) { say("busiest", e.message.slice(0, 200)); }
  for (const d of ["SABLE", "JARVIS"]) for (const f of ["jarvis.log", "server.log"]) try { say(`${d}/${f}`, `\n${fs.readFileSync(path.join(process.env.APPDATA, d, f), "utf8").split("\n").slice(-14).map((l) => l.slice(0, 220)).join("\n")}`); } catch {}
  const img = await within(P.screenshot({ type: "jpeg", quality: 25, scale: "css", timeout: 8000 })); if (Buffer.isBuffer(img)) console.log(`  [picture] ${img.toString("base64")}`);
}
const enter = async (P) => { try { await opens(P); } catch (e) { await explain(P); throw e; } };
const opens = async (P) => { await P.waitForSelector(".boot2, #core, #view > *", { state: "attached", timeout: 60_000 }); await P.waitForSelector(".boot2", { state: "detached", timeout: 60_000 }); await P.waitForFunction(() => new URL(location.href).searchParams.get("tab") ? document.querySelector("#view")?.innerText.trim().length > 40 : document.querySelector("#core")?.checkVisibility(), null, { timeout: 30_000 }); };   // by itself: nobody presses anything
const shot = (P, n) => P.screenshot({ path: path.join(out, `${n}.png`) }).catch(() => {});
const readDb = (file, fn) => { const d = new DatabaseSync(file, { readOnly: true }); try { return fn(d); } finally { d.close(); } };
const api = (P) => ({ get: async (p) => { const r = await P.request.get(new URL(p, P.url()).href); return r.json(); }, send: (m, p, data = {}) => P.request.fetch(new URL(p, P.url()).href, { method: m, headers: { "x-jarvis": "1" }, data }) });

async function fresh() {
  const setup = path.join(here, "..", "dist", fs.readdirSync(path.join(here, "..", "dist")).find((f) => /^SABLE-Setup-.*\.exe$/.test(f)) || "missing");
  check("0 the installer file is named SABLE", fs.existsSync(setup), `${path.basename(setup)}, ${Math.round(fs.statSync(setup).size / 1e6)} MB`);
  const secs = install(setup), entries = installed(); console.log(JSON.stringify(entries));
  check("1 the installer finishes and Windows lists SABLE once, with the right version", entries.length === 1 && /^SABLE\b/.test(entries[0].DisplayName) && entries[0].DisplayVersion === VERSION, `${entries.map((e) => `${e.DisplayName} ${e.DisplayVersion}`).join("; ")}, ${secs} s`);
  exe = exeOf(entries[0], "SABLE.exe"); DIR = path.dirname(exe); check("1 SABLE.exe is where Windows says it is", fs.existsSync(exe), exe);
  const info = psJson(`(Get-Item '${exe}').VersionInfo | Select-Object ProductName,FileDescription,ProductVersion`)[0]; check("1 the program calls itself SABLE", info.ProductName === "SABLE" && /SABLE/.test(info.FileDescription), JSON.stringify(info));
  const links = shortcuts(); check("1 the Desktop and Start menu shortcuts are SABLE and point at it", links.length >= 2 && links.every((l) => l.Name === "SABLE.lnk" && l.Target.toLowerCase() === exe.toLowerCase()), JSON.stringify(links));

  let P = await launch(); const base = new URL(P.url()).origin, port = Number(new URL(base).port), data = path.join(process.env.APPDATA, "SABLE"), DB = path.join(data, "data", "jarvis.db");
  check("2 the installed program opens in a window called SABLE", /SABLE/.test(await P.title()) && (await app.evaluate(({ app: a }) => a.isPackaged && a.getVersion())) === VERSION, await P.title());
  const server = processes(DIR).find((p) => /server[\\/]index\.js/.test(p.CommandLine || "")); check("2 its server runs from the installed folder with the Node that came with it", server && /\\resources\\node\\/i.test(server.ExecutablePath) && server.CommandLine.toLowerCase().includes(DIR.toLowerCase()), server?.CommandLine);
  const l = listening(port); check("2 the server can only be reached from this computer", l.length > 0 && l.every((x) => ["127.0.0.1", "::1"].includes(x.LocalAddress)) && l.some((x) => x.OwningProcess === server?.ProcessId), JSON.stringify(l));
  check("2 the database is in your own Windows profile", fs.existsSync(DB) && !fs.existsSync(path.join(process.env.APPDATA, "JARVIS", "data")), DB);
  await P.waitForSelector("#authPw:visible"); check("2 first use asks only for a password", await P.isHidden("#codeField")); await shot(P, "first-use");

  const J = await runJourney({ page: P, base, mock, local, check, out, onFail: explain, restart: async (_page, whileGone) => { const s = processes(DIR).find((p) => /server[\\/]index\.js/.test(p.CommandLine || "")); process.kill(s.ProcessId); await whileGone(); kill(); await until(() => processes(DIR).length === 0, 10_000); const n = await launch(); await enter(n); return n; } });
  P = J.page; const A = api(P);
  await until(() => P.evaluate(() => Object.keys(window.__jarvisBoot?.steps || {}).length === 5), 45_000);   // the last checks may end after SABLE has opened
  const boot = await P.evaluate(() => ({ s: window.__jarvisBoot?.steps, sum: window.__jarvisBoot?.summary, p: window.__jarvisBoot?.problems, ent: window.__jarvisBoot?.enteredMs })); check("3 the start-up reports what it really found", boot.s?.ai === "Claude ready" && Object.keys(boot.s).length === 5, JSON.stringify(boot));

  // The same prices, asked for separately from the exchange and the central bank, must be what the database holds.
  const rows = readDb(DB, (d) => ({ ok: d.prepare("PRAGMA integrity_check").get().integrity_check, s: d.prepare("SELECT symbol, source, bars, checked_at, error FROM market_series WHERE source IN ('coinbase','ecb')").all().map((r) => ({ ...r, bars: JSON.parse(r.bars) })) }));
  check("4 the database file is sound", rows.ok === "ok"); const btc = rows.s.find((r) => r.symbol === "BTC-USD"), gbp = rows.s.find((r) => r.symbol === "GBP/USD");
  const bar = btc?.bars.at(-3), day = bar?.[0], cb = await (await fetch(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400&start=${day}&end=${day}T23:59:59Z`, { headers: { "user-agent": "sable-test" } })).json();
  check("4 stored Bitcoin history matches the exchange", btc?.bars.length > 900 && Math.abs(cb.find((c) => c[0] * 1000 === Date.parse(day))?.[4] - bar[4]) < 0.005, `${btc?.bars.length} days, ${day}: stored ${bar?.[4]}, exchange ${cb.find((c) => c[0] * 1000 === Date.parse(day))?.[4]}`);
  const g = gbp?.bars.at(-3), fx = await (await fetch(`https://api.frankfurter.dev/v1/${g?.[0]}?base=GBP&symbols=USD`)).json(); check("4 stored GBP/USD history matches the central bank", gbp?.bars.length > 600 && Math.abs(fx.rates.USD - g[4]) < 1e-9, `${gbp?.bars.length} days, ${g?.[0]}: stored ${g?.[4]}, bank ${fx.rates?.USD}`);
  const list = await A.get("/api/trading/series"), sid = list.find((s) => s.symbol === "BTC-USD"); await sleep(1100); const ref = await (await A.send("POST", "/api/trading/refresh", { id: sid.id })).json(); check("4 a refresh checks the source again", ref.freshness.checkedAt > sid.freshness.checkedAt && ref.count >= sid.count, `${sid.freshness.checkedAt} then ${ref.freshness.checkedAt}`);

  // Old prices and a source that doesn't answer: close SABLE, take ten days off the end, start it with no way to reach the source.
  await quit(); await until(() => processes(DIR).length === 0, 15_000); check("5 Exit closes everything, the server included", processes(DIR).length === 0, processes(DIR).map((p) => p.Name).join(","));
  { const d = new DatabaseSync(DB); for (const r of d.prepare("SELECT id, bars FROM market_series WHERE source IN ('coinbase','ecb')").all()) d.prepare("UPDATE market_series SET bars = ?, checked_at = NULL WHERE id = ?").run(JSON.stringify(JSON.parse(r.bars).slice(0, -10)), r.id); d.exec("DELETE FROM market_quotes"); d.close(); }
  P = await launch({ COINBASE_URL: "http://127.0.0.1:9", FRANKFURTER_URL: "http://127.0.0.1:9/v1" }); await enter(P); const go = async (q) => { await P.goto(`${new URL(P.url()).origin}/?tab=${q}`); await enter(P); };
  await until(async () => (await api(P).get("/api/trading/series")).filter((s) => s.freshness.error).length >= 2, 60_000); await go("trading&view=watch"); await P.waitForSelector(".watch"); let text = await P.locator("#view").innerText();
  check("5 outdated prices are called outdated, and a failed refresh is explained", (text.match(/days? behind|out of date|outdated/gi) || []).length >= 2 && /Last refresh failed/.test(text), text.slice(0, 500)); await shot(P, "prices-outdated");
  await go("trading"); await P.locator(".tape button", { hasText: "BTC-USD" }).click(); await until(() => P.locator("#lq .ptag").count(), 15_000); text = await P.locator("#lq").innerText(); check("5 with no source, nothing is called live", !/\bLive\b/.test(text) && /couldn't be reached|No price|Old/i.test(text), text);
  const acc = (await api(P).get("/api/trading/accounts"))[0], old = await api(P).send("POST", `/api/trading/accounts/${acc.id}/trades`, { seriesId: sid.id, side: "buy", quantity: 0.01 }); check("5 even a pretend trade is refused on an old price", old.status() === 409, (await old.json()).error);
  await quit(); P = await launch(); await enter(P); const back = await until(async () => { const s = (await api(P).get("/api/trading/series")).filter((x) => ["BTC-USD", "GBP/USD"].includes(x.symbol)); return s.length === 2 && s.every((x) => x.freshness.state === "current" && !x.freshness.error) && s; }, 90_000);
  check("5 once the source answers again, the missing days are filled in by themselves", back && back.find((s) => s.symbol === "BTC-USD").count >= btc.bars.length, JSON.stringify(back?.map((s) => [s.symbol, s.count, s.to])));

  // Every page, by its address, with no page errors.
  const pages = await P.evaluate(() => [...new Set([...document.querySelectorAll(".sidebar [data-tab]")].map((b) => b.dataset.tab))]), empty = []; const before = errors.length;
  for (const t of pages) { await P.evaluate((x) => [...document.querySelectorAll(`.sidebar [data-tab="${x}"]`)][0].click(), t); await sleep(900); const s = await P.locator("#view").innerText().catch(() => ""); if (s.trim().length < 40 || /something went wrong|couldn't load/i.test(s)) empty.push(t); }
  check(`6 all ${pages.length} pages open with something on them`, pages.length >= 25 && !empty.length, empty.join(", ")); check("6 and without page errors", errors.length === before, errors.slice(before, before + 3).join(" | "));
  await P.evaluate(() => document.querySelector('.sidebar [data-tab="settings"]').click()); await P.click('[data-s="startup"]'); await P.waitForSelector("#stScreen"); await P.click('#stScreen [data-v="minimal"]'); await sleep(600);
  const visible = await P.evaluate(() => document.body.innerText); check("6 the old name appears only as the wake word", !/\bJARVIS\b/.test(visible.replace(/hey jarvis/gi, "")) && /SABLE/.test(visible));

  // Spending limits and permissions, in the installed program.
  const B = api(P), start = async (b) => { const r = await B.send("POST", "/api/runs", b); return { status: r.status(), data: await r.json() }; }, run = async (id) => B.get(`/api/runs/${id}`);
  const calls = () => mock.log.anthropic.length; await B.send("PATCH", "/api/sable/settings", { monthlyCapPence: 0 }); let n = calls(); const r1 = await start({ agent: "operations", objective: "This must not be sent" }), v1 = r1.data.id ? await until(async () => { const v = await run(r1.data.id); return ["paused", "failed"].includes(v.status) && v; }, 15_000) : null;
  check("7 with the month's limit used up, background work stops before anything is sent", calls() === n && (r1.status >= 400 || v1), v1?.statusReason || JSON.stringify(r1.data)); if (r1.data.id) await B.send("POST", `/api/runs/${r1.data.id}/cancel`);
  n = calls(); const chat = await B.send("POST", "/api/chat", { text: "Hello" }); check("7 and so does the assistant", calls() === n && chat.status() >= 400, `${chat.status()} ${(await chat.text()).slice(0, 160)}`);
  await B.send("PATCH", "/api/ai/settings", { provider: "local" }); const free = await (await B.send("POST", "/api/chat", { text: "Hello again" })).json(); check("7 while the free AI on this computer carries on", free.engine === "local" && calls() === n, JSON.stringify(free).slice(0, 200)); await B.send("PATCH", "/api/ai/settings", { provider: "claude" }); await B.send("PATCH", "/api/sable/settings", { monthlyCapPence: 3000 });
  const origin = new URL(P.url()).origin.replace("localhost", "127.0.0.1"), stranger = new Device(origin), refused = []; for (const p of ["/api/runs", "/api/approvals", "/api/revenue", "/api/content", "/api/trading/series", "/api/finance/manual", "/api/conversations", "/api/settings", "/api/export"]) refused.push([p, (await stranger.call(p)).status]);
  check("7 nobody gets in without signing in", refused.every(([, s]) => s === 401), JSON.stringify(refused)); check("7 and other websites can't send commands", (await P.request.fetch(`${origin.replace("127.0.0.1", "localhost")}/api/agents/stop`, { method: "POST", data: {} })).status() === 403);
  const wrong = []; for (let i = 0; i < 12; i++) wrong.push((await stranger.call("/api/login", { method: "POST", body: { password: `guess ${i}` } })).status); check("7 repeated wrong passwords are locked out", wrong[0] === 401 && wrong.includes(429), wrong.join(","));
  const cfg = fs.readFileSync(path.join(data, fs.readdirSync(data).find((f) => /secret/i.test(f)) || "secrets.json"), "utf8"); check("7 the keys file is encrypted by Windows", JSON.parse(cfg).encrypted === true);
  const log = [path.join(data, "server.log"), path.join(data, "jarvis.log"), path.join(data, "data", "server.log")].filter((f) => fs.existsSync(f)).map((f) => { fs.copyFileSync(f, path.join(out, path.basename(f))); return fs.readFileSync(f, "utf8"); }).join("\n"); check("7 no keys or passwords are written to the logs", log.length > 0 && !log.includes(upstreams.ANTHROPIC_API_KEY) && !log.includes(PASSWORD));
  check("8 a setting chosen on the page is saved", (await B.get("/api/settings")).startup.screen === "minimal"); await P.evaluate(() => jarvisDesktop.setSettings({ wakeEnabled: false })); await quit(); await sleep(1500);
  P = await launch({}, [`--use-file-for-fake-audio-capture=${path.join(here, "fixtures", "mic-hey-sable-ten-voices.wav")}`]); const t0 = Date.now(); await enter(P); check("8 SABLE still opens, signed in, with the saved settings", (await api(P).get("/api/settings")).startup.screen === "minimal", `${Date.now() - t0} ms to the Command Centre`); await shot(P, "final"); await heySable(P, check, until); await quit(); await until(() => processes(DIR).length === 0, 15_000);
  const un = String(entries[0].QuietUninstallString || entries[0].UninstallString), m = un.match(/^"([^"]+)"\s*(.*)$/); execFileSync(m[1], [...new Set([...m[2].split(/\s+/).filter(Boolean), "/S"])], { timeout: 180_000 }); await until(() => !fs.existsSync(exe), 60_000);
  // The uninstaller hands over to a copy of itself and returns at once, so give each part time to go, and name any that doesn't.
  const left = () => [fs.existsSync(exe) && "the program", installed().length && "its entry in Windows' list of apps", shortcuts().length && `shortcuts: ${shortcuts().join(", ")}`].filter(Boolean); await until(() => !left().length, 60_000);
  check("9 uninstalling removes the program and its shortcuts, and keeps your data", !left().length && fs.existsSync(DB), left().join("; ") || (fs.existsSync(DB) ? "" : "the database is gone"));
}

async function upgrade() {
  const dist = path.join(here, "..", "dist"), before = path.join(dist, "JARVIS-Setup-6.9.exe"), now = path.join(dist, fs.readdirSync(dist).find((f) => /^SABLE-Setup-.*\.exe$/.test(f)));
  install(before); let e = installed(); check("1 version 6.9 is installed", e.length === 1 && /JARVIS/.test(e[0].DisplayName), JSON.stringify(e)); exe = exeOf(e[0], "JARVIS.exe"); DIR = path.dirname(exe); const was = exe;
  let P = await launch(); await P.waitForSelector("#authPw:visible"); await P.fill("#authPw", PASSWORD); await P.fill("#authPw2", PASSWORD); await P.click("#authSubmit"); await P.waitForSelector("#core", { state: "attached", timeout: 60_000 }); let A = api(P);
  await A.send("POST", "/api/tasks", { title: "Written in version 6.9" }); await A.send("POST", "/api/clients", { name: "Old Harbour Gym" }); await A.send("POST", "/api/notes", { title: "Old note", body: "Kept" }); await shot(P, "before-6.9");
  check("1 it has an account and data", (await A.get("/api/tasks")).some((t) => t.title === "Written in version 6.9")); await quit(); await until(() => processes(DIR).length === 0, 20_000);
  const data = path.join(process.env.APPDATA, "JARVIS"), DB = path.join(data, "data", "jarvis.db"); check("1 its database is in the old folder", fs.existsSync(DB), DB);
  install(now); e = installed(); check("2 the update replaces it: one program, called SABLE", e.length === 1 && /^SABLE\b/.test(e[0].DisplayName) && e[0].DisplayVersion === VERSION, JSON.stringify(e)); exe = exeOf(e[0], "SABLE.exe"); DIR = path.dirname(exe);
  check("2 the old program is gone", !fs.existsSync(was) && fs.existsSync(exe), exe); const links = shortcuts(); check("2 no shortcut is left with the old name", links.length >= 2 && links.every((x) => x.Name === "SABLE.lnk" && fs.existsSync(x.Target)), JSON.stringify(links));
  P = await launch(); const signedIn = await until(async () => (await P.locator("#core").count()) || (await P.locator("#authPw:visible").count()), 90_000); if (await P.locator("#authPw:visible").count()) { await P.fill("#authPw", PASSWORD); await P.click("#authSubmit"); } await enter(P); A = api(P);
  check("3 the same account opens", signedIn && (await P.locator("#core").count()) > 0); check("3 everything written before is still there", (await A.get("/api/tasks")).some((t) => t.title === "Written in version 6.9") && (await A.get("/api/clients")).some((c) => c.name === "Old Harbour Gym") && (await A.get("/api/notes")).some((x) => x.title === "Old note"));
  const s = await (await A.send("POST", "/api/trading/series/fetch", { symbol: "GBP/USD" })).json(); check("3 the new parts work on the old database", s.count > 600 && (await A.send("POST", "/api/content", { title: "After the update" })).status() < 300, `${s.count} days of GBP/USD`);
  check("3 no second, empty data folder is in use", !fs.existsSync(path.join(process.env.APPDATA, "SABLE", "data", "jarvis.db"))); check("3 it starts with Windows from the new program", /SABLE\.exe/i.test(ps("(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' | Out-String -Width 400)")) && !/JARVIS\.exe/i.test(ps("(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' | Out-String -Width 400)")));
  const old = ps("schtasks /Query /FO CSV 2>$null | Select-String 'JARVIS NextAlarm' | Out-String"); check("3 no wake-up task from the old version is left", !old.trim(), old); await shot(P, "after-update"); await quit(); check("3 the database is sound", readDb(DB, (d) => d.prepare("PRAGMA integrity_check").get().integrity_check) === "ok");
}

// A step that never ends must say where it stopped, instead of using up the whole time allowed.
const tooLong = setTimeout(() => { check("the run finished in time", false, "stopped after 20 minutes; the last PASS above is where it was"); save(); try { kill(); } catch {} process.exit(1); }, 20 * 60_000);
try { await ({ fresh, upgrade })[phase](); check("no page errors anywhere", errors.length === 0, errors.slice(0, 4).join(" | ")); }
catch (e) { check("the run finished", false, e.stack?.split("\n").slice(0, 4).join(" | ")); try { const w0 = app?.windows().find((w) => /^http:/.test(w.url())); if (w0) await explain(w0); for (const w of app?.windows() || []) await shot(w, `stopped-${app.windows().indexOf(w)}`); } catch {} }
finally { clearTimeout(tooLong); try { if (app) kill(); } catch {} mock.server.close(); await local.close(); for (const d of ["SABLE", "JARVIS"]) for (const f of ["server.log", "jarvis.log"]) try { fs.copyFileSync(path.join(process.env.APPDATA, d, f), path.join(out, `${d}-${f}`)); } catch {} }
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`); save(); process.exit(results.every((r) => r.ok) ? 0 : 1);
