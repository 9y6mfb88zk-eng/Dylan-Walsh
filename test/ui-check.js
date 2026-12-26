// Drives the real UI in Chromium (laptop-sized and iPhone-sized) against stand-in upstreams.
// Covers: first-run setup, the Command Centre (3D core, truthful status, live panels), streamed conversation with
// a speaking core, the command palette, every section, the movable cards, alarms, notifications, QR pairing of the
// phone, cross-device sync, the mobile layout, offline queueing and reconnection. Saves screenshots.
// Usage: node test/ui-check.js [outDir] [app|mission|core|voice]   (no part = everything, one after another)
// The parts don't depend on each other: run them side by side to finish sooner.
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { startMock } from "./mock-upstream.js";
import { startServer, sleep } from "./helpers.js";

let pw;
try { pw = await import("playwright"); } catch { pw = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright"); }
const { chromium, devices } = pw;

const out = path.resolve(process.argv[2] || "docs/screenshots");
fs.mkdirSync(out, { recursive: true });
const mock = await startMock();
const PARTS = ["app", "mission", "core", "voice"], part = process.argv[3] || "", on = (p) => !part || part === p;
if (part && !PARTS.includes(part)) throw new Error(`Unknown part ${part}`);
const srv = await startServer(mock, { JARVIS_DEMO_FINANCE: "true" }, 3980 + PARTS.indexOf(part) + 1);
const base = srv.base.replace("127.0.0.1", "localhost");
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); };
const SECTIONS = ["home", "talk", "briefings", "notifications", "agents", "approvals", "usage", "opportunities", "market", "studio", "games", "content", "ideas", "venture", "revenue", "trading", "alarms", "calendar", "tasks", "focus", "goals", "projects", "business", "money", "intelligence", "documents", "memory", "world", "automations", "computer", "smarthome", "diagnostics", "settings"];

/** Open a section from the sidebar the way a person does: unfold its group first if the entry is inside one. */
async function openNav(page, tab) {
  const b = page.locator(`.sidebar [data-tab="${tab}"]`).first();
  const sec = page.locator(".nav-sec").filter({ has: page.locator(`[data-tab="${tab}"]`) }).first(), more = sec.locator("[data-open]");
    for (let i = 0; ; i++) {   // a page that is still opening can fold the menu again; a person would simply unfold it once more
      if (!(await b.isVisible())) await (await more.isVisible() ? more : sec.locator(".nav-btn")).click();   // a narrow window shows only icons, which slide open
      try { await b.click({ timeout: i < 4 ? 3000 : undefined }); break; } catch (e) { if (i === 4) throw e; }
    }
}
/** The Home cards, dock and sub-sections: they must really move, fold, open and lead somewhere. */
async function desktopChecks(L) {
  // The menu slides while it opens. A press on an entry that has moved on by the release must still open its page.
  await openNav(L, "tasks"); await sleep(400);
  const nb = await L.locator('.sidebar [data-tab="projects"]').first().boundingBox(); await L.mouse.move(nb.x + 30, nb.y + nb.height / 2); await L.mouse.down();
  await L.evaluate(() => { document.querySelector("#nav").style.paddingTop = "90px"; }); await L.mouse.up(); await sleep(300);
  check("a menu entry that moves while it is being pressed still opens its page", new URL(L.url()).searchParams.get("tab") === "projects", L.url());
  await L.evaluate(() => { document.querySelector("#nav").style.paddingTop = ""; });
  await openNav(L, "home"); await L.waitForSelector("#pTasks .body > *"); await sleep(900);
  const layout = () => L.evaluate(() => JSON.parse(localStorage.getItem("sabel.desk") || "{}"));
  const from = await L.locator("#pTasks .w-head .label").boundingBox(), to = await L.locator("#pDiag").boundingBox();
  await L.mouse.move(from.x + 12, from.y + 8); await L.mouse.down(); await L.mouse.move(from.x + 60, from.y + 30, { steps: 4 }); await L.mouse.move(to.x + 120, to.y + 14, { steps: 14 }); await L.mouse.up(); await sleep(450);
  check("a card can be dragged to the other side", (await layout()).right?.[0] === "pTasks", JSON.stringify(await layout()));
  await L.hover("#pBank"); await L.click("#pBank .w-fold"); check("a card folds", await L.locator("#pBank.shut").count() === 1);
  await L.reload(); await L.waitForSelector(".wx-days", { state: "attached" }); check("the arrangement survives a reload", await L.evaluate(() => document.querySelector(".cc-right > .w")?.id === "pTasks" && document.querySelector("#pBank").classList.contains("shut")));
  await L.hover("#pBank"); await L.click("#pBank .w-fold"); await L.waitForSelector("#pBank .body b");
  check("the bank card shows the balance and says it is test data", await L.evaluate(() => { const b = document.querySelector("#pBank .body"); return /TEST DATA/.test(b.textContent) && /£[\d,]+\.\d\d/.test(b.querySelector(".bal")?.textContent || "") && b.querySelectorAll(".txs li").length > 0; }), await L.textContent("#pBank .body"));
  await L.hover("#pWeather"); await L.click("#pWeather .w-big"); await sleep(500); check("a card opens larger with its detail", await L.isVisible("#pWeather.open .wx-days")); await L.keyboard.press("Escape"); await sleep(450); check("Escape puts it back", await L.locator(".w.open, .w-veil").count() === 0);
  await L.locator(".cc-left .w-foot button").scrollIntoViewIfNeeded(); await L.click(".cc-left .w-foot button"); await L.locator('[data-see="pAlarms"]').evaluate((b) => b.click()); check("a card can be hidden", await L.evaluate(() => document.querySelector("#pAlarms").hidden)); await L.click("#deskReset"); check("and everything can be put back", await L.evaluate(() => !document.querySelector("#pAlarms").hidden && document.querySelector(".cc-left > .w").id === "pWeather")); await L.click("#deskDone");
  const subs = await L.evaluate(() => [...document.querySelectorAll(".nav-sub")].map((b) => [b.dataset.tab, b.dataset.params || "", b.textContent.trim()])); let wrong = [];
  for (const [tab, params, label] of subs) { await L.evaluate(([t, p]) => [...document.querySelectorAll(".nav-sub")].find((b) => b.dataset.tab === t && (b.dataset.params || "") === p).click(), [tab, params]); await sleep(260); if (!(await L.evaluate(([t, p]) => { const u = new URLSearchParams(location.search), a = document.querySelector(".nav-sub.active"); return u.get("tab") === t && Object.entries(p ? JSON.parse(p) : {}).every(([k, v]) => u.get(k) === v) && a?.dataset.tab === t && (a.dataset.params || "") === p; }, [tab, params]))) wrong.push(label); }
  check("each sidebar sub-section opens its own page and is marked", !wrong.length, wrong.join(", "));
  await openNav(L, "home"); const dock = await L.locator("#dock button").count(); let dead = [];
  for (let i = 0; i < dock; i++) { const name = await L.locator("#dock button").nth(i).getAttribute("aria-label"), was = L.url(); await L.locator("#dock button").nth(i).click(); await sleep(500); const did = L.url() !== was || await L.evaluate(() => document.querySelector("#palette")?.open || !!document.querySelector(".w.open") || document.querySelector("#core")?.dataset.state === "listening" || !/Standing by|Idle|Online|Ready/i.test(document.querySelector("#coreState")?.textContent || "")); if (!did) dead.push(name); await L.keyboard.press("Escape"); await L.keyboard.press("Escape"); await sleep(250); await openNav(L, "home"); await sleep(250); }
  check("every dock button does something", dock === 7 && !dead.length, dead.join(", "));
}

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const watch = (page, tag) => { page.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`)); page.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebGL|GPU stall|GL Driver/.test(m.text()) && errors.push(`${tag}: ${m.text()}`)); };
/** New windows start with the start-up sequence: it opens by itself, and the slower checks finish behind it. */
async function enterJarvis(page) {
  // (with no animation it can come and go between two looks, so its own record counts as well)
  const shown = await page.waitForFunction(() => document.querySelector(".boot2") || window.__jarvisBoot, null, { timeout: 25000 }).then(() => true, () => false);
  if (!shown) return false;
  await page.waitForSelector(".boot2", { state: "detached", timeout: 60000 });
  await page.waitForFunction(() => window.__jarvisBootReady, null, { timeout: 120000 });
  return true;
}
const post = (page, p, data) => page.request.post(`${base}${p}`, { headers: { "x-jarvis": "1" }, data });

try {
  // ---------------- Laptop: setup + Command Centre
  const lap = await browser.newContext({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  const L = await lap.newPage(); watch(L, "laptop");
  await L.goto(base, { waitUntil: "networkidle" });
  check("first run shows setup", await L.isVisible("#codeField"));
  await L.fill("#authCode", "SETUP-1234"); await L.fill("#authPw", "correct horse battery"); await L.fill("#authPw2", "correct horse battery"); await L.fill("#authDevice", "Windows laptop");
  await L.click("#authSubmit");
  check("first launch shows the initialisation screen", await enterJarvis(L));
  await L.waitForSelector("#core", { timeout: 8000 });
  // These checks are about the interface with Claude answering, so the owner has chosen that and an amount that needs no question.
  await L.request.patch(`${base}/api/ai/settings`, { headers: { "x-jarvis": "1" }, data: { provider: "claude", askAbovePence: 500, scheduledWithoutAsking: true, paidVoice: true } });
  // This test machine has no graphics card, so Auto must have chosen the simple drawing. The 3D core is then switched on for the rest.
  const simple = await L.evaluate(() => ({ core: document.querySelector("#core").dataset.core, cls: document.documentElement.classList.contains("simple-graphics"), blur: [...document.querySelectorAll("body *")].filter((e) => (getComputedStyle(e).backdropFilter || "none") !== "none").length }));
  check("without a graphics card SABLE draws simply: the 2D core and no live blur", simple.core === "2d" && simple.cls && simple.blur === 0, JSON.stringify(simple));
  await L.request.patch(`${base}/api/settings`, { headers: { "x-jarvis": "1" }, data: { appearance: { quality: "low" } } }); await L.reload(); await enterJarvis(L); await L.waitForSelector('#core[data-core="3d"]', { timeout: 20000 });
  check("choosing a 3D quality in Settings is respected", await L.evaluate(() => !document.documentElement.classList.contains("simple-graphics")));
  check("with no bank connected the card offers to connect and shows no balance", await L.waitForFunction(() => { const b = document.querySelector("#pBank .body"); return b && /No bank connected/.test(b.textContent) && !b.querySelector(".bal") && !!b.querySelector("#bkGo"); }, null, { timeout: 20000 }).then(() => true, () => false));
  await post(L, "/api/finance/demo");
  await post(L, "/api/tasks", { title: "Call the accountant about VAT", due: new Date().toISOString().slice(0, 10), priority: 1 });
  await post(L, "/api/projects", { title: "Website business", goal: "Launch a web design service", milestones: [{ title: "Validate", tasks: [{ title: "Interview 5 local businesses", priority: 1 }] }, { title: "Launch", tasks: [{ title: "Build portfolio site" }] }] });
  await post(L, "/api/alarms", { time: "07:00", label: "Wake up", repeat: "weekdays" });
  await post(L, "/api/habits", { name: "Read 20 pages" });
  await L.reload({ waitUntil: "networkidle" });
  await L.waitForSelector(".wx-days", { state: "attached" });
  check("greeting addresses the user as Sir", /^Good (morning|afternoon|evening), Sir\.$/.test(await L.textContent("#greet")));
  await L.waitForFunction(() => !/Checking systems/.test(document.querySelector("#subline")?.textContent || ""), null, { timeout: 15000 }).catch(() => {});
  check("status line comes from real diagnostics", /^SABLE is online\. (All available systems are ready\.|\d+ items? needs? attention\.)$/.test(await L.textContent("#subline")), await L.textContent("#subline"));
  await L.waitForFunction(() => document.querySelector("#core")?.dataset.core, null, { timeout: 10000 }).catch(() => {});
  const coreKind = await L.getAttribute("#core", "data-core");
  check("Command Centre core is the 3D (WebGL) core", coreKind === "3d", `core ${coreKind}`);
  if (on("app")) {
  check("weather panel shows UV, sunrise and a 5-day outlook", (await L.locator(".wx-days > div").count()) === 5 && /UV index/.test(await L.textContent("#pWeather")) && /sunrise/.test(await L.textContent("#pWeather")));
  check("alarm panel shows the next alarm", /07:00/.test(await L.textContent("#pAlarms")));
  check("priorities show TEST DATA money label", await L.locator("#pPriorities .pill.test").count() >= 1);
  check("quick commands are present", (await L.locator("#qa button").count()) >= 8);
  await L.screenshot({ path: path.join(out, "laptop-home.png") });

  // Streaming reply, speaking core reacting to real audio
  await L.fill("#say", "Tell me a long story"); await L.press("#say", "Enter");
  await L.waitForFunction(() => document.documentElement.dataset.core === "speaking", null, { timeout: 10000 });
  await sleep(500);
  const lvl = Number(await L.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--level")));
  check("core speaks with a level driven by the real voice audio", lvl > 0.05, `level ${lvl.toFixed(2)}`);
  check("caption shows the streamed reply", /Once upon a time, Sir/.test(await L.textContent("#caption")));
  await L.screenshot({ path: path.join(out, "laptop-speaking.png") });
  await L.waitForFunction(() => document.documentElement.dataset.core === "idle", null, { timeout: 20000 });
  check("core returns to idle after speaking", true);

  // Command palette
  await L.keyboard.press("Control+k");
  await L.waitForSelector("#palette[open]");
  await L.fill("#palInput", "alarm centre");
  await sleep(300);
  await L.screenshot({ path: path.join(out, "laptop-palette.png") });
  await L.keyboard.press("Enter");
  await L.waitForSelector("#view h2:has-text(\"Alarm\")");
  check("Ctrl+K palette opens sections", /tab=alarms/.test(L.url()));

  // Every section renders without errors
  for (const tab of SECTIONS) {
    await openNav(L, tab);
    await L.waitForFunction((t) => document.querySelector("#pageTitle")?.textContent && !document.querySelector("#view .empty:only-child"), tab, { timeout: 8000 }).catch(() => {});
    await sleep(tab === "world" || tab === "home" ? 1500 : 500);
    // Page errors only: a diagnostics card that honestly shows a failing service is not a page error.
    const bad = await L.locator("#view .error:not(.check-card)").count();
    check(`section renders: ${tab}`, bad === 0, bad ? await L.locator("#view .error:not(.check-card)").first().textContent() : "");
    await L.screenshot({ path: path.join(out, `laptop-${tab}.png`), fullPage: ["money", "diagnostics", "alarms", "settings"].includes(tab) });
  }
  check("every section can be reached from the sidebar", await L.evaluate(() => [...document.querySelectorAll(".sidebar [data-tab]")].map((b) => b.dataset.tab)).then((t) => SECTIONS.every((s) => t.includes(s))));
  await desktopChecks(L);

  // Alarm Centre: create through the dialog
  await openNav(L, "alarms");
  await L.click("#add");
  await L.fill('#modal input[name="time"]', "06:15");
  await L.fill('#modal input[name="label"]', "Gym");
  await L.click('#modal button[value="ok"]');
  check("alarm created from the Alarm Centre", await L.waitForSelector("#list >> text=Gym", { timeout: 5000 }).then(() => true, () => false));
  await L.click("#test");
  check("test alarm rings full-screen in the browser", await L.waitForSelector("#alarmOverlay:not([hidden])", { timeout: 5000 }).then(() => true, () => false));
  await L.screenshot({ path: path.join(out, "laptop-alarm-ringing.png") });
  await L.click("#alarmDismiss");

  // Notification centre drawer
  await L.click("#bellBtn");
  check("notification centre opens", await L.isVisible("#drawer.open"));
  await L.click("#drawerClose");

  // ---------------- Pair the iPhone with the QR link
  await openNav(L, "settings");
  await L.click('[data-s="devices"]');
  await L.click("#pair");
  await L.waitForSelector(".qr svg");
  check("pairing QR code is shown", await L.isVisible(".qr svg"));
  const pairUrl = await L.evaluate(async () => (await (await fetch("/api/pair/create", { method: "POST", headers: { "x-jarvis": "1" } })).json()).url);
  const phoneCtx = await browser.newContext({ ...devices["iPhone 13"] });
  const P = await phoneCtx.newPage(); watch(P, "iphone");
  await P.goto(pairUrl.replace("127.0.0.1", "localhost"), { waitUntil: "networkidle" });
  check("QR link opens the pairing screen", await P.isVisible("#pairField"));
  await P.fill("#authDevice", "Dylan's iPhone");
  await P.click("#authSubmit");
  await P.waitForFunction(() => !document.querySelector("#app").hidden || document.querySelector("#authErr").textContent, null, { timeout: 15000 }).catch(() => {});
  const pairErr = await P.textContent("#authErr");
  if (pairErr) await P.screenshot({ path: path.join(out, "iphone-pair-error.png") });
  check("iPhone paired into the same account", !pairErr && !(await P.evaluate(() => document.querySelector("#app").hidden)), pairErr || "");
  await P.waitForSelector("#core", { timeout: 15000 });
  check("phone shows the initialisation screen and enters JARVIS", await enterJarvis(P));
  // iPhone in Safari (not yet on the Home Screen): JARVIS explains how to install it, with the real buttons.
  const guide = await P.waitForSelector("#iosInstall.in", { timeout: 12000 }).then(() => true, () => false);
  check("iPhone Safari shows the Add to Home Screen guide", guide && /Add to Home Screen/.test(await P.textContent("#iosInstall")) && /Share/.test(await P.textContent("#iosInstall")));
  await P.screenshot({ path: path.join(out, "iphone-install-guide.png") });
  await P.click("#iosInstall [data-x].btn");
  check("the install guide can be dismissed and stays dismissed", await P.waitForSelector("#iosInstall", { state: "detached", timeout: 3000 }).then(() => true, () => false) && await P.evaluate(() => Number(localStorage.getItem("jarvis.iosHint")) > Date.now()));
  await sleep(1200);
  check("iPhone shows the mobile navigation", await P.isVisible("#mobileNav"));
  await P.screenshot({ path: path.join(out, "iphone-home.png") });
  const overflow = await P.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("iPhone layout has no horizontal scrolling", !overflow);

  // Conversation continues on the phone
  await P.click('#mobileNav [data-tab="talk"]');
  await P.waitForSelector(".msg.assistant");
  check("phone sees the conversation started on the laptop", (await P.locator(".msg.user", { hasText: "Tell me a long story" }).count()) >= 1);
  await P.fill("#t", "Remind me to call my mum at six"); await P.press("#t", "Enter");
  await P.waitForSelector(".msg.assistant >> text=call your mum", { timeout: 10000 });
  await P.screenshot({ path: path.join(out, "iphone-talk.png") });
  await openNav(L, "talk");
  check("laptop sees the message sent from the phone", await L.waitForSelector(".msg.user >> text=Remind me to call my mum at six", { timeout: 8000 }).then(() => true, () => false));
  for (const tab of ["agents", "tasks"]) { await P.click(`#mobileNav [data-tab="${tab}"]`); await sleep(800); await P.screenshot({ path: path.join(out, `iphone-${tab}.png`) }); }
  await P.click("#moreBtn");
  check("phone More menu lists all sections", (await P.locator("#palList li").count()) >= SECTIONS.length);
  await P.keyboard.press("Escape");
  await P.evaluate(() => { location.search = "?tab=tasks&tab2=reminders"; });
  await P.waitForSelector("[data-t=reminders]");
  await P.click("[data-t=reminders]");
  check("phone shows the reminder created by voice", await P.waitForSelector("#body >> text=Call your mum", { timeout: 5000 }).then(() => true, () => false));

  // ---------------- Mission Control on the phone
  await P.click("#mcBtn");
  check("phone: Mission Control activates", await P.waitForFunction(() => document.documentElement.classList.contains("mc-active"), null, { timeout: 60000 }).then(() => true, () => false));
  check("phone: no sideways scrolling in Mission Control", await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  check("phone: sections are reachable from the tab bar", await P.isVisible('.mc-tabs [data-mc="personal"]'));
  await P.click('.mc-tabs [data-mc="personal"]');
  await sleep(1500);
  await P.screenshot({ path: path.join(out, "phone-mission-control.png") });
  await P.click(".mc-tabs [data-mcexit]");
  check("phone: Mission Control exits", await P.waitForSelector("#mcView", { state: "detached", timeout: 30000 }).then(() => true, () => false));

  // ---------------- Offline → reconnect
  await P.click('[data-t="tasks"]');
  await phoneCtx.setOffline(true);
  await sleep(300);
  await P.click("#add");
  await P.fill('#modal input[name="title"]', "Buy milk (added offline)");
  await P.click('#modal button[value="ok"]');
  await sleep(500);
  const queued = await P.evaluate(() => JSON.parse(localStorage.getItem("jarvis.outbox") || "[]").length);
  check("offline task is queued on the phone", queued === 1);
  await phoneCtx.setOffline(false);
  await P.evaluate(() => dispatchEvent(new Event("online")));
  const synced = await (async () => { for (let i = 0; i < 40; i++) { const r = await L.request.get(`${base}/api/tasks`); const t = await r.json(); if (t.some((x) => x.title === "Buy milk (added offline)")) return t.filter((x) => x.title === "Buy milk (added offline)").length; await sleep(250); } return 0; })();
  check("after reconnecting, the queued task syncs exactly once", synced === 1, `${synced} copies`);
  }
  if (on("mission")) {
  // ---------------- Personal intelligence, Mission Control, narrated diagnostics, start-up (laptop)
  await openNav(L, "memory");
  await L.waitForSelector("#mems .panel-head h3");
  const heads = await L.$$eval("#mems .panel-head h3", (h) => h.map((x) => x.textContent));
  check("memory shows the personal profile grouped by category", ["Personal profile", "Career", "Ambitions", "Businesses", "Creative projects", "Preferences"].every((h) => heads.includes(h)), heads.join(", "));
  check("profile has the website agency idea and KILL HOUSE", /website design agency/.test(await L.textContent("#mems")) && /KILL HOUSE/.test(await L.textContent("#mems")));
  await L.screenshot({ path: path.join(out, "laptop-memory-profile.png") });
  const todo = await (await post(L, "/api/tasks", { title: "Book the dentist" })).json(); await L.request.patch(`${base}/api/tasks/${todo.id}`, { headers: { "x-jarvis": "1" }, data: { done: true } });
  await L.click('[data-t="timeline"]');
  check("session history timeline lists real events", await L.waitForSelector("#hl .item", { timeout: 5000 }).then(() => true, () => false));
  await openNav(L, "home"); await L.waitForSelector("#core");
  // ---- Mission Control: a transformation of the same interface, driven by real checks
  await L.evaluate(() => { window.__mcTimeline = []; });
  await L.fill("#say", "JARVIS, activate Mission Control"); await L.press("#say", "Enter");
  check("Stage 1: dims the interface and shows “ACTIVATING MISSION CONTROL”", await L.waitForFunction(() => document.documentElement.classList.contains("mc-activating") && /ACTIVATING MISSION CONTROL/.test(document.querySelector(".mc-banner")?.textContent || ""), null, { timeout: 8000, polling: 30 }).then(() => true, () => false));
  check("the activation sequence takes over the screen and Core 808 assembles in the centre", await L.waitForFunction(() => !!document.querySelector(".mcb.s2 .mcb-core-slot canvas#core") && /SABLE/.test(document.querySelector(".mcb-ident")?.textContent || ""), null, { timeout: 20000, polling: 50 }).then(() => true, () => false));
  check("each real check appears in the sequence with its actual result", await L.waitForFunction(() => document.querySelectorAll(".mcb-checks li[data-state]").length >= 6 && [...document.querySelectorAll(".mcb-checks li[data-state]")].every((li) => /^(ONLINE|DEGRADED|UNAVAILABLE)$/.test(li.querySelector(".mcb-ck-tag").textContent) && li.querySelector("small").textContent.length > 3), null, { timeout: 20000, polling: 50 }).then(() => true, () => false));
  const confirmText = await L.waitForFunction(() => document.querySelector(".mcb.confirm-on .mcb-confirm")?.textContent || null, null, { timeout: 20000, polling: 50 }).then((h) => h.jsonValue(), () => "");
  const seqStates = await L.evaluate(() => [...document.querySelectorAll(".mcb-checks li")].map((li) => li.dataset.state || "pending"));
  check("the confirmation is honest about anything unavailable", /CORE 808 ONLINE/.test(confirmText) && (seqStates.every((x) => x === "ok") || /UNAVAILABLE OR DEGRADED|STILL RUNNING/.test(confirmText)), `${confirmText} · ${seqStates.join(",")}`);
  const active = await L.waitForFunction(() => document.documentElement.classList.contains("mc-active") && !document.querySelector(".mcb"), null, { timeout: 60000 }).then(() => true, () => false);
  check("Mission Control becomes active", active);
  const seqMs = await L.evaluate(() => { const t = window.__mcTimeline || [], a = t.find((x) => x.label === "start"), b = t.find((x) => x.label === "interactive"); return a && b ? b.t - a.t : null; });
  check("the full activation sequence lasts about 5–8 seconds (allowing for this slower test machine)", seqMs != null && seqMs >= 4000 && seqMs < 12000, `${seqMs} ms`);
  // Mission Control is interactive straight away; the real checks finish in the core panel just after.
  await L.waitForFunction(() => (window.__mcTimeline || []).some((x) => x.stage === 4), null, { timeout: 60000 }).catch(() => {});
  const stages = await L.evaluate(() => (window.__mcTimeline || []).filter((x) => x.stage).map((x) => x.stage));
  check("the four stages run in order: activating, transformation, initialisation, active", JSON.stringify(stages) === "[1,2,3,4]", JSON.stringify(stages));
  const init = await L.$$eval(".mc-init li", (l) => l.map((x) => `${x.dataset.state}: ${x.querySelector("b").textContent} — ${x.querySelector(".faint").textContent}`));
  check("initialisation shows the real service checks", init.length === 10 && /Checking AI core/.test(init[1]) && /Verifying voice interface/.test(init[2]) && /Connecting public flight data/.test(init[4]) && /Retrieving global events/.test(init[5]) && /Initialising global mapping/.test(init[6]) && /Initialising satellite systems/.test(init[7]) && /Mission Control (ready|active)/.test(init[9]), init.join(" | "));
  check("the mapping and satellite checks report real results", /map engine ready/.test(init[6]) && /^(ok: Initialising satellite systems — orbital elements loaded · ISS calculated|warn: Initialising satellite systems — orbital elements unavailable)/.test(init[7]), `${init[6]} | ${init[7]}`);
  check("the flight and events checks report what was actually retrieved", /^ok: Connecting public flight data — [\d,]+ aircraft visible · (ADSB\.lol|OpenSky Network)$/.test(init[4]) && /^(ok|warn): Retrieving global events — \d+ reports · \d of \d sources live$/.test(init[5]), `${init[4]} | ${init[5]}`);
  check("no check is shown as passed without a result", init.every((l) => /^(ok|warn|bad): /.test(l)));
  check("the same living core moved into Mission Control (no second 3D scene)", await L.evaluate(() => !!document.querySelector("#mcView canvas#core") && !document.querySelector("#view canvas#core") && (window.__jarvisCore?.alive ?? 1) === 1));
  check("sidebar became Mission Control navigation", await L.evaluate(() => document.querySelector("#nav").hidden && !document.querySelector("#mcNav").hidden && document.querySelectorAll("#mcNav [data-mc]").length === 16 && [...document.querySelectorAll("#mcNav .nav-group")].some((g) => g.textContent === "Operations")));
  // Global Operations: the default Mission Control layout
  check("the command-centre layout: command bar, Core 808 column, tactical map, full-height intelligence feed, status strip under the map", await L.evaluate(() => {
    const g = document.querySelector("#mcView .goc"); if (!g || document.querySelector("#mcView").dataset.section !== "globalops") return false;
    const r = (s) => g.querySelector(s).getBoundingClientRect();
    const bar = r(".goc-cmdbar"), left = r(".goc-left"), centre = r(".goc-centre"), right = r(".goc-right"), strip = r(".goc-bottom");
    return !!g.querySelector(".goc-core-host canvas#core") && left.right <= centre.left + 1 && centre.right <= right.left + 1 && centre.width > left.width * 1.5
      && bar.bottom <= centre.top + 1 && strip.top >= centre.bottom - 1 && right.bottom >= strip.bottom - 2 && strip.right <= right.left + 1
      && g.querySelectorAll(".goc-bottom > .goc-cell").length === 5 && !!g.querySelector(".goc-log[data-b=\"ops\"]") && !!g.querySelector(".leaflet-container")
      && /^\d{6}Z [A-Z]{3} \d{2}$/.test(document.querySelector("#gocDtg").textContent) && /Global operations/i.test(document.querySelector("#gocOpInd").textContent);
  }));
  check("Mission Control navigation is coded and grouped (Command, Operations, Systems)", await L.evaluate(() => ["Command", "Operations", "Systems"].every((t) => [...document.querySelectorAll("#mcNav .nav-group")].some((g) => g.textContent === t)) && document.querySelectorAll("#mcNav .mcn-code").length === 17));
  await L.click('.goc-cell[data-b="flights"] .goc-cell-head');
  check("a status cell expands into its full panel and closes again", await L.evaluate(() => { const c = document.querySelector('.goc-cell[data-b="flights"]'); const b = c.querySelector(".goc-cell-body"); return c.classList.contains("open") && b.getBoundingClientRect().height > 40 && /In view/.test(b.textContent); }) && await L.keyboard.press("Escape").then(() => L.evaluate(() => !document.querySelector(".goc-cell.open"))));
  check("the core panel is prominent (not a logo)", await L.evaluate(() => document.querySelector(".goc-core-host canvas#core").getBoundingClientRect().width >= 150));
  check("Mission Control announces only what initialised", await L.waitForFunction(() => /^Mission Control is online, Sir\. (Global operations interface ready\.|(One service needs|\d services need) attention: .+\.)$/.test(document.querySelector("#mcCaption")?.textContent || ""), null, { timeout: 8000 }).then(() => true, () => false), await L.textContent("#mcCaption"));
  check("aircraft from the flight provider are on the map, privacy-flagged ones excluded", await L.waitForFunction(() => (window.__jarvisGoc?.aircraft || 0) > 0, null, { timeout: 15000 }).then(() => true, () => false));
  check("the events feed lists real items with their source and verification", await L.waitForFunction(() => document.querySelectorAll(".goc-ev").length >= 3 && [...document.querySelectorAll(".goc-ev-status")].every((x) => x.textContent.trim().length > 5), null, { timeout: 15000 }).then(() => true, () => false));
  const tele = await L.waitForFunction(() => /CPU.*\d+% · \d+ cores/.test(document.querySelector("#gocSys")?.textContent || "") && /RAM.*\d+% in use/.test(document.querySelector("#gocSys")?.textContent || ""), null, { timeout: 15000 }).then(() => true, () => false);
  check("system readings are measured values", tele);
  check("GPU usage is not invented", /usage not measurable/.test(await L.textContent("#gocSys")));
  await L.click(".goc-ev .goc-ev-head");
  check("an event opens with dates, location accuracy and a link to the original report", await L.evaluate(() => { const e = document.querySelector(".goc-ev.open"); return !!e && /Retrieved/.test(e.textContent) && /Location accuracy/.test(e.textContent) && !!e.querySelector(".goc-srcs a[href^='https://']"); }));
  await sleep(2500);
  await L.screenshot({ path: path.join(out, "laptop-mission-control.png") });
  const sectionChecks = {
    world: async () => /Dhekelia/.test(await L.textContent(".goc-right")) && await L.evaluate(() => !!document.querySelector("#wxQ") && !!document.querySelector("#gocLayersBtn")),
    events: async () => (await L.locator(".goc-ev").count()) >= 3 && /Natural disaster/.test(await L.textContent(".goc-chips")),
    flights: async () => (await L.locator(".goc-flist button").count()) >= 1,
    overview: async () => { const v = await L.$$eval("#mcView [data-panel]:not([hidden])", (p) => p.map((x) => x.dataset.panel)); return ["core", "overview", "ops", "arch", "diag", "map", "res", "intel", "comms", "act"].every((x) => v.includes(x)) && /\d+%/.test(await L.textContent('[data-panel="res"]')); },
    architecture: async () => (await L.locator('[data-panel="arch"] .mc-tbl tbody tr').count()) >= 10 && (await L.locator('#mcView .mc-node').count()) === 11,
    diagnostics: async () => (await L.locator('[data-panel="diag"] [data-level]').count()) === 9,
    processes: async () => /Windows app, which isn't connected/.test(await L.textContent('[data-panel="procs"]')),
    intelligence: async () => /Research|research/.test(await L.textContent('[data-panel="intel"]')),
    comms: async () => /device/.test(await L.textContent('[data-panel="comms"]')),
    projects: async () => /Website business/.test(await L.textContent('[data-panel="projects"]')),
    personal: async () => /Call the accountant about VAT/.test(await L.textContent('[data-panel="personal"]')),
  };
  for (const [sec, ok] of Object.entries(sectionChecks)) {
    await L.click(`#mcNav [data-mc="${sec}"]`);
    await L.waitForFunction((s) => document.querySelector("#mcView")?.dataset.section === s, sec, { timeout: 5000 }).catch(() => {});
    const good = await (async () => { for (let i = 0; i < 30; i++) { if (await ok().catch(() => false)) return true; await sleep(300); } return false; })();
    check(`Mission Control section “${sec}” shows real data`, good);
  }
  await L.screenshot({ path: path.join(out, "laptop-mission-control-personal.png") });
  // Flight tracking: select an aircraft from the list → the information card shows what's known and says what isn't.
  await L.click('#mcNav [data-mc="flights"]');
  await L.waitForSelector(".goc-flist button", { timeout: 15000 }).catch(() => {});
  await L.click(".goc-flist button");
  check("selecting an aircraft opens its card with ICAO24, freshness and source", await L.waitForFunction(() => { const c = document.querySelector("#gocCard"); return c && !c.hidden && /ICAO24/.test(c.textContent) && /(live|recent|stale)/.test(c.textContent) && /Data source/.test(c.textContent); }, null, { timeout: 10000 }).then(() => true, () => false));
  await L.fill("#gocFQ", "ZZZ999"); await L.click("#gocFSearch .goc-btn");
  check("a flight that can't be found is reported as not visible", await L.waitForFunction(() => /not visible in the available data/.test(document.querySelector("#gocFRes")?.textContent || ""), null, { timeout: 10000 }).then(() => true, () => false), await L.textContent("#gocFRes"));
  await L.fill("#mcSay", "Hide flight tracking"); await L.press("#mcSay", "Enter");
  check("“Hide flight tracking” works by voice/text", await L.waitForFunction(() => document.querySelector("#gocFShow")?.checked === false && /Flight tracking hidden/.test(document.querySelector("#mcCaption")?.textContent || ""), null, { timeout: 10000 }).then(() => true, () => false));
  await L.fill("#mcSay", "Show me aircraft around Cyprus"); await L.press("#mcSay", "Enter");
  check("“Show me aircraft around Cyprus” answers with the real count", await L.waitForFunction(() => /^\d+ aircraft visible over Cyprus, Sir, from (ADSB\.lol|OpenSky Network)\.$/.test(document.querySelector("#mcCaption")?.textContent || ""), null, { timeout: 20000 }).then(() => true, () => false), await L.textContent("#mcCaption"));
  await L.screenshot({ path: path.join(out, "laptop-flight-tracking.png") });
  // ---- Operations inside Mission Control (same core and map; workspaces load on first use)
  const sameShell = () => L.evaluate(() => document.querySelectorAll(".leaflet-container").length === 1 && !!document.querySelector(".goc-core-host canvas#core") && document.querySelectorAll("#mcView").length === 1);
  await L.click('#mcNav [data-mc="op-orbit"]');
  check("Operation Orbit opens inside Mission Control with the same core and map", await L.waitForSelector(".goc-op [data-id]", { timeout: 20000 }).then(() => true, () => false) && await sameShell());
  check("Orbit shows a calculated ISS position with the element epoch", await L.waitForFunction(() => /ISS \(ZARYA\)/.test(document.querySelector("#orbLive")?.textContent || "") && /calculated/i.test(document.querySelector("#orbLive").textContent) && /h old/.test(document.querySelector("#orbLive").textContent), null, { timeout: 15000 }).then(() => true, () => false));
  await L.click('.goc-op [data-tab="weather"]');
  check("Orbit space weather shows the Kp index with its source", await L.waitForFunction(() => /Planetary K index/.test(document.querySelector(".goc-op")?.textContent || "") && /SWPC/.test(document.querySelector(".goc-op").textContent), null, { timeout: 15000 }).then(() => true, () => false));
  await L.click('#mcNav [data-mc="op-blackbox"]');
  await L.waitForSelector("#bbSubject", { timeout: 15000 });
  check("leaving Orbit removes its satellite layer from the shared map", await L.evaluate(() => (window.__jarvisGoc?.hits ?? 0) < 50));
  await L.fill("#bbSubject", "Airbus A350"); await L.click("#bbNew .goc-btn");
  check("Blackbox builds a dossier with numbered sources and labelled interpretation", await L.waitForFunction(() => { const t = document.querySelector(".goc-op")?.textContent || ""; return /Key findings/i.test(t) && /Source fact/i.test(t) && /AI interpretation/i.test(t) && document.querySelectorAll(".bb-sources li").length >= 2; }, null, { timeout: 40000 }).then(() => true, () => false));
  await L.click('#mcNav [data-mc="op-wayfinder"]');
  await L.waitForSelector("#wfDest", { timeout: 15000 });
  await L.fill("#wfDest", "Larnaca"); await L.click("#wfNew .goc-btn");
  check("Wayfinder plans a trip with FCDO advice and nearby airports", await L.waitForFunction(() => /FCDO/.test(document.querySelector(".goc-op")?.textContent || "") && /LCA/.test(document.querySelector(".goc-op").textContent), null, { timeout: 30000 }).then(() => true, () => false));
  await L.click('.goc-op [data-tab="itinerary"]');
  check("the AI-drafted itinerary is labelled as an AI draft", await L.evaluate(() => /AI draft/.test(document.querySelector(".goc-op").textContent)));
  await L.fill("#mcSay", "Open Operation Sentinel"); await L.press("#mcSay", "Enter");
  check("“Open Operation Sentinel” works by voice/text", await L.waitForFunction(() => document.querySelector("#mcView")?.dataset.section === "op-sentinel" && /Operation Sentinel is open/.test(document.querySelector("#mcCaption")?.textContent || ""), null, { timeout: 15000 }).then(() => true, () => false));
  await L.fill("#mcSay", "Show available public city webcams"); await L.press("#mcSay", "Enter");
  check("webcams are listed but not embedded until their live status is verified", await L.waitForFunction(() => document.querySelectorAll(".goc-op [data-cam]").length >= 5 && /not verified/i.test(document.querySelector(".goc-op").textContent) && !document.querySelector(".goc-op iframe"), null, { timeout: 30000 }).then(() => true, () => false));
  await L.fill("#mcSay", "Track the International Space Station"); await L.press("#mcSay", "Enter");
  check("“Track the International Space Station” answers with a calculated position", await L.waitForFunction(() => /International Space Station is over .* calculated from orbital elements/.test(document.querySelector("#mcCaption")?.textContent || ""), null, { timeout: 20000 }).then(() => true, () => false), await L.textContent("#mcCaption"));
  await L.click("#gocSitrep");
  check("the Global Situation Report shows every line with its kind and source", await L.waitForFunction(() => { const b = document.querySelector(".goc-sitrep-box"); return b && b.getBoundingClientRect().height > 200 && document.querySelectorAll(".sitrep-items li").length >= 5 && [...document.querySelectorAll(".sitrep-nat")].every((x) => x.textContent.trim()); }, null, { timeout: 60000 }).then(() => true, () => false));
  await L.screenshot({ path: path.join(out, "laptop-situation-report.png") });
  await L.click("#gocSitrepX");
  await L.fill("#mcSay", "Show system architecture"); await L.press("#mcSay", "Enter");
  check("“Show system architecture” switches section by voice/text", await L.waitForFunction(() => document.querySelector("#mcView")?.dataset.section === "architecture", null, { timeout: 8000 }).then(() => true, () => false));
  await L.fill("#mcSay", "Tell me a long story"); await L.press("#mcSay", "Enter");
  check("conversation works inside Mission Control", await L.waitForFunction(() => /Once upon a time/.test(document.querySelector("#mcCaption")?.textContent || ""), null, { timeout: 15000 }).then(() => true, () => false));
  await post(L, "/api/alarms/test", {});
  check("an alarm still rings over Mission Control", await L.waitForSelector("#alarmOverlay:not([hidden])", { timeout: 8000 }).then(() => true, () => false));
  await L.click("#alarmDismiss");
  check("Mission Control is still active after the alarm", await L.evaluate(() => document.documentElement.classList.contains("mc-active")));
  await L.fill("#mcSay", "JARVIS, deactivate Mission Control"); await L.press("#mcSay", "Enter");
  check("“Deactivate Mission Control” reverses the transformation", await L.waitForSelector("#mcView", { state: "detached", timeout: 30000 }).then(() => true, () => false));
  check("Command Centre is back with its core, normal colours and sidebar", await L.evaluate(() => !!document.querySelector("#view .core-stage canvas#core") && !document.documentElement.classList.contains("mc-mode") && !document.querySelector("#nav").hidden && !document.querySelector("#mcNav")));
  }
  if (on("core")) {
  // ---- 6.7: one persistent core, timed transitions, sounds, interface settings, map workspace
  const coreState = () => L.evaluate(() => new Promise((ok) => { const f0 = window.__jarvisCore?.frames ?? 0; setTimeout(() => { const c = document.querySelectorAll("canvas#core"); ok({ n: c.length, home: !!document.querySelector("#view .core-stage canvas#core"), shown: !!c[0] && c[0].getBoundingClientRect().width > 50 && c[0].checkVisibility(), alive: window.__jarvisCore?.alive ?? 1, drew: (window.__jarvisCore?.frames ?? 0) - f0 }); }, 1200); }));
  const exitRoutes = [
    ["the Exit button", async () => L.click("#mcNav [data-mcexit]")],
    ["the Mission Control button", async () => L.click("#mcBtn")],
    ["the command palette", async () => { await L.keyboard.press("Control+k"); await L.fill("#palInput", "Command Centre"); await sleep(250); await L.keyboard.press("Enter"); }],
    ["the Exit button (again)", async () => L.click("#mcNav [data-mcexit]")],
  ];
  await L.evaluate(async () => { const { api } = await import("/js/api.js"); await api("/api/settings", { method: "PATCH", body: { interface: { activation: "short" } } }); });
  await L.reload(); await L.waitForSelector("#view canvas#core", { timeout: 20000 });
  const coreRuns = [];
  for (const [name, leave] of exitRoutes) {
    await L.evaluate(() => { window.__mcTimeline = []; });
    await L.click("#mcBtn");
    await L.waitForFunction(() => (window.__mcTimeline || []).some((x) => x.stage === 4), null, { timeout: 60000 });
    const enterMs = await L.evaluate(() => { const t = window.__mcTimeline, a = t.find((x) => x.label === "start"), b = t.find((x) => x.label === "interactive"); return a && b ? b.t - a.t : null; });
    const inMc = await L.evaluate(() => document.querySelectorAll("canvas#core").length === 1 && !!document.querySelector(".goc-core-host canvas#core"));
    await leave();
    await L.waitForFunction(() => !document.documentElement.classList.contains("mc-mode") && !document.querySelector("#mcView"), null, { timeout: 30000 });
    const exitMs = await L.evaluate(() => { const t = window.__mcTimeline, a = t.find((x) => x.label === "exit start"), b = t.find((x) => x.label === "exit core home"); return a && b ? b.t - a.t : null; });
    if (!/tab=home|^[^?]*$/.test(L.url()) || !(await L.$("#view .core-stage"))) { await L.click('.sidebar [data-tab="home"] >> nth=0').catch(() => {}); await sleep(600); }
    coreRuns.push({ name, enterMs, exitMs, inMc, ...(await coreState()) });
  }
  check("the same single core moves into Mission Control and back on every route, with no second click", coreRuns.every((r) => r.inMc && r.n === 1 && r.home && r.shown && r.alive === 1 && r.drew > 0), JSON.stringify(coreRuns));
  // The short sequence is planned at about 2.5–2.9 s. On this software-rendered test machine every resize of the core's
  // WebGL canvas (three per activation: Command Centre → sequence centre → panel) stalls 1–2 s while the backlog of
  // unrendered frames is flushed; on a laptop GPU it takes about a millisecond. The limit allows for those stalls.
  check("the short activation is interactive within about 2.5 seconds (plus this test machine's software-rendering stalls)", coreRuns.every((r) => r.enterMs != null && r.enterMs < 7500), coreRuns.map((r) => `${r.enterMs} ms`).join(", "));
  // Skipping the full sequence: Esc goes straight to the reveal; the checks carry on in the background.
  await L.evaluate(async () => { const { api } = await import("/js/api.js"); await api("/api/settings", { method: "PATCH", body: { interface: { activation: "full" } } }); });
  await L.reload(); await L.waitForSelector("#view canvas#core", { timeout: 20000 });
  await L.evaluate(() => { window.__mcTimeline = []; });
  await L.click("#mcBtn");
  await L.waitForSelector(".mcb.title-on", { timeout: 15000 });
  const skipAt = await L.evaluate(() => performance.now());
  await L.keyboard.press("Escape");
  await L.waitForFunction(() => document.documentElement.classList.contains("mc-active") && !document.querySelector(".mcb"), null, { timeout: 30000 });
  const skipMs = await L.evaluate((t) => Math.round(performance.now() - t), skipAt);
  check("Esc skips the activation sequence (Mission Control stays open, the core lands in its panel)", skipMs < 4500 && await L.evaluate(() => !!document.querySelector(".goc-core-host canvas#core") && document.querySelectorAll("canvas#core").length === 1 && document.documentElement.classList.contains("mc-mode")), `${skipMs} ms after Esc`);
  await L.click("#mcNav [data-mcexit]");
  await L.waitForFunction(() => !document.documentElement.classList.contains("mc-mode") && !document.querySelector("#mcView"), null, { timeout: 30000 });
  check("leaving returns the core to the Command Centre within about a second", coreRuns.every((r) => r.exitMs != null && r.exitMs < 1500), coreRuns.map((r) => `${r.exitMs} ms`).join(", "));
  const snd = await L.evaluate(async () => { const m = await import("/js/sounds.js"); return { enter: await m.renderSound("mcEnter", 2.6), exit: await m.renderSound("mcExit", 2), quiet: await m.renderSound("mcEnter", 2.6, { uiVolume: 0.1 }), loud: await m.renderSound("mcEnter", 2.6, { uiVolume: 1 }), reduced: await m.renderSound("mcEnter", 2.6, { reduced: true }) }; });
  check("Mission Control enter and exit sounds are generated on the device and audible", snd.enter.peak > 0.02 && snd.exit.peak > 0.02, JSON.stringify(snd));
  check("the transition sound volume setting changes the level, and reduced sound is quieter", snd.loud.rms > snd.quiet.rms * 4 && snd.reduced.rms < snd.enter.rms, `quiet ${snd.quiet.rms} · loud ${snd.loud.rms} · reduced ${snd.reduced.rms} · full ${snd.enter.rms}`);
  const badSpeed = await L.evaluate(async () => { const { api } = await import("/js/api.js"); try { await api("/api/settings", { method: "PATCH", body: { interface: { transitionSpeed: "warp" } } }); return 200; } catch (e) { return e.status; } });
  check("interface settings are validated", badSpeed === 400, `status ${badSpeed}`);
  // Transitions off: the same checks run, the switch is instant
  await L.goto(`${base}/?tab=settings`); await L.waitForSelector('.tabs [data-s="interface"]', { timeout: 15000 });
  await L.click('.tabs [data-s="interface"]');
  await L.waitForSelector("#ifTrans", { state: "attached", timeout: 10000 });
  await L.click("label:has(#ifTrans)"); await sleep(800);
  const savedOff = await L.evaluate(async () => (await (await fetch("/api/settings")).json()).interface?.transitions === false);
  await L.evaluate(() => { window.__mcTimeline = []; });
  await L.click("#mcBtn");
  await L.waitForFunction(() => document.documentElement.classList.contains("mc-active"), null, { timeout: 30000 });
  const instantMs = await L.evaluate(() => { const t = window.__mcTimeline, a = t.find((x) => x.label === "start"), b = t.find((x) => x.label === "interactive"); return a && b ? b.t - a.t : null; });
  check("Settings → Interface: turning transitions off is saved and makes the switch instant", savedOff && instantMs != null && instantMs < 1500, `${instantMs} ms`);
  // Global Events: the list scrolls to its last item; filters and sources fold away
  await L.waitForSelector(".goc-evlist [data-ev]", { timeout: 30000 }).catch(() => {});
  check("Global Events list has a real scroll area and its last item is reachable", await L.evaluate(async () => { const l = document.querySelector(".goc-evlist"); if (!l || l.clientHeight < 150) return false; l.scrollTop = l.scrollHeight; await new Promise((r) => setTimeout(r, 300)); const last = [...l.children].at(-1).getBoundingClientRect(), box = l.getBoundingClientRect(); return last.bottom <= box.bottom + 2 && document.documentElement.scrollHeight <= innerHeight + 1; }));
  // Filters start open on tall screens and folded on shorter ones; either way they toggle and the list keeps its room.
  const wasOpen = await L.evaluate(() => !document.querySelector(".goc-feed-filters").hidden);
  await L.click("#gocEvFilt");
  const toggled = await L.evaluate((w) => !document.querySelector(".goc-feed-filters").hidden === !w, wasOpen);
  if (wasOpen) await L.click("#gocEvFilt");
  check("event filters open and close without hiding the list", toggled && await L.evaluate(() => !document.querySelector(".goc-feed-filters").hidden && document.querySelector(".goc-evlist").clientHeight > 60));
  if (!wasOpen) await L.click("#gocEvFilt");
  // The shared map: zoom, World Explorer search, selected place, save, click-to-identify
  const z0 = await L.evaluate(() => window.__jarvisGoc?.zoom);
  await L.click(".goc .leaflet-control-zoom-in"); await sleep(900);
  check("the map zooms with its controls", await L.evaluate((z) => window.__jarvisGoc?.zoom > z, z0));
  check("the map's zoom and attribution controls use the dark theme", await L.evaluate(() => { const bg = (s) => getComputedStyle(document.querySelector(s)).backgroundColor; const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] + m[1] + m[2]) / 3; }; return lum(bg(".goc .leaflet-control-zoom-out")) < 60 && lum(bg(".goc .leaflet-control-attribution")) < 60; }));
  await L.click('#mcNav [data-mc="world"]');
  await L.waitForSelector("#wxQ", { timeout: 15000 });
  check("World Explorer is a larger map workspace (no bottom panels)", await L.evaluate(() => getComputedStyle(document.querySelector(".goc-bottom")).display === "none" && document.querySelector(".goc-centre").getBoundingClientRect().height > innerHeight * 0.6));
  await L.fill("#wxQ", "Tokyo"); await L.press("#wxQ", "Enter");
  check("World Explorer search finds a place and shows its weather, country facts and airports", await L.waitForFunction(() => { const t = document.querySelector(".goc-wx-sel")?.textContent || ""; return /Tokyo/.test(t) && /Japan/.test(t) && /Weather/.test(t) && /Airports/.test(t); }, null, { timeout: 20000 }).then(() => true, () => false));
  await L.click("#wxSave");
  check("a searched place can be saved to your places", await L.waitForFunction(() => [...document.querySelectorAll(".goc-wx-side .goc-places [data-fly] b")].some((b) => /Tokyo/.test(b.textContent)), null, { timeout: 10000 }).then(() => true, () => false));
  await L.selectOption("#gocRegion", "europe"); await sleep(1200);
  const mb = await L.locator("#gocMap").boundingBox();
  await L.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2);
  check("clicking the map identifies the country there (offline boundaries)", await L.waitForFunction(() => /Germany|Austria|Czechia|Switzerland|France/.test(document.querySelector(".goc-wx-sel .goc-card-head b")?.textContent || ""), null, { timeout: 10000 }).then(() => true, () => false), await L.evaluate(() => document.querySelector(".goc-wx-sel .goc-card-head b")?.textContent));
  await L.click("#gocExpand"); await sleep(500);
  check("Expand map gives the map the whole workspace and restores it", await L.evaluate(() => document.querySelector(".goc-centre").getBoundingClientRect().width > innerWidth * 0.7) && await L.click("#gocExpand").then(() => L.evaluate(() => !!document.querySelector(".goc-left").offsetWidth)));
  await L.screenshot({ path: path.join(out, "laptop-world-explorer.png") });
  await L.click("#mcNav [data-mcexit]");
  await L.waitForSelector("#mcView", { state: "detached", timeout: 30000 });
  await L.evaluate(async () => { const { api } = await import("/js/api.js"); await api("/api/settings", { method: "PATCH", body: { interface: { transitions: true } } }); });
  await L.goto(base); await L.waitForSelector("#view canvas#core", { timeout: 20000 });
  }
  if (on("voice")) {
  // ---- 6.8: natural conversation and voice
  const conv68 = await L.evaluate(async () => {
    const { conversation } = await import("/js/conversation.js"); const { voice } = await import("/js/voice.js"); const { core } = await import("/js/corestate.js");
    voice.ensureAudio();
    const p = conversation.ask("Tell me a long story", { speak: true });
    const t0 = performance.now();
    while (voice.state !== "speaking" && performance.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 40));
    const firstAudioMs = Math.round(performance.now() - t0);
    await new Promise((r) => setTimeout(r, 900));
    const heard = voice.heard(), clientId = conversation.lastClientId;
    const ts = performance.now(); conversation.interrupt(); const stopMs = Math.round(performance.now() - ts); await p;
    core.fault("test", 500); const faultState = core.state;
    await new Promise((r) => setTimeout(r, 900));
    return { heard, clientId, firstAudioMs, stopMs, stopped: voice.state !== "speaking", faultState, after: core.state };
  });
  check("a spoken reply stops the moment it's interrupted", conv68.stopped && conv68.stopMs < 100 && conv68.heard.length > 3, JSON.stringify(conv68));
  check("JARVIS records how much of an interrupted reply was actually heard", await L.waitForFunction(async (h) => {
    const { api } = await import("/js/api.js");
    const cur = (await api("/api/conversations")).current;
    const msgs = await api(`/api/conversations/${cur}/messages`);
    const m = msgs.filter((x) => x.role === "assistant").at(-1);
    return !!m?.meta && JSON.parse(m.meta).interrupted === true && JSON.parse(m.meta).heard.startsWith(h.slice(0, 12));
  }, conv68.heard, { timeout: 8000, polling: 300 }).then(() => true, () => false), conv68.heard);
  check("the core shows a brief “Fault” state, then recovers", conv68.faultState === "error" && conv68.after !== "error", `${conv68.faultState} → ${conv68.after}`);
  await L.goto(`${base}/?tab=settings`); await L.waitForSelector('.tabs [data-s="conversation"]', { timeout: 15000 });
  await L.click('.tabs [data-s="conversation"]'); await L.waitForSelector("#vprov", { timeout: 10000 });
  const provs = await L.$$eval("#vprov option", (o) => o.map((x) => x.value));
  const sess = await L.evaluate(async () => (await (await import("/js/api.js")).api("/api/session")).ttsProviders);
  check("Settings → Voice offers only the voices that can actually be used here", JSON.stringify(provs) === JSON.stringify(sess) && provs.includes("browser") && provs.includes("auto"), provs.join(", "));
  await L.click('.tabs [data-s="profile"]'); await L.waitForSelector("#pSir", { timeout: 10000 });
  check("Profile & personality has the form-of-address setting", (await L.$$eval("#pSir option", (o) => o.map((x) => x.value))).join() === "never,rarely,occasionally,often");
  await L.goto(base); await L.waitForSelector("#view canvas#core", { timeout: 20000 });
  check("in the browser the microphone chip only appears while the microphone is in use", await L.evaluate(() => document.querySelector("#muteBtn").hidden));
  await L.click("#mcBtn");
  check("the Mission Control button activates it", await L.waitForFunction(() => document.documentElement.classList.contains("mc-active") && !document.querySelector(".mcb"), null, { timeout: 60000 }).then(() => true, () => false));
  // Esc: (while the activation sequence is still on screen it skips the sequence; once it has finished) the first press stops JARVIS speaking (if it is), the next leaves Mission Control.
  await L.keyboard.press("Escape");
  if (!(await L.waitForSelector("#mcView", { state: "detached", timeout: 2500 }).then(() => true, () => false))) await L.keyboard.press("Escape");
  check("Esc leaves Mission Control", await L.waitForSelector("#mcView", { state: "detached", timeout: 30000 }).then(() => true, () => false));
  // Reduced motion: the same stages and checks, without the movement.
  const rm = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", storageState: await lap.storageState() });
  const R = await rm.newPage(); watch(R, "reduced-motion");
  await R.goto(base);
  check("reduced motion: start-up runs its checks with no animation", await enterJarvis(R) && await R.evaluate(() => window.__jarvisBoot.lines.length >= 20));
  await R.evaluate(() => { window.__mcTimeline = []; });
  await R.click("#mcBtn");
  await R.waitForFunction(() => (window.__mcTimeline || []).some((x) => x.stage === 4), null, { timeout: 30000 }).catch(() => {});
  const full = await R.evaluate(() => window.__mcTimeline || []);
  const tl = full.filter((x) => x.stage);
  const moving = await R.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.("#mcView, #mcNav")).map((a) => `${a.constructor.name}:${a.animationName || a.transitionProperty || "js"}@${a.effect.target.id || a.effect.target.className || a.effect.target.outerHTML.slice(0, 80)}`));
  check("reduced motion: the same stages and checks, with no movement", tl.length === 4 && moving.length === 0, `${tl.length >= 4 ? tl[3].t - tl[0].t : "?"} ms · ${full.map((x) => `${x.label || x.stage}@${x.t - full[0].t}`).join(" ")} · moving: ${moving.join(",")}`);
  await rm.close();
  await L.fill("#say", "Run a quick diagnostic"); await L.press("#say", "Enter");
  check("“Run a quick diagnostic” shows the narrated report", await L.waitForSelector("#report .check-card", { timeout: 15000 }).then(() => true, () => false));
  const spoken = await L.textContent("#report");
  check("report's spoken lines name the real checks", /Primary database/.test(spoken) && /Spoken/.test(spoken), spoken.slice(0, 160));
  await L.screenshot({ path: path.join(out, "laptop-diagnostics-narrated.png") });
  check("performance panel shows live measurements", await L.waitForFunction(() => /ms/.test(document.querySelector("#perf")?.textContent || ""), null, { timeout: 8000 }).then(() => true, () => false));
  // ---- Start-up: dedicated initialisation screen with real checks (fresh window = new launch)
  const fresh = await browser.newContext({ viewport: { width: 1600, height: 960 }, storageState: await lap.storageState() });
  const F = await fresh.newPage(); watch(F, "startup");
  await F.goto(base);
  check("launch opens the initialisation screen, not the Command Centre", await F.waitForSelector(".boot2", { timeout: 25000 }).then(() => true, () => false));
  check("the start screen shows the name and the five steps, and no percentage", /SABLE/.test(await F.textContent(".b2-title")) && /Personal Intelligence System/.test(await F.textContent(".b2-sub")) && (await F.locator(".b2-steps li").count()) === 5 && !/%|progressbar/.test(await F.locator(".boot2").innerText()), JSON.stringify([await F.locator(".b2-steps li").count().catch(() => "?"), await F.locator(".boot2").innerText().catch(() => "gone")]));
  await F.waitForFunction(() => window.__jarvisBootReady, null, { timeout: 120000 });
  const boot = await F.evaluate(() => window.__jarvisBoot);
  const want = ["Application runtime", "Operating system", "Hardware", "Database", "Local storage", "Assistant AI", "Voice input", "Speech synthesis", "Microphone", "Background scheduler", "Notification service", "Weather integration", "Calendar integration", "World Explorer", "3D rendering", "Neural core rendering"];
  check("Stage 2: every required system check ran", want.every((w) => boot.lines.some((l) => l.label.startsWith(w))), boot.lines.map((l) => l.label).join(", "));
  const allowed = ["operational", "connected", "degraded", "not_configured", "permission_required", "offline", "failed", "initialising"];
  check("every check has a real status from the allowed set", boot.lines.every((l) => allowed.includes(l.status) && l.detail));
  check("the AI is only 'connected' after a real reply", boot.lines.find((l) => l.label === "Assistant AI")?.status === "connected" && /responded in \d+ ms/.test(boot.lines.find((l) => l.label === "Assistant AI").detail));
  check("the database check really queried it", /schema \d+/.test(boot.lines.find((l) => l.label === "Database").detail), `${boot.lines.find((l) => l.label === "Database").status}: ${boot.lines.find((l) => l.label === "Database").detail}`);
  check("the microphone line distinguishes devices from permission", /microphone|permission/i.test(boot.lines.find((l) => l.label === "Microphone").detail));
  check("the neural core is 'operational' only after a frame was drawn", /first frame after \d+ ms/.test(boot.lines.find((l) => l.label === "Neural core rendering").detail) || boot.lines.find((l) => l.label === "Neural core rendering").status !== "operational");
  const initLabels = ["Initialise AI engine", "Load application configuration", "Load persistent memory", "Restore saved preferences", "Restore pending tasks and reminders", "Initialise voice interface", "Initialise neural energy core", "Prepare the Command Centre"];
  check("Stage 3: AI initialisation restores real state", initLabels.every((w) => boot.lines.some((l) => l.label === w)) && /\d+ facts restored/.test(boot.lines.find((l) => l.label === "Load persistent memory").detail));
  const crit = boot.lines.filter((l) => l.critical && ["failed", "offline"].includes(l.status)).length, bad = boot.lines.filter((l) => !l.critical && ["failed", "offline"].includes(l.status)).length, lim = boot.lines.filter((l) => ["degraded", "permission_required", "initialising"].includes(l.status)).length;
  const expected = crit ? "SABLE couldn't start fully" : bad ? "Ready, with problems to look at" : lim ? "Ready, with some services limited" : "Ready";
  check("Stage 4: the summary matches the actual results", boot.summary === expected, `${boot.summary} (expected ${expected})`);
  check("the five steps each report what their checks found", Object.keys(boot.steps).length === 5 && boot.steps.ai === "Claude ready" && /of 6 ready/.test(boot.steps.services) && /running|working|waiting/i.test(boot.steps.agents), JSON.stringify(boot.steps));
  check("sound is reported honestly (played only with a measured signal)", ["playing", "blocked", "no signal", "unavailable", "off", "deferred", "played after tap"].includes(boot.sound) && (boot.sound !== "playing" || boot.soundLevel > 0), `${boot.sound} · level ${boot.soundLevel}`);
  check("it opens by itself, without reloading, as soon as what it needs is ready", await F.waitForSelector(".boot2", { state: "detached", timeout: 30000 }).then(() => true, () => false) && await F.evaluate(() => performance.getEntriesByType("navigation").length) === 1 && await F.evaluate(() => !!document.querySelector("#view canvas#core")?.__core));
  await F.screenshot({ path: path.join(out, "laptop-startup.png") });
  check("the Command Centre agrees with the start-up result", /SABLE is online\./.test(await F.textContent("#subline")) && (boot.problems.length === 0) === /All available systems are ready/.test(await F.textContent("#subline")), await F.textContent("#subline"));
  await F.click('[data-tab="diagnostics"]');
  check("Diagnostics shows the last start-up report", await F.waitForSelector("text=Last startup", { timeout: 8000 }).then(() => true, () => false));
  await fresh.close();
  // A slow optional service never holds the door shut, and Skip works at any moment.
  const slowly = await browser.newContext({ viewport: { width: 1280, height: 800 }, storageState: await lap.storageState() });
  const W = await slowly.newPage(); watch(W, "startup-slow-service");
  await W.route("**/api/boot/check/weather", async (r) => { await new Promise((ok) => setTimeout(ok, 9000)); await r.continue().catch(() => {}); });
  await W.goto(base); await W.click("#b2Skip");
  check("Skip opens SABLE while a slow service is still connecting", await W.waitForSelector(".boot2", { state: "detached", timeout: 8000 }).then(() => true, () => false) && await W.evaluate(() => !window.__jarvisBootReady && !document.querySelector(".boot2")));
  await slowly.close();
  // With automatic opening off, it waits and says how things stand.
  await L.request.patch(`${base}/api/settings`, { headers: { "x-jarvis": "1" }, data: { startup: { autoOpen: false } } });
  const waits = await browser.newContext({ viewport: { width: 1280, height: 800 }, storageState: await lap.storageState() });
  const H = await waits.newPage(); watch(H, "startup-waits"); await H.goto(base);
  await H.waitForSelector("#b2Go", { timeout: 60000 }); await H.waitForFunction(() => window.__jarvisBootReady, null, { timeout: 60000 }); await H.waitForFunction(() => document.querySelector(".b2-summary")?.textContent === window.__jarvisBoot.summary);
  check("waiting start screen: greeting, real summary, and problems with a way to diagnostics", /Good (morning|afternoon|evening), Sir\./.test(await H.textContent(".b2-greet")) && (await H.evaluate(() => window.__jarvisBoot.problems.length) === 0 || (await H.locator(".b2-problems li").count() > 0 && await H.isVisible("#b2Diag"))));
  await H.screenshot({ path: path.join(out, "laptop-startup-waiting.png") });
  await H.click("#b2Go"); check("and opens when asked", await H.waitForSelector(".boot2", { state: "detached", timeout: 8000 }).then(() => true, () => false));
  await waits.close();
  // Settings → Startup: skip animation + open automatically still runs every check.
  await L.request.patch(`${base}/api/settings`, { headers: { "x-jarvis": "1" }, data: { startup: { skipAnimation: true, autoOpen: true } } });
  const fresh2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, storageState: await lap.storageState() });
  const F2 = await fresh2.newPage(); watch(F2, "startup-skip");
  await F2.goto(base);
  check("skip animation + auto-open: enters by itself after the real checks", await F2.waitForSelector(".boot2", { timeout: 8000 }).then(() => true, () => false) && await F2.waitForSelector(".boot2", { state: "detached", timeout: 120000 }).then(() => true, () => false) && await F2.waitForFunction(() => window.__jarvisBootReady, null, { timeout: 120000 }) && await F2.evaluate(() => window.__jarvisBoot.lines.length >= 24));
  await fresh2.close();
  await L.request.patch(`${base}/api/settings`, { headers: { "x-jarvis": "1" }, data: { startup: { skipAnimation: false, autoOpen: true } } });
  await openNav(L, "settings");
  await L.click('[data-s="startup"]');
  check("Settings has a Startup section with every option", await L.waitForSelector("#stScreen", { timeout: 5000 }).then(() => true, () => false) && (await Promise.all(["#stSkip", "#stFull", "#stAuto", "#stSound", "#stSilent", "#stReduced", "#stVol", "#stTest"].map((x) => L.$(x)))).every(Boolean));
  await L.click('[data-s="performance"]');
  check("Settings has a Performance section (quality, particles, bloom, animation, updates, map)", await L.waitForSelector("#pfQ", { timeout: 5000 }).then(() => true, () => false) && !!(await L.$("#pfP")) && !!(await L.$("#pfB")) && !!(await L.$("#pfU")) && !!(await L.$("#pfM")));
  await L.screenshot({ path: path.join(out, "laptop-settings-performance.png") });
  await openNav(L, "home"); await L.waitForSelector("#core");

  }
} catch (e) {
  check("ui run completed", false, e.stack?.split("\n").slice(0, 3).join(" ") || e.message);
} finally {
  await browser.close(); await srv.stop(); mock.server.close();
}
check("no JavaScript errors in either device", errors.length === 0, errors.slice(0, 6).join(" | "));
fs.writeFileSync(path.join(out, `ui-results${part ? `-${part}` : ""}.json`), JSON.stringify(results, null, 2));
process.exit(results.every((r) => r.ok) ? 0 : 1);
