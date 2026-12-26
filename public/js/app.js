// SABLE client shell: auth, 30-section navigation, system bar, command palette, notification centre, voice HUD,
// alarm overlay, live sync and the Windows-app bridge.
import { applyGraphics } from "./graphics.js";
import { api, onAuthEvent, outboxSize } from "./api.js";
import * as sync from "./sync.js";
import { voice } from "./voice.js";
import { core, STATE_LABEL } from "./corestate.js";
import { offerBar } from "./paid.js";
import { conversation, cleanCommand } from "./conversation.js";
import { mountCore } from "./core.js";
import { mission } from "./mission.js";
import { handleUi, tryMacro } from "./commands.js";
import { runStartup } from "./startup.js";
import { showInstallGuide, offerNotifications, isIOS } from "./iphone.js";
import { $, $$, esc, toast, icon, fmtWhen, debounce, setDisplayTz, formDialog } from "./util.js";

const desktop = window.jarvisDesktop || null;           // present only inside the Windows app
const isPhone = () => matchMedia("(max-width: 900px)").matches;

// ---------------------------------------------------------------- Sections (30)
export const SECTIONS = [
  { group: "Assistant" },
  { id: "home", label: "Home", icon: "house", load: () => import("./views/home.js") },
  { id: "talk", label: "Conversation", icon: "talk", load: () => import("./views/talk.js") },
  { id: "briefings", label: "Briefings", icon: "briefing", load: () => import("./views/briefings.js") },
  { id: "notifications", label: "Notifications", icon: "notifications", load: () => import("./views/notifications.js") },
  { group: "Agents" },
  { id: "agents", label: "Agents", icon: "agents", load: () => import("./views/agents.js") },
  { id: "approvals", label: "Approvals", icon: "approvals", load: () => import("./views/approvals.js") },
  { id: "automations", label: "Automations", icon: "automations", load: () => import("./views/automations.js") },
  { id: "usage", label: "AI & costs", icon: "usage", load: () => import("./views/usage.js") },
  { group: "Business" },
  { id: "opportunities", label: "Opportunity Lab", icon: "opportunity", load: () => import("./views/opportunities.js") },
  { id: "market", label: "Market Intelligence", icon: "globe", load: () => import("./views/market.js") },
  { id: "studio", label: "Creation Studio", icon: "studio", load: () => import("./views/studio.js") },
  { id: "games", label: "Game Studio", icon: "games", load: () => import("./views/games.js") },
  { id: "content", label: "Content Studio", icon: "media", load: () => import("./views/content.js") },
  { id: "revenue", label: "Revenue Centre", icon: "revenue", load: () => import("./views/revenue.js") },
  { id: "business", label: "Customers & invoices", icon: "business", load: () => import("./views/business.js") },
  { id: "trading", label: "Trading Lab", icon: "trend", load: () => import("./views/trading.js") },
  { group: "Planning" },
  { id: "projects", label: "Projects", icon: "projects", load: () => import("./views/projects.js") },
  { id: "tasks", label: "Tasks & Reminders", icon: "tasks", load: () => import("./views/tasks.js") },
  { id: "calendar", label: "Calendar", icon: "calendar", load: () => import("./views/calendar.js") },
  { id: "alarms", label: "Alarm Centre", icon: "alarm", load: () => import("./views/alarms.js") },
  { id: "focus", label: "Focus", icon: "focus", load: () => import("./views/focus.js") },
  { id: "goals", label: "Goals & Habits", icon: "goals", load: () => import("./views/goals.js") },
  { group: "Knowledge" },
  { id: "intelligence", label: "Intelligence", icon: "intel", load: () => import("./views/intelligence.js") },
  { id: "documents", label: "Files", icon: "folder", load: () => import("./views/documents.js") },
  { id: "memory", label: "Memory & Notes", icon: "memory", load: () => import("./views/memory.js") },
  { id: "world", label: "World", icon: "world", load: () => import("./views/world.js") },
  { id: "money", label: "Finance", icon: "money", load: () => import("./views/money.js") },
  { group: "System" },
  { id: "ideas", label: "Ideas", icon: "opportunity", load: () => import("./views/ideas.js") },
  { id: "venture", label: "Business Overview", icon: "business", load: () => import("./views/venture.js") },
  { id: "computer", label: "Applications", icon: "apps", load: () => import("./views/computer.js") },
  { id: "smarthome", label: "Smart Home", icon: "smarthome", load: () => import("./views/smarthome.js") },
  { id: "diagnostics", label: "System", icon: "cpu", load: () => import("./views/diagnostics.js") },
  { id: "settings", label: "Settings", icon: "settings", load: () => import("./views/settings.js") },
];
const VIEWS = Object.fromEntries(SECTIONS.filter((s) => s.id).map((s) => [s.id, s]));
const ALIASES = { agenda: "calendar", finance: "money", intel: "intelligence", research: "intelligence", reminders: "tasks", more: "home" };
// The sidebar: each entry opens an existing section, and its sub-entries open an existing part of one.
// [label, section, params, icon]. Every section in SECTIONS is reachable from here (checked by test/ui-check.js).
export const NAV = [
  { id: "home", label: "Home", icon: "house", to: ["home"] },
  { id: "core", label: "AI Core", icon: "mark", to: ["talk"], subs: [["Conversation", "talk"], ["Agents", "agents"], ["Approvals", "approvals"], ["Briefings", "briefings"], ["Memory & notes", "memory"]] },
  { id: "workspaces", label: "Workspaces", icon: "workspaces", to: ["studio"], subs: [["Creation Studio", "studio"], ["Game Studio", "games"], ["Content Studio", "content"], ["Focus", "focus"], ["World", "world"]] },
  { id: "business", label: "Business", icon: "business", to: ["venture"], subs: [["Business Overview", "venture"], ["Business Projects", "projects", { kind: "business" }], ["Revenue", "revenue"], ["Expenses", "revenue", { view: "expenses" }], ["Opportunities", "opportunities"], ["Business Tasks", "tasks", { cat: "business" }], ["Customers & invoices", "business"]] },
  { id: "projects", label: "Projects", icon: "projects", to: ["projects"] },
  { id: "ideas", label: "Ideas", icon: "opportunity", to: ["ideas"], subs: [["All Ideas", "ideas"], ["Game Ideas", "games", { view: "ideas" }], ["Business Ideas", "opportunities", { view: "ideas" }], ["Video Ideas", "content"], ["Creative Ideas", "projects", { kind: "creative" }], ["Research", "intelligence", { view: "research" }]] },
  { id: "trading", label: "Trading", icon: "trend", to: ["trading"], subs: [["Trading Overview", "trading"], ["Analysis", "trading", { view: "analysis" }], ["Watchlists", "trading", { view: "watch" }], ["Trading Ideas", "trading", { view: "ideas" }], ["Market Research", "market"], ["Trading Journal", "trading", { view: "journal" }], ["Paper Trading", "trading", { view: "paper" }], ["Backtests", "trading", { view: "test" }], ["Price data", "trading", { view: "data" }]] },
  { id: "finance", label: "Finance", icon: "bank", to: ["money"], subs: [["Account Overview", "money"], ["Transactions", "money", { view: "transactions" }], ["Spending", "money", { view: "spending" }], ["Income", "money", { view: "income" }], ["Savings", "money", { view: "savings" }], ["Financial Goals", "money", { view: "goals" }]] },
  { id: "tasks", label: "Tasks", icon: "tasks", to: ["tasks"], subs: [["All tasks", "tasks"], ["Reminders", "tasks", { view: "reminders" }], ["Calendar", "calendar"], ["Alarms", "alarms"], ["Goals & habits", "goals"]] },
  { id: "files", label: "Files", icon: "folder", to: ["documents"] },
  { id: "apps", label: "Applications", icon: "apps", to: ["computer"], subs: [["Computer", "computer"], ["Smart home", "smarthome"]] },
  { id: "automation", label: "Automation", icon: "automations", to: ["automations"] },
  { id: "system", label: "System", icon: "cpu", to: ["diagnostics"], subs: [["Diagnostics", "diagnostics"], ["AI & costs", "usage"], ["Notifications", "notifications"]] },
  { id: "settings", label: "Settings", icon: "settings", to: ["settings"] },
];
const TOPNAV = [["Home", "home", "house"], ["Workspaces", "studio", "workspaces"], ["AI Core", "talk", "mark"], ["Automations", "automations", "automations"], ["Vault", "documents", "shield"]];
const URL_PARAMS = ["id", "view", "kind", "cat"];     // the parts of a section's state that survive a reload or Back
const pick = (p = {}) => Object.fromEntries(URL_PARAMS.filter((k) => p[k] != null && p[k] !== "").map((k) => [k, String(p[k])]));
const MOBILE = ["home", "talk", "agents", "tasks"];
let current = null, currentMod = null, cleanup = null, homeCache = null, diagCache = null;
const badges = { notifications: 0, alarms: 0, talk: 0, approvals: 0 };
let platform = null;                                   // agents, approvals and the emergency stop, from /api/sable/status

export const ctx = {
  session: null, desktop, agent: null, isPhone, core, conversation, SECTIONS,
  get settings() { return ctx.session?.settings || {}; },
  go, toast, refreshBadges,
  caption: (t, user) => listeners.caption.forEach((fn) => fn(t, user)),
  onCaption: (fn) => { listeners.caption.add(fn); return () => listeners.caption.delete(fn); },
  converse: (text, opts = {}) => conversation.ask(text, { speak: opts.speak ?? shouldSpeakTyped(), viaVoice: false }),
  listen: () => startListening("tap"),
  listenOnce: () => startListening("tap"),
  home: () => homeCache,
  diag: () => diagCache,
  platform: () => platform,
  stopAgents, resumeAgents,
  loc: () => null,
  current: () => current,
  handleUi: (cmd, opts) => handleUi(cmd, ctx, opts),
  tryMacro: (text, opts) => tryMacro(text, ctx, opts),
  mission,
};
const listeners = { caption: new Set() };
conversation.ctx = ctx;
// Subtle interface sounds for the conversation (Settings → Interface: sounds on/off, volume, reduced, silent).
async function uiSound(name) {
  const it = ctx.settings?.interface || {};
  if (it.sound === false || it.silent) return;
  const { sounds } = await import("./sounds.js");
  sounds.configureUi({ enabled: true, volume: it.soundVolume ?? 0.5, reduced: !!it.reducedSound });
  if ((await sounds.unlockUi().catch(() => "blocked")) === "playing") sounds[name]?.();
}
conversation.onSessionEnd = () => {
  uiSound("standby"); renderMicChip();
  // Silence ends a conversation: don't leave "Listening…" on screen once the microphone is off.
  if ($("#caption")?.textContent === "Listening…") ctx.caption("I didn't hear anything. Press the microphone to try again, or type.");
};
conversation.onInterrupted = () => uiSound("interrupted");
const shouldSpeakTyped = () => (ctx.settings.voice?.speakReplies ?? true) && (!!desktop || !!voice.cfg.tts);

// ---------------------------------------------------------------- Navigation
const tabBtn = (cls, tab, params, inner, title = "") => `<button class="${cls}" data-tab="${tab}"${params ? ` data-params="${esc(JSON.stringify(params))}"` : ""}${title ? ` title="${esc(title)}"` : ""}>${inner}</button>`;
function buildNav() {
  $("#nav").innerHTML = NAV.map((n) => `<div class="nav-sec" data-sec="${n.id}">
    <div class="nav-row">${tabBtn("nav-btn", n.to[0], n.to[1], `${icon(n.icon)}<span>${esc(n.label)}</span><i class="badge" data-badge="${n.id}" hidden></i>`, n.label)}${n.subs ? `<button class="nav-open" data-open="${n.id}" aria-expanded="false" aria-label="${esc(n.label)} sections">${icon("chevron")}</button>` : ""}</div>
    ${n.subs ? `<div class="nav-subs"><div>${n.subs.map(([l, t, p]) => tabBtn("nav-sub", t, p, `<span>${esc(l)}</span>${p ? "" : `<i class="badge" data-badge="${t}" hidden></i>`}`)).join("")}</div></div>` : ""}</div>`).join("");
  $("#tbNav").innerHTML = TOPNAV.map(([l, t, i]) => tabBtn("", t, null, `${icon(i)}<span>${esc(l)}</span>`)).join("");
  $("#tbLogo").innerHTML = `${icon("mark")}<span>SABLE OS</span>`; $("#tbLogo").onclick = () => go("home");
  $("#mobileNav").innerHTML = MOBILE.map((id) => `<button data-tab="${id}">${icon(VIEWS[id].icon)}<span>${id === "home" ? "Home" : id === "talk" ? "Talk" : VIEWS[id].label.split(" ")[0]}</span><i class="badge" data-badge="${id}" hidden></i></button>`).join("")
    + `<button id="moreBtn">${icon("menu")}<span>More</span><i class="badge" data-badge="more" hidden></i></button>`;
  buildDock();
  $$("[data-tab]").forEach((b) => b.addEventListener("click", () => go(b.dataset.tab, b.dataset.params ? JSON.parse(b.dataset.params) : {})));
  $$("[data-open]").forEach((b) => b.addEventListener("click", () => openSection(b.dataset.open, !b.closest(".nav-sec").classList.contains("open"))));
  const who = ctx.settings.profile || {}, name = who.name || who.preferredName || "";
  $("#sideUser").innerHTML = `<span class="ava">${icon("mark")}</span><span class="txt"><b>${esc(name || "Your profile")}</b><small>SABLE</small></span>`; $("#sideUser").onclick = () => go("settings", { section: "profile" });
  $("#moreBtn").addEventListener("click", () => openPalette({ sectionsOnly: true }));
  // The narrow menu shows only icons. Choosing a group slides it open so that its pages can be chosen too.
  const narrow = () => $("#app").classList.contains("collapsed") || matchMedia("(max-width: 1240px) and (min-width: 901px)").matches, peek = (on) => $("#app").classList.toggle("peek", on);
  $("#nav").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"), sec = e.target.closest(".nav-sec"); if (!b || !narrow()) return; const group = b.classList.contains("nav-btn") && sec.querySelector(".nav-subs"); peek(!!group); if (group) openSection(sec.dataset.sec, true); });
  // The menu may still be sliding open under the pointer. A press on an entry counts even if the entry has moved on by the release.
  let press = null;
  $("#nav").addEventListener("pointerdown", (e) => { const b = e.button === 0 && e.target.closest("[data-tab]"); press = b ? { b, x: e.clientX, y: e.clientY } : null; });
  $("#nav").addEventListener("click", (e) => { const p = press; press = null; if (p && e.detail && !e.target.closest("button") && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) p.b.click(); });
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".sidebar")) peek(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") peek(false); });
  $("#collapse").innerHTML = icon("sidebar");
  $("#collapse").onclick = () => { peek(false); $("#app").classList.toggle("collapsed"); try { localStorage.setItem("jarvis.sidebar", $("#app").classList.contains("collapsed") ? "collapsed" : "expanded"); } catch {} };
  try { if (localStorage.getItem("jarvis.sidebar") === "collapsed") $("#app").classList.add("collapsed"); } catch {}
  const ver = String(ctx.session?.version || desktop?.version || "").replace(/^(\d+\.\d+)\.0(?=$|-)/, "$1").replace(/-rc\.(\d+)$/, " RC$1");   // 7.3.0-rc.1 is too long for the sidebar: 7.3 RC1
  if (ver) $("#sideUser small").textContent = `SABLE ${ver}`;
  $("#version").textContent = ver ? `SABLE v${ver}` : "";
}

/** Unfold one sidebar section (and fold the others, so the sidebar stays short). */
function openSection(id, open) {
  $$(".nav-sec").forEach((x) => { const on = open && x.dataset.sec === id; x.classList.toggle("open", on); x.querySelector("[data-open]")?.setAttribute("aria-expanded", String(on)); });
}
/** Mark where you are: the closest sidebar entry for this section and its parameters, and the section it belongs to. */
function markActive(tab, params) {
  const want = pick(params); let best = null, bestSub = null;
  const score = (t, p) => { if (t !== tab) return -1; const e = Object.entries(p || {}); return e.every(([k, v]) => want[k] === v) ? e.length : -1; };
  for (const n of NAV) {
    const own = score(n.to[0], n.to[1]); if (own >= 0 && (!best || own > best.s)) best = { s: own, id: n.id };
    (n.subs || []).forEach((x, i) => { const s = score(x[1], x[2]) + (n.to[0] === x[1] ? 0.5 : 0); if (score(x[1], x[2]) >= 0 && (!bestSub || s > bestSub.s)) bestSub = { s, id: n.id, i }; });
  }
  const sec = bestSub && (!best || bestSub.s >= best.s) ? bestSub.id : best?.id;
  $$(".nav-sec").forEach((x) => { const on = x.dataset.sec === sec; x.classList.toggle("active", on); $(".nav-btn", x).classList.toggle("active", on); $$(".nav-sub", x).forEach((b, i) => { const at = on && bestSub?.id === sec && bestSub.i === i; b.classList.toggle("active", at); if (at) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }); });
  if (NAV.find((n) => n.id === sec)?.subs && tab !== "talk") openSection(sec, true); else if (tab === "home") openSection("", false);
  $$("#tbNav [data-tab], #mobileNav [data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
}
export async function go(tab, params = {}, { push = true } = {}) {
  if (mission.open) await mission.hide({ instant: true });
  tab = ALIASES[tab] || tab;
  if (!VIEWS[tab]) tab = "home";
  cleanup?.(); cleanup = null;
  current = tab;
  markActive(tab, params);
  document.documentElement.dataset.view = tab;                      // the home desktop and the workspace window are laid out differently
  $("#pageTitle").textContent = VIEWS[tab].label;
  document.title = tab === "home" ? "SABLE" : `${VIEWS[tab].label} · SABLE`;
  if (push) { const u = new URL(location.href); const keep = pick(params); u.search = tab === "home" ? "" : `?${new URLSearchParams({ tab, ...keep })}`; history.pushState({ tab, params: keep }, "", u); }
  const root = $("#view");
  root.innerHTML = '<p class="empty">Loading…</p>'; root.classList.toggle("desk", tab === "home");
  root.style.animation = "none"; void root.offsetWidth; root.style.animation = "";
  try {
    currentMod = await VIEWS[tab].load();
    if (current !== tab) return;
    cleanup = (await currentMod.render(root, ctx, params)) || null;
  } catch (e) {
    console.error(e);
    root.innerHTML = `<div class="panel"><p class="error">${esc(e.message)}</p></div>`;
  }
  closeDrawer();
  updateHud();
  scrollTo({ top: 0 }); root.scrollTo({ top: 0 });
}
addEventListener("popstate", (e) => { if (!ctx.session?.signedIn) return; const t = e.state?.tab || new URL(location.href).searchParams.get("tab") || "home"; go(t, e.state?.params || pick(Object.fromEntries(new URL(location.href).searchParams)), { push: false }); });

// ---------------------------------------------------------------- System bar
function tickClock() {
  const tz = ctx.settings.timezone || undefined;
  const now = new Date();
  const t = now.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  $("#clockTime").innerHTML = `${t.slice(0, 5)}<i>:${t.slice(6, 8)}</i>`;
  $("#clockDate").textContent = now.toLocaleDateString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}
function renderSysbar() {
  const h = homeCache, d = diagCache;
  const w = h?.weather;
  $("#locChip").innerHTML = `${icon("world")}<span>${esc((h?.location?.place || ctx.settings.home?.place || "").split(",")[0])}${w ? ` · ${w.current.temp}${w.unitTemp}` : ""}</span>`;
  const ai = d?.checks?.find((c) => c.name === "ai");
  // Who is answering, always in view: the free AI on this computer, Claude, or nobody.
  const E = ctx.session?.ai || {}, who = E.active === "local" ? ["ok", "Local AI", `Local AI is answering, free, with ${E.model}`] : E.active === "claude" ? [ai?.status === "error" ? "bad" : "paid", "Claude", "Claude is answering. It costs money, and SABLE asks first"] : ["off", "AI off", `${E.localProblem || "No AI is set up"} Open AI & costs`];
  $("#aiChip").innerHTML = `<span class="dot ${who[0]}"></span><span class="txt">${who[1]}</span>`; $("#aiChip").title = who[2]; $("#aiChip").setAttribute("aria-label", who[2]);
  const online = sync.status.online;
  const overall = !online ? "error" : d?.overall || "unknown";
  const issues = d ? (d.counts.error || 0) + (d.counts.warn || 0) : 0;
  $("#sysChip").className = `sys-chip ${overall}${online ? "" : " gone"}`;
  $("#sysChip").innerHTML = `${icon(online ? "wifi" : "offline")}<span class="dot ${overall === "error" ? "bad" : overall}"></span><span class="txt">${!online ? `Offline${outboxSize() ? ` · ${outboxSize()} queued` : ""}` : !d ? "Checking…" : issues ? `${issues} to check` : "All systems"}</span>`;
  const says = ctx.settings.voice?.speakReplies !== false, sb = $("#sayBtn");
  sb.innerHTML = icon(says ? "volume" : "mute"); sb.title = says ? "Spoken replies are on. Click to turn them off" : "Spoken replies are off. Click to turn them on"; sb.setAttribute("aria-label", sb.title); sb.setAttribute("aria-pressed", String(says));
  renderMicChip();
}
$("#sayBtn").addEventListener("click", async () => {
  const on = ctx.settings.voice?.speakReplies === false;
  try { await api("/api/settings", { method: "PATCH", body: { voice: { speakReplies: on } } }); ctx.settings.voice = { ...(ctx.settings.voice || {}), speakReplies: on }; if (!on && voice.state === "speaking") conversation.interrupt(); renderSysbar(); toast(on ? "SABLE will read its replies aloud." : "SABLE will reply in text only."); } catch (e) { toast(e.message); }
});
// This device's own battery, where the browser reports one. A desktop computer has none, so nothing is shown.
navigator.getBattery?.().then((b) => {
  const draw = () => { const c = $("#battChip"), pc = Math.round(b.level * 100); c.hidden = b.charging && b.level === 1; c.innerHTML = `<i style="--p:${pc}%" class="${pc <= 15 && !b.charging ? "low" : ""}"></i>${pc}%`; c.title = `Battery ${pc}%${b.charging ? ", charging" : ""}`; };
  for (const e of ["levelchange", "chargingchange"]) b.addEventListener(e, draw);
  draw();
}).catch(() => {});
// ---------------------------------------------------------------- Dock: seven things people reach for, each one real
function buildDock() {
  const items = [
    ["apps", "Applications", () => openPalette({ sectionsOnly: true })],
    ["search", "Search", () => openPalette()],
    ["folder", "Files", () => go("documents")],
    ["mark", "SABLE Core", async () => { if (current !== "home") await go("home"); startListening("tap"); }],
    ["globe", desktop ? "Browser" : "Web research", async () => { if (!desktop) return go("intelligence", { view: "research" }); try { const r = await api("/api/computer", { method: "POST", body: { action: "open_app", args: { app: "chrome" } } }); toast(r.ok ? "Opening Chrome." : r.error || "The laptop couldn't open Chrome."); } catch (e) { toast(e.message); } }],
    ["media", "Sound", () => go("home", { open: "pMedia" })],
    ["terminal", "Command line", () => openPalette({ command: true })],
  ];
  $("#dock").innerHTML = items.map(([ic, label], i) => `<button data-dock="${i}" class="${ic === "mark" ? "dock-core" : ""}" aria-label="${esc(label)}">${icon(ic)}<span class="tip">${esc(label)}</span></button>`).join("");
  $$("#dock [data-dock]").forEach((b) => b.addEventListener("click", () => items[Number(b.dataset.dock)][2]()));
}
/**
 * The microphone privacy control in the top bar: always says what the microphone is doing.
 * Laptop: wake word / listening / in a conversation / off, and a click mutes or unmutes everything.
 * Phone and browser: shown only while the microphone is in use, and a click ends the conversation.
 */
function renderMicChip() {
  const mb = $("#muteBtn"); if (!mb) return;
  const listening = voice.state === "listening", inConv = !!conversation.session;
  if (desktop && ctx.agent) {
    const muted = !!ctx.agent.muted;
    const label = muted ? "Mic off" : listening ? "Listening" : inConv ? "In conversation" : ctx.agent.wakeWord === "listening" ? "Wake word on" : "Mic";
    mb.hidden = false;
    mb.innerHTML = `${icon(muted ? "micoff" : "mic")}<span class="hide-m">${label}</span>`;
    mb.title = muted ? "Microphone off — click to turn it back on" : `Turn the microphone off (${label.toLowerCase()})`;
  } else {
    mb.hidden = !(listening || inConv);
    mb.innerHTML = `${icon("mic")}<span class="hide-m">${listening ? "Listening" : "In conversation"} · end</span>`;
    mb.title = "End the conversation and stop the microphone";
  }
  mb.classList.toggle("on", listening || inConv);
  mb.classList.toggle("muted", !!(desktop && ctx.agent?.muted));
  mb.setAttribute("aria-label", mb.title);
}
// ---------------------------------------------------------------- Agents, approvals and the emergency stop
async function loadPlatform() { try { platform = await api("/api/sable/status"); } catch { return platform; } renderPlatform(); return platform; }
const platformSoon = debounce(loadPlatform, 120);
function renderPlatform() {
  const p = platform; if (!p) return;
  const busy = p.counts.running + p.counts.queued, ask = p.counts.waiting_input;
  const chip = $("#agentChip"), waiting = p.approvals || ask;
  chip.className = `sys-chip ${waiting ? "wait" : busy ? "busy" : ""}`;
  chip.innerHTML = `${icon(p.approvals ? "approvals" : ask ? "question" : "agents")}<span>${p.approvals ? `${p.approvals}<span class="txt"> to approve</span>` : ask ? `${ask}<span class="txt"> question${ask === 1 ? "" : "s"}</span>` : busy ? `${busy}<span class="txt"> working</span>` : '<span class="txt">Agents idle</span>'}</span>`;
  chip.setAttribute("aria-label", chip.textContent.trim() || "Agents");
  const h = $("#haltBtn"); h.className = `sys-chip ${p.halted ? "on" : ""}`;
  h.innerHTML = `${icon("halt")}<span class="txt">${p.halted ? "Stopped" : "Stop agents"}</span>`;
  h.setAttribute("aria-label", p.halted ? "Agents are stopped. Resume them" : "Emergency stop"); h.setAttribute("aria-pressed", String(!!p.halted));
  const bar = $("#haltBar"); bar.hidden = !p.halted;
  if (p.halted) { bar.innerHTML = `<div><b>Agents are stopped.</b> <span class="muted">No background AI work is running or being charged. Nothing was deleted, and you can still talk to SABLE.</span></div><button class="btn small" id="haltRelease">Resume agents…</button>`; $("#haltRelease").onclick = resumeAgents; }
  badges.approvals = p.approvals; paintBadges();
  core.platform({ phase: p.halted ? null : p.phase, approvals: p.approvals });
}
async function stopAgents() {
  try { const r = await api("/api/agents/stop", { method: "POST", body: {} }); toast(`Agents stopped.${r?.paused ? ` ${r.paused} task${r.paused === 1 ? "" : "s"} paused.` : ""}`, 4000); } catch (e) { toast(`Couldn't stop the agents: ${e.message}`, 8000); }
  loadPlatform();
}
async function resumeAgents() {
  const v = await formDialog("Resume agents", [{ name: "all", label: "Also continue the tasks the stop paused", type: "checkbox", value: true }], { ok: "Resume" });
  if (!v) return;
  try { await api("/api/agents/release", { method: "POST", body: { resumeAll: v.all } }); toast("Agents can work again."); } catch (e) { toast(e.message, 6000); }
  loadPlatform();
}
$("#agentChip").addEventListener("click", () => go(platform?.approvals ? "approvals" : "agents"));
$("#haltBtn").addEventListener("click", () => (platform?.halted ? resumeAgents() : stopAgents()));

async function loadHomeCache() { try { homeCache = await api("/api/home"); renderSysbar(); return homeCache; } catch { return homeCache; } }
async function loadDiag() { try { diagCache = await api("/api/diagnostics"); renderSysbar(); if (current === "home") currentMod?.refresh?.(["health"]); } catch {} return diagCache; }

function paintBadges() {
  // Sidebar groups carry the count of what is inside them.
  for (const [k, v] of Object.entries({ ...badges, more: badges.notifications + badges.alarms + badges.approvals, core: badges.approvals + badges.talk, tasks: badges.alarms, system: badges.notifications })) {
    $$(`[data-badge="${k}"]`).forEach((b) => { b.hidden = !v; b.textContent = v > 99 ? "99+" : v; b.classList.toggle("amber", k === "approvals" || (k === "core" && !!badges.approvals)); });
  }
}
export async function refreshBadges() {
  try {
    const n = await api("/api/notifications?limit=40");
    badges.notifications = n.unread;
    renderNotifList(n.items);
  } catch {}
  paintBadges();
  const bell = $("#bellBtn");
  bell.innerHTML = icon("notifications") + (badges.notifications ? `<i class="badge">${badges.notifications > 99 ? "99+" : badges.notifications}</i>` : "");
}

// ---------------------------------------------------------------- Notification centre
function openDrawer() { $("#drawer").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false"); $("#scrim").hidden = false; refreshBadges(); }
function closeDrawer() { $("#drawer").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); $("#scrim").hidden = true; }
function renderNotifList(items) {
  const el = $("#notifList");
  el.innerHTML = items.length ? items.map((n) => `<li class="notif ${n.read_at ? "" : "unread"}" data-id="${n.id}">
    <div class="spread"><b>${esc(n.title)}</b><span class="pill">${esc(n.kind)}</span></div>
    ${n.body ? `<div class="muted" style="font-size:13px">${esc(n.body)}</div>` : ""}
    <div class="spread"><span class="faint" style="font-size:11.5px">${esc(fmtWhen(n.created_at))}${n.snooze_until ? ` · snoozed until ${esc(fmtWhen(n.snooze_until))}` : ""}</span>
    <span class="acts">${n.url && n.url !== "/" ? '<button class="btn tiny" data-a="open">Open</button>' : ""}${n.read_at ? "" : '<button class="btn tiny ghost" data-a="read">Read</button>'}<button class="btn tiny ghost" data-a="snooze">Snooze</button><button class="btn tiny ghost" data-a="dismiss">Dismiss</button></span></div></li>`).join("")
    : '<li class="empty">No notifications. All quiet, Sir.</li>';
  el.querySelectorAll("[data-a]").forEach((b) => b.onclick = async () => {
    const li = b.closest("[data-id]"), id = li.dataset.id, n = items.find((x) => String(x.id) === id);
    if (b.dataset.a === "open") { await api(`/api/notifications/${id}/read`, { method: "POST" }); const u = new URL(n.url, location.origin); go(u.searchParams.get("tab") || "home", Object.fromEntries(u.searchParams)); }
    if (b.dataset.a === "read") await api(`/api/notifications/${id}/read`, { method: "POST" });
    if (b.dataset.a === "dismiss") await api(`/api/notifications/${id}/dismiss`, { method: "POST" });
    if (b.dataset.a === "snooze") { await api(`/api/notifications/${id}/snooze`, { method: "POST", body: { minutes: 30 } }); toast("Snoozed for 30 minutes."); }
    refreshBadges();
  });
}
$("#bellBtn").addEventListener("click", () => ($("#drawer").classList.contains("open") ? closeDrawer() : openDrawer()));
$("#drawerClose").addEventListener("click", closeDrawer);
$("#scrim").addEventListener("click", closeDrawer);
$("#readAll").addEventListener("click", async () => { await api("/api/notifications/read-all", { method: "POST" }); refreshBadges(); });
$("#dismissAll").addEventListener("click", async () => { await api("/api/notifications/dismiss-all", { method: "POST" }); refreshBadges(); });
$("#notifHistory").addEventListener("click", () => go("notifications"));

// ---------------------------------------------------------------- Command palette (Ctrl+K)
const ACTIONS = [
  { label: "Give an agent a task", icon: "agents", run: () => go("agents", { new: "1" }) },
  { label: "Review approvals", icon: "approvals", run: () => go("approvals") },
  { label: "Find a business opportunity", icon: "opportunity", run: () => go("agents", { new: "1", agent: "business_research" }) },
  { label: "New studio project", icon: "studio", run: () => go("studio", { new: "1" }) },
  { label: "Record income", icon: "revenue", run: () => go("revenue", { new: "income" }) },
  { label: "Stop all agents (emergency stop)", icon: "halt", run: () => stopAgents() },
  { label: "Morning briefing", icon: "briefing", run: () => go("briefings", { run: "morning" }) },
  { label: "Set an alarm", icon: "alarm", run: () => go("alarms", { new: "1" }) },
  { label: "Test the alarm", icon: "alarm", run: () => api("/api/alarms/test", { method: "POST", body: {} }).then(() => toast("Test alarm sent to your laptop.")) },
  { label: "Start a 25-minute focus session", icon: "focus", run: () => api("/api/focus/start", { method: "POST", body: { minutes: 25 } }).then(() => go("focus")) },
  { label: "Add a task", icon: "tasks", run: () => go("tasks", { new: "1" }) },
  { label: "Record spending", icon: "money", run: () => go("money", { record: "1" }) },
  { label: "New note", icon: "memory", run: () => go("memory", { note: "1" }) },
  { label: "Session history", icon: "memory", run: () => go("memory", { history: "1" }) },
  { label: "Set up SABLE on my iPhone", icon: "mic", run: () => (isIOS() && !desktop ? showInstallGuide({ force: true }) : go("settings", { section: "devices" })) },
  { label: "Personal profile (what SABLE knows about you)", icon: "memory", run: () => go("memory") },
  { label: "Run diagnostics", icon: "diagnostics", run: () => go("diagnostics") },
  { label: "Run full system diagnostics (spoken)", icon: "diagnostics", run: () => ctx.handleUi({ kind: "diagnostics", level: "full" }, { speak: shouldSpeakTyped() }) },
  { label: "Mission Control", icon: "cpu", run: () => ctx.handleUi({ kind: "mission", on: !mission.open }, { speak: shouldSpeakTyped() }) },
  { label: "Talk to SABLE", icon: "mic", run: () => startListening("palette") },
  { label: "Stop speaking", icon: "stop", run: () => { conversation.interrupt(); conversation.endSession(); } },
];
let palItems = [], palSel = 0, palSectionsOnly = false, palCommand = false;
function openPalette({ sectionsOnly = false, command = false } = {}) {
  palSectionsOnly = sectionsOnly; palCommand = command; palSel = 0;
  $("#palette").classList.toggle("apps", sectionsOnly); $("#palette").classList.toggle("command", command);
  $("#palInput").placeholder = command ? "Type a command, or ask SABLE to do something…" : sectionsOnly ? "Find an application…" : "Search SABLE or type a command…";
  $("#palInput").value = "";
  drawPalette([]);
  $("#palette").showModal();
  $("#palInput").focus();
}
function drawPalette(remote) {
  const q = $("#palInput").value.trim().toLowerCase();
  const sec = palCommand ? [] : SECTIONS.filter((s) => s.id && (!q || s.label.toLowerCase().includes(q))).map((s) => ({ label: s.label, icon: s.icon, k: "Section", run: () => go(s.id) }));
  const acts = palSectionsOnly && !q ? [] : ACTIONS.filter((a) => !q || a.label.toLowerCase().includes(q)).map((a) => ({ ...a, k: "Action" }));
  const found = remote.map((r) => ({ label: r.title, icon: { task: "tasks", note: "memory", project: "projects", client: "business", event: "calendar", memory: "memory", research: "intel", alarm: "alarm" }[r.type] || "search", k: r.sub, run: () => go(r.tab, { focus: r.id }) }));
  palItems = [...(q ? found : []), ...sec, ...acts];
  if (q.length > 1) palItems.push({ label: `Ask SABLE: “${$("#palInput").value.trim()}”`, icon: "talk", k: "Enter", run: () => { go("home"); ctx.converse($("#palInput").value.trim()); } });
  palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
  $("#palList").innerHTML = palItems.map((it, i) => `<li role="option" class="${i === palSel ? "sel" : ""}" data-i="${i}">${icon(it.icon)}<span>${esc(it.label)}</span><span class="k">${esc(it.k || "")}</span></li>`).join("") || '<li class="empty">Nothing found.</li>';
  $$("#palList [data-i]").forEach((li) => li.onclick = () => runPal(Number(li.dataset.i)));
}
function runPal(i) { const it = palItems[i]; if (!it) return; $("#palette").close(); it.run(); }
const searchRemote = debounce(async () => {
  const q = $("#palInput").value.trim();
  if (q.length < 2) return drawPalette([]);
  try { drawPalette(await api(`/api/search?q=${encodeURIComponent(q)}`)); } catch { drawPalette([]); }
}, 180);
$("#palInput").addEventListener("input", () => { palSel = 0; drawPalette([]); searchRemote(); });
$("#palInput").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); drawPalette([]); searchRemote(); }
  if (e.key === "ArrowUp") { e.preventDefault(); palSel = Math.max(0, palSel - 1); drawPalette([]); searchRemote(); }
  if (e.key === "Enter") { e.preventDefault(); runPal(palSel); }
});
$("#searchBtn").addEventListener("click", () => openPalette());
// Mission Control button (also: "SABLE, activate Mission Control").
$("#mcBtn").innerHTML = `${icon("cpu")}<span class="hide-m">Mission Control</span>`;
// A click while Mission Control is closing reopens it once the close finishes (never needs a second click).
$("#mcBtn").addEventListener("click", () => { if (mission.phase === "activating") return; ctx.handleUi({ kind: "mission", on: mission.phase === "deactivating" ? true : !mission.open }, { speak: shouldSpeakTyped() }); });
$("#searchBtn").innerHTML = icon("search");
$("#gearBtn").innerHTML = icon("settings");
$("#gearBtn").addEventListener("click", () => go("settings"));
$("#sysChip").addEventListener("click", () => go("diagnostics"));
$("#aiChip").addEventListener("click", () => go("usage", { tab: "assistant" }));
ctx.refreshAi = async () => { try { ctx.session = await api("/api/session"); } catch { return; } renderSysbar(); };
/** Paid extras SABLE could do next. Pressing one leads to the question with its price. */
conversation.onStream((ev) => {
  if (ev.type === "start") offerBar(null);
  if (ev.type === "done" && ev.offers?.length) offerBar(ev.offers, async (o) => {
    if (o.path) { try { await api(o.path, { method: "POST", body: o.body }); toast("Started. SABLE will tell you when it is ready."); } catch (e) { toast(e.message, 6000); } }
    else conversation.ask(o.text, { engine: "claude", speak: ctx.settings.voice?.speakReplies !== false });
  });
});
$("#muteBtn").addEventListener("click", () => { if (desktop) desktop.setMuted(!ctx.agent?.muted); else { conversation.interrupt(); conversation.endSession(); renderMicChip(); } });
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (!$("#app").hidden) openPalette(); }
  if (e.key === "Escape") { closeDrawer(); if (voice.state === "speaking") conversation.interrupt(); else if (mission.open && !document.querySelector("dialog[open]")) ctx.handleUi({ kind: "mission", on: false }, { speak: false }); }
});

// ---------------------------------------------------------------- Voice: HUD + core state
let hudCore = null;
voice.onState((s) => { updateHud(); desktop?.voiceState?.(s); renderMicChip(); });
core.on((s) => { updateHud(); document.documentElement.dataset.core = s; });
function updateHud() {
  const hud = $("#hud");
  const show = (voice.state !== "idle" || core.interactive) && current !== "home" && current !== "talk" && !mission.open && !$("#app").hidden;
  hud.hidden = !show;
  if (show && !hudCore) hudCore = mountCore($("#hudCore"), { animation: ctx.settings.appearance?.animation });
  $("#hudState").textContent = STATE_LABEL[core.state] || "";
}
ctx.onCaption((t) => { $("#hudCaption").textContent = t || ""; });
$("#hudStop").addEventListener("click", () => { conversation.interrupt(); conversation.endSession(); });

async function startListening(source) {
  voice.ensureAudio();
  if (voice.state === "speaking" || conversation.session) { conversation.interrupt(); if (conversation.session) return; }
  try { await conversation.startSession({ source }); } catch (e) { toast(e.message); }
}

// ---------------------------------------------------------------- Alarm overlay (browsers/phones; the Windows app rings in its own window)
let ringing = null, alarmAudio = null;
function showAlarm(alarm, speech) {
  if (desktop?.agentRingsAlarms) { core.set("alarm", true); return; }      // the Windows agent has its own full-screen alarm window
  ringing = alarm;
  core.set("alarm", true);
  $("#alarmTime").textContent = new Date().toLocaleTimeString("en-GB", { timeZone: ctx.settings.timezone, hour: "2-digit", minute: "2-digit" });
  $("#alarmLabel").textContent = alarm.label || "Alarm";
  $("#alarmMsg").textContent = speech || alarm.message || "";
  $("#alarmOverlay").hidden = false;
  try {
    alarmAudio = new Audio(String(alarm.sound || "chime").startsWith("custom:") ? `/api/alarms/sounds/${alarm.sound.slice(7)}/file` : `/sounds/${alarm.sound || "chime"}.wav`);
    alarmAudio.loop = true; alarmAudio.volume = Math.min(1, (alarm.volume ?? 80) / 100);
    alarmAudio.play().catch(() => toast("Tap Dismiss or Snooze — the browser blocked the alarm sound until you interact with the page."));
  } catch {}
  navigator.vibrate?.([400, 200, 400, 200, 800]);
  if (speech) setTimeout(() => { if (ringing) voice.speakShort(speech); }, 2500);
}
function hideAlarm() { ringing = null; alarmAudio?.pause(); alarmAudio = null; $("#alarmOverlay").hidden = true; core.set("alarm", false); voice.stop(); }
$("#alarmSnooze").addEventListener("click", async () => { const a = ringing; hideAlarm(); if (a?.id || a?.alarmId) await api(`/api/alarms/${a.id || a.alarmId}/snooze`, { method: "POST", body: {} }).catch(() => {}); });
$("#alarmDismiss").addEventListener("click", async () => { const a = ringing; hideAlarm(); if (a?.id || a?.alarmId) await api(`/api/alarms/${a.id || a.alarmId}/dismiss`, { method: "POST" }).catch(() => {}); });

// ---------------------------------------------------------------- Live events
sync.on("status", () => { core.set("offline", !sync.status.online); renderSysbar(); });
sync.on("changed", (m) => {
  currentMod?.refresh?.(m.entities, ctx);
  mission.refresh(m.entities);
  if (m.entities.some((e) => ["runs", "approvals", "settings"].includes(e))) platformSoon();
  if (m.entities.some((e) => ["notifications", "alarms"].includes(e))) refreshBadges();
  if (m.entities.includes("settings")) reloadSession(); else if (m.entities.includes("ai")) ctx.refreshAi();
  if (m.entities.includes("health")) loadDiag();
});
// Agent progress as it happens. The core shows what the agents are really doing, and briefly acknowledges a finished task.
sync.on("run", (m) => { platformSoon(); if (m.run.status === "completed" && !m.run.parentId) core.completed(m.run.objective); if (m.run.status === "failed" && !m.run.parentId) core.fault(m.run.objective); currentMod?.onRun?.(m.run, ctx); });
sync.on("approval", platformSoon);
sync.on("halt", loadPlatform);
sync.on("reconnected", () => { loadPlatform(); currentMod?.refresh?.(["*"], ctx); refreshBadges(); loadDiag(); loadHomeCache(); });
sync.on("message", (m) => currentMod?.onMessage?.(m.message, ctx));
sync.on("pending", (m) => { toast(`Waiting for your confirmation: ${m.action.summary}`, 6000); refreshBadges(); });
sync.on("notify", (m) => {
  const n = m.notification;
  refreshBadges();
  if (n.kind === "alarm") return;                       // alarms have their own full-screen treatment
  // Focus voice mode: only reminders, events and system faults interrupt; everything else waits in the notification centre.
  if (ctx.settings.personality?.mode === "focus" && !["reminder", "event", "system"].includes(n.kind)) return;
  if (desktop) {
    desktop.notify(n.title, n.body || "");
    const v = ctx.settings.voice || {};
    const speakIt = n.speak && voice.state === "idle" && !conversation.session && (n.kind === "briefing" ? v.speakBriefings !== false : v.speakNotifications !== false);
    if (speakIt && ["reminder", "briefing", "focus", "event", "automation", "habit", "system"].includes(n.kind)) voice.speakShort(n.speak);
  } else if (document.visibilityState === "visible") toast(`${n.title}${n.body ? ` — ${n.body}` : ""}`, 6000);
});
// Interface requests from the AI or a macro, for this device only.
sync.on("ui", (m) => {
  if (m.action === "mission_control_on") mission.show(ctx);
  else if (m.action === "mission_control_off") mission.hide();
  else if (m.action === "goc" && m.cmd) mission.gocCommand(m.cmd).catch((e) => console.error("[goc]", e));
  else if (m.action === "open_section" && m.section) { if (mission.open) mission.hide().then(() => go(m.section)); else go(m.section); }
});
sync.on("alarm.ringing", (m) => showAlarm(m.alarm, m.speech));
sync.on("alarm.test", (m) => showAlarm({ ...m.alarm, label: "Test alarm" }, m.speech));
sync.on("alarm.snoozed", (m) => { if (!ringing || (ringing.id || ringing.alarmId) === m.id) hideAlarm(); });
sync.on("alarm.dismissed", (m) => { if (!ringing || (ringing.id || ringing.alarmId) === m.id || ringing.test) hideAlarm(); });
// Allowlisted computer actions. Newer Windows apps run these in their background agent; older ones here.
sync.on("computer.request", async (m) => {
  if (desktop?.agentHandlesComputer) return;
  if (!desktop) return;
  try { const result = await desktop.runAction(m.action, m.args); sync.sendWs({ type: "computer.result", id: m.id, ok: true, result }); }
  catch (e) { sync.sendWs({ type: "computer.result", id: m.id, ok: false, error: e.message }); }
});

// ---------------------------------------------------------------- Dimensional UI: parallax background + tilting panels
let raf = 0, lastPtr = null;
addEventListener("pointermove", (e) => {
  lastPtr = e;
  if (raf || document.documentElement.classList.contains("reduce-motion")) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    const x = (lastPtr.clientX / innerWidth - 0.5) * 2, y = (lastPtr.clientY / innerHeight - 0.5) * 2;
    document.documentElement.style.setProperty("--px", (-x).toFixed(3));
    document.documentElement.style.setProperty("--py", (-y).toFixed(3));
    const t = lastPtr.target.closest?.(".tilt");
    $$(".tilt[style*='--rx']").forEach((el) => { if (el !== t) { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); } });
    if (t) { const r = t.getBoundingClientRect(); t.style.setProperty("--ry", (((lastPtr.clientX - r.left) / r.width - 0.5) * 5).toFixed(2)); t.style.setProperty("--rx", ((0.5 - (lastPtr.clientY - r.top) / r.height) * 5).toFixed(2)); }
  });
}, { passive: true });
// Idle mode: after 15 s without input (or 3 s after switching to another window) while SABLE is idle, decorative
// animations pause — every animated frame re-composites all the blurred glass panels. Any activity resumes them.
let idleTimer = 0;
function wake() {
  document.documentElement.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(goIdle, document.hasFocus() ? 15_000 : 3000);
}
function goIdle() {
  if (voice.state !== "idle" || core.state !== "idle" || conversation.session) return wake();
  document.documentElement.classList.add("idle");
}
for (const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "focus"]) addEventListener(ev, wake, { passive: true });
addEventListener("blur", () => { clearTimeout(idleTimer); idleTimer = setTimeout(goIdle, 3000); });
core.on(() => { if (core.state !== "idle") wake(); });
wake();
function applyAppearance() {
  const a = ctx.settings.appearance || {};
  document.documentElement.classList.toggle("reduce-motion", a.animation === "off" || a.animation === "reduced" || !!a.reduceMotion);
  applyGraphics(ctx.settings);
}

// ---------------------------------------------------------------- Desktop bridge
function wireDesktop() {
  if (!desktop) return;
  desktop.onStatus((s) => { ctx.agent = s; sync.sendWs({ type: "agent.status", status: s }); renderSysbar(); });
  // Wake word heard. If the laptop is already recording the command (it always is in newer versions), just show it.
  desktop.onWake((w) => {
    // "Wait"/"Hold on" heard while SABLE talks: ignore it if SABLE itself was just saying a similar word (its own
    // voice coming back through the speakers), otherwise stop at once and listen.
    if (w?.interruptWord && /\b(wait|weight|await|hold)/i.test(`${voice.lastSpoken || ""} ${voice.currentText}`)) { ignoreWakeAudio = true; return; }
    if (current !== "talk") go("home");
    if (!w?.capture) return startListening("wake");
    if (voice.state === "speaking" || conversation.session) conversation.interrupt();    // barge-in
    voice.chime(); voice.setState("listening"); ctx.caption("Listening…", true);
  });
  desktop.onWakeAudio?.(async (wav) => {
    if (ignoreWakeAudio) { ignoreWakeAudio = false; return; }
    if (!wav) { if (!conversation.session) { voice.setState("idle"); ctx.caption(""); } return; }
    try {
      const command = await conversation.transcribe(wav);
      if (!command) { ctx.caption(`Yes, ${ctx.settings.profile?.title || "Sir"}?`); if (!conversation.session) conversation.startSession({ source: "wake" }); return; }
      if (conversation.session) conversation.inject(command);
      else conversation.startSession({ source: "wake", first: command });
    } catch (e) { voice.setState("idle"); ctx.caption(e.message); toast(e.message, 6000); }
  });
  desktop.onCaptureProgress?.(async (wav) => {
    if (voice.state !== "listening" || partialBusy) return;
    partialBusy = true;
    try { const { text } = await api("/api/transcribe", { method: "POST", raw: new Blob([wav], { type: "audio/wav" }), headers: { "content-type": "audio/wav", "x-partial": "1" } }); const t = cleanCommand(text); if (t && voice.state === "listening") ctx.caption(t, true); } catch {}
    partialBusy = false;
  });
  desktop.onLevel?.((l) => core.pushExternalLevel(l));
  desktop.onPushToTalk(() => startListening("ptt"));
  desktop.onNavigate?.((tab) => go(tab));
  desktop.onAlarm?.((a) => { core.set("alarm", !!a?.ringing); });
  sync.on("reconnected", () => desktop.getStatus().then((s) => { ctx.agent = s; sync.sendWs({ type: "agent.status", status: s }); renderSysbar(); }));
  desktop.signedIn?.(true);
}
let partialBusy = false, ignoreWakeAudio = false;

// ---------------------------------------------------------------- Push (iPhone home-screen app, browsers)
export async function ensurePushSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) api("/api/push/subscribe", { method: "POST", body: sub.toJSON() }).catch(() => {});
}

// ---------------------------------------------------------------- Auth screens
let authMode = "login", authCore = null;
function showAuth(mode, { pairCode } = {}) {
  authMode = mode;
  $("#app").hidden = true; $("#hud").hidden = true; $("#auth").hidden = false;
  const titles = { setup: ["Welcome, Sir", "First-time setup. Enter the setup code shown in the server log, then choose a password."], login: ["SABLE", "Sign in to continue."], recover: ["Reset your password", "Enter one of the recovery codes you saved. Each code works once, and using one signs out every other device."], pair: ["Pair this device", "Scan the QR code on a signed-in device, or type its pairing code."] };
  $("#authTitle").textContent = titles[mode][0];
  $("#authLead").textContent = titles[mode][1];
  $("#codeField").hidden = mode !== "setup";
  $("#pairField").hidden = mode !== "pair";
  $("#pwField").hidden = mode === "pair";
  $("#recField").hidden = mode !== "recover"; $("#devField").hidden = mode === "recover"; $("#authRecover").hidden = mode !== "login"; $("#authErr").textContent = "";
  $("#pwField > span").textContent = mode === "recover" ? "New password" : "Password";
  $("#pw2Field").hidden = mode !== "setup" && mode !== "recover";
  $("#authPw").autocomplete = mode === "setup" || mode === "recover" ? "new-password" : "current-password";
  $("#authSubmit").textContent = { setup: "Create account", login: "Sign in", pair: "Pair device", recover: "Set new password" }[mode];
  $("#authPairToggle").hidden = mode === "setup";
  $("#authPairToggle").textContent = mode === "pair" || mode === "recover" ? "Sign in with password instead" : "Pair with a code instead";
  if (desktop && !$("#authDevice").value) $("#authDevice").value = "Windows laptop";
  if (mode === "setup" && desktop?.mode === "local") {
    desktop.setupCode().then((c) => { if (c) { $("#authCode").value = c; $("#codeField").hidden = true; $("#authLead").textContent = "SABLE runs on this laptop. Choose a password to protect it (you'll use it if you ever sign in from a browser)."; } });
  }
  if (pairCode) $("#authPair").dataset.full = pairCode;
  if (!authCore) authCore = mountCore($("#authCore"));
}
$("#authPairToggle").addEventListener("click", () => showAuth(authMode === "login" ? "pair" : "login"));
$("#authRecover").addEventListener("click", () => showAuth("recover"));
$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#authErr").textContent = "";
  const deviceName = $("#authDevice").value.trim() || undefined;
  try {
    if (authMode === "setup") {
      if ($("#authPw").value !== $("#authPw2").value) throw new Error("The passwords don't match.");
      await api("/api/setup", { method: "POST", body: { code: $("#authCode").value.trim(), password: $("#authPw").value, deviceName } });
    } else if (authMode === "recover") {
      if ($("#authPw").value !== $("#authPw2").value) throw new Error("The passwords don't match.");
      await api("/api/recover", { method: "POST", body: { code: $("#authRec").value.trim(), password: $("#authPw").value } });
      $("#authRec").value = "";
    } else if (authMode === "pair") {
      const full = $("#authPair").dataset.full;
      await api("/api/pair/redeem", { method: "POST", body: full ? { code: full, deviceName } : { shortCode: $("#authPair").value, deviceName } });
      history.replaceState(null, "", "/");
    } else {
      await api("/api/login", { method: "POST", body: { password: $("#authPw").value, deviceName } });
    }
    $("#authPw").value = $("#authPw2").value = "";
    await start();
  } catch (err) { $("#authErr").textContent = err.message; }
});
onAuthEvent((ev) => { if (ev === "unauthorized") { sync.disconnect(); desktop?.signedIn?.(false); boot(); } });

async function reloadSession() {
  try {
    ctx.session = await api("/api/session");
    setDisplayTz(ctx.session.settings?.timezone);
    const v = ctx.session.settings?.voice || {};
    voice.configure({ tts: ctx.session.tts, stt: ctx.session.stt, rate: v.rate || 1, voiceName: v.voiceName || "", speed: v.speed || 1, volume: v.volume ?? 1, pronunciations: v.pronunciations || [] });
    applyAppearance();
  } catch {}
}

// ---------------------------------------------------------------- Boot
async function start() {
  await reloadSession();
  if (!ctx.session?.signedIn) return boot();
  authCore?.destroy?.(); authCore = null;
  // Start-up (once per app launch / window): a dedicated initialisation screen driven by real checks, while the
  // Command Centre is built underneath. Settings → Startup controls it; "Off" still runs every check.
  let firstBoot = false;
  try { firstBoot = !sessionStorage.getItem("jarvis.booted"); sessionStorage.setItem("jarvis.booted", "1"); } catch {}
  let viewDone; const viewReady = new Promise((r) => (viewDone = r));
  const startup = firstBoot ? runStartup(ctx, { view: viewReady, core: () => coreReady() }) : null;
  $("#auth").hidden = true; $("#app").hidden = false;
  buildNav();
  core.set("offline", false);
  sync.connect();
  wireDesktop();
  tickClock(); setInterval(tickClock, 1000);
  ensurePushSubscription().catch(() => {});
  loadDiag();
  loadHomeCache(); refreshBadges(); loadPlatform();
  // Background refresh of the system bar (Settings → Performance → background updates: reduced halves the rate).
  const slow = ctx.settings.appearance?.updates === "reduced" ? 2 : 1;
  setInterval(loadHomeCache, 10 * 60_000 * slow);
  setInterval(loadDiag, 60_000 * slow);
  setInterval(loadPlatform, 60_000 * slow);
  const u = new URL(location.href);
  const tab = u.searchParams.get("tab") || "home";
  const params = Object.fromEntries(u.searchParams);
  history.replaceState({ tab }, "", tab === "home" ? "/" : `/?tab=${ALIASES[tab] || tab}`);
  const view = go(tab, params, { push: false });
  view.then(viewDone, viewDone);
  await view;
  if (startup) {
    const r = await startup;
    if (r?.goTo) go(r.goTo);
    afterStartup(r);
  }
  // iPhone: guide the Home Screen install in Safari; once installed, offer notifications (a tap is required).
  if (!desktop && isIOS()) setTimeout(() => { showInstallGuide() || offerNotifications(ctx); }, 900);
}
/** The neural core is "ready" only once it has drawn a frame: the Command Centre's own core, or a test mount. */
async function coreReady() {
  const { warmCore } = await import("./corehost.js");
  const c = await warmCore(ctx.settings);
  return { kind: c.kind, tier: c.tier || "2d", ...(await c.firstFrame) };
}
/** Entering SABLE: wake the core, say hello, and surface problems the start-up found. */
function afterStartup(r) {
  const c = document.querySelector("#core")?.__core;
  c?.pulse?.(1.4);
  // Slower services may still be connecting: say how it went once they have answered.
  r?.finished?.then((v) => {
    const t = ctx.settings.profile?.title || "Sir", n = v.problems.length;
    ctx.caption(!ctx.session?.brain ? `No AI is set up yet, ${t}. Open AI & costs for the free one.` : n ? `${v.summary}. ${n} item${n === 1 ? "" : "s"} listed in Diagnostics, ${t}.` : `All available systems are online, ${t}.`);
    loadDiag();
    if (!v.problems.some((p) => p.critical) && ctx.settings.startup?.screen !== "off" || !n) return;
    const b = $("#banner"); b.innerHTML = `${esc(v.summary)}: ${esc(v.problems.map((p) => p.label).join(", "))}. <button class="btn tiny" id="bannerDiag">Diagnostics</button> <button class="x" id="bannerX" aria-label="Dismiss">×</button>`; b.hidden = false;
    $("#bannerDiag").onclick = () => { b.hidden = true; go("diagnostics"); }; $("#bannerX").onclick = () => { b.hidden = true; };
  }).catch(() => {});
}
function partOfDayLocal() { const h = Number(new Date().toLocaleString("en-GB", { timeZone: ctx.settings.timezone, hour: "2-digit", hour12: false })); return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"; }

async function boot() {
  let s;
  try { s = await api("/api/session"); }
  catch (e) { document.body.insertAdjacentHTML("beforeend", `<p class="error" style="position:fixed;top:20px;left:20px;z-index:99">Can't reach SABLE: ${esc(e.message)}</p>`); return; }
  ctx.session = s;
  if (location.pathname === "/pair" && location.hash.length > 10 && !s.signedIn) {
    showAuth("pair", { pairCode: location.hash.slice(1) });
    $("#authPair").value = "From QR code";
    $("#authPair").readOnly = true;
    return;
  }
  if (!s.setupComplete) return showAuth("setup");
  if (!s.signedIn) return showAuth("login");
  return start();
}

if ("serviceWorker" in navigator && !desktop) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "navigate") { const u = new URL(e.data.url); go(u.searchParams.get("tab") || "home", Object.fromEntries(u.searchParams)); }
  });
}
// Offline is an expected state, not an error: keep refresh failures quiet and show the status instead.
addEventListener("unhandledrejection", (e) => { if (e.reason?.status === 0) { e.preventDefault(); renderSysbar(); } });
boot();
