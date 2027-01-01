// SABLE Home: the neural core at the centre of a panoramic room, a conversational input, and a rail of small
// glass widget tiles that open into full panels — every figure real (weather, calendar, tasks, activity, saved ideas, system, conversations,
// notifications). Anything not connected says so; nothing is invented. Confirmations the AI is waiting for appear
// above the input so they can't be missed.
import { api, send } from "../api.js";
import { voice } from "../voice.js";
import { core, STATE_LABEL } from "../corestate.js";
import { ensureCore, attachCore, parkCore } from "../corehost.js";
import { $, $$, esc, fmtTime, wxIcon, icon, toast, fmtRel, debounce, statusDot, ago } from "../util.js";
import { expand, reveal } from "../sable/motion.js";

let H = null, CTX = null, briefingPending = null, conv = null, saved = [], projectsList = [], calDay = null;
const tabs = { recent: "activity" };
const todayStr = () => new Date().toLocaleDateString("en-CA", { timeZone: CTX?.settings?.timezone || undefined });
const addDay = (ds, n) => { const t = new Date(`${ds}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

const partOfDay = (tz) => { const h = Number(new Date().toLocaleString("en-GB", { timeZone: tz, hour: "2-digit", hour12: false })); return h < 5 ? "evening" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"; };
const greet = (ctx) => `Good ${partOfDay(ctx.settings.timezone)}, ${ctx.settings.profile?.title || "Sir"}.`;
const hm = (iso, tz) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
const seg = (id, opts, cur) => `<div class="seg mini" data-seg="${id}">${opts.map(([k, l]) => `<button type="button" data-v="${k}" class="${k === cur ? "active" : ""}">${esc(l)}</button>`).join("")}</div>`;

export async function render(root, ctx, params = {}) {
  CTX = ctx;
  const d = ctx.desktop;
  calDay = todayStr();
  // Minimal Home (7.4): the room is the dashboard. Widgets sit as small glass tiles on the right, each showing one
  // real figure; selecting a tile slides its full panel out beside the rail (one at a time), so nothing is lost.
  const TILES = [["pWeather", "sun", "Weather"], ["pCal", "calendar", "Calendar"], ["pTasks", "tasks", "Tasks"], ["pRecent", "layers", "Recent"],
    ["pDiag", "diagnostics", "System"], ["pConv", "talk", "Chats"], ["pNotify", "notifications", "Alerts"]];
  root.innerHTML = `
  <div class="sh-home pano mini">
    <section class="sh-centre">
      <div class="core-stage sh-stage"><div class="core-state" id="coreState">${STATE_LABEL[core.state]}</div></div>
      <div class="sh-sub">SABLE · Personal Intelligence System</div>
      <h1 class="greeting" id="greet">${esc(greet(ctx))}</h1>
      <p class="sh-ready" id="ready">I'm ready when you are — speak to me.</p>
      <div id="pPending" class="sh-pending" hidden></div>
      <div class="composer sh-composer">
        <form class="pill-input" id="composer" autocomplete="off"><input id="say" placeholder="Ask SABLE anything…" enterkeyhint="send" aria-label="Message SABLE"><button class="icon-btn send" aria-label="Send">${icon("send")}</button></form>
        <button class="mic" id="mic" aria-label="Speak to SABLE">${icon("mic")}</button>
      </div>
      <p class="caption" id="caption" aria-live="polite">${d ? "Say “Hey JARVIS”, press Ctrl+Shift+Space, or tap the core." : "Tap the core or the microphone to speak."}</p>
      <div class="voice-ctl">
        <button class="btn tiny ghost" id="stopBtn">${icon("stop")}Stop</button>
        ${d ? `<button class="btn tiny ghost" id="muteMic">${icon("micoff")}<span>Mute</span></button>` : ""}
        <button class="btn tiny ghost" id="briefBtn">${icon("briefing")}Briefing</button>
        <button class="btn tiny ghost" id="newConv">${icon("plus")}New topic</button>
      </div>
      <p class="subline" id="subline">SABLE is online. Checking systems…</p>
    </section>
    <nav class="sh-rail" aria-label="Home widgets">${TILES.map(([id, ic, label]) => `<button type="button" class="sh-tile" data-open="${id}" aria-expanded="false" aria-controls="${id}"><span class="ic">${icon(ic)}</span><b data-tv="${id}">—</b><small>${label}</small></button>`).join("")}</nav>
    <div class="sh-fly" id="shFly" hidden>
      <article class="panel g-clear sh-w" id="pWeather" hidden><div class="panel-head"><span class="label">Weather</span><span class="faint sh-small" id="wxPlace"></span></div><div class="body"><p class="empty">Fetching forecast…</p></div></article>
      <article class="panel g-smoke sh-w" id="pCal" hidden><div class="panel-head"><span class="label">Calendar</span><div class="sh-calnav"><button class="icon-btn sm" id="calPrev" aria-label="Previous day">${icon("chevronLeft")}</button><button class="btn tiny ghost" id="calToday">Today</button><button class="icon-btn sm" id="calNext" aria-label="Next day">${icon("chevron")}</button></div></div><div class="body"><p class="empty">…</p></div></article>
      <article class="panel g-char sh-w" id="pTasks" hidden><div class="panel-head"><span class="label">Today's tasks</span><button class="btn tiny ghost" data-go="tasks">All</button></div><div class="body"><p class="empty">…</p></div></article>
      <article class="panel g-cyan sh-w" id="pRecent" hidden><div class="panel-head"><span class="label">Recent</span>${seg("recent", [["activity", "Activity"], ["ideas", "Ideas"], ["projects", "Projects"]], tabs.recent)}</div><div class="body"><p class="empty">…</p></div></article>
      <article class="panel g-char sh-w" id="pDiag" hidden><div class="panel-head"><span class="label">System</span><span id="diagAll"></span><button class="btn tiny ghost" data-go="diagnostics">Details</button></div><div class="body"><p class="empty">Running checks…</p></div></article>
      <article class="panel g-smoke sh-w" id="pConv" hidden><div class="panel-head"><span class="label">Conversations</span><button class="btn tiny ghost" data-go="talk">AI Core</button></div><div class="body"><p class="empty">…</p></div></article>
      <article class="panel g-clear sh-w" id="pNotify" hidden><div class="panel-head"><span class="label">Notifications</span><button class="btn tiny ghost" id="openBell">All</button></div><div class="body"><p class="empty">…</p></div></article>
    </div>
  </div>`;
  // Panoramic: on Home the sidebar folds to its icon rail (unless it already is, or the user opens it here).
  const ls = new AbortController();
  const app = document.getElementById("app");
  const railed = !!app && !app.classList.contains("collapsed") && innerWidth > 1100;
  if (railed) app.classList.add("collapsed");
  app?.classList.add("home-min");
  $("#calPrev", root).onclick = () => { calDay = addDay(calDay, -1); drawCalendar(root, true); };
  $("#calNext", root).onclick = () => { calDay = addDay(calDay, 1); drawCalendar(root, true); };
  $("#calToday", root).onclick = () => { calDay = todayStr(); drawCalendar(root, true); };
  const home = $(".sh-home", root), fly = $("#shFly", root);
  const openPanel = (id) => {
    const tile = id && $(`.sh-tile[data-open="${id}"]`, root);
    $$(".sh-tile", root).forEach((t) => { const on = t === tile; t.classList.toggle("on", on); t.setAttribute("aria-expanded", String(on)); });
    $$("#shFly > .panel", root).forEach((p) => { p.hidden = p.id !== id; });
    fly.hidden = !tile;
    if (!tile) return;
    fly.classList.remove("in"); void fly.offsetWidth; fly.classList.add("in");
    if (innerWidth > 1100) {                      // line the panel up with its tile, kept inside the room
      const h = home.getBoundingClientRect(), t = tile.getBoundingClientRect();
      fly.style.top = `${Math.max(0, Math.min(t.top - h.top - 10, h.height - fly.offsetHeight))}px`;
    } else fly.style.removeProperty("top");
  };
  root.addEventListener("click", (e) => {
    const t = e.target.closest(".sh-tile");
    if (t) { openPanel(t.classList.contains("on") ? null : t.dataset.open); return; }
    if (!fly.hidden && e.target.isConnected && !e.target.closest("#shFly")) openPanel(null);
  }, { signal: ls.signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !fly.hidden) openPanel(null); }, { signal: ls.signal });


  // Core: the app's single persistent core (corehost.js), shown here as the SABLE neural sphere.
  const anim = ctx.settings.appearance?.animation || "full";
  const stage = $(".core-stage", root);
  const mc = () => document.documentElement.classList.contains("mc-mode");
  if (!mc()) attachCore(stage, ctx.settings);
  ensureCore({ ...ctx.settings, appearance: { ...(ctx.settings.appearance || {}), animation: anim } }).then((c) => { if (!mc()) { attachCore(stage, ctx.settings); c.setPalette?.(null); c.setBoost?.(1); c.setDesign?.("sable"); } });
  const offCore = core.on((s) => { const l = $("#coreState", root); if (l) { l.textContent = STATE_LABEL[s] || s; l.className = `core-state ${s}`; } $("#mic", root)?.classList.toggle("live", s === "listening"); });
  const offCap = ctx.onCaption((t, user) => { const c = $("#caption", root); if (!c) return; c.textContent = t || ""; c.classList.toggle("user", !!user); });

  const talk = () => {
    if (briefingPending) { const b = briefingPending; briefingPending = null; return speakBriefing(b); }
    ctx.listen();
  };
  root.addEventListener("click", (e) => { if (e.target.id === "core" && e.target.closest(".core-stage")) talk(); }, { signal: ls.signal });
  root.addEventListener("keydown", (e) => { if (e.target.id === "core" && e.target.closest(".core-stage") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); talk(); } }, { signal: ls.signal });
  $("#mic", root).addEventListener("click", talk);
  $("#composer", root).addEventListener("submit", (e) => {
    e.preventDefault(); voice.ensureAudio();
    const v = $("#say", root).value.trim(); if (!v) return;
    $("#say", root).value = "";
    ctx.converse(v);
  });
  $("#stopBtn", root).addEventListener("click", () => { ctx.conversation.interrupt(); ctx.conversation.endSession(); });
  $("#muteMic", root)?.addEventListener("click", () => ctx.desktop.setMuted(!ctx.agent?.muted));
  $("#briefBtn", root).addEventListener("click", () => runBriefing(partOfDay(ctx.settings.timezone) === "evening" ? "evening" : "morning"));
  $("#newConv", root).addEventListener("click", async () => { await api("/api/conversations", { method: "POST" }); ctx.caption(`Fresh start, ${ctx.settings.profile?.title || "Sir"}. What shall we tackle?`); loadConversations(root); });
  $("#openBell", root).addEventListener("click", () => document.querySelector("#bellBtn").click());
  root.addEventListener("click", (e) => {
    const sg = e.target.closest("[data-seg] button");
    if (sg) { const w = sg.closest("[data-seg]").dataset.seg; tabs[w] = sg.dataset.v; $$("button", sg.parentElement).forEach((b) => b.classList.toggle("active", b === sg)); drawRecent(root, true); return; }
    const g = e.target.closest("[data-go]");
    if (g && !e.target.closest("button:not([data-go]), input, .item, a")) ctx.go(g.dataset.go);
  }, { signal: ls.signal });

  await load(root);
  loadConversations(root);
  const tick = setInterval(() => { const g = $("#greet", root); if (g) g.textContent = greet(ctx); drawCountdowns(root); }, 30_000);
  const diagT = setInterval(() => drawDiag(root), 15_000);
  const diagSoon = setTimeout(() => drawDiag(root), 2500);
  if (params.briefing) { try { briefingPending = await api(`/api/briefings/${Number(params.briefing)}`); ctx.caption(`Your ${briefingPending.kind} briefing is ready, ${ctx.settings.profile?.title || "Sir"}. Tap the core to hear it.`); } catch {} }
  // The dock floats under the centre column (sphere and composer), not the middle of the window, so on narrower
  // laptops it never covers the widget columns either side.
  const dock = document.getElementById("dock"), centre = $(".sh-centre", root);
  const placeDock = () => { if (!dock || !centre) return; const r = centre.getBoundingClientRect(); if (r.width) dock.style.left = `${Math.round(r.left + r.width / 2)}px`; };
  const dockRO = new ResizeObserver(placeDock); if (centre) dockRO.observe(centre); placeDock();
  return () => { if (railed) app.classList.remove("collapsed"); app?.classList.remove("home-min"); offCore(); offCap(); clearInterval(tick); clearInterval(diagT); clearTimeout(diagSoon); ls.abort(); dockRO.disconnect(); if (dock) dock.style.removeProperty("left"); if (stage.contains(document.getElementById("core"))) parkCore(); };
}

const reload = debounce(() => load(document), 400);
export function refresh(entities) {
  if (entities.includes("*") || entities.includes("calendar")) dayCache.clear();
  if (entities.includes("*") || entities.some((e) => ["tasks", "reminders", "calendar", "alarms", "notifications", "activity", "projects", "focus", "habits", "finance", "briefing", "settings", "pending", "business", "lab"].includes(e))) reload();
  if (entities.includes("health")) drawDiag(document);
  if (entities.includes("*") || entities.includes("conversations")) loadConversations(document);
}

async function load(root) {
  try { [H, saved, projectsList] = await Promise.all([api("/api/home"), api("/api/lab/items?status=saved&limit=6").catch(() => []), api("/api/projects").catch(() => [])]); }
  catch (e) { const s = $("#subline", root); if (s) s.textContent = e.status === 0 ? "Offline — reconnecting to SABLE…" : e.message; return; }
  if (!$("#pWeather", root)) return;
  drawWeather(root); drawCalendar(root); drawTasks(root); drawRecent(root); drawNotifications(root); drawPending(root); drawDiag(root); drawCountdowns(root); drawTiles(root);
}

/** The one figure each Home tile shows — always from the same real data as its panel. */
function tile(root, id, value, tone = "") { const b = $(`[data-tv="${id}"]`, root); if (!b) return; b.textContent = value; b.closest(".sh-tile").dataset.tone = tone; }
function drawTiles(root) {
  if (!H) return;
  const tz = H.timezone, today = todayStr(), t = H.tasks;
  tile(root, "pWeather", H.weather ? `${H.weather.current.temp}°` : "—");
  const next = H.events.find((e) => !e.all_day && new Date(e.start) > new Date() && new Date(e.start).toLocaleDateString("en-CA", { timeZone: tz }) === today);
  tile(root, "pCal", next ? hm(next.start, tz) : "Free");
  const focus = new Set([...t.overdue, ...t.dueToday].map((x) => x.id)).size;
  tile(root, "pTasks", focus ? `${focus} left` : `${t.total} open`, t.overdue.length ? "bad" : "");
  tile(root, "pRecent", String(H.activity.length));
  const u = H.notifications.unread || 0;
  tile(root, "pNotify", u ? `${u} new` : "Quiet", u ? "live" : "");
}

function drawDiag(root) {
  const d = CTX.diag(), el = $("#pDiag .body", root), sub = $("#subline", root);
  if (!el) return;
  if (!d) { el.innerHTML = '<p class="empty">Running checks…</p>'; return; }
  const bad = d.checks.filter((c) => c.status === "error").length, warn = d.checks.filter((c) => c.status === "warn").length;
  tile(root, "pDiag", bad ? `${bad} fault${bad === 1 ? "" : "s"}` : warn ? `${warn} to check` : "All good", bad ? "bad" : warn ? "warn" : "");
  const issues = d.checks.filter((c) => c.status === "error" || c.status === "warn");
  const bootIssues = (window.__jarvisBoot?.problems || []).filter((p) => !issues.some((c) => c.label === p.label));
  const n = issues.length + bootIssues.length;
  if (sub) sub.textContent = !CTX.session?.brain ? "SABLE is online, but the AI isn't set up yet — add an Anthropic key in API keys."
    : n ? `SABLE is online. ${n} item${n === 1 ? " needs" : "s need"} attention.` : "SABLE is online. All available systems are ready.";
  $("#diagAll", root).innerHTML = `<span class="pill ${d.overall === "ok" ? "ok" : d.overall === "warn" ? "warn" : "bad"}">${d.overall === "ok" ? "all good" : d.overall === "warn" ? "check" : "fault"}</span>`;
  const g = (name) => d.checks.find((c) => c.name === name);
  const meter = (c, label) => {
    const v = c?.value;
    const ok = Number.isFinite(v);
    const tone = !ok ? "off" : v > 90 ? "bad" : v > 75 ? "warn" : "ok";
    return `<div class="sh-meter ${tone}" title="${esc(c?.detail || "Not available")}" style="--v:${ok ? v : 0}"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5"/><circle class="v" cx="18" cy="18" r="15.5" pathLength="100"/></svg><b>${ok ? `${Math.round(v)}%` : "—"}</b><span>${label}</span></div>`;
  };
  const line = (name, label) => { const c = g(name); return c ? `<div title="${esc(c.detail)}">${statusDot(c.status)}<span>${label}</span></div>` : ""; };
  el.innerHTML = `<div class="sh-meters">${meter(g("cpu"), "CPU")}${meter(g("ram"), "Memory")}${meter(g("storage"), "Storage")}</div>
    <div class="diag-mini sh-dots">${line("ai", "AI")}${line("network", "Network")}${line("stt", "Voice")}${line("database", "Data")}</div>
    ${issues.length ? `<p class="faint sh-small" style="margin:8px 0 0">${esc(issues[0].label)}: ${esc(issues[0].detail)}</p>` : ""}`;
}

function drawWeather(root) {
  const el = $("#pWeather .body", root), w = H.weather;
  if (!w) { el.innerHTML = `<p class="muted" style="margin:0">Weather unavailable${H.weatherError ? `: ${esc(H.weatherError)}` : ""}.</p><p class="faint sh-small">Set your location in Settings → Profile.</p>`; return; }
  $("#wxPlace", root).textContent = w.place.split(",")[0];
  const c = w.current, t = w.today, hhmm = (s) => (s ? s.slice(11, 16) : "—");
  el.innerHTML = `<div class="sh-wx"><span class="ico">${wxIcon(c.code, c.isDay)}</span><div><div class="sh-temp">${c.temp}°</div><div class="muted sh-small">${esc(c.summary)} · feels ${c.feels}°</div></div>
      <dl class="sh-wxmeta"><div><dt>Today</dt><dd>${t.low}–${t.high}°</dd></div><div><dt>UV index</dt><dd>${t.uv ?? "—"}</dd></div><div><dt>Rain</dt><dd>${t.rain ?? "—"}%</dd></div><div><dt>Sunset</dt><dd>${hhmm(t.sunset)}</dd></div></dl></div>
    <div class="wx-days sh-days">${w.daily.slice(1, 6).map((d) => `<div><b>${new Date(d.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" })}</b>${wxIcon(d.code)}<div class="num">${d.high}°<span class="faint"> ${d.low}°</span></div></div>`).join("")}</div>
    <p class="faint sh-tiny">${esc(w.source)} · updated ${esc(fmtTime(w.fetchedAt))} · sunrise ${hhmm(t.sunrise)}</p>`;
}

// Calendar: any day (previous / next / today). Today comes with the home payload; other days are fetched when asked.
const dayCache = new Map();
async function drawCalendar(root, animate = false) {
  const el = $("#pCal .body", root); if (!el || !H) return;
  const tz = H.timezone, day = calDay || todayStr(), isToday = day === todayStr();
  const dayOf = (e) => (e.all_day ? String(e.start).slice(0, 10) : new Date(e.start).toLocaleDateString("en-CA", { timeZone: tz }));
  let events;
  if (isToday) events = H.events.filter((e) => dayOf(e) === day);
  else if (dayCache.has(day)) events = dayCache.get(day);
  else {
    el.innerHTML = `<p class="faint sh-small" style="margin:0">Loading ${esc(day)}…</p>`;
    try { const r = await api(`/api/calendar?from=${addDay(day, -1)}T00:00:00Z&to=${addDay(day, 2)}T00:00:00Z`); events = r.events.filter((e) => dayOf(e) === day); dayCache.set(day, events); }
    catch (e) { el.innerHTML = `<p class="error sh-small">${esc(e.message)}</p>`; return; }
    if (day !== calDay) return;
  }
  const label = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const a = H.alarms, next = H.nextEvent;
  el.innerHTML = `<div class="sh-calday"><b>${isToday ? "Today" : esc(label.split(" ")[0])}</b><span class="faint">${esc(isToday ? label : label.split(" ").slice(1).join(" "))}</span></div>
    ${isToday && next && dayOf(next) !== day ? `<div class="sh-next"><span class="label">Next</span><b>${esc(next.title)}</b><span class="muted sh-small">${esc(new Date(next.start).toLocaleString("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit" }))} · <span data-count="${esc(next.start)}"></span></span></div>` : ""}
    ${events.length ? `<div class="feed">${events.slice(0, 5).map((e) => `<div class="ev"><time>${e.all_day ? "all day" : hm(e.start, tz)}</time><div>${esc(e.title)}</div></div>`).join("")}</div>`
      : `<p class="muted sh-small" style="margin:0">${isToday ? "Nothing else scheduled today." : "Nothing scheduled."}${H.calendarSource === "local" ? ` <button class="linkish" data-go="settings">Google Calendar isn't connected</button>` : ""}</p>`}
    ${isToday ? `<div class="sh-alarm" id="pAlarms">${a.ringing.length ? `<span class="pill warn">⏰ ${esc(a.ringing[0].label)} is ringing</span>` : a.next ? `${icon("alarm")}<span>Next alarm <b class="mono">${hm(a.next.at, tz)}</b> · ${esc(a.next.label)}</span>` : `${icon("alarm")}<span class="faint">No alarms set</span>`}<button class="btn tiny ghost" data-go="calendar">Calendar</button></div>` : `<div class="sh-alarm"><span></span><button class="btn tiny ghost" data-go="calendar">Open calendar</button></div>`}`;
  drawCountdowns(root);
  if (animate) reveal(el.children);
}

// Today's tasks: overdue and due today first, then other open tasks; progress counts what was finished today.
function drawTasks(root, animate = false) {
  const el = $("#pTasks .body", root); if (!el || !H) return;
  const t = H.tasks, tz = H.timezone, today = todayStr();
  const doneToday = (t.doneRecent || []).filter((x) => new Date(String(x.completed_at).replace(" ", "T") + "Z").toLocaleDateString("en-CA", { timeZone: tz }) === today);
  const focus = [...t.overdue, ...t.dueToday.filter((x) => !t.overdue.some((o) => o.id === x.id))];
  const list = [...focus, ...t.open.filter((x) => !focus.some((o) => o.id === x.id))].slice(0, 4);
  const planned = focus.length + doneToday.length, pct = planned ? Math.round((doneToday.length / planned) * 100) : 0;
  el.innerHTML = `<div class="sh-prog"><div class="spread"><span class="sh-small"><b>${doneToday.length}</b> done today${focus.length ? ` · <b>${focus.length}</b> to go` : ""}</span><span class="faint sh-tiny" style="margin:0">${t.total} open${t.overdue.length ? ` · <span style="color:var(--acc-red)">${t.overdue.length} overdue</span>` : ""}</span></div><span class="bar"><i style="width:${pct}%"></i></span></div>
    ${list.length ? `<ul class="list sh-tasks">${list.map((x) => `<li class="item"><button class="check" data-done="${x.id}" aria-label="Complete ${esc(x.title)}"></button><div class="grow"><div class="t clip">${esc(x.title)}</div><div class="meta">${x.due ? (t.overdue.some((o) => o.id === x.id) ? `<span style="color:var(--acc-red)">overdue · ${esc(x.due)}</span>` : x.due === today ? "due today" : `due ${esc(x.due)}`) : "no due date"}</div></div></li>`).join("")}</ul>`
      : `<p class="muted sh-small" style="margin:6px 0 0">${doneToday.length ? "All clear for today." : "No open tasks."}</p>`}
    <form class="sh-addtask" id="addTask" autocomplete="off"><input class="inp" id="newTask" placeholder="Add a task for today…" aria-label="New task" maxlength="300"><button class="icon-btn sm" aria-label="Add task">${icon("plus")}</button></form>`;
  $$("[data-done]", el).forEach((b) => b.onclick = async () => { b.classList.add("on"); b.closest(".item")?.classList.add("done"); try { await api(`/api/tasks/${b.dataset.done}`, { method: "PATCH", body: { done: true } }); toast("Done."); } catch (e) { b.classList.remove("on"); toast(e.message); } });
  $("#addTask", el).addEventListener("submit", async (e) => { e.preventDefault(); const inp = $("#newTask", el), v = inp.value.trim(); if (!v) return; inp.value = ""; try { await api("/api/tasks", { method: "POST", body: { title: v, due: today } }); toast("Task added."); } catch (err) { toast(err.message); } });
  if (animate) reveal(el.children);
}

const WS_NAME = { business: "Business Lab", content: "Content Studio", game: "Game Studio", trading: "Trading Lab" };
const WS_TAB = { business: "bizlab", content: "content", game: "game", trading: "trading" };
const WS_TINT = { business: "gold", content: "purple", game: "blue", trading: "green" };
function drawRecent(root, animate = false) {
  const el = $("#pRecent .body", root); if (!el || !H) return;
  if (tabs.recent === "activity") {
    el.innerHTML = H.activity.length ? `<div class="feed">${H.activity.slice(0, 6).map((a) => `<div class="ev"><time>${esc(new Date(a.at).toLocaleTimeString("en-GB", { timeZone: H.timezone, hour: "2-digit", minute: "2-digit" }))}</time><div class="sh-small">${esc(a.summary)}</div></div>`).join("")}</div>`
      : '<p class="muted sh-small" style="margin:0">No activity yet today.</p>';
  } else if (tabs.recent === "projects") {
    const ps = [...projectsList].sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at))).slice(0, 4);
    el.innerHTML = ps.length ? `<div class="sh-ideas">${ps.map((p) => `<button class="sh-idea tint-blue" data-proj="${p.id}"><b class="clip">${esc(p.title)}</b><span>${p.stage ? `${esc(p.stage)} · ` : ""}${p.progress.done}/${p.progress.total} tasks · ${esc(ago(p.updated_at))}</span></button>`).join("")}</div>`
      : `<p class="muted sh-small" style="margin:0 0 8px">No projects yet.</p><button class="btn tiny" data-go="projects">${icon("projects")}Projects</button>`;
    $$("[data-proj]", el).forEach((b) => b.onclick = () => CTX.go("projects", { focus: Number(b.dataset.proj) }));
  } else {
    el.innerHTML = saved.length ? `<div class="sh-ideas">${saved.slice(0, 4).map((s) => `<button class="sh-idea tint-${WS_TINT[s.workspace] || "blue"}" data-idea="${s.id}" data-ws="${esc(s.workspace)}"><b class="clip">${esc(s.title)}</b><span>${esc(WS_NAME[s.workspace] || s.workspace)} · ${esc(ago(s.updated_at))}</span></button>`).join("")}</div>`
      : `<p class="muted sh-small" style="margin:0 0 8px">No saved ideas yet. Ask for some in Business Lab, Content Studio or Game Studio — only what you save appears here.</p><button class="btn tiny" data-go="bizlab">${icon("bulb")}Business Lab</button>`;
    $$("[data-idea]", el).forEach((b) => b.onclick = () => CTX.go(WS_TAB[b.dataset.ws] || "bizlab", { open: b.dataset.idea }));
  }
  if (animate) reveal(el.children);
}

async function loadConversations(root) {
  const el = $("#pConv .body", root); if (!el) return;
  try { conv = await api("/api/conversations"); } catch { return; }
  const list = (conv.list || []).slice(0, 4);
  tile(root, "pConv", String((conv.list || []).length));
  el.innerHTML = list.length ? `<ul class="sh-convs">${list.map((c) => `<li><button data-conv="${esc(c.id)}" class="${c.id === conv.current ? "cur" : ""}">${icon("talk")}<span class="grow"><b class="clip">${esc(c.title || "Conversation")}</b><small>${c.count} message${c.count === 1 ? "" : "s"}${c.updated_at ? ` · ${esc(ago(c.updated_at))}` : ""}</small></span></button></li>`).join("")}</ul>`
    : '<p class="muted sh-small" style="margin:0">No conversations yet — say hello.</p>';
  $$("[data-conv]", el).forEach((b) => b.onclick = async () => { await api(`/api/conversations/${b.dataset.conv}/current`, { method: "POST" }); CTX.go("talk"); });
}

function drawNotifications(root) {
  const el = $("#pNotify .body", root), n = H.notifications;
  el.innerHTML = n.latest.length ? `<div class="feed">${n.latest.slice(0, 4).map((x) => `<div class="ev"><time>${esc(new Date(x.created_at).toLocaleTimeString("en-GB", { timeZone: H.timezone, hour: "2-digit", minute: "2-digit" }))}</time><div class="sh-small">${x.read_at ? "" : '<span class="dot live" style="margin-right:6px"></span>'}${esc(x.title)}</div></div>`).join("")}</div>`
    : '<p class="muted sh-small" style="margin:0">All quiet.</p>';
}

/** Confirmations the AI is waiting for (calendar changes, closing windows…) — never hidden behind a click. */
function drawPending(root) {
  const el = $("#pPending", root); if (!el) return;
  const p = H.pending || [];
  el.hidden = !p.length;
  el.innerHTML = p.slice(0, 2).map((x) => `<div class="glass-card tint-gold sh-pend"><span class="grow"><b>${esc(x.summary)}</b><small>Waiting for your confirmation</small></span><button class="btn tiny primary" data-pend="${esc(x.id)}" data-d="confirm">Yes</button><button class="btn tiny ghost" data-pend="${esc(x.id)}" data-d="cancel">No</button></div>`).join("");
  $$("[data-pend]", el).forEach((b) => b.onclick = async () => { try { const r = await api(`/api/pending/${b.dataset.pend}`, { method: "POST", body: { decision: b.dataset.d } }); toast(r.status === "done" ? "Done — confirmed." : "Cancelled."); } catch (e) { toast(e.message); } });
}

function drawCountdowns(root) { $$("[data-count]", root).forEach((el) => { el.textContent = fmtRel(el.dataset.count); }); }

async function runBriefing(kind) {
  voice.ensureAudio();
  CTX.core.set("thinking", true);
  CTX.caption(`Preparing your ${kind} briefing…`);
  try { const b = await api(`/api/briefings/${kind}`, { method: "POST", body: { speak: false } }); CTX.core.set("thinking", false); await speakBriefing(b); }
  catch (e) { CTX.core.set("thinking", false); CTX.caption(e.message); }
}
async function speakBriefing(b) {
  CTX.caption(b.text);
  const sp = voice.createSpeaker(); sp.push(b.text); sp.finish(); await sp.done;
}
void send; void expand;
