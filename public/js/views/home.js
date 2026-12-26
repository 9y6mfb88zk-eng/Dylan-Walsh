// Home: the living core in the middle, the command line under it, and a desktop of cards. Every figure is real, and a
// card with nothing behind it says so and offers the way to connect it.
import { api, send } from "../api.js";
import { voice } from "../voice.js";
import { core, STATE_LABEL } from "../corestate.js";
import { ensureCore, attachCore, parkCore } from "../corehost.js";
import { runCard, cost, lineChart } from "../sable-ui.js";
import { mountBoard } from "../widgets.js";
import { $, $$, esc, gbp, fmtTime, wxIcon, icon, toast, formDialog, confirmDialog, fmtRel, debounce, statusDot, zonedToISO } from "../util.js";

let H = null, CTX = null, coreCtl = null, briefingPending = null, board = null;

const partOfDay = (tz) => { const h = Number(new Date().toLocaleString("en-GB", { timeZone: tz, hour: "2-digit", hour12: false })); return h < 5 ? "evening" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"; };
const greet = (ctx) => `Good ${partOfDay(ctx.settings.timezone)}, ${ctx.settings.profile?.title || "Sir"}.`;
const hm = (iso, tz) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
const localDay = (d, tz) => new Date(d).toLocaleDateString("en-CA", { timeZone: tz });
const link = (to, text) => `<button class="btn tiny ghost" data-go="${to}">${text}</button>`;

const CARDS = [
  { id: "pWeather", title: "Weather", col: "left", tint: true },
  { id: "pSchedule", title: "Calendar", col: "left", tools: link("calendar", "Open") },
  { id: "pTasks", title: "Today", col: "left", tools: link("tasks", "All tasks") },
  { id: "pUsage", title: "AI usage", col: "left", tools: link("usage", "Details") },
  { id: "pPriorities", title: "Priorities", col: "left" },
  { id: "pProjects", title: "Projects", col: "left", tools: link("projects", "All") },
  { id: "pAlarms", title: "Alarms", col: "left", tools: link("alarms", "Alarm Centre") },
  { id: "pDiag", title: "System", col: "right", tint: true },
  { id: "pBank", title: "Bank", col: "right", tools: link("money", "Finance") },
  { id: "pNotify", title: "Notifications", col: "right", tools: '<button class="btn tiny ghost" id="openBell">Centre</button>' },
  { id: "pMedia", title: "Sound", col: "right" },
  { id: "pActivity", title: "Recent activity", col: "right" },
  { id: "pWork", title: "Agents", col: "right", tools: '<button class="btn tiny" id="hNew">New task</button>' },
];

export async function render(root, ctx, params = {}) {
  CTX = ctx;
  const d = ctx.desktop;
  root.innerHTML = `
  <div class="cc">
    <div class="cc-col cc-left"></div>
    <section class="cc-centre">
      <div class="core-stage"></div>
      <div class="wordmark" aria-hidden="true"><b>SABLE</b><span>AI CORE</span><i></i></div>
      <div class="core-state" id="coreState" role="status">${STATE_LABEL[core.state]}</div>
      <div class="greetline"><h1 class="greeting" id="greet">${esc(greet(ctx))}</h1> <p class="subline" id="subline">SABLE is online. Checking systems…</p></div>
      <p class="caption" id="caption" aria-live="polite"></p>
      <div class="composer">
        <form class="pill-input" id="composer" autocomplete="off"><button type="button" class="mic" id="mic" aria-label="Speak to SABLE">${icon("mic")}</button><input id="say" placeholder="${d ? "Ask SABLE anything, or say “Hey SABLE”" : "Ask SABLE anything…"}" enterkeyhint="send" aria-label="Message SABLE"><button class="send" aria-label="Send">${icon("send")}</button></form>
      </div>
      <div class="qa" id="qa" aria-label="Quick actions"></div>
      <div class="voice-ctl">
        <button class="btn small ghost" id="stopBtn">${icon("stop")}Stop speaking</button>
        ${d ? `<button class="btn small ghost" id="muteMic">${icon("micoff")}<span>Mute</span></button>` : ""}
        <button class="btn small ghost" data-go="talk">${icon("talk")}Conversation</button>
        <button class="btn small ghost" id="newConv">${icon("plus")}New topic</button>
      </div>
    </section>
    <div class="cc-col cc-right"></div>
  </div>`;
  board = mountBoard(root, CARDS, { left: $(".cc-left", root), right: $(".cc-right", root) }, { onOpen: (id, on) => { if (id === "pUsage" && on) drawUsageChart(root); } });

  // Core: the app's single persistent core (corehost.js), placed in this stage. Clicking it talks (or interrupts).
  const anim = ctx.settings.appearance?.animation || "full";
  const stage = $(".core-stage", root);
  const ls = new AbortController();
  if (!document.documentElement.classList.contains("mc-mode")) attachCore(stage, ctx.settings);
  ensureCore({ ...ctx.settings, appearance: { ...(ctx.settings.appearance || {}), animation: anim } }).then((c) => { coreCtl = c; if (!document.documentElement.classList.contains("mc-mode")) { attachCore(stage, ctx.settings); c.setPalette?.(null); c.setBoost?.(1); } });
  const offCore = core.on((s) => { const l = $("#coreState", root); if (l) { l.textContent = STATE_LABEL[s] || s; l.className = `core-state ${s}`; } $("#mic", root)?.classList.toggle("live", s === "listening"); });
  const offCap = ctx.onCaption((t, user) => { const c = $("#caption", root); if (!c) return; c.textContent = t || ""; c.classList.toggle("user", !!user); });
  const offVoice = voice.onState(() => drawSound(root));

  const talk = () => {
    if (briefingPending) { const b = briefingPending; briefingPending = null; return speakBriefing(b); }
    ctx.listen();
  };
  // Listeners live as long as this view; the canvas outlives it.
  const onCore = (e) => { if (e.target.closest?.(".core-stage") && e.target.id === "core") talk(); };
  const onCoreKey = (e) => { if (e.target.id === "core" && e.target.closest(".core-stage") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); talk(); } };
  root.addEventListener("click", onCore, { signal: ls.signal });
  root.addEventListener("keydown", onCoreKey, { signal: ls.signal });
  $("#mic", root).addEventListener("click", talk);
  $("#composer", root).addEventListener("submit", (e) => {
    e.preventDefault(); voice.ensureAudio();
    const v = $("#say", root).value.trim(); if (!v) return;
    $("#say", root).value = "";
    ctx.converse(v);
  });
  $("#stopBtn", root).addEventListener("click", () => { ctx.conversation.interrupt(); ctx.conversation.endSession(); });
  $("#muteMic", root)?.addEventListener("click", () => ctx.desktop.setMuted(!ctx.agent?.muted));
  $("#newConv", root).addEventListener("click", async () => { await api("/api/conversations", { method: "POST" }); ctx.caption(`Fresh start, ${ctx.settings.profile?.title || "Sir"}. What shall we tackle?`); });
  $("#openBell", root).addEventListener("click", () => document.querySelector("#bellBtn").click());
  $("#hNew", root).addEventListener("click", () => ctx.go("agents", { new: "1" }));
  root.addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (g && !e.target.closest("button:not([data-go]), input")) ctx.go(g.dataset.go, g.dataset.view ? { view: g.dataset.view } : {}); }, { signal: ls.signal });
  quickCommands(root, ctx);
  // The dock lines up with the core rather than with the window.
  const dockLine = () => { const r = $(".cc-centre", root)?.getBoundingClientRect(); if (r?.width) document.documentElement.style.setProperty("--dock-x", innerWidth > 900 ? `${Math.round(r.left + r.width / 2 - innerWidth / 2)}px` : "0px"); };
  const ro = new ResizeObserver(dockLine); ro.observe($(".cc-centre", root)); dockLine();

  drawSound(root); drawWork(root); drawBank(root); drawUsage(root);
  await load(root);
  if (params.open) board?.open(params.open);
  const tick = setInterval(() => { const g = $("#greet", root); if (g) g.textContent = greet(ctx); drawCountdowns(root); }, 30_000);
  const diagT = setInterval(() => drawDiag(root), 15_000);
  if (params.briefing) { try { briefingPending = await api(`/api/briefings/${Number(params.briefing)}`); ctx.caption(`Your ${briefingPending.kind} briefing is ready, ${ctx.settings.profile?.title || "Sir"}. Tap the core to hear it.`); } catch {} }
  return () => { offCore(); offCap(); offVoice?.(); ro.disconnect(); document.documentElement.style.removeProperty("--dock-x"); clearInterval(tick); clearInterval(diagT); ls.abort(); board?.destroy(); board = null; if (stage.contains(document.getElementById("core"))) parkCore(); coreCtl = null; };
}

const reload = debounce(() => load(document), 400), rework = debounce(() => { drawWork(document); drawUsage(document); }, 400), rebank = debounce(() => drawBank(document), 500);
export function refresh(entities) {
  if (entities.includes("*") || entities.some((e) => ["tasks", "reminders", "calendar", "alarms", "notifications", "activity", "projects", "focus", "habits", "finance", "briefing", "settings", "pending", "business"].includes(e))) reload();
  if (entities.includes("*") || entities.some((e) => ["runs", "approvals", "opportunities", "business", "settings"].includes(e))) rework();
  if (entities.includes("*") || entities.includes("finance")) rebank();
  if (entities.includes("health")) drawDiag(document);
}

async function load(root) {
  try { H = await api("/api/home"); } catch (e) { const s = $("#subline", root); if (s) s.textContent = e.status === 0 ? "Offline — reconnecting to SABLE…" : e.message; return; }
  if (!$("#pWeather", root)) return;
  drawWeather(root); drawSchedule(root); drawAlarms(root); drawTasks(root); drawNotifications(root); drawPriorities(root); drawProjects(root); drawActivity(root); drawDiag(root); drawCountdowns(root);
}
const sub = (root, id, text) => { const s = $(`#${id} .w-head .sub`, root); if (s) s.textContent = text || ""; };

/** Agents and business at a glance. Only recorded figures and real tasks. */
async function drawWork(root) {
  let o; try { o = await api("/api/sable/overview"); } catch { return; }
  const w = await api("/api/agents/away").catch(() => null), el = $("#pWork .body", root); if (!el) return;
  const c = o.counts, busy = (c.running || 0) + (c.queued || 0), r = o.revenue;
  sub(root, "pWork", busy ? `${busy} working` : "");
  el.innerHTML = `${w?.total ? `<p class="note"><button class="link" data-to="agents">Since you last looked at Agents: ${w.finished.length} finished, ${w.stopped.length} stopped, ${w.waiting.length} waiting for you</button></p>` : ""}${o.pending.map((a) => `<div class="spread" style="padding:10px 12px;margin-bottom:8px;border:1px solid rgba(201,138,28,.5);border-radius:12px;background:rgba(255,247,228,.75)"><span class="st wait">${icon("approvals")}</span><span class="grow">${esc(a.title)}</span><button class="btn small" data-appr="${esc(a.id)}">Review</button></div>`).join("")}
    ${o.runs.length ? `<div class="stack" style="gap:6px">${o.runs.map((x) => runCard(x)).join("")}</div>` : '<p class="muted" style="margin:0 0 4px">No tasks yet. Give an agent something to research, plan or build.</p>'}
    <div class="figs" style="margin-top:12px"><button class="fig" data-to="revenue"><b>${r.hasRecords ? gbp(r.profit) : "—"}</b><span>${r.hasRecords ? `profit this month, target ${gbp(r.target)}` : `no income recorded, target ${gbp(r.target)}`}</span></button>${o.best ? `<button class="fig" data-to="opportunities" data-id="${o.best.id}"><b>${Math.round(o.best.overall)}<small style="display:inline"> / 100</small></b><span>${esc(o.best.title)}</span></button>` : `<button class="fig" data-to="agents"><b>${busy}</b><span>tasks working or queued</span></button>`}</div>`;
  $$("[data-run]", el).forEach((b) => b.onclick = () => CTX.go("agents", { id: b.dataset.run }));
  $$("[data-appr]", el).forEach((b) => b.onclick = () => CTX.go("approvals", { id: b.dataset.appr }));
  $$("[data-to]", el).forEach((b) => b.onclick = () => CTX.go(b.dataset.to, b.dataset.id ? { id: b.dataset.id } : {}));
}

// ---------------------------------------------------------------- AI usage: what this month's AI work has cost, day by day
let U = null;
async function drawUsage(root) {
  try { U = await api("/api/sable/usage"); } catch { return; }
  const el = $("#pUsage .body", root); if (!el) return;
  const cap = U.month.capPence, pct = cap ? Math.min(100, (U.month.pence / cap) * 100) : 0;
  sub(root, "pUsage", "this month");
  el.innerHTML = `<div class="spread" style="align-items:baseline"><span class="bal" style="font-size:29px">${esc(cost(U.month.pence))}</span><span class="muted" style="font-size:12.8px">limit ${gbp(cap)}</span></div>
    <div id="useChart">${U.daily.length > 1 ? area(days(U)) : ""}</div>
    <div class="prog" style="margin-top:7px"><div class="bar ${pct > 90 ? "bad" : pct > 70 ? "warn" : ""}"><i style="width:${Math.max(pct ? 1.5 : 0, pct)}%"></i></div><span>${esc(cost(U.today.pence))} today</span></div>
    ${U.daily.length > 1 ? "" : `<p class="w-note">${U.daily.length ? "The daily chart appears after a second day of use." : "No AI use recorded yet this month."}</p>`}`;
}
/** Every day from the first recorded one to the last, with the empty days in between as zero. */
const days = (u) => { const by = Object.fromEntries(u.daily.map((x) => [x.day, x.pence])), all = Object.keys(by).sort(), out = []; for (let t = Date.parse(`${all[0]}T12:00:00Z`); t <= Date.parse(`${all.at(-1)}T12:00:00Z`); t += 864e5) { const k = new Date(t).toISOString().slice(0, 10); out.push([k, by[k] || 0]); } return out; };
function area(P) {
  const top = Math.max(...P.map((p) => p[1])) || 1, x = (i) => (i / (P.length - 1)) * 300, y = (v) => 66 - (v / top) * 56, line = P.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const nice = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `<svg class="spark2" viewBox="0 0 300 74" preserveAspectRatio="none" role="img" aria-label="AI cost per day, ${nice(P[0][0])} to ${nice(P.at(-1)[0])}. Highest day ${cost(top)}."><defs><linearGradient id="useFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1f6fd1" stop-opacity=".34"/><stop offset="1" stop-color="#1f6fd1" stop-opacity="0"/></linearGradient></defs><path d="${line}L300,74L0,74Z" fill="url(#useFill)"/><path d="${line}" fill="none" stroke="#1f6fd1" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><div class="spread faint" style="font-size:12px"><span>${nice(P[0][0])}</span><span>${nice(P.at(-1)[0])}</span></div>`;
}
function drawUsageChart(root) {
  const el = $("#useChart", root); if (!el || !U || U.daily.length < 2) return;
  const nice = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  lineChart(el, { series: [{ name: "AI cost", color: "#1f6fd1", points: days(U) }], fmt: cost, xfmt: nice, height: 230, label: "AI cost per day" });
}

// ---------------------------------------------------------------- Bank: the connected account, or the way to connect one
const BANK = { monzo: "Monzo", demo: "Test bank" };
async function drawBank(root) {
  let f; try { f = await api("/api/finance"); } catch (e) { const b = $("#pBank .body", root); if (b) b.innerHTML = `<p class="muted" style="margin:0">${esc(e.message)}</p>`; return; }
  const el = $("#pBank .body", root); if (!el) return;
  const conn = f.connections[0], accts = f.accounts.filter((a) => a.shared !== false && a.shared !== 0 && a.balance != null), main = accts.find((a) => /current/i.test(a.type || "")) || accts[0];
    if (!conn || !main) {
    const waiting = conn?.status === "pending_approval";
    el.innerHTML = `<div class="bank-top"><div class="who"><i>${icon("bank")}</i><div><b>${conn ? esc(BANK[conn.provider] || conn.provider) : "No bank connected"}</b><span>${waiting ? "Approve access in your Monzo app, then sync" : conn ? "Connected, but no account has a balance yet" : "Read-only. Your bank login never touches SABLE."}</span></div></div></div>
      <div class="row wrap" style="margin-top:13px"><button class="btn small primary" id="bkGo">${conn ? "Open Finance" : f.monzoConfigured ? "Connect an account" : "Set up a connection"}</button><button class="btn small" id="bkManual">Record spending by hand</button></div>${conn?.last_error ? `<p class="w-note" style="color:var(--warn)">${esc(conn.last_error)}</p>` : ""}`;
    $("#bkGo", el).onclick = () => CTX.go("money"); $("#bkManual", el).onclick = () => CTX.go("money", { record: "1" }); return;
  }
  const bad = conn.status !== "active", avail = f.position.balances.available ?? main.balance, tx = f.recent.filter((t) => !t.declined);
  const cur = main.currency && main.currency !== "GBP" ? main.currency : "GBP";
  el.innerHTML = `<div class="bank-top"><div class="who"><i>${icon("bank")}</i><div><b>${esc(BANK[conn.provider] || conn.provider)}</b><span>${esc(main.name)}${accts.length > 1 ? `, and ${accts.length - 1} more` : ""}</span></div></div>${f.testData ? '<span class="pill test">TEST DATA</span>' : ""}</div>
    <div class="bal" style="margin-top:12px">${gbp(avail)}</div><div class="muted" style="font-size:12.8px">available, ${esc(cur)}${f.position.balances.overdraftUsed ? ` · overdraft in use ${gbp(f.position.balances.overdraftUsed)}` : ""}</div>
    <div class="flows"><div>${icon("arrowIn")}<span><b>${gbp(f.month.income)}</b>in this month</span></div><div>${icon("arrowOut")}<span><b>${gbp(f.month.spent)}</b>out this month</span></div></div>
    <ul class="txs">${tx.slice(0, 8).map((t, i) => `<li class="${i > 1 ? "w-more" : ""}"><span class="n">${esc(t.merchant || t.description)}</span><time>${esc(new Date(t.created).toLocaleDateString("en-GB", { day: "numeric", month: "short" }))}</time><b class="${t.amount > 0 ? "in" : ""}">${gbp(t.amount, { sign: true })}</b></li>`).join("") || '<li class="muted">No transactions yet.</li>'}</ul>
    <div class="spread" style="margin-top:9px"><span class="faint" style="font-size:12px">${bad ? `<span style="color:var(--bad)">${conn.status === "expired" ? "Access expired" : "Needs attention"}</span>` : conn.last_sync_at ? `Synced ${esc(fmtRel(conn.last_sync_at))}` : "Not synced yet"}</span><span class="row" style="gap:6px">${bad ? "" : '<button class="btn tiny ghost" id="bkSync">Sync now</button>'}<button class="btn tiny" data-go="money"${bad ? "" : ' data-view="transactions"'}>${bad ? "Reconnect" : "Transactions"}</button></span></div>`;
  $(".bank-top", el).style.cursor = "pointer"; $(".bank-top", el).onclick = () => CTX.go("money");
  $("#bkSync", el)?.addEventListener("click", async (e) => { e.target.disabled = true; try { await api("/api/finance/sync", { method: "POST" }); toast("Bank synced."); } catch (x) { toast(x.message, 6000); } drawBank(document); });
}

// ---------------------------------------------------------------- Sound: what SABLE is saying, and the controls for it
function drawSound(root) {
  const el = $("#pMedia .body", root); if (!el) return;
  const on = voice.state === "speaking", vol = CTX.settings.voice?.volume ?? 1, mute = !!CTX.agent?.muted, d = CTX.desktop, text = on ? voice.currentText || voice.lastSpoken || "" : "";
  sub(root, "pMedia", on ? "speaking" : "");
  if (el.dataset.key === "1" && $(".say", el)) {          // keep the slider under the pointer: update in place
    $(".say", el).classList.toggle("on", on); $(".say b", el).textContent = on ? "SABLE is speaking" : "Nothing playing"; $(".say p", el).textContent = on ? text : "Briefings and replies play here."; $("#sStop", el).disabled = !on; return;
  }
  el.dataset.key = "1";
  el.innerHTML = `<div class="say ${on ? "on" : ""}"><div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="grow"><b>${on ? "SABLE is speaking" : "Nothing playing"}</b><p>${on ? esc(text) : "Briefings and replies play here."}</p></div></div>
    <div class="say-ctl"><button class="play" id="sPlay" title="Play your briefing" aria-label="Play your briefing">${icon("play")}</button><button id="sStop" title="Stop" aria-label="Stop" ${on ? "" : "disabled"}>${icon("stop")}</button>${icon("volume")}<input type="range" id="sVol" min="0" max="1" step="0.05" value="${vol}" aria-label="Voice volume">${d ? `<button id="sMic" title="${mute ? "Turn the microphone on" : "Turn the microphone off"}" aria-label="Microphone">${icon(mute ? "micoff" : "mic")}</button>` : ""}</div>
    ${d ? '<div class="row" style="margin-top:9px"><button class="btn tiny ghost" id="sSpot">Open Spotify on this laptop</button></div>' : ""}`;
  $("#sPlay", el).onclick = () => runBriefing(partOfDay(CTX.settings.timezone) === "evening" ? "evening" : "morning");
  $("#sStop", el).onclick = () => { CTX.conversation.interrupt(); CTX.conversation.endSession(); };
  $("#sVol", el).oninput = (e) => voice.configure({ volume: Number(e.target.value) });
  $("#sVol", el).onchange = async (e) => { const volume = Number(e.target.value); try { await api("/api/settings", { method: "PATCH", body: { voice: { volume } } }); CTX.settings.voice = { ...(CTX.settings.voice || {}), volume }; } catch (x) { toast(x.message); } };
  $("#sMic", el)?.addEventListener("click", () => { CTX.desktop.setMuted(!mute); delete el.dataset.key; setTimeout(() => drawSound(document), 400); });
  $("#sSpot", el)?.addEventListener("click", () => computer("open_app", { app: "spotify" }).catch((e) => toast(e.message)));
}

// ---------------------------------------------------------------- System: the computer SABLE runs on
const arc = (label, c) => {
  const v = c?.value, r = 45, L = 2 * Math.PI * r * 0.78, s = c?.status === "error" ? "bad" : c?.status === "warn" ? "warn" : "";
  return `<div title="${esc(c?.detail || "Not reported yet")}"><div class="arc ${s}"><svg viewBox="0 0 104 104" aria-hidden="true"><g transform="rotate(129.6 52 52)"><circle class="t" cx="52" cy="52" r="${r}" stroke-dasharray="${L} 400" stroke-linecap="round"/>${v == null ? "" : `<circle class="v" cx="52" cy="52" r="${r}" stroke-dasharray="${L} 400" stroke-dashoffset="${(L * (1 - Math.max(0.01, Math.min(1, v / 100)))).toFixed(1)}"/>`}</g></svg><b>${v == null ? "—" : `${Math.round(v)}%`}</b></div><span>${label}</span></div>`;
};
function drawDiag(root) {
  const d = CTX.diag(), el = $("#pDiag .body", root), line = $("#subline", root);
  if (!el) return;
  if (!d) { el.innerHTML = '<p class="empty">Running checks…</p>'; return; }
  const issues = d.checks.filter((c) => c.status === "error" || c.status === "warn");
  // Device-side problems found at start-up (microphone, voice, graphics) count too, so the two never disagree.
  const bootIssues = (window.__jarvisBoot?.problems || []).filter((p) => !issues.some((c) => c.label === p.label));
  const n = issues.length + bootIssues.length, get = (k) => d.checks.find((c) => c.name === k);
  if (line) line.textContent = !CTX.session?.brain ? "SABLE is online, but no AI is set up yet. Open AI & costs to set up the free one."
    : n ? `SABLE is online. ${n} item${n === 1 ? " needs" : "s need"} attention.` : "SABLE is online. All available systems are ready.";
  sub(root, "pDiag", d.overall === "ok" ? "" : d.overall === "warn" ? "check" : "fault");
  const pick = ["localai", "ai", "stt", "mic", "database", "network", "cpu", "ram", "storage"].map(get).filter(Boolean);
  el.innerHTML = `<div class="rings3">${arc("Processor", get("cpu"))}${arc("Memory", get("ram"))}${arc("Storage", get("storage"))}</div>
    <div class="w-more" style="margin-top:14px"><div class="diag-mini">${pick.map((c) => `<div title="${esc(c.detail)}">${statusDot(c.status)}<span>${esc(c.label.replace(/ \((free|optional).*\)/, ""))}${c.value != null ? ` · ${c.value}%` : ""}</span></div>`).join("")}</div>${issues.map((i) => `<p class="muted" style="font-size:12.8px;margin:9px 0 0">${esc(i.label)}: ${esc(i.detail)}</p>`).join("")}<button class="btn small" data-go="diagnostics" style="margin-top:14px">Open System</button></div>
    ${issues.length ? `<button class="w-less" data-go="diagnostics" style="display:block;text-align:left;margin-top:11px;font-size:12.8px;color:var(--muted)">${statusDot(issues[0].status)} ${esc(issues[0].label)}: ${esc(issues[0].detail).slice(0, 90)}</button>` : ""}`;
}

function drawWeather(root) {
  const el = $("#pWeather .body", root), w = H.weather;
  if (!w) { el.innerHTML = `<p class="muted" style="margin:0">Weather unavailable${H.weatherError ? `: ${esc(H.weatherError)}` : ""}.</p>`; return; }
  sub(root, "pWeather", ""); $("#pWeather .label", root).firstChild.textContent = w.place;
  const c = w.current, t = w.today, hhmm = (s) => (s ? s.slice(11, 16) : "—");
  el.innerHTML = `<div class="wx-hero"><div><div class="temp">${c.temp}<sup>${w.unitTemp}</sup></div><p>${esc(c.summary[0].toUpperCase() + c.summary.slice(1))}</p><small>High ${t.high}° · Low ${t.low}° · feels ${c.feels}°</small></div><span class="ico">${wxIcon(c.code, c.isDay)}</span></div>
    <div class="w-more" style="margin-top:14px"><div class="wx-meta"><div><b>${t.uv ?? "—"}</b>UV index</div><div><b>${c.wind}</b>${w.unitWind} wind</div><div><b>${t.rain ?? "—"}%</b>rain chance</div><div><b>${hhmm(t.sunrise)}</b>sunrise</div><div><b>${hhmm(t.sunset)}</b>sunset</div><div><b>${c.humidity ?? "—"}%</b>humidity</div></div>
    <div class="wx-days">${w.daily.slice(1, 6).map((x) => `<div><b>${new Date(x.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" })}</b>${wxIcon(x.code)}<div class="num">${x.high}°<span class="faint"> ${x.low}°</span></div></div>`).join("")}</div>
    <p class="w-note">${esc(w.source)}, updated ${esc(fmtTime(w.fetchedAt))}</p><button class="btn small" data-go="world" style="margin-top:12px">Open World</button></div>`;
}

let week = null;
async function drawSchedule(root) {
  const el = $("#pSchedule .body", root), tz = H.timezone, today = localDay(Date.now(), tz), next = H.nextEvent;
  const noon = new Date(`${today}T12:00:00Z`), mon = new Date(noon.getTime() - ((noon.getUTCDay() + 6) % 7) * 864e5), D7 = Array.from({ length: 7 }, (_, i) => new Date(mon.getTime() + i * 864e5).toISOString().slice(0, 10));
  $("#pSchedule .label", root).firstChild.textContent = noon.toLocaleDateString("en-GB", { month: "long" });
  const paint = (events) => {
    const has = new Set(events.map((e) => (e.all_day ? String(e.start).slice(0, 10) : localDay(e.start, tz)))), todays = H.events.filter((e) => (e.all_day ? String(e.start).slice(0, 10) : localDay(e.start, tz)) === today);
    const row = (e, extra = "") => `<div class="next-ev"><div><b>${esc(e.title)}</b><span>${extra}${e.all_day ? "all day" : `${hm(e.start, tz)}${e.end ? ` to ${hm(e.end, tz)}` : ""}`}${e.location ? ` · ${esc(e.location)}` : ""}</span></div></div>`;
    el.innerHTML = `<div class="wk">${["M", "T", "W", "T", "F", "S", "S"].map((x) => `<b aria-hidden="true">${x}</b>`).join("")}${D7.map((x) => `<button data-go="calendar" class="${x === today ? "now" : ""} ${has.has(x) ? "has" : ""}" aria-label="${new Date(`${x}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}${has.has(x) ? ", has events" : ""}">${Number(x.slice(8))}</button>`).join("")}</div>
      ${todays.length ? todays.map((e) => row(e)).join("") : next ? row(next, `${esc(new Date(next.start).toLocaleDateString("en-GB", { timeZone: tz, weekday: "long" }))}, `) : '<p class="muted" style="margin:0;font-size:13.3px">Nothing coming up in your calendar.</p>'}`;
  };
  paint(week || []);
  try { const r = await api(`/api/calendar?from=${encodeURIComponent(zonedToISO(D7[0], "00:00", tz))}&to=${encodeURIComponent(zonedToISO(new Date(mon.getTime() + 7 * 864e5).toISOString().slice(0, 10), "00:00", tz))}`); week = r.events || r; if (el.isConnected) paint(week); } catch {}
}

function drawAlarms(root) {
  const el = $("#pAlarms .body", root), a = H.alarms, tz = H.timezone;
  if (a.ringing.length) { el.innerHTML = `<div class="banner" style="margin:0">⏰ ${esc(a.ringing[0].label)} is ringing.</div>`; return; }
  el.innerHTML = a.next ? `<div class="spread"><div><div class="big">${hm(a.next.at, tz)}</div><div class="muted" style="font-size:13px;margin-top:4px">${esc(a.next.label)} · ${esc(new Date(a.next.at).toLocaleDateString("en-GB", { timeZone: tz, weekday: "long" }))}</div></div><span class="pill info" data-count="${esc(a.next.at)}">${esc(fmtRel(a.next.at))}</span></div>
      ${a.upcoming.filter((x) => x.at !== a.next.at).slice(0, 3).map((x) => `<div class="spread faint" style="font-size:12.5px;margin-top:6px"><span>${esc(x.label)}${x.snoozed ? " (snoozed)" : ""}</span><span class="num">${esc(new Date(x.at).toLocaleString("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit" }))}</span></div>`).join("")}`
    : `<p class="muted" style="margin:0 0 8px">No alarms set.</p><button class="btn small" id="quickAlarm">${icon("plus")}Set an alarm</button>`;
  $("#quickAlarm", el)?.addEventListener("click", () => alarmDialog());
}

async function drawTasks(root) {
  const el = $("#pTasks .body", root), t = H.tasks, tz = H.timezone, today = localDay(Date.now(), tz);
  let done = []; try { done = (await api("/api/tasks?all=1")).filter((x) => x.done && x.completed_at && localDay(/[zZ]|[+-]\d\d:?\d\d$/.test(x.completed_at) ? x.completed_at : `${x.completed_at.replace(" ", "T")}Z`, tz) === today); } catch {}
  if (!el?.isConnected) return;
  const due = [...t.overdue, ...t.dueToday.filter((x) => !t.overdue.some((o) => o.id === x.id))], rest = t.open.filter((x) => !due.some((o) => o.id === x.id)), total = due.length + done.length;
  const row = (x, cls = "") => `<li class="${x.done ? "done" : ""} ${cls}"><button class="check ${x.done ? "on" : ""}" data-done="${x.id}" data-was="${x.done ? 1 : ""}" aria-label="${x.done ? "Reopen" : "Complete"} ${esc(x.title)}"></button><span class="t">${esc(x.title)}</span>${t.overdue.some((o) => o.id === x.id) ? '<small style="color:var(--bad)">overdue</small>' : x.priority === 1 && !x.done ? "<small>high</small>" : x.due && x.due > today ? `<small>${esc(new Date(`${x.due}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }))}</small>` : ""}</li>`;
  const list = [...due, ...done.map((x) => ({ ...x, done: 1 }))], shown = list.length ? list : rest;
  el.innerHTML = `${list.length ? "" : `<p class="muted" style="margin:0 0 6px;font-size:13.3px">${rest.length ? "Nothing due today. Next up:" : "No open tasks."}</p>`}<ul class="todo">${shown.map((x, i) => row(x, i > 4 ? "w-more" : "")).join("")}${list.length ? rest.slice(0, 8).map((x) => row(x, "w-more")).join("") : ""}</ul>
    ${total ? `<div class="prog"><div class="bar"><i style="width:${Math.round((done.length / total) * 100)}%"></i></div><span>${done.length} / ${total}</span></div>` : ""}
    <p class="w-note">${t.total} open${H.reminders[0] ? ` · next reminder: ${esc(H.reminders[0].text)} ${esc(fmtRel(H.reminders[0].due_at))}` : ""}</p>`;
  $$("[data-done]", el).forEach((b) => b.onclick = async () => { b.classList.toggle("on"); try { await api(`/api/tasks/${b.dataset.done}`, { method: "PATCH", body: { done: !b.dataset.was } }); toast(b.dataset.was ? "Reopened." : "Done."); } catch (e) { b.classList.toggle("on"); toast(e.message); } });
}

const NICON = { reminder: "alarm", alarm: "alarm", event: "calendar", briefing: "briefing", system: "cpu", approval: "approvals", agent: "agents", finance: "bank", automation: "automations", focus: "focus", project: "projects" };
function drawNotifications(root) {
  const el = $("#pNotify .body", root), n = H.notifications, L = n.latest.slice(0, 8);
  sub(root, "pNotify", n.unread ? `${n.unread} unread` : "");
  el.innerHTML = L.length ? `<ul class="msgs">${L.map((x, i) => `<li class="${i > 2 ? "w-more" : ""}"><i>${icon(NICON[x.kind] || "notifications")}</i><div><b>${esc(x.title)}</b>${x.body ? `<p>${esc(x.body)}</p>` : ""}</div><time>${esc(new Date(x.created_at).toLocaleTimeString("en-GB", { timeZone: H.timezone, hour: "2-digit", minute: "2-digit" }))}</time></li>`).join("")}</ul>` : '<p class="muted" style="margin:0">All quiet.</p>';
}

function drawPriorities(root) {
  const el = $("#pPriorities .body", root), items = [];
  for (const p of H.pending) items.push(`<li class="item" style="border-color:rgba(201,138,28,.5)"><div class="grow"><div>${esc(p.summary)}</div><div class="meta">Waiting for your confirmation</div></div><button class="btn tiny primary" data-pend="${esc(p.id)}" data-d="confirm">Yes</button><button class="btn tiny ghost" data-pend="${esc(p.id)}" data-d="reject">No</button></li>`);
  for (const t of H.tasks.overdue.slice(0, 3)) items.push(`<li class="item"><span class="dot bad"></span><div class="grow"><div>${esc(t.title)}</div><div class="meta">overdue since ${esc(t.due)}</div></div></li>`);
  for (const t of H.tasks.open.filter((x) => x.priority === 1 && !H.tasks.overdue.some((o) => o.id === x.id)).slice(0, 3)) items.push(`<li class="item"><span class="dot warn"></span><div class="grow"><div>${esc(t.title)}</div><div class="meta">high priority${t.due ? ` · due ${esc(t.due)}` : ""}</div></div></li>`);
  if (H.business.followUps) items.push(`<li class="item clickable" data-go="business"><span class="dot live"></span><div class="grow">${H.business.followUps} client follow-up${H.business.followUps === 1 ? "" : "s"} due</div></li>`);
  if (H.business.overdueInvoices) items.push(`<li class="item clickable" data-go="business"><span class="dot bad"></span><div class="grow">${H.business.overdueInvoices} overdue invoice${H.business.overdueInvoices === 1 ? "" : "s"}</div></li>`);
  const openHabits = H.habits.filter((h) => h.frequency === "daily" && !h.doneToday);
  if (openHabits.length) items.push(`<li class="item clickable" data-go="goals"><span class="dot"></span><div class="grow"><div>Habits left today</div><div class="meta">${openHabits.map((h) => esc(h.name)).join(", ")}</div></div></li>`);
  if (H.focus.active) items.push(`<li class="item clickable" data-go="focus"><span class="dot live"></span><div class="grow"><div>Focus: ${esc(H.focus.active.label)}</div><div class="meta">${Math.ceil(H.focus.active.remainingSeconds / 60)} min left</div></div></li>`);
  if (H.money && !H.money.connected) {} else if (H.money?.connected) items.push(`<li class="item clickable" data-go="money"><span class="dot ok"></span><div class="grow"><div>${gbp(H.money.projected)} projected to month end${H.money.testData ? ' <span class="pill test">TEST DATA</span>' : ""}</div><div class="meta">≈ ${gbp(H.money.perDay)} a day · available ${gbp(H.money.available)}</div></div></li>`);
  el.innerHTML = items.length ? `<ul class="list">${items.join("")}</ul>` : `<p class="muted" style="margin:0">Nothing pressing. A rare luxury, ${esc(CTX.settings.profile?.title || "Sir")}.</p>`;
  $$("[data-pend]", el).forEach((b) => b.onclick = async () => { try { const r = await api(`/api/pending/${b.dataset.pend}`, { method: "POST", body: { decision: b.dataset.d } }); toast(r.status === "done" ? "Done — confirmed." : "Cancelled."); } catch (e) { toast(e.message); } });
}

function drawProjects(root) {
  const el = $("#pProjects .body", root);
  el.innerHTML = H.projects.length ? `<div class="stack" style="gap:10px">${H.projects.map((p) => `<div><div class="spread" style="font-size:13.5px"><span class="clip">${esc(p.title)}</span><span class="num faint">${p.progress.percent}%</span></div><div class="bar" style="margin-top:5px"><i style="width:${p.progress.percent}%"></i></div>${p.progress.overdue ? `<div class="faint" style="font-size:11.5px;color:var(--bad)">${p.progress.overdue} overdue</div>` : ""}</div>`).join("")}</div>` : '<p class="muted" style="margin:0">No active projects. Say “I want to start…” and SABLE will plan one.</p>';
}

function drawActivity(root) {
  const el = $("#pActivity .body", root);
  el.innerHTML = H.activity.length ? `<div class="feed">${H.activity.slice(0, 14).map((a, i) => `<div class="ev ${i > 3 ? "w-more" : ""}"><time>${esc(new Date(a.at).toLocaleTimeString("en-GB", { timeZone: H.timezone, hour: "2-digit", minute: "2-digit" }))}</time><div style="font-size:12.5px">${esc(a.summary)}</div></div>`).join("")}</div>` : '<p class="muted" style="margin:0">Nothing yet today.</p>';
}

function drawCountdowns(root) { $$("[data-count]", root).forEach((el) => { el.textContent = fmtRel(el.dataset.count); }); }

// ---------------------------------------------------------------- Quick commands (each one performs a real action)
function quickCommands(root, ctx) {
  const d = ctx.desktop;
  const cmds = [
    ["briefing", "Morning briefing", () => runBriefing("morning")],
    ["alarm", "Set alarm", () => alarmDialog()],
    ["focus", "Focus 25 min", async () => { await api("/api/focus/start", { method: "POST", body: { minutes: ctx.settings.focus?.workMinutes || 25, label: "Focus" } }); toast("Focus session started."); }],
    ["tasks", "Add task", () => taskDialog()],
    ["calendar", "Today's schedule", () => ctx.converse("What's on my schedule today?")],
    ["money", "Record spending", () => ctx.go("money", { record: "1" })],
    ["computer", "Open Chrome", () => computer("open_app", { app: "chrome" }), !d],
    ["download", "Screenshot", () => computer("screenshot", {}), !d],
    ["alarm", "Test alarm", async () => { await api("/api/alarms/test", { method: "POST", body: {} }); toast(d ? "Test alarm sent to this laptop." : "Test alarm sent."); }],
    ["diagnostics", "Run diagnostics", () => ctx.go("diagnostics")],
  ].filter((c) => !c[3]);
  $("#qa", root).innerHTML = cmds.map(([ic, label], i) => `<button data-q="${i}" class="${i > 2 ? "extra" : ""}">${icon(ic)}<span>${esc(label)}</span></button>`).join("") + `<button id="qaMore" aria-expanded="false">${icon("more")}<span>More</span></button>`;
  $("#qaMore", root).onclick = (e) => { const on = $("#qa", root).classList.toggle("all"), b = e.currentTarget; b.setAttribute("aria-expanded", String(on)); $("span", b).textContent = on ? "Fewer" : "More"; };
  $$("[data-q]", root).forEach((b) => b.onclick = async () => { b.disabled = true; try { await cmds[Number(b.dataset.q)][2](); } catch (e) { toast(e.message); } finally { b.disabled = false; } });
}
async function computer(action, args) {
  const r = await api("/api/computer", { method: "POST", body: { action, args } });
  toast(r.ok ? (action === "screenshot" ? `Screenshot saved${r.result?.file ? `: ${r.result.file}` : ""}.` : "Done.") : r.error || "The laptop couldn't do that.", 6000);
}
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
export async function alarmDialog(a = {}) {
  const v = await formDialog("Set an alarm", [
    { name: "time", label: "Time", type: "time", value: a.time || "07:00", required: true },
    { name: "label", label: "Label", value: a.label || "Wake up" },
    { name: "repeat", label: "Repeat", type: "select", value: a.repeat || "once", options: [["once", "Once"], ["daily", "Every day"], ["weekdays", "Weekdays"], ["weekends", "Weekends"], ["custom", "Custom days"]] },
    { name: "days", label: "Custom days", type: "days", value: a.days || [] },
  ], { ok: "Set alarm" });
  if (!v) return null;
  try { const r = await api("/api/alarms", { method: "POST", body: v }); toast(`Alarm set: ${r.next_local}.`); return r; } catch (e) { toast(e.message); return null; }
}
async function taskDialog() {
  const v = await formDialog("Add a task", [
    { name: "title", label: "Task", required: true },
    { name: "due", label: "Due date", type: "date" },
    { name: "priority", label: "Priority", type: "select", value: "2", options: [["1", "High"], ["2", "Normal"], ["3", "Low"]] },
  ], { ok: "Add" });
  if (!v) return;
  const r = await send("/api/tasks", { title: v.title, due: v.due || null, priority: Number(v.priority) });
  toast(r?.queued ? "Saved offline — it will sync when you're back online." : "Task added.");
}
void confirmDialog;
