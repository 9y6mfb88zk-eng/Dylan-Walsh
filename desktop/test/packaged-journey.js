// The whole user journey inside the packaged app (not the source, not a browser), on this computer.
// The Windows version of this, with the real installer, is windows-installed-e2e.js.
// Build first: npm run dist:linux-dir      Run: xvfb-run -a node test/packaged-journey.js [folder for pictures]
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startMock } from "../../test/mock-upstream.js";
import { startOllama } from "../../test/mock-ollama.js";
import { startPrices } from "../../test/price-stand-in.js";
import { sleep } from "../../test/helpers.js";
import { runJourney } from "../../test/journey-steps.js";

let pw; try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }
const here = path.dirname(fileURLToPath(import.meta.url)), exe = path.join(here, "..", "dist", "linux-unpacked", "jarvis-desktop"), out = process.argv[2] ? path.resolve(process.argv[2]) : null;
if (!fs.existsSync(exe)) { console.error("Build the packaged app first: npm run dist:linux-dir"); process.exit(2); }
if (out) fs.mkdirSync(out, { recursive: true });
const results = [], errors = [], check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? ` (${String(detail).slice(0, 400)})` : ""}`); };
const local = await startOllama({ models: [] }), mock = await startMock(), prices = await startPrices({ candle: (t) => { const c = 40_000 + 9000 * Math.sin(t / 864e5 / 40); return [c * 0.98, c * 1.02, c, c * 1.004, 5]; } }), { NODE_EXTRA_CA_CERTS, OPENAI_API_KEY, ...upstreams } = mock.env;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sable-packaged-")); let app;
async function launch() {
  app = await pw._electron.launch({ executablePath: exe, args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"], env: { ...process.env, ...upstreams, ...prices.env, ...local.env, NODE_EXTRA_CA_CERTS, XDG_CONFIG_HOME: profile, HOME: profile, IDEAS_ENABLED: "false", JARVIS_SERVER_URL: "" } });
  for (let i = 0; i < 200; i++) { const p = app.windows().find((w) => /^http:\/\/localhost:\d+/.test(w.url())); if (p) { p.on("pageerror", (e) => errors.push(e.message)); return p; } await sleep(200); }
  throw new Error("SABLE's window didn't open");
}
const serverPid = () => execSync(`pgrep -f "${path.join(path.dirname(exe), "resources")}/server-app/server/index.js" || true`).toString().trim().split("\n").filter(Boolean).map(Number);
const gone = async () => { try { app.process().kill("SIGKILL"); } catch {} for (const p of serverPid()) try { process.kill(p, "SIGKILL"); } catch {} await sleep(800); };
try {
  const P = await launch(); check("the packaged app opens its own server", true); const base = new URL(P.url()).origin;
  check("its data goes to the SABLE folder", fs.existsSync(path.join(profile, "SABLE", "data", "jarvis.db")));
  const journey = await runJourney({ page: P, base, mock, local, check, out, restart: async (_p, whileGone) => { for (const x of serverPid()) try { process.kill(x, "SIGKILL"); } catch {} await whileGone(); await gone(); return launch(); } });
  const steps = await journey.page.waitForFunction(() => Object.keys(window.__jarvisBoot?.steps || {}).length === 5 && window.__jarvisBoot.steps, null, { timeout: 60_000 }).then((h) => h.jsonValue(), () => null);
  check("every line of the start-up gets its answer, the microphone included", !!steps, JSON.stringify(steps || await journey.page.evaluate(() => window.__jarvisBoot)).slice(0, 900));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.stack); }
await gone(); mock.server.close(); prices.close(); await local.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`); process.exit(results.every(Boolean) ? 0 : 1);
