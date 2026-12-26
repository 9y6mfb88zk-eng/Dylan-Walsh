// The whole SABLE journey in a real browser, by clicking what a person clicks, against a stand-in for the Claude API.
// Sign up → ask an agent → approve and publish → stop and resume → idea to project → edit, check, restore → money →
// trading → markets → games and content → conversations → finance and settings → automations → server restart → forgotten password → delete the account.
// Usage: node test/journey.js [screenshotDir]
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { startMock } from "./mock-upstream.js";
import { startServer, sleep } from "./helpers.js";
import { startOllama } from "./mock-ollama.js";
import { startPrices } from "./price-stand-in.js";
import { runJourney, PASSWORD } from "./journey-steps.js";

let pw; try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }
const out = process.argv[2] ? path.resolve(process.argv[2]) : null; if (out) fs.mkdirSync(out, { recursive: true });
const PORT = Number(process.env.JOURNEY_PORT) || 3979, NEXT = "another long password", mock = await startMock(), prices = await startPrices({ candle: (t) => { const c = 40_000 + 9000 * Math.sin(t / 864e5 / 40); return [c * 0.98, c * 1.02, c, c * 1.004, 5]; } });
const local = await startOllama({ models: [] }); let srv = await startServer(mock, { ...prices.env, ...local.env }, PORT); const base = srv.base.replace("127.0.0.1", "localhost");
const results = [], errors = [];
const check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? ` (${String(detail).slice(0, 300)})` : ""}`); };
const browser = await pw.chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const [width, height] = (process.env.JOURNEY_SIZE || "1440x900").split("x").map(Number), size = { width, height };   // 1008x729 is a small laptop, or half a large one
const context = await browser.newContext({ viewport: size, reducedMotion: "reduce", acceptDownloads: true });
const P = await context.newPage(); P.setDefaultTimeout(12_000);
P.on("pageerror", (e) => errors.push(e.message)); P.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebGL|GPU stall|GL Driver|WebSocket/.test(m.text()) && errors.push(m.text()));


const J = await runJourney({ page: P, base, mock, local, check, out, setupCode: "SETUP-1234", restart: async (page, whileGone) => {
  const dir = srv.dataDir; srv.proc.kill("SIGKILL"); await sleep(400); await whileGone(); srv = await startServer(mock, { ...prices.env, ...local.env, JARVIS_DATA_DIR: dir }, PORT); await page.goto(base); return page;
} });
const { go, see, dialog, enter, step, shot } = J;
await step("11b prices when the source fails", async () => {
  await go("trading"); prices.mode = "down"; await P.click('#view [data-t="watch"]'); await P.locator("[data-up]").first().click(); check("11b a failed refresh says so and keeps the stored prices", await see("Last refresh failed") && (await (await P.request.get(`${base}/api/trading/series`)).json()).find((s) => s.symbol === "BTC-USD").count > 900); await shot("prices-failed");
  await P.click('#view [data-t="overview"]'); await P.locator(".tape button", { hasText: "BTC-USD" }).click(); await sleep(1500); check("11b and nothing old is called live", await P.locator("#lq .ptag.live").count() === 0 || /ago|now/.test(await P.textContent("#lq"))); prices.mode = "ok";
});
await step("12 account", async () => {
  await P.goto(`${base}/?tab=settings`); await enter().catch(() => {}); await go("settings"); await P.click('[data-s="security"]'); await P.click("#rc"); await dialog({ password: PASSWORD }); await P.waitForFunction(() => /shown only once/.test(document.querySelector("#modal[open]")?.textContent || "")); const code = (await P.inputValue("#modal textarea")).split("\n")[0].trim(); await dialog();
  await P.click("#logout"); await P.waitForSelector("#authRecover:visible"); await P.click("#authRecover"); await P.fill("#authRec", code); await P.fill("#authPw", NEXT); if (await P.isVisible("#authPw2")) await P.fill("#authPw2", NEXT); await P.click("#authSubmit");
  check("12 a recovery code sets a new password and signs in", await P.waitForSelector("#auth", { state: "hidden", timeout: 15_000 }).then(() => true, () => false)); await enter().catch(() => {});
  await go("settings"); await P.click('[data-s="security"]'); await P.click("#delAcc"); await dialog({ password: NEXT, confirm: "DELETE MY ACCOUNT" }); check("12 deleting the account returns to first-time setup", await P.waitForSelector("#codeField:visible", { timeout: 15_000 }).then(() => true, () => false));
});
check("no page errors during the journey", errors.length === 0, errors.join(" | "));
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); await srv.stop(); mock.server.close(); prices.close(); await local.close(); process.exit(results.every(Boolean) ? 0 : 1);
