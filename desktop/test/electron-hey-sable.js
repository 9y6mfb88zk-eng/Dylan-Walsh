// "Hey SABLE" in the packaged Linux app: see hey-sable-steps.js. Also the check an owner runs in Settings, Voice.
// Build first:  npm run dist:linux-dir      Run:  xvfb-run -a node test/electron-hey-sable.js
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startOllama } from "../../test/mock-ollama.js";
import { sleep } from "../../test/helpers.js";
import { heySable } from "./hey-sable-steps.js";

const here = path.dirname(fileURLToPath(import.meta.url));
let pw; try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }
const results = [], check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`); };
const until = async (fn, ms = 20000, step = 200) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch {} await sleep(step); } return null; };
const exe = path.join(here, "..", "dist", "linux-unpacked", "jarvis-desktop"); if (!fs.existsSync(exe)) { console.error("Build the packaged app first: npm run dist:linux-dir"); process.exit(2); }
const local = await startOllama(), profile = fs.mkdtempSync(path.join(os.tmpdir(), "sable-wake-"));
const app = await pw._electron.launch({ executablePath: exe, args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${path.join(here, "fixtures", "mic-hey-sable-ten-voices.wav")}`], env: { ...process.env, XDG_CONFIG_HOME: profile, HOME: profile, IDEAS_ENABLED: "false", JARVIS_SERVER_URL: "", ...local.env } });
try {
  const page = await until(() => app.windows().find((w) => /^http:\/\/localhost:\d+/.test(w.url())), 40_000);
  await page.waitForSelector("#authPw"); await page.evaluate(() => jarvisDesktop.setSettings({ wakeEnabled: false }));
  await page.fill("#authPw", "correct horse battery"); await page.fill("#authPw2", "correct horse battery"); await page.click("#authSubmit"); await page.waitForSelector("#core", { timeout: 15_000 });
  await page.evaluate(() => jarvisDesktop.wakeCheck(true)); await page.evaluate(() => jarvisDesktop.setSettings({ wakeEnabled: true }));
  await page.evaluate(() => document.querySelector('.sidebar [data-tab="settings"]').click()); await page.click('[data-s="voice"]');
  await page.click("#wc"); await sleep(34_000); const live = await page.textContent("#wcText"); await page.click("#wc"); const end = await page.textContent("#wcText");
  check("wake: the owner's own check in Settings counts what it hears, and says how reliable that is", /Heard (9|1\d)\b/.test(live) && /reliable/.test(end), `${live} → ${end}`);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await heySable(page, check, until);
  // The app crashes: its server must not be left behind, or the next start would open a second one on the same data.
  const { port } = await page.evaluate(() => jarvisDesktop.local()), up = () => fetch(`http://127.0.0.1:${port}/api/health/ping`).then((r) => r.ok, () => false), before = await up();
  process.kill(app.process().pid, "SIGKILL"); check("if the app crashes, its server stops too", before && await until(async () => !(await up()), 10_000));
} catch (e) { check("the run completed", false, e.stack?.split("\n").slice(0, 3).join(" | ")); } finally { await app.close().catch(() => {}); await local.close(); }
console.log(`${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
