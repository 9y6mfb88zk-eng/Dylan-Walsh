// The whole SABEL journey in a real browser, by clicking what a person clicks, against a stand-in for the Claude API.
// Sign up → ask an agent → approve and publish → stop and resume → idea to project → edit, check, restore → money →
// trading → conversations → automations → server restart → forgotten password → delete the account.
// Usage: node test/journey.js [screenshotDir]
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { startMock } from "./mock-upstream.js";
import { startServer, sleep } from "./helpers.js";

let pw; try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }
const out = process.argv[2] ? path.resolve(process.argv[2]) : null; if (out) fs.mkdirSync(out, { recursive: true });
const PORT = 3979, PASSWORD = "correct horse battery", NEXT = "another long password", mock = await startMock();
let srv = await startServer(mock, {}, PORT); const base = srv.base.replace("127.0.0.1", "localhost");
const results = [], errors = [];
const check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? ` (${String(detail).slice(0, 300)})` : ""}`); };
const browser = await pw.chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", acceptDownloads: true });
const P = await context.newPage(); P.setDefaultTimeout(12_000);
P.on("pageerror", (e) => errors.push(e.message)); P.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebGL|GPU stall|GL Driver|WebSocket/.test(m.text()) && errors.push(m.text()));

/** Open a section from the sidebar the way a person does: unfold its group first if the entry is inside one. */
async function openNav(page, tab) {
  const b = page.locator(`.sidebar [data-tab="${tab}"]`).first();
  if (!(await b.isVisible())) await page.locator(".nav-sec", { has: page.locator(`[data-tab="${tab}"]`) }).first().locator("[data-open]").click();
  await b.click();
}
const go = async (tab) => { await openNav(P, tab); await P.waitForFunction((t) => location.search.includes(`tab=${t}`) || t === "home", tab); await sleep(250); };
const see = (text, sel = "#view", ms = 15_000) => P.locator(sel).filter({ hasText: text }).first().waitFor({ timeout: ms }).then(() => true, () => false);
/** Fills the open dialog and presses its main button. */
const dialog = async (values = {}) => {
  await P.waitForSelector("#modal[open]");
  for (const [k, v] of Object.entries(values)) { const f = P.locator(`#modal [name="${k}"]`); if (await f.evaluate((x) => x.tagName) === "SELECT") await f.selectOption(String(v)); else await f.fill(String(v)); }
  await P.locator('#modal button[value="ok"], #modal button[value="yes"]').click(); await P.waitForFunction(() => !document.querySelector("#modal[open]"));
};
const shot = async (n) => out && P.screenshot({ path: path.join(out, `${n}.png`) });
const enter = async () => { if (await P.waitForSelector(".boot2", { timeout: 4000 }).then(() => true, () => false)) { await P.waitForSelector(".boot2.ready", { timeout: 60_000 }); await P.locator(".boot2").click({ position: { x: 20, y: 20 } }); await P.waitForSelector(".boot2", { state: "detached" }); } await P.waitForSelector("#core"); };
const get = async (p) => (await P.request.get(base + p)).json();
const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: finished`, false, e.message.split("\n").slice(0, 3).join(" ")); await shot(`failed-${name.replace(/\W+/g, "-")}`); await P.keyboard.press("Escape").catch(() => {}); if (await P.locator("#modal[open]").count()) await P.evaluate(() => document.querySelector("#modal").close()); } };

await step("1 sign up", async () => {
  await P.goto(base); await P.waitForSelector("#codeField:visible");
  await P.fill("#authCode", "SETUP-1234"); await P.fill("#authPw", PASSWORD); await P.fill("#authPw2", PASSWORD); await P.click("#authSubmit"); await enter();
  check("1 sign up opens the Command Centre", await P.isVisible("#core"));
});
await step("2 agent task", async () => {
  await go("agents"); await P.click("#newRun"); await dialog({ objective: "Find an opportunity with small gyms", agent: "business_research", budget: "1.50" });
  check("2 a task given in the form finishes and shows its result", await see("One opportunity is worth testing", "#runDetail"));
  const t = await P.textContent("#runDetail"); check("2 claims show their source, and one with no real source is marked unverified", /Unverified/i.test(t) && await P.locator('#runDetail a[href="https://example.com/pricing"]').count() > 0, t);
  check("2 the cost of the task is shown", /\d(\.\d+)?p|£\d/.test(t)); await shot("agent-result");
});
await step("3 opportunity", async () => {
  await go("opportunities"); check("3 the research appears as a scored opportunity", await see("Booking page for independent gyms"));
  await P.locator("[data-o]").first().click(); await P.click("#addV"); await dialog({ result: "Two of three owners would pay £15", signal: "positive" }); check("3 a test result is recorded", await see("Two of three owners would pay"));
  await P.click("#conv"); await dialog({ type: "website" }); check("3 it becomes a project with a working site", await see("Checks", "#view")); await shot("studio-from-idea");
});
let studio;
await step("4 studio", async () => {
  await go("studio"); [studio] = await get("/api/studio"); await P.locator(`[data-p="${studio.id}"]`).first().click(); await P.click('#sTabs [data-t="files"]');
  await P.click('.files [data-f="index.html"]'); await P.waitForFunction(() => /<html/i.test(document.querySelector("#code")?.value || ""));
  const was = await P.inputValue("#code"); await P.fill("#code", was.replace(/<\/body>/i, "<p>Edited by hand</p></body>")); await P.click("#save"); await dialog({ m: "Add a line" });
  check("4 an edit is saved as a new version", await see("Saved", "#dirty"));
  await P.click('#sTabs [data-t="preview"]'); check("4 the preview shows the edit", await P.frameLocator("iframe.preview").getByText("Edited by hand").waitFor().then(() => true, () => false));
  await P.click("#chk"); check("4 checks run and pass", await see("All checks passed", "#sBody")); await shot("studio-checks");
  await P.click('#sTabs [data-t="history"]'); check("4 history lists the edit", await see("Add a line", "#sBody"));
  await P.locator("#sBody [data-r]").first().click(); await dialog(); await sleep(600); check("4 an earlier version can be restored", !/Edited by hand/.test((await get(`/api/studio/${studio.id}/file?path=index.html`)).content));
});
await step("5 approval", async () => {
  await go("agents"); await P.click("#newRun"); await dialog({ objective: "Add prices and publish the page", agent: "developer", studioId: studio.id });
  check("5 the agent stops and asks before publishing", await P.waitForSelector("#sysApprove:visible, .sys-chip:has-text('to approve')", { timeout: 25_000 }).then(() => true, () => false)); check("5 nothing is public yet", (await P.request.get(`${base}/site/gym-page/`)).status() === 404);
  await go("approvals"); const card = await P.textContent("#pend"); check("5 the request says what, why, who and what happens", /gym-page/.test(card) && /You asked for it to be published/.test(card) && /Software development/i.test(card), card); await shot("approval");
  await P.locator("[data-yes]").first().click(); const live = await (async () => { for (let i = 0; i < 40; i++) { const r = await P.request.get(`${base}/site/gym-page/`); if (r.status() === 200) return true; await sleep(250); } })();
  check("5 approving publishes that page and nothing else", live && (await get("/api/approvals?status=all")).filter((a) => a.status === "pending").length === 0);
  const run = await (async () => { for (let i = 0; i < 40; i++) { const r = (await get("/api/runs"))[0]; if (r?.status === "completed") return r; await sleep(250); } })(); check("5 the agent then finishes its task", run?.status === "completed");
});
await step("6 emergency stop", async () => {
  await go("agents"); mock.state.delayMs = 2500; await P.click("#newRun"); await dialog({ objective: "Plan the launch", agent: "operations" }); await sleep(700); await P.click("#haltBtn");
  check("6 one click stops the agents", await see(/Resume|stopped/i, "#haltBtn")); await sleep(2800); const r = (await get("/api/runs"))[0]; check("6 the running task is paused, not lost", r.status === "paused", r.status); await shot("stopped");
  await P.click("#haltBtn"); await P.waitForSelector("#modal[open]"); const all = P.locator('#modal [name="all"]'); if (await all.count() && !(await all.isChecked())) await P.locator("#modal .switch").first().click(); await dialog(); mock.state.delayMs = 0;
  const e = await (async () => { for (let i = 0; i < 60; i++) { const x = await get(`/api/runs/${r.id}`); if (x.status === "completed") return x; await sleep(250); } return get(`/api/runs/${r.id}`); })(); check("6 it finishes after resuming", e.status === "completed", e.status);
  check("6 its work was done once, not twice", (await get("/api/tasks")).filter((t) => t.title === "List five gyms to call").length === 1);
});
await step("7 money", async () => {
  await go("revenue"); await P.click("#aI"); await dialog({ amount: "120.50", description: "First customer" }); await P.click("#aE"); await dialog({ description: "Domain", amount: "10" });
  await P.click('#view [data-t="overview"]'); check("7 income and costs reach the overview", await see("£120.50") && await see(/£1[01]0\.\d\d/)); await shot("revenue");
  const inv = (await P.request.post(`${base}/api/clients`, { headers: { "x-jarvis": "1" }, data: { name: "Harbour Gym" } })); await go("business"); check("7 the customer list shows a new customer", inv.ok() && await see("Harbour Gym"));
});
await step("8 trading", async () => {
  await go("trading"); await P.click('#view [data-t="data"]'); await P.click("#syn"); check("8 synthetic prices say they are not real", await see(/not a real market/i));
  await P.click('#view [data-t="test"]'); await P.locator("#bt button.primary, #bt button:not([type=button])").last().click(); check("8 a backtest compares unseen data with buying and holding", await see("Return on unseen data", "#res") && await see("Buy and hold", "#res")); await shot("trading");
  await P.click('#view [data-t="paper"]'); await P.click("#aA"); await dialog({ name: "Practice" }); await P.locator('[data-tr] [name="quantity"]').fill("2"); await P.locator('[data-tr] [value="buy"]').click(); check("8 a pretend trade is recorded", await see("1 trade"));
  const over = P.locator('[data-tr] [name="quantity"]'); await over.fill("99999999"); await P.locator('[data-tr] [value="buy"]').click(); await sleep(500); check("8 a trade larger than the cash is refused", (await get("/api/trading/accounts"))[0].trades.length === 1);
});
await step("9 conversation", async () => {
  await go("talk"); await P.fill("#t", "Remind me about the pomegranate supplier"); await P.keyboard.press("Enter"); await sleep(1500);
  await P.click("#renC"); await dialog({ t: "Supplier notes" }); check("9 a conversation can be renamed", await P.waitForFunction(() => /Supplier notes/.test(document.querySelector("#convSel")?.textContent || "")).then(() => true, () => false));
  await P.click("#findC"); await P.fill("#findQ", "pomegranate"); check("9 and found by its words", await see(/Supplier notes/, "#findR"));
});
await step("10 automation", async () => {
  await go("automations"); await P.getByRole("button", { name: "Repeating agent task" }).click(); await P.waitForSelector("#modal[open]"); await P.locator("#modal textarea").first().fill("Check competitor prices"); await P.locator("#modal [name=name]").fill("Weekly prices").catch(() => {}); await P.locator('#modal button[value="ok"]').click();
  await P.waitForFunction(() => /can cost at most/.test(document.querySelector("#modal[open]")?.textContent || "")); const text = await P.textContent("#modal"); check("10 a repeating task states its most expensive month first", /at most £\d/.test(text), text); await dialog(); check("10 and is listed once confirmed", await see(/Weekly prices|Check competitor prices/));
});
await step("11 restart", async () => {
  mock.state.delayMs = 3000; await go("agents"); await P.click("#newRun"); await dialog({ objective: "Prepare next week", agent: "operations" }); await sleep(600); const id = (await get("/api/runs"))[0].id, dir = srv.dataDir;
  srv.proc.kill("SIGKILL"); await sleep(400); check("11 the page says when the server is gone", await P.waitForFunction(() => /offline|reconnect/i.test(document.body.innerText), null, { timeout: 15_000 }).then(() => true, () => false)); await shot("offline");
  mock.state.delayMs = 0; srv = await startServer(mock, { JARVIS_DATA_DIR: dir }, PORT); let r; for (let i = 0; i < 100; i++) { r = await get(`/api/runs/${id}`).catch(() => null); if (r?.status === "completed") break; await sleep(300); } check("11 work continues after the server is killed and started again", r?.status === "completed", r?.status);
});
await step("12 account", async () => {
  await P.goto(`${base}/?tab=settings`); await enter().catch(() => {}); await go("settings"); await P.click('[data-s="security"]'); await P.click("#rc"); await dialog({ password: PASSWORD }); await P.waitForFunction(() => /shown only once/.test(document.querySelector("#modal[open]")?.textContent || "")); const code = (await P.inputValue("#modal textarea")).split("\n")[0].trim(); await dialog();
  await P.click("#logout"); await P.waitForSelector("#authRecover:visible"); await P.click("#authRecover"); await P.fill("#authRec", code); await P.fill("#authPw", NEXT); if (await P.isVisible("#authPw2")) await P.fill("#authPw2", NEXT); await P.click("#authSubmit");
  check("12 a recovery code sets a new password and signs in", await P.waitForSelector("#auth", { state: "hidden", timeout: 15_000 }).then(() => true, () => false)); await enter().catch(() => {});
  await go("settings"); await P.click('[data-s="security"]'); await P.click("#delAcc"); await dialog({ password: NEXT, confirm: "DELETE MY ACCOUNT" }); check("12 deleting the account returns to first-time setup", await P.waitForSelector("#codeField:visible", { timeout: 15_000 }).then(() => true, () => false));
});
check("no page errors during the journey", errors.length === 0, errors.join(" | "));
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); await srv.stop(); mock.server.close(); process.exit(results.every(Boolean) ? 0 : 1);
