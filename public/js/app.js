// SABLE OS client shell (the SABLE engine underneath): auth, navigation, environments, system bar, command palette, notification centre, voice HUD,
// alarm overlay, live sync and the Windows-app bridge.
import { api, onAuthEvent, outboxSize } from "./api.js";
import * as sync from "./sync.js";
import { voice } from "./voice.js";
import { core, STATE_LABEL } from "./corestate.js";
import { conversation, cleanCommand } from "./conversation.js";
import { mountCore } from "./core.js";
import { mission } from "./mission.js";
import { handleUi, tryMacro } from "./commands.js";
import { runStartup } from "./startup.js";
import { showInstallGuide, offerNotifications, isIOS } from "./iphone.js";
import { $, $$, esc, toast, icon, fmtWhen, debounce, setDisplayTz } from "./util.js";
import { setRoom, roomFor, prefetch } from "./sable/env.js";
import { leave, enter } from "./sable/motion.js";
import { applyGlass, watch as watchFrames } from "./smooth.js";

const desktop = window.jarvisDesktop || null;           // present only inside the Windows app
const isPhone = () => matchMedia("(max-width: 900px)").matches;

// ---------------------------------------------------------------- Sections
// SABLE OS: nine primary places (sidebar), then every other section under "More". Nothing was removed — the
// Command Centre became Home, Conversation became the AI Core, Documents became Files, and Business (clients,
// proposals, invoices) sits beside the new Business Lab.
export const SECTIONS = [
  { group: "SABLE", primary: true },
  { id: "home", label: "Home", icon: "home", load: () => import("./views/home.js") },
  { id: "talk", label: "AI Core", icon: "sable", load: () => import("./views/talk.js") },
  { id: "documents", label: "Files", icon: "folder", load: () => import("./views/documents.js") },
  { id: "bizlab", label: "Business Lab", icon: "bulb", ws: true, load: () => import("./views/bizlab.js") },
  { id: "game", label: "Game Studio", icon: "game", ws: true, load: () => import("./views/game.js") },
  { id: "content", label: "Content Studio", icon: "film", ws: true, load: () => import("./views/content.js") },
  { id: "trading", label: "Trading Lab", icon: "chart", ws: true, load: () => import("./views/trading.js") },
  { id: "projects", label: "Projects", icon: "projects", ws: true, load: () => import("./views/projects.js") },
  { id: "settings", label: "Settings", icon: "settings", load: () => import("./views/settings.js") },
  { group: "More" },
  { id: "calendar", label: "Calendar", icon: "calendar", load: () => import("./views/calendar.js") },
  { id: "tasks", label: "Tasks & Reminders", icon: "tasks", load: () => import("./views/tasks.js") },
  { id: "alarms", label: "Alarm Centre", icon: "alarm", load: () => import("./views/alarms.js") },
  { id: "briefings", label: "Briefings", icon: "briefing", load: () => import("./views/briefings.js") },
  { id: "notifications", label: "Notifications", icon: "notifications", load: () => import("./views/notifications.js") },
  { id: "focus", label: "Focus", icon: "focus", load: () => import("./views/focus.js") },
  { id: "goals", label: "Goals & Habits", icon: "goals", load: () => import("./views/goals.js") },
  { id: "business", label: "Clients & Invoices", icon: "business", load: () => import("./views/business.js") },
  { id: "money", label: "Money", icon: "money", load: () => import("./views/money.js") },
  { id: "intelligence", label: "Intelligence", icon: "intel", load: () => import("./views/intelligence.js") },
  { id: "memory", label: "Memory & Notes", icon: "memory", load: () => import("./views/memory.js") },
  { id: "world", label: "World", icon: "world", load: () => import("./views/world.js") },
  { id: "automations", label: "Automations", icon: "automations", load: () => import("./views/automations.js") },
  { id: "computer", label: "Computer", icon: "computer", load: () => import("./views/computer.js") },
  { id: "smarthome", label: "Smart Home", icon: "smarthome", load: () => import("./views/smarthome.js") },
  { id: "diagnostics", label: "Diagnostics", icon: "diagnostics", load: () => import("./views/diagnostics.js") },
];
const VIEWS = Object.fromEntries(SECTIONS.filter((s) => s.id).map((s) => [s.id, s]));
const ALIASES = { ai: "talk", core: "talk", conversation: "talk", files: "documents", lab: "bizlab", "business-lab": "bizlab", studio: "content", trade: "trading", markets: "trading", agenda: "calendar", finance: "money", intel: "intelligence", research: "intelligence", ideas: "intelligence", reminders: "tasks", more: "home" };
const MOBILE = ["home", "talk", "alarms", "calendar"];
let current = null, currentMod = null, cleanup = null, homeCache = null, diagCache = null;
const badges = { notifications: 0, alarms: 0, talk: 0 };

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
conversation.onSessionEnd = () => { uiSound("standby"); renderMicChip(); };
conversation.onInterrupted = () => uiSound("interrupted");
const shouldSpeakTyped = () => (ctx.settings.voice?.speakReplies ?? true) && (!!desktop || !!voice.cfg.tts);

// ---------------------------------------------------------------- Navigation
const WS = ["bizlab", "content", "game", "trading"];
const TOP_TABS = [["home", "Home"], ["ws", "Workspaces"], ["talk", "AI Core"], ["projects", "Projects"]];
const DOCK = [
  ["mic", "Speak to SABLE", () => startListening("dock")],
  ["search", "Search", () => openPalette()],
  ["calendar", "Calendar", () => go("calendar")],
  ["tasks", "Tasks", () => go("tasks")],
  ["alarm", "Alarms", () => go("alarms")],
  ["projects", "Projects", () => go("projects")],
  ["documents", "Files", () => go("documents")],
  ["diagnostics", "System", () => go("diagnostics")],
  ["cpu", "Mission Control", () => ctx.handleUi({ kind: "mission", on: true }, { speak: shouldSpeakTyped() })],
  ["settings", "Settings", () => go("settings")],
];
const navBtn = (s) => `<button class="nav-btn" data-tab="${s.id}" title="${esc(s.label)}">${icon(s.icon)}<span>${esc(s.label)}</span><i class="badge" data-badge="${s.id}" hidden></i></button>`;
function buildNav() {
  const more = SECTIONS.findIndex((s) => s.group === "More");
  const primary = SECTIONS.slice(1, more), rest = SECTIONS.slice(more + 1);
  let moreOpen = false; try { moreOpen = localStorage.getItem("sable.more") === "open"; } catch {}
  $("#nav").innerHTML = primary.map(navBtn).join("")
    + `<button class="nav-group nav-more" id="navMore" aria-expanded="${moreOpen}" aria-controls="navRest">${icon("chevron")}<span>More</span></button>`
    + `<div class="nav-rest" id="navRest" ${moreOpen ? "" : "hidden"}>${rest.map(navBtn).join("")}</div>`;
  $("#navMore").onclick = () => setMore($("#navRest").hidden);
  $("#mobileNav").innerHTML = MOBILE.map((id) => `<button data-tab="${id}">${icon(VIEWS[id].icon)}<span>${id === "home" ? "Home" : id === "talk" ? "AI" : VIEWS[id].label.split(" ")[0]}</span><i class="badge" data-badge="${id}" hidden></i></button>`).join("")
    + `<button id="moreBtn">${icon("menu")}<span>More</span><i class="badge" data-badge="more" hidden></i></button>`;
  $("#topTabs").innerHTML = TOP_TABS.map(([id, l]) => id === "ws"
    ? `<button class="tt" id="wsBtn" data-top="ws" aria-haspopup="menu" aria-expanded="false">${esc(l)}${icon("chevron", "tt-caret")}</button>`
    : `<button class="tt" data-top="${id}" data-tab="${id}">${esc(l)}</button>`).join("") + '<i class="tt-ink" aria-hidden="true"></i>';
  $("#wsMenu").innerHTML = [...WS, "projects"].map((id) => `<button role="menuitem" class="ws-item" data-tab="${id}" data-ws="${id}">${icon(VIEWS[id].icon)}<span><b>${esc(VIEWS[id].label)}</b><small>${esc(WS_BLURB[id])}</small></span></button>`).join("")
    + `<button role="menuitem" class="ws-item all" id="wsAll">${icon("grid")}<span><b>All sections</b><small>Everything else in SABLE</small></span></button>`;
  $("#dock").innerHTML = DOCK.map(([ic, l], i) => `<button class="dock-btn" data-dock="${i}" title="${esc(l)}" aria-label="${esc(l)}">${icon(ic)}</button>`).join("");
  $$("[data-dock]").forEach((b) => b.addEventListener("click", () => DOCK[Number(b.dataset.dock)][2]()));
  $$("[data-tab]").forEach((b) => {
    b.addEventListener("click", () => { closeWsMenu(); go(b.dataset.tab); });
    b.addEventListener("pointerenter", () => prefetch(b.dataset.tab), { passive: true });
  });
  $("#wsBtn").addEventListener("click", (e) => { e.stopPropagation(); $("#wsMenu").hidden ? openWsMenu() : closeWsMenu(); });
  $("#wsAll").addEventListener("click", () => { closeWsMenu(); openPalette({ sectionsOnly: true }); });
  $("#brand").onclick = () => go("home");
  $("#moreBtn").addEventListener("click", () => openPalette({ sectionsOnly: true }));
  $("#collapse").innerHTML = icon("sidebar");
  $("#collapse").onclick = () => { $("#app").classList.toggle("collapsed"); try { localStorage.setItem("jarvis.sidebar", $("#app").classList.contains("collapsed") ? "collapsed" : "expanded"); } catch {} };
  try { if (localStorage.getItem("jarvis.sidebar") === "collapsed") $("#app").classList.add("collapsed"); } catch {}
  const ver = ctx.session?.version || desktop?.version || "";
  $("#version").textContent = ver ? `SABLE OS v${String(ver).replace(/^(\d+\.\d+)\.0$/, "$1")}` : "";
}
const WS_BLURB = { bizlab: "Opportunities, research and plans", content: "Ideas, scripts and production", game: "Concepts, design documents and code", trading: "Markets, charts and analysis", projects: "Everything you're building" };
function setMore(open) {
  $("#navRest").hidden = !open; $("#navMore").setAttribute("aria-expanded", String(open));
  try { localStorage.setItem("sable.more", open ? "open" : "closed"); } catch {}
}
function openWsMenu() {
  const m = $("#wsMenu"), b = $("#wsBtn").getBoundingClientRect();
  m.style.left = `${Math.max(12, Math.min(innerWidth - 332, b.left + b.width / 2 - 160))}px`; m.style.top = `${b.bottom + 10}px`;
  m.hidden = false; $("#wsBtn").setAttribute("aria-expanded", "true");
  m.animate?.([{ opacity: 0, transform: "translateY(-6px) scale(.98)", filter: "blur(6px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 260, easing: "cubic-bezier(.2,.9,.25,1.05)" });
  m.querySelector(`[data-ws="${current}"]`)?.classList.add("active");
  setTimeout(() => m.querySelector(".ws-item")?.focus({ preventScroll: true }), 0);
}
function closeWsMenu() { const m = $("#wsMenu"); if (!m || m.hidden) return; m.hidden = true; $("#wsBtn")?.setAttribute("aria-expanded", "false"); $$(".ws-item.active").forEach((x) => x.classList.remove("active")); }
addEventListener("click", (e) => { if (!e.target.closest?.("#wsMenu, #wsBtn")) closeWsMenu(); });
addEventListener("keydown", (e) => { if (e.key === "Escape") closeWsMenu(); });
/** Top tabs: the active tab's glass "ink" slides to it. */
function markTop(tab) {
  const key = WS.includes(tab) ? "ws" : ["home", "talk", "projects"].includes(tab) ? tab : null;
  $$("#topTabs .tt").forEach((b) => b.classList.toggle("active", b.dataset.top === key));
  const ink = $("#topTabs .tt-ink"), a = $("#topTabs .tt.active");
  if (!ink) return;
  if (!a) { ink.style.opacity = "0"; return; }
  ink.style.opacity = "1"; ink.style.width = `${a.offsetWidth}px`; ink.style.transform = `translateX(${a.offsetLeft}px)`;
}
addEventListener("resize", debounce(() => markTop(current), 150));
// The top bar gains a soft shade once content scrolls beneath it.
addEventListener("scroll", () => { document.documentElement.classList.toggle("scrolled", scrollY > 8); watchFrames(700); }, { passive: true });

let navSeq = 0;
export async function go(tab, params = {}, { push = true } = {}) {
  if (mission.open) await mission.hide({ instant: true });
  tab = ALIASES[tab] || tab;
  if (!VIEWS[tab]) tab = "home";
  const seq = ++navSeq, first = current === null;
  cleanup?.(); cleanup = null;
  // Page changes (and the core on Home) are what show a slow laptop; the first page is watched once it has settled.
  if (!first) watchFrames(tab === "home" ? 3000 : 1600); else setTimeout(() => watchFrames(3000), 1500);
  current = tab;
  $$("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (MORE_IDS.has(tab) && $("#navRest")?.hidden) setMore(true);
  markTop(tab);
  $("#pageTitle").textContent = VIEWS[tab].label;
  document.title = tab === "home" ? "SABLE OS" : `${VIEWS[tab].label} · SABLE`;
  document.documentElement.dataset.section = tab;
  if (push) { const u = new URL(location.href); u.search = tab === "home" ? "" : `?tab=${tab}`; history.pushState({ tab }, "", u); }
  const root = $("#view");
  // Start loading the new view while the old one dissolves; the room changes at the same moment.
  const mod = VIEWS[tab].load();
  setRoom(roomFor(tab), { instant: first });
  $("#dock").hidden = tab !== "home" || isPhone();
  if (!first && root.childElementCount) await leave(root);
  if (seq !== navSeq) return;
  const slow = setTimeout(() => { if (seq === navSeq) root.innerHTML = '<p class="empty">Loading…</p>'; }, 160);
  root.innerHTML = "";
  root.classList.toggle("view-ws", !!VIEWS[tab].ws);
  try {
    currentMod = await mod;
    if (current !== tab || seq !== navSeq) { clearTimeout(slow); return; }
    clearTimeout(slow);
    root.innerHTML = "";
    const rendered = currentMod.render(root, ctx, params);
    scrollTo({ top: 0 });
    enter(root);
    cleanup = (await rendered) || null;
  } catch (e) {
    clearTimeout(slow);
    console.error(e);
    root.innerHTML = `<div class="panel"><p class="error">${esc(e.message)}</p></div>`;
  }
  closeDrawer();
  updateHud();
}
const MORE_IDS = new Set(SECTIONS.slice(SECTIONS.findIndex((s) => s.group === "More") + 1).map((s) => s.id));
addEventListener("popstate", (e) => { if (!ctx.session?.signedIn) return; const t = e.state?.tab || new URL(location.href).searchParams.get("tab") || "home"; go(t, {}, { push: false }); });

// ---------------------------------------------------------------- System bar
function tickClock() {
  const tz = ctx.settings.timezone || undefined;
  const now = new Date();
  const t = now.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  $("#clockTime").innerHTML = `${t.slice(0, 5)}<i>:${t.slice(6, 8)}</i>`;
  $("#clockDate").textContent = now.toLocaleDateString("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
}
function renderSysbar() {
  const h = homeCache, d = diagCache;
  const w = h?.weather;
  $("#locChip").innerHTML = `${icon("world")}<span>${esc((h?.location?.place || ctx.settings.home?.place || "").split(",")[0])}${w ? ` · ${w.current.temp}${w.unitTemp}` : ""}</span>`;
  const ai = d?.checks?.find((c) => c.name === "ai");
  const aiState = !ctx.session?.brain ? "off" : ai?.status || "unknown";
  $("#aiChip").innerHTML = `<span class="dot ${aiState === "error" ? "bad" : aiState}"></span>AI ${aiState === "ok" ? "online" : aiState === "off" ? "not set up" : aiState === "error" ? "fault" : aiState === "warn" ? "degraded" : "standby"}`;
  const online = sync.status.online;
  const overall = !online ? "error" : d?.overall || "unknown";
  const issues = d ? (d.counts.error || 0) + (d.counts.warn || 0) : 0;
  $("#sysChip").innerHTML = `<span class="dot ${overall === "error" ? "bad" : overall}"></span>${!online ? `Offline${outboxSize() ? ` · ${outboxSize()} queued` : ""}` : !d ? "Checking…" : issues ? `${issues} to check` : "All systems"}`;
  renderMicChip();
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
async function loadHomeCache() { try { homeCache = await api("/api/home"); renderSysbar(); return homeCache; } catch { return homeCache; } }
async function loadDiag() { try { diagCache = await api("/api/diagnostics"); renderSysbar(); } catch {} return diagCache; }

export async function refreshBadges() {
  try {
    const n = await api("/api/notifications?limit=40");
    badges.notifications = n.unread;
    renderNotifList(n.items);
  } catch {}
  for (const [k, v] of Object.entries({ ...badges, more: badges.notifications + badges.alarms })) {
    $$(`[data-badge="${k}"]`).forEach((b) => { b.hidden = !v; b.textContent = v > 99 ? "99+" : v; });
  }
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
let palItems = [], palSel = 0, palSectionsOnly = false;
function openPalette({ sectionsOnly = false } = {}) {
  palSectionsOnly = sectionsOnly;
  $("#palInput").value = "";
  drawPalette([]);
  $("#palette").showModal();
  $("#palInput").focus();
}
function drawPalette(remote) {
  const q = $("#palInput").value.trim().toLowerCase();
  const sec = SECTIONS.filter((s) => s.id && (!q || s.label.toLowerCase().includes(q))).map((s) => ({ label: s.label, icon: s.icon, k: "Section", run: () => go(s.id) }));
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
$("#aiChip").addEventListener("click", () => go("diagnostics"));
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
  const show = (voice.state !== "idle" || core.state === "thinking" || core.state === "executing" || core.state === "researching") && current !== "home" && current !== "talk" && !mission.open && !$("#app").hidden;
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
  if (m.entities.some((e) => ["notifications", "alarms"].includes(e))) refreshBadges();
  if (m.entities.includes("settings")) reloadSession();
  if (m.entities.includes("health")) loadDiag();
});
sync.on("reconnected", () => { currentMod?.refresh?.(["*"], ctx); refreshBadges(); loadDiag(); loadHomeCache(); });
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
  else if (m.action === "open_section" && m.section) { const p = m.params || {}; if (mission.open) mission.hide().then(() => go(m.section, p)); else go(m.section, p); }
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
// Cost matters here: this runs on every mouse move. The variables go on the background elements only (on <html> they
// made every element recalculate its style), SABLE's normal look does no parallax unless the glass is on High, and the
// panel tilt (switched off in SABLE's CSS) is only worked out in Mission Control, where it is drawn.
let raf = 0, lastPtr = null;
const parallaxEls = () => [document.getElementById("env"), document.querySelector(".bg")].filter(Boolean);
addEventListener("pointermove", (e) => {
  lastPtr = e;
  const html = document.documentElement, mc = html.classList.contains("mc-mode");
  if (raf || html.classList.contains("reduce-motion") || (!mc && !html.classList.contains("parallax"))) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    const x = (lastPtr.clientX / innerWidth - 0.5) * 2, y = (lastPtr.clientY / innerHeight - 0.5) * 2;
    for (const el of parallaxEls()) { el.style.setProperty("--px", (-x).toFixed(3)); el.style.setProperty("--py", (-y).toFixed(3)); }
    if (!mc) return;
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
  // Glass: "auto" (default) starts at Balanced and steps down on a laptop that can't draw it smoothly (smooth.js);
  // "high" adds refraction and background parallax; "light" halves the blur; "solid" has no live blur.
  applyGlass(a.glass);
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
  const titles = { setup: ["Welcome, Sir", "First-time setup. Enter the setup code shown in the server log, then choose a password."], login: ["SABLE", "Sign in to continue."], pair: ["Pair this device", "Scan the QR code on a signed-in device, or type its pairing code."] };
  $("#authTitle").textContent = titles[mode][0];
  $("#authLead").textContent = titles[mode][1];
  $("#codeField").hidden = mode !== "setup";
  $("#pairField").hidden = mode !== "pair";
  $("#pwField").hidden = mode === "pair";
  $("#pw2Field").hidden = mode !== "setup";
  $("#authPw").autocomplete = mode === "setup" ? "new-password" : "current-password";
  $("#authSubmit").textContent = { setup: "Create account", login: "Sign in", pair: "Pair device" }[mode];
  $("#authPairToggle").hidden = mode === "setup";
  $("#authPairToggle").textContent = mode === "pair" ? "Sign in with password instead" : "Pair with a code instead";
  if (desktop && !$("#authDevice").value) $("#authDevice").value = "Windows laptop";
  if (mode === "setup" && desktop?.mode === "local") {
    desktop.setupCode().then((c) => { if (c) { $("#authCode").value = c; $("#codeField").hidden = true; $("#authLead").textContent = "SABLE runs on this laptop. Choose a password to protect it (you'll use it if you ever sign in from a browser)."; } });
  }
  if (pairCode) $("#authPair").dataset.full = pairCode;
  if (!authCore) authCore = mountCore($("#authCore"));
}
$("#authPairToggle").addEventListener("click", () => showAuth(authMode === "pair" ? "login" : "pair"));
$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#authErr").textContent = "";
  const deviceName = $("#authDevice").value.trim() || undefined;
  try {
    if (authMode === "setup") {
      if ($("#authPw").value !== $("#authPw2").value) throw new Error("The passwords don't match.");
      await api("/api/setup", { method: "POST", body: { code: $("#authCode").value.trim(), password: $("#authPw").value, deviceName } });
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
  loadHomeCache(); refreshBadges();
  // Background refresh of the system bar (Settings → Performance → background updates: reduced halves the rate).
  const slow = ctx.settings.appearance?.updates === "reduced" ? 2 : 1;
  setInterval(loadHomeCache, 10 * 60_000 * slow);
  setInterval(loadDiag, 60_000 * slow);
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
  const t = ctx.settings.profile?.title || "Sir";
  const issues = r?.problems?.length || 0;
  ctx.caption(r?.summary === "SYSTEM OPERATIONAL" ? `All available systems are online, ${t}.` : `${r?.summary ? r.summary.charAt(0) + r.summary.slice(1).toLowerCase() : "Started"} — ${issues} item${issues === 1 ? "" : "s"} listed in Diagnostics.`);
  if (r && r.summary !== "SYSTEM OPERATIONAL" && (ctx.settings.startup?.screen === "off")) {
    const b = $("#banner");
    b.innerHTML = `${esc(r.summary)} — ${esc(r.problems.map((p) => p.label).join(", "))}. <button class="btn tiny" id="bannerDiag">Diagnostics</button> <button class="x" id="bannerX" aria-label="Dismiss">×</button>`;
    b.hidden = false;
    $("#bannerDiag").onclick = () => { b.hidden = true; go("diagnostics"); };
    $("#bannerX").onclick = () => { b.hidden = true; };
  }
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
