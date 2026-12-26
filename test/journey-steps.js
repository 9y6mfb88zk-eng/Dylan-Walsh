// What a person does with SABLE, from signing up to coming back after a crash, by clicking what a person clicks.
// Used twice: against the server from source (journey.js) and against the installed Windows app
// (desktop/test/windows-installed-e2e.js), so both are held to the same list.
import path from "node:path";
import { sleep } from "./helpers.js";
export const PASSWORD = "correct horse battery";

/**
 * page, base: the window and the address it shows. mock: the stand-in for Claude. local: the stand-in for the local AI engine, with no model yet. check(name, ok, detail). out: folder for
 * pictures. setupCode: only when the page asks for it. restart(page, whileGone): kill SABLE, start it again, return its page.
 */
export async function runJourney({ page, base, mock, local, check, out = null, setupCode = null, restart, onFail = null }) {
  let P = page;
  /** Open a section from the sidebar the way a person does: unfold its group first if the entry is inside one. */
  async function openNav(page, tab) {
    const b = page.locator(`.sidebar [data-tab="${tab}"]`).first();
    const sec = page.locator(".nav-sec").filter({ has: page.locator(`[data-tab="${tab}"]`) }).first(), more = sec.locator("[data-open]");
    for (let i = 0; ; i++) {   // a page that is still opening can fold the menu again; a person would simply unfold it once more
      if (!(await b.isVisible())) await (await more.isVisible() ? more : sec.locator(".nav-btn")).click();   // a narrow window shows only icons, which slide open
      try { await b.click({ timeout: i < 4 ? 3000 : undefined }); break; } catch (e) { if (i === 4) throw e; }
    }
  }
  const go = async (tab) => { await openNav(P, tab); await P.waitForFunction((t) => location.search.includes(`tab=${t}`) || t === "home", tab); await sleep(250); };
  const see = (text, sel = "#view", ms = 15_000) => P.locator(sel).filter({ hasText: text }).first().waitFor({ timeout: ms }).then(() => true, () => false);
  /** Fills the open dialog and presses its main button. */
  const dialog = async (values = {}) => {
    await P.waitForSelector("#modal[open]");
    for (const [k, v] of Object.entries(values)) { const f = P.locator(`#modal [name="${k}"]`); if (await f.evaluate((x) => x.tagName) === "SELECT") await f.selectOption(String(v)); else await f.fill(String(v)); }
    await P.locator('#modal button[value="ok"], #modal button[value="yes"]').click(); await P.waitForFunction(() => !document.querySelector("#modal[open]"));
  };
  const shot = async (n) => out && P.screenshot({ path: path.join(out, `${n}.png`), timeout: 10_000 }).catch((e) => console.log(`      (no picture of ${n}: ${e.message.split("\n")[0]})`));   // pictures are for people; they decide nothing
  /** SABLE opens by itself once what it needs is ready. */
    const enter = async () => { await P.waitForSelector(".boot2", { timeout: 4000 }).catch(() => {}); await P.waitForSelector(".boot2", { state: "detached", timeout: 60_000 }); await P.waitForSelector("#core"); };
  const get = async (p) => (await P.request.get(base + p)).json();
  const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}: finished`, false, e.message.split("\n").slice(0, 3).join(" ")); await onFail?.(P); await shot(`failed-${name.replace(/\W+/g, "-")}`); await P.keyboard.press("Escape").catch(() => {}); if (await P.locator("#modal[open]").count()) await P.evaluate(() => document.querySelector("#modal").close()); } };


  await step("1 sign up", async () => {
    await P.goto(base); await P.waitForSelector("#authPw:visible");
    if (setupCode) await P.fill("#authCode", setupCode); await P.fill("#authPw", PASSWORD); await P.fill("#authPw2", PASSWORD); await P.click("#authSubmit"); await enter();
    check("1 sign up opens the Command Centre", await P.isVisible("#core"));
  });
  /** The question SABLE asks before money is spent. */
  const paid = async (yes) => { await P.waitForSelector("dialog.paid"); const t = await P.textContent("dialog.paid"); await P.click(`dialog.paid [data-${yes ? "yes" : "no"}]`); await P.waitForSelector("dialog.paid", { state: "detached" }); return t; };
  const ask = async (text) => { await go("talk"); await P.fill("#t", text); await P.keyboard.press("Enter"); }, lastSaid = () => P.locator(".msg.assistant").last().textContent({ timeout: 1000 });
  const answer = async (re) => { for (let i = 0; i < 80; i++) { const t = await lastSaid().catch(() => ""); if (re.test(t) && !/thinking|answering/.test(t)) return t; await sleep(250); } return lastSaid().catch(() => ""); };
  await step("1b free assistant", async () => {
    const calls = () => mock.log.anthropic.length, n = calls();
    await go("usage"); check("1b a new SABLE has chosen the free AI, and says it isn't set up yet", await see(/No AI is answering yet/, "#uz") && await P.isChecked('[name="prov"][value="local"]'));
    // The list of conversations arrives late, as on a slow computer: the question and the answer must stay on the screen.
    await P.evaluate(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (/\/api\/conversations$/.test(String(u?.url || u))) await new Promise((f) => setTimeout(f, 1200)); return r; }; window.__realFetch = real; });
    await ask("Hello there"); const q = await paid(false); await sleep(1800); await P.evaluate(() => { window.fetch = window.__realFetch; }); check("1b without it SABLE asks before using Claude, and shows the most it can cost", /can't cost more than/.test(q), q); check("1b after a no, nothing is sent", /nothing was spent/i.test(await answer(/nothing was spent/i)) && calls() === n); await shot("ask-before-spending");
    await go("usage"); await P.click("[data-check]"); check("1b the computer is checked and a model suggested", await see("Suggested for this computer", "#uz")); await P.locator("[data-get]:not([disabled])").first().click();
    check("1b the model is downloaded, put to use and timed here", await see(/In use/, "#uz") && await see(/Measured here/, "#uz", 30_000)); await shot("local-ai");
    await ask("Give me a business idea"); const idea = await answer(/Local AI, free/); check("1b everyday conversation is answered by the free AI, and says so", /Local AI, free/.test(idea) && calls() === n, idea);
    await ask("Remind me to call the garage at 9:15"); check("1b it can set a reminder that is really saved", /I'll remind you/.test(await answer(/remind you/)) && JSON.stringify(await get("/api/reminders")).includes("call the garage"));
    const u = await get("/api/sable/usage"); check("1b and none of it cost anything", u.month.pence === 0 && u.localAnswers >= 2 && calls() === n, JSON.stringify(u.month));
  });
  await step("2 agent task", async () => {
    await go("agents"); await P.click("#newRun"); await dialog({ objective: "Find an opportunity with small gyms", agent: "business_research", budget: "1.50" });
    const q = await paid(true); check("2 a paid task asks first, with its limit", /£1\.50/.test(q), q);
    check("2 a task given in the form finishes and shows its result", await see("One opportunity is worth testing", "#runDetail"));
    const t = await P.textContent("#runDetail"); check("2 claims show their source, and one with no real source is marked unverified", /Unverified/i.test(t) && await P.locator('#runDetail a[href="https://example.com/pricing"]').count() > 0, t);
    check("2 the cost of the task is shown", /\d(\.\d+)?p|£\d/.test(t)); await shot("agent-result");
  });
  // From here the owner prefers Claude, and has said SABLE needn't ask below £5. Both are chosen on the page.
  await step("2b choosing Claude", async () => {
    await go("usage"); await P.locator(".whoc", { hasText: "Claude API" }).click(); check("2b Claude can be chosen, and the bar at the top says so", await P.waitForFunction(() => /Claude/.test(document.querySelector("#aiChip")?.textContent || "")).then(() => true, () => false));
    await P.click('[data-tab="spending"]'); check("2b the finished task is listed with what it cost", await see("Find an opportunity with small gyms", "#uz")); await P.fill('#ask [name="above"]', "5.00"); await P.click("#ask .btn.primary"); check("2b the amount is saved", await (async () => { for (let i = 0; i < 40; i++) { if ((await get("/api/ai")).settings.askAbovePence === 500) return true; await sleep(100); } })()); await shot("spending");
  });
  await step("3 opportunity", async () => {
    await go("opportunities"); check("3 the research appears as a scored opportunity", await see("Booking page for independent gyms"));
    await P.locator("[data-o]").first().click(); await P.click("#addV"); await dialog({ result: "Two of three owners would pay £15", signal: "positive" }); check("3 a test result is recorded", await see("Two of three owners would pay"));
    await P.request.post(`${base}/api/opportunities`, { headers: { "x-jarvis": "1" }, data: { title: "Invoice chasing for plumbers", summary: "Reminds late payers" } }); await go("home"); await go("opportunities"); await see("Invoice chasing for plumbers");
    for (const t of ["Booking page", "Invoice chasing"]) await P.locator("#oL .row, #view .row", { hasText: t }).locator("[data-c]").first().check(); await P.click("#cmp"); check("3 two ideas are compared side by side", await see("Side by side", "#oD") && await see("Invoice chasing for plumbers", "#oD") && await see("Booking page for independent gyms", "#oD"));
    await P.locator("[data-o]", { hasText: "Booking page" }).first().click();
    await P.click("#conv"); await dialog({ type: "website" }); check("3 it becomes a project with a working site", await see("Checks", "#view")); await shot("studio-from-idea");
  });
  let studio;
  await step("4 studio", async () => {
    await go("studio"); [studio] = await get("/api/studio"); await P.locator(`[data-p="${studio.id}"]`).first().click(); await P.click('#sTabs [data-t="files"]');
    await P.click('.files [data-f="index.html"]'); await P.waitForFunction(() => /<html/i.test(document.querySelector("#code")?.value || ""));
    const was = await P.inputValue("#code"); await P.fill("#code", was.replace(/<\/body>/i, "<p>Edited by hand</p></body>")); await P.click("#save"); await dialog({ m: "Add a line" });
    check("4 an edit is saved as a new version", await see(/^Saved/, "#dirty"));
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
  await step("7b invoice", async () => {
    await go("business"); await P.click('#view [data-t="invoices"]'); await P.click("#ni"); await dialog({ items: "Website design | 1 | 1200\nHosting (months) | 12 | 10.50", tax_rate: "20" });
    const [i] = await get("/api/invoices"); check("7b the invoice adds up: £1,326.00 and 20% tax is £1,591.20", i?.total === 159120 && await see("£1,591.20", "#bz"), `${i?.total}`);
    const paid = async () => (await get("/api/revenue")).incomePence ?? JSON.stringify(await get("/api/revenue")); const was = await paid(); await P.locator(`[data-st="${i.id}"]`).selectOption("paid"); await sleep(600);
    check("7b once paid it counts as income, once", await paid() !== was && (await get("/api/invoices"))[0].status === "paid"); await shot("invoice");
    const fixed = await P.request.patch(`${base}/api/invoices/${i.id}`, { headers: { "x-jarvis": "1" }, data: { items: [{ description: "Changed", quantity: 1, unit: 1 }] } }); check("7b a paid invoice can't be rewritten", fixed.status() >= 400 && (await get("/api/invoices"))[0].total === 159120, String(fixed.status()));
  });
  await step("8 trading", async () => {
    await go("trading"); await P.click('#view [data-t="data"]'); await P.click("#syn"); check("8 synthetic prices say they are not real", await see(/not a real market/i));
    await P.click('#view [data-t="test"]'); await P.locator("#bt button.primary, #bt button:not([type=button])").last().click(); check("8 a backtest compares unseen data with buying and holding", await see("Return on unseen data", "#res") && await see("Buy and hold", "#res")); await shot("trading");
    await P.click('#view [data-t="paper"]'); await P.click("#aA"); await dialog({ name: "Practice" }); await P.locator('[data-tr] [name="quantity"]').fill("2"); await P.locator('[data-tr] [value="buy"]').click(); check("8 a pretend trade is recorded", await see("1 trade"));
    const over = P.locator('[data-tr] [name="quantity"]'); await over.fill("99999999"); await P.locator('[data-tr] [value="buy"]').click(); await sleep(500); check("8 a trade larger than the cash is refused", (await get("/api/trading/accounts"))[0].trades.length === 1);
  });
  await step("8b markets", async () => {
    await go("trading"); await P.click('#view [data-t="data"]');
    for (const [symbol, name] of [["BTC-USD", "Bitcoin"], ["GBP/USD", "Pound to dollar"]]) { await P.selectOption('#get [name="symbol"]', symbol); await P.click("#get button.primary"); check(`8b ${name} history loads and is labelled historical`, await see(name, "#ser", 40_000) && await see("Historical", "#ser")); }
    check("8b the pound's latest price says it is a daily rate", await see("Daily rate, not live", "#lq")); await shot("prices-gbpusd");
    await P.click('#view [data-t="overview"]'); await P.locator(".tape button", { hasText: "BTC-USD" }).click(); check("8b Bitcoin's latest price is marked live, apart from its history", await P.locator("#lq .ptag.live").waitFor().then(() => true, () => false) && await see("Historical")); await shot("prices-bitcoin");
    await P.click('#view [data-t="analysis"]'); await P.waitForSelector("#mk"); await P.locator("#mk").selectOption({ label: "BTC-USD" }); check("8b the analysis gives both sides and its limits", await see("Points up") && await see("Points down") && await see("How far to trust this"));
    await P.waitForFunction(() => document.querySelectorAll("#tz > div").length === 1 && document.querySelector("#mk")?.selectedOptions[0].text === "BTC-USD" && document.querySelector('#rk [name="entry"]')?.value); const px = Number(await P.inputValue('#rk [name="entry"]')); await P.fill('#rk [name="stop"]', String(px * 0.95)); await P.fill('#rk [name="target"]', String(px * 1.1)); await P.fill('#rk [name="account"]', "10000"); await P.click("#rk .btn"); check("8b a trade's risk is worked out", await see("Gain for each 1 risked", "#rkO") && /100\.00/.test(await P.textContent("#rkO")), await P.textContent("#rkO")); await shot("analysis");
    await P.fill("#ask-trading", "Analyse Bitcoin's current market conditions"); await P.click("#ask .btn.primary"); check("8b research can be asked for from the page, and its result opens", await P.locator("#ask [data-run]", { hasText: "Completed" }).waitFor({ timeout: 30_000 }).then(() => true, () => false));
  });
  await step("8c games and content", async () => {
    await go("games"); const paidBefore = mock.log.anthropic.length; await P.fill("#ask-game_design", "Give me a business idea for a small game studio"); await P.click("#ask button[value=draft]"); check("8c a free draft is written on this computer, without Claude", await P.locator("#ask .run", { hasText: "small game studio" }).filter({ hasText: "Completed" }).first().waitFor({ timeout: 20_000 }).then(() => true, () => false) && mock.log.anthropic.length === paidBefore);
    await P.fill("#ask-game_design", "Develop a completely original puzzle game"); await P.click("#ask button[value=game_design]"); check("8c a game idea is thought up and saved", await see("Tide Lights", "#stu", 30_000)); await shot("games");
    await go("content"); await P.fill("#ask-content", "Give me an original documentary idea"); await P.click("#ask button[value=content]"); check("8c a documentary idea is found and saved", await see("The last lighthouse keepers", "#ctBody", 30_000)); await shot("content");
    await P.locator("[data-c]", { hasText: "lighthouse" }).first().click(); await P.click('[data-p="script"]'); await P.fill('#cf [name="script"]', "NARRATOR: Nobody locked their doors that night."); await P.click("#sv"); check("8c a script is edited and saved", await see(/^Saved$/, "#dt"));
    await P.locator('#cm [name="publish_on"]').fill(new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10)); await P.click("#cm .btn"); await sleep(500); await P.click("#conv"); await P.waitForSelector("#proj"); check("8c it becomes a project with tasks", (await get("/api/projects")).some((p) => /lighthouse/i.test(p.name || p.title)));
    await P.click("#back"); await P.click('#view [data-t="calendar"]'); await P.waitForSelector(".ccal"); if (!(await P.locator(".ccal [data-c]").count())) await P.click("#mf"); check("8c it appears in the content calendar", await see("lighthouse", ".ccal"), await P.textContent(".ccal").catch((e) => e.message)); await shot("content-calendar");
  });
  await step("8d a playable game", async () => {
    await go("games"); await P.click("#new"); await dialog({ title: "Lantern Catch", type: "web_game", goal: "Catch falling lights" }); await P.waitForSelector("#chk"); await P.click("#chk"); check("8d the game's own tests pass", await see("All checks passed", "#sBody", 25_000));
    await P.click('#sTabs [data-t="preview"]'); const G = P.frameLocator("iframe.preview"), status = G.locator("#status"); await G.locator("#game").click(); const began = /Catch the lights/.test(await status.textContent());
    // Play it: find the lowest light on the screen and steer under it with the arrow keys, then let three fall.
    const where = () => G.locator("#game").evaluate((c) => { const d = c.getContext("2d").getImageData(0, 40, c.width, c.height - 40).data; let light = null, bar = null; for (let y = c.height - 41; y >= 0; y -= 4) for (let x = 0; x < c.width; x += 4) { const i = (y * c.width + x) * 4; if (!d[i + 3]) continue; if (d[i] > 200 && d[i + 2] < 160) light ??= x; else if (d[i + 2] > 200 && d[i] < 200) bar ??= x + 40; } return { light, bar }; });
    let held = null; const hold = async (k) => { if (k === held) return; if (held) await P.keyboard.up(held); if (k) await P.keyboard.down(k); held = k; };
    for (const end = Date.now() + 9000; Date.now() < end;) { const w = await where(); await hold(w.light == null || Math.abs(w.light - w.bar) < 16 ? null : w.light > w.bar ? "ArrowRight" : "ArrowLeft"); await sleep(25); }
    await shot("game-playing"); await hold("ArrowLeft"); await G.locator("#status", { hasText: "Game over" }).waitFor({ timeout: 40_000 }).catch(() => {}); await hold(null);
    const over = await status.textContent(), score = Number(over.match(/scored (\d+)/)?.[1]); check("8d it can be played: lights are caught with the arrow keys, and the game ends", began && score >= 3, over);
    await P.keyboard.press("Space"); await sleep(300); check("8d and played again", /Catch the lights/.test(await status.textContent()));
  });
  await step("9b assistant", async () => {
    await go("talk"); await P.fill("#t", "What is the weather tomorrow?"); await P.keyboard.press("Enter"); let msgs = []; for (let i = 0; i < 60; i++) { const c = await get("/api/conversations"); msgs = await get(`/api/conversations/${c.current}/messages`); if (msgs.at(-1)?.role === "assistant" && msgs.some((m) => /weather tomorrow/.test(m.content))) break; await sleep(250); }
    check("9b the assistant answers and the conversation is kept", msgs.at(-1)?.role === "assistant" && msgs.at(-1).content.length > 5 && await see(msgs.at(-1).content.replace(/[*_#]/g, "").trim().split(/\s+/).slice(0, 3).join(" "))); await shot("assistant");
  });
  await step("9c finance and settings", async () => {
    await go("money"); await P.click("#record"); await P.waitForSelector("#modal[open]"); const f = await P.locator("#modal [name]").evaluateAll((e) => e.map((x) => x.name)); await dialog({ ...(f.includes("description") ? { description: "Groceries at the market" } : {}), amount: "23.45" }); check("9c a payment recorded by hand is saved", (await get("/api/finance/manual")).some((x) => Math.abs(x.amount) === 2345)); await shot("finance");
    await go("settings"); await P.click('[data-s="profile"]'); await P.waitForFunction(() => document.querySelectorAll("#view input, #view select").length > 2); await shot("settings");
    await P.click('[data-s="business"]'); await P.click("#toU"); check("9c the spending limits are shown", await see(/£30\.00|£30/) && await see(/limit/i)); await shot("limits");
  });
  await step("9 conversation", async () => {
    await go("talk"); await P.fill("#t", "Remind me about the pomegranate supplier"); await P.keyboard.press("Enter"); await sleep(1500);
    await P.click("#renC"); await dialog({ t: "Supplier notes" }); check("9 a conversation can be renamed", await P.waitForFunction(() => /Supplier notes/.test(document.querySelector("#convSel")?.textContent || "")).then(() => true, () => false));
    await P.click("#findC"); await P.fill("#findQ", "pomegranate"); check("9 and found by its words", await see(/Supplier notes/, "#findR"), (await P.locator("#findR").innerHTML().catch((e) => e.message)).slice(0, 300)); await shot("conversation-search");
  });
  await step("10 automation", async () => {
    await go("automations"); await P.getByRole("button", { name: "Repeating agent task" }).click(); await P.waitForSelector("#modal[open]"); await P.locator("#modal textarea").first().fill("Check competitor prices"); await P.locator("#modal [name=name]").fill("Weekly prices").catch(() => {}); await P.locator('#modal button[value="ok"]').click();
    await P.waitForFunction(() => /can cost at most/.test(document.querySelector("#modal[open]")?.textContent || "")); const text = await P.textContent("#modal"); check("10 a repeating task states its most expensive month first", /at most £\d/.test(text), text); await dialog(); check("10 and is listed once confirmed", await see(/Weekly prices|Check competitor prices/));
  });
  await step("11 restart", async () => {
    mock.state.delayMs = 3000; await go("agents"); await P.click("#newRun"); await dialog({ objective: "Prepare next week", agent: "operations" }); await sleep(600); const id = (await get("/api/runs"))[0].id;
    P = await restart(P, async () => { check("11 the page says when the server is gone", await P.waitForFunction(() => /offline|reconnect/i.test(document.body.innerText), null, { timeout: 15_000 }).then(() => true, () => false)); await shot("offline"); }); P.setDefaultTimeout(12_000);
    mock.state.delayMs = 0; let r; for (let i = 0; i < 100; i++) { r = await get(`/api/runs/${id}`).catch(() => null); if (r?.status === "completed") break; await sleep(300); } check("11 work continues after SABLE is killed and started again", r?.status === "completed", r?.status);
    await enter(); await go("studio"); check("11 projects are still there", await see(studio.title)); await go("business"); check("11 customers are still there", await see("Harbour Gym"));
  });
  return { page: P, go, see, dialog, enter, step, get, shot };
}
