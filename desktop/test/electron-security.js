// The limits around SABLE's windows, checked in the packaged app rather than read from the code: pages can't reach Node or the
// computer, only SABLE's own pages get the bridge and the microphone, and no page can lead the window somewhere else.
// Also the parts Electron itself provides and a new version can change: the clipboard, key encryption and screenshots.
// Build first:  npm run dist:linux-dir      Run:  xvfb-run -a node test/electron-security.js      (SABLE_EXE: test another build)
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sleep } from "../../test/helpers.js";

const here = path.dirname(fileURLToPath(import.meta.url));
let pw; try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }
const results = [], check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`); };
const until = async (fn, ms = 20000, step = 200) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch {} await sleep(step); } return null; };
const exe = process.env.SABLE_EXE || path.join(here, "..", "dist", "linux-unpacked", "jarvis-desktop"); if (!fs.existsSync(exe)) { console.error("Build the packaged app first: npm run dist:linux-dir"); process.exit(2); }

let visits = 0; const other = http.createServer((_q, r) => { visits++; r.setHeader("content-type", "text/html"); r.end("<title>elsewhere</title>elsewhere"); });
await new Promise((r) => other.listen(0, "127.0.0.1", r)); const elsewhere = `http://127.0.0.1:${other.address().port}/`;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sable-security-"));
const app = await pw._electron.launch({ executablePath: exe, args: ["--no-sandbox", "--use-fake-device-for-media-stream"], env: { ...process.env, XDG_CONFIG_HOME: profile, HOME: profile, IDEAS_ENABLED: "false", JARVIS_SERVER_URL: "" } });
const ask = (page, what) => page.evaluate((c) => navigator.mediaDevices.getUserMedia(c).then((s) => { s.getTracks().forEach((t) => t.stop()); return "allowed"; }, (e) => e.name), what);
try {
  const page = await until(() => app.windows().find((w) => /^http:\/\/localhost:\d+/.test(w.url())), 40_000); await page.waitForSelector("#authPw");
  console.log(`Electron ${await app.evaluate(() => process.versions.electron)}, Chromium ${await app.evaluate(() => process.versions.chrome)}`);
  const windows = await app.evaluate(({ BrowserWindow }) => { return BrowserWindow.getAllWindows().map((w) => { const p = w.webContents.getLastWebPreferences(); return { title: w.getTitle(), contextIsolation: p.contextIsolation, sandbox: p.sandbox, nodeIntegration: p.nodeIntegration, worker: p.nodeIntegrationInWorker, frames: p.nodeIntegrationInSubFrames, webSecurity: p.webSecurity, insecure: p.allowRunningInsecureContent, webview: p.webviewTag }; }); });
  check("every window: isolated, sandboxed, no Node, web security on", windows.length >= 2 && windows.every((w) => w.contextIsolation === true && w.sandbox === true && !w.nodeIntegration && !w.worker && !w.frames && w.webSecurity !== false && !w.insecure && !w.webview), JSON.stringify(windows));
  const g = await page.evaluate(() => [typeof require, typeof process, typeof module, typeof Buffer, typeof window.jarvisDesktop]);
  check("the page has SABLE's bridge and nothing of Node", g.join() === "undefined,undefined,undefined,undefined,object", g.join());
  const mic = await ask(page, { audio: true }), cam = await ask(page, { video: true }), both = await ask(page, { audio: true, video: true });
  check("SABLE's page may use the microphone, never the camera", mic === "allowed" && cam === "NotAllowedError" && both === "NotAllowedError", `${mic}, ${cam}, ${both}`);
  const shareOld = await ask(page, { video: { mandatory: { chromeMediaSource: "desktop" } } });
  const share = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /^http/.test(w.webContents.getURL())).webContents.executeJavaScript("navigator.mediaDevices.getDisplayMedia({ video: true }).then(() => 'allowed', (e) => e.name)", true));
  check("no page can record the screen", shareOld !== "allowed" && share !== "allowed", `${shareOld}, ${share}`);
  const geo = await page.evaluate(() => new Promise((r) => navigator.geolocation.getCurrentPosition(() => r("allowed"), (e) => r(`code ${e.code}`), { timeout: 5000 }))), states = await page.evaluate(async () => { const o = {}; for (const n of ["geolocation", "camera", "clipboard-read", "midi"]) o[n] = await navigator.permissions.query({ name: n }).then((s) => s.state, (e) => e.name); return o; });
  check("location, camera and reading the clipboard are refused to pages", geo === "code 1" && Object.values(states).every((s) => s !== "granted"), `${geo}, ${JSON.stringify(states)}`);

  const home = page.url(); await page.evaluate((u) => { location.href = u; }, elsewhere).catch(() => {}); await sleep(1500);
  check("a page can't lead the window to another address", visits === 0 && page.url() === home, `${visits} visits, ${page.url()}`);
  const n = app.windows().length, opened = await page.evaluate((u) => window.open(u) === null, elsewhere); await sleep(1000);
  check("or open a new window", opened && app.windows().length === n && visits === 0);

  const run = (a, args) => page.evaluate(([x, y]) => jarvisDesktop.runAction(x, y), [a, args]);
  const text = `SABLE £ ✓ ${Date.now()}`, wrote = await run("clipboard_write", { text }), read = await run("clipboard_read", {});
  check("clipboard: text written by SABLE is read back unchanged", wrote.copied === text.length && read.text === text && read.truncated === false, JSON.stringify(read));
  const shot = await run("screenshot", {}).catch((e) => ({ error: e.message })), file = Object.values(shot).find((v) => /\.png$/.test(v));
  check("a screenshot is a real picture, kept on this computer", file && fs.readFileSync(file).subarray(1, 4).toString() === "PNG" && fs.statSync(file).size > 1000, JSON.stringify(shot));
  const seal = await app.evaluate(({ safeStorage }) => (safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(safeStorage.encryptString("round trip")) : "not available here"));
  check("keys can be encrypted and read back (where the computer has a key store)", ["round trip", "not available here"].includes(seal), seal);
  check("the shortcuts for talking and muting are registered", await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered("CommandOrControl+Shift+Space") && globalShortcut.isRegistered("CommandOrControl+Shift+M")));

  // Last, because it takes the window away: even if another site did get into the window, it gets no bridge and no microphone.
  await app.evaluate(({ BrowserWindow }, u) => BrowserWindow.getAllWindows().find((w) => /^http:\/\/localhost/.test(w.webContents.getURL())).loadURL(u), elsewhere); await page.waitForURL(elsewhere);
  const there = await page.evaluate(() => typeof window.jarvisDesktop), hears = await ask(page, { audio: true });
  check("another site in the same window gets no bridge and no microphone", there === "undefined" && hears === "NotAllowedError", `${there}, ${hears}`);
  const log = fs.readFileSync(path.join(profile, "SABLE", "jarvis.log"), "utf8"); check("no unhandled errors in the app's log", !/ (uncaught|unhandled) /.test(log), log.split("\n").filter((l) => / (uncaught|unhandled) /.test(l)).slice(0, 3).join(" | "));
} catch (e) { check("the run completed", false, e.stack?.split("\n").slice(0, 4).join(" | ")); } finally { await Promise.race([app.evaluate(({ ipcMain }) => ipcMain.emit("jarvis:quit")), sleep(4000)]).catch(() => {}); await sleep(1500); await app.close().catch(() => {}); other.close(); }
console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
