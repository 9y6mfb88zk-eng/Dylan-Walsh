// Projects: every project keeps its own memory — goal, stage, milestones and tasks, notes, the studio material it came
// from, and its own conversation with SABLE. Come back any time and carry on exactly where you left off.
import { api, uid } from "../api.js";
import { $, $$, esc, icon, toast, formDialog, confirmDialog, fmtDay, ago } from "../util.js";
import { md } from "../sable/md.js";
import { enter, reveal } from "../sable/motion.js";

const KINDS = [["business", "Business", "business"], ["game", "Game", "game"], ["channel", "Channel", "film"], ["video", "Video", "film"], ["software", "Software", "code"], ["research", "Research", "intel"],
  ["personal", "Personal", "projects"], ["client", "Client", "business"], ["idea", "Idea", "bulb"], ["goal", "Goal", "target"], ["plan", "Plan", "documents"], ["learning", "Learning", "memory"], ["creative", "Creative", "pen"]];
const KIND = Object.fromEntries(KINDS.map(([k, l, i]) => [k, { label: l, icon: i }]));
const FILTERS = [["", "All"], ["business", "Business"], ["game", "Games"], ["channel", "Channels"], ["video", "Videos"], ["software", "Software"], ["research", "Research"], ["other", "Other"]];
const MAIN = new Set(["business", "game", "channel", "video", "software", "research"]);
const WS_ROUTE = { business: "bizlab", content: "content", game: "game", trading: "trading" };
const WS_LABEL = { business: "Business Lab", content: "Content Studio", game: "Game Studio", trading: "Trading Lab" };
const TOOL_ICON = { ideas: "bulb", market: "intel", competitors: "target", pricing: "money", plan: "documents", niche: "target", titles: "spark", calendar: "calendar", script: "pen", concepts: "game", gdd: "documents", code: "code" };
const STARTERS = { business: ["What should I do first this week?", "Stress-test the pricing", "Who exactly is the first customer?"], game: ["What should the first prototype prove?", "Sharpen the core loop", "What's the smallest version worth building?"],
  channel: ["Plan the first five videos", "What makes this channel different?", "Draft a channel description"], video: ["Tighten the hook", "Write the shot list", "What's the thumbnail idea?"],
  software: ["Break the MVP into steps", "What's the riskiest part?", "Draft the data model"], research: ["Summarise what we know", "What's still unverified?", "What should I look into next?"] };

let sel = null, filter = "", CTX = null, streaming = null;

export async function render(root, ctx, params = {}) {
  CTX = ctx;
  if (params.focus) sel = Number(params.focus);
  root.innerHTML = `<div class="ws pj" data-ws="projects">
    <header class="ws-head">
      <div class="ws-title"><span class="ws-orb tint-blue">${icon("projects")}</span><div><h2 class="title">Projects</h2><p>Each project remembers its goal, stage, material and conversation, so SABLE can pick up exactly where you left off.</p></div></div>
      <button class="btn small primary" id="pjAdd">${icon("plus")}New project</button>
    </header>
    <div class="seg pj-filter" id="pjFilter">${FILTERS.map(([k, l]) => `<button type="button" data-f="${k}">${l}</button>`).join("")}</div>
    <div class="pj-wrap" id="pjWrap"><aside class="pj-rail" id="pjList" aria-label="Projects"></aside><section class="pj-main" id="pjMain"></section></div></div>`;
  $$("[data-f]", root).forEach((b) => b.onclick = () => { filter = b.dataset.f; load(true); });
  $("#pjAdd", root).onclick = () => edit();
  await load(true);
  return () => { streaming?.abort(); streaming = null; };
}
export function refresh(e) {
  if (streaming || document.querySelector(".pj-main :focus")) return;          // never redraw under a reply or while typing
  if (e.includes("*") || e.includes("projects") || e.includes("tasks") || e.includes("lab")) load(false);
}

async function load(animate) {
  $$("[data-f]").forEach((b) => b.classList.toggle("active", b.dataset.f === filter));
  const L = $("#pjList"); if (!L) return;
  let all;
  try { all = await api("/api/projects"); } catch (e) { L.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const list = all.filter((p) => !filter || (filter === "other" ? !MAIN.has(p.kind) : p.kind === filter));
  if (!list.some((p) => p.id === sel)) sel = list[0]?.id ?? null;
  L.innerHTML = list.length ? list.map((p) => `<button type="button" class="glass-card pj-card lift ${p.id === sel ? "sel" : ""}" data-p="${p.id}" aria-pressed="${p.id === sel}">
      <span class="pj-card-top"><span class="chip">${icon(KIND[p.kind]?.icon || "projects")}${esc(KIND[p.kind]?.label || p.kind)}</span>${p.status !== "active" ? `<span class="chip ${p.status === "done" ? "ok" : ""}">${esc(p.status)}</span>` : ""}</span>
      <b class="pj-card-t">${esc(p.title)}</b>
      <span class="pj-card-s">${p.stage ? `${esc(p.stage)} · ` : ""}${p.progress.done}/${p.progress.total} tasks</span>
      <span class="bar pj-bar"><i style="width:${p.progress.percent}%"></i></span></button>`).join("")
    : `<div class="glass-card pj-empty"><p>${filter ? "No projects of this type yet." : "No projects yet."}</p><p class="faint ws-small">Open an idea in Business Lab, Game Studio or Content Studio and press <b>Make it a project</b>, or start one here.</p></div>`;
  $$("[data-p]", L).forEach((b) => b.onclick = () => { if (sel === Number(b.dataset.p)) return; sel = Number(b.dataset.p); streaming?.abort(); load(true); });
  if (animate) enter(L, { stagger: 30 });
  await drawDetail(animate);
}

async function drawDetail(animate) {
  const el = $("#pjMain"); if (!el) return;
  if (!sel) { el.innerHTML = `<div class="glass-card pj-none"><span class="ws-orb tint-blue">${icon("projects")}</span><p>Choose a project, or start one.</p></div>`; return; }
  let c;
  try { c = await api(`/api/projects/${sel}/context`); } catch (e) { el.innerHTML = `<div class="glass-card"><p class="error">${esc(e.message)}</p></div>`; return; }
  const p = c.project, k = KIND[p.kind] || { label: p.kind, icon: "projects" };
  const stages = p.milestones;
  const current = stages.find((m) => m.title === p.stage) || stages.find((m) => !m.done);
  const source = c.items.find((i) => i.kind !== "doc") || c.items[0];
  el.innerHTML = `
    <article class="glass-card pj-hero">
      <div class="pj-hero-top"><span class="chip">${icon(k.icon)}${esc(k.label)}</span><span class="chip ${p.status === "done" ? "ok" : p.status === "paused" ? "warn" : ""}">${esc(p.status)}</span>${p.deadline ? `<span class="chip">${icon("calendar")}Due ${esc(fmtDay(p.deadline + "T12:00:00Z"))}</span>` : ""}
        <span class="grow"></span><button class="btn tiny ghost" id="pjEdit">${icon("edit")}Edit</button><button class="btn tiny ghost danger-ghost" id="pjDel" title="Delete project" aria-label="Delete project">${icon("trash")}</button></div>
      <h2 class="pj-title">${esc(p.title)}</h2>
      <p class="pj-goal">${esc(p.goal || "No goal written yet.")}</p>
      ${stages.length ? `<ol class="pj-stages" aria-label="Stages">${stages.map((m, i) => `<li><button type="button" class="pj-stage ${m.done ? "done" : ""} ${m === current ? "now" : ""}" data-stage="${esc(m.title)}" title="${m === current ? "Current stage" : "Set as the current stage"}"><i>${m.done ? icon("check") : i + 1}</i><span>${esc(m.title)}</span></button></li>`).join("")}</ol>` : ""}
      <div class="pj-stats"><div><b>${p.progress.percent}%</b><span>complete</span></div><div><b>${p.progress.done}/${p.progress.total}</b><span>tasks</span></div><div><b>${p.progress.milestonesDone}/${p.progress.milestonesTotal}</b><span>stages</span></div><div><b>${c.items.length}</b><span>studio items</span></div>${p.progress.overdue ? `<div class="bad"><b>${p.progress.overdue}</b><span>overdue</span></div>` : ""}</div>
    </article>
    <div class="pj-cols">
      <div class="pj-col">
        <article class="glass-card pj-sec">
          <div class="spread"><span class="label">Plan</span><div class="row"><button class="btn tiny" id="addM">${icon("plus")}Stage</button><button class="btn tiny" id="addT">${icon("plus")}Task</button></div></div>
          <div class="pj-plan">${stages.map((m) => `<div class="pj-ms ${m === current ? "now" : ""}"><div class="pj-ms-h"><button class="check ${m.done ? "on" : ""}" data-ms="${m.id}" data-done="${m.done ? 1 : 0}" aria-label="Mark “${esc(m.title)}” done"></button><b>${esc(m.title)}</b>${m.due ? `<span class="faint ws-small">${esc(fmtDay(m.due + "T12:00:00Z"))}</span>` : ""}</div>
              <ul class="pj-tasks">${m.tasks.map(taskRow).join("") || '<li class="faint ws-small">No tasks yet.</li>'}</ul></div>`).join("")}
            ${p.tasks.filter((t) => !t.milestone_id).length ? `<div class="pj-ms"><div class="pj-ms-h"><b>Other tasks</b></div><ul class="pj-tasks">${p.tasks.filter((t) => !t.milestone_id).map(taskRow).join("")}</ul></div>` : ""}
            ${!stages.length && !p.tasks.length ? `<p class="faint">Nothing planned yet. Ask SABLE to plan the next steps, or add a stage.</p>` : ""}</div>
        </article>
        <article class="glass-card pj-sec">
          <div class="spread"><span class="label">Material</span>${source ? `<span class="faint ws-small">from ${esc(WS_LABEL[source.workspace] || source.workspace)}</span>` : ""}</div>
          ${c.items.length ? `<div class="pj-items">${c.items.map((it) => `<button type="button" class="lab-kid tint-${esc(it.tone || "blue")}" data-open="${it.id}" data-ws="${esc(it.workspace)}">${icon(it.data.code ? "code" : TOOL_ICON[it.tool] || (it.kind === "doc" ? "documents" : "spark"))}<span><b>${esc(it.title)}</b><small>${it === source ? "Original idea · " : ""}${esc(WS_LABEL[it.workspace] || it.workspace)} · ${it.kind === "doc" ? `${it.data.words} words` : esc(it.data.tag || it.tool || "card")}${it.data.research ? " · researched" : ""}</small></span></button>`).join("")}</div>`
            : `<p class="faint ws-small">Nothing linked yet. Anything you develop from this project's idea in a studio (pricing, scripts, design documents, code) appears here.</p>`}
        </article>
        <article class="glass-card pj-sec">
          <div class="spread"><span class="label">Notes &amp; decisions</span><span class="faint ws-small" id="notesState"></span></div>
          <textarea class="inp pj-notes" id="pjNotes" placeholder="Decisions, names, links… SABLE reads these every time you talk about this project.">${esc(p.notes || "")}</textarea>
        </article>
      </div>
      <article class="glass-card pj-chat" id="pjChat">
        <div class="spread pj-chat-h"><span class="label">${icon("sable")}Project assistant</span><span class="faint ws-small">${c.messages.length ? `${c.messages.length} messages · kept with this project` : "Its own conversation, kept with this project"}</span></div>
        <div class="pj-msgs" id="pjMsgs" aria-live="polite">${c.messages.length ? c.messages.map(msgHtml).join("") : `<div class="pj-chat-empty"><p class="faint">SABLE already knows this project: its goal, stage, plan, notes and studio material. Ask for the next step.</p><div class="aic-starters">${(STARTERS[p.kind] || STARTERS.business).map((t) => `<button type="button" class="chip ws-ex" data-start="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>`}</div>
        <form class="pill-input pj-compose" id="pjForm" autocomplete="off"><input id="pjText" placeholder="Continue with ${esc(p.title)}…" aria-label="Message about this project" maxlength="4000"><button class="icon-btn" aria-label="Send">${icon("send")}</button></form>
        <p class="faint ws-small pj-cost">Each message is one AI request. Nothing runs until you send.</p>
      </article>
    </div>`;
  if (animate) reveal([...el.children[0].children, ...$$(".pj-cols > *, .pj-col > *", el)], { stagger: 40 });
  const box = $("#pjMsgs", el); box.scrollTop = box.scrollHeight;
  wireMessages(box);

  $("#pjEdit", el).onclick = () => edit(p);
  $("#pjDel", el).onclick = async () => { if (await confirmDialog(`Delete “${p.title}”?`, "Its plan, tasks, notes and project conversation are deleted. The original ideas stay in their studios.", { ok: "Delete", danger: true })) { await api(`/api/projects/${p.id}`, { method: "DELETE" }); sel = null; toast("Project deleted."); load(true); } };
  $$("[data-stage]", el).forEach((b) => b.onclick = async () => { await api(`/api/projects/${p.id}`, { method: "PATCH", body: { stage: b.dataset.stage } }); toast(`Stage: ${b.dataset.stage}`); load(false); });
  $$("[data-ms]", el).forEach((b) => b.onclick = () => api(`/api/milestones/${b.dataset.ms}`, { method: "PATCH", body: { done: b.dataset.done !== "1" } }).then(() => load(false)));
  $$("[data-tdone]", el).forEach((b) => b.onclick = () => api(`/api/tasks/${b.dataset.tdone}`, { method: "PATCH", body: { done: !b.classList.contains("on") } }).then(() => load(false)));
  $("#addM", el).onclick = async () => { const v = await formDialog("Add stage", [{ name: "title", label: "Stage", required: true }, { name: "due", label: "Due", type: "date" }]); if (v) { await api(`/api/projects/${p.id}/milestones`, { method: "POST", body: { title: v.title, due: v.due || null } }); load(false); } };
  $("#addT", el).onclick = async () => {
    const v = await formDialog("Add task", [{ name: "title", label: "Task", required: true }, { name: "due", label: "Due", type: "date" }, { name: "milestone", label: "Stage", type: "select", value: current ? String(current.id) : "", options: [["", "None"], ...stages.map((m) => [String(m.id), m.title])] }]);
    if (v) { await api("/api/tasks", { method: "POST", body: { title: v.title, due: v.due || null, projectId: p.id, milestoneId: v.milestone ? Number(v.milestone) : null } }); load(false); }
  };
  let notesT = null;
  $("#pjNotes", el).addEventListener("input", (e) => { $("#notesState", el).textContent = "Editing…"; clearTimeout(notesT); notesT = setTimeout(async () => { await api(`/api/projects/${p.id}`, { method: "PATCH", body: { notes: e.target.value } }); const s = $("#notesState"); if (s) s.textContent = "Saved"; }, 700); });
  $$("[data-open]", el).forEach((b) => b.onclick = () => CTX.go(WS_ROUTE[b.dataset.ws] || "bizlab", { open: Number(b.dataset.open) }));
  $$("[data-start]", el).forEach((b) => b.onclick = () => send(p, b.dataset.start));
  $("#pjForm", el).addEventListener("submit", (e) => { e.preventDefault(); const t = $("#pjText", el); const v = t.value.trim(); if (!v) return; t.value = ""; send(p, v); });
}

const taskRow = (t) => `<li class="${t.done ? "done" : ""}"><button class="check ${t.done ? "on" : ""}" data-tdone="${t.id}" aria-label="Mark task done"></button><span class="grow">${esc(t.title)}</span>${t.due ? `<span class="faint ws-small">${esc(fmtDay(t.due + "T12:00:00Z"))}</span>` : ""}</li>`;
const msgHtml = (m) => `<div class="msg ${m.role}" data-id="${m.id}"><div class="who">${m.role === "user" ? "You" : "SABLE"} · ${esc(ago(m.created_at))}</div><div class="txt ${m.role === "assistant" ? "md" : ""}">${m.role === "assistant" ? md(m.content) : esc(m.content)}</div>${m.role === "assistant" ? `<button class="btn tiny ghost msg-copy" data-copy title="Copy reply">${icon("documents")}Copy</button>` : ""}${m.sources?.length ? `<div class="sources">${m.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a>`).join("")}</div>` : ""}</div>`;
function wireMessages(box) {
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]"); if (!b) return;
    const txt = b.closest(".msg")?.querySelector(".txt")?.innerText || "";
    try { await navigator.clipboard.writeText(txt); toast("Copied."); } catch { toast("Couldn't reach the clipboard."); }
  });
}

async function send(p, text) {
  if (streaming) return toast("SABLE is still replying.");
  const box = $("#pjMsgs"); if (!box) return;
  box.querySelector(".pj-chat-empty")?.remove();
  box.insertAdjacentHTML("beforeend", `<div class="msg user"><div class="who">You · now</div><div class="txt">${esc(text)}</div></div><div class="msg assistant live"><div class="who">SABLE · thinking…</div><div class="txt md"><span class="aic-typing"><i></i><i></i><i></i></span></div></div>`);
  box.scrollTop = box.scrollHeight;
  const live = box.querySelector(".msg.live"), out = live.querySelector(".txt"), who = live.querySelector(".who");
  const ac = new AbortController(); streaming = ac;
  CTX.core?.set?.("thinking", true);
  let reply = "", failed = null, frame = 0;
  const paint = () => { frame = 0; out.innerHTML = md(reply); box.scrollTop = box.scrollHeight; };
  try {
    const res = await fetch("/api/chat/stream", { method: "POST", credentials: "same-origin", signal: ac.signal, headers: { "content-type": "application/json", "x-jarvis": "1" }, body: JSON.stringify({ text, projectId: p.id, clientId: uid() }) });
    if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); throw new Error(j.error || `Request failed (${res.status})`); }
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const line = buf.slice(0, i).split("\n").find((l) => l.startsWith("data: ")); buf = buf.slice(i + 2);
        if (!line) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.type === "delta") { if (!reply) { who.textContent = "SABLE · writing"; CTX.core?.set?.("thinking", false); } reply += ev.text; frame ||= requestAnimationFrame(paint); }
        else if (ev.type === "tool") who.textContent = `SABLE · ${ev.name === "web_search" ? "searching the web" : ev.name.replace(/_/g, " ")}…`;
        else if (ev.type === "done") reply = ev.reply || reply;
        else if (ev.type === "error") failed = ev.error;
      }
    }
  } catch (e) { if (e.name !== "AbortError") failed = e.message; }
  finally { streaming = null; CTX.core?.set?.("thinking", false); if (frame) cancelAnimationFrame(frame); }
  if (!live.isConnected) return;
  if (failed && !reply) { who.textContent = "SABLE"; out.innerHTML = `<p class="error">${esc(failed)}</p>`; return; }
  load(false);                                              // pick up tasks or notes SABLE added, and the saved messages
}

async function edit(p = null) {
  const v = await formDialog(p ? "Edit project" : "New project", [
    { name: "title", label: "Name", value: p?.title || "", required: true },
    { name: "kind", label: "Type", type: "select", value: p?.kind || (MAIN.has(filter) ? filter : "business"), options: KINDS.map(([k, l]) => [k, l]) },
    { name: "goal", label: "Goal", type: "textarea", value: p?.goal || "" },
    { name: "deadline", label: "Deadline", type: "date", value: p?.deadline || "" },
    ...(p ? [{ name: "status", label: "Status", type: "select", value: p.status, options: [["active", "Active"], ["paused", "Paused"], ["done", "Done"]] }] : []),
  ]);
  if (!v) return;
  try {
    const r = p ? await api(`/api/projects/${p.id}`, { method: "PATCH", body: { title: v.title, kind: v.kind, goal: v.goal, deadline: v.deadline || null, status: v.status } })
      : await api("/api/projects", { method: "POST", body: { title: v.title, kind: v.kind, goal: v.goal, deadline: v.deadline || null } });
    sel = r.id; toast("Saved."); load(true);
  } catch (e) { toast(e.message); }
}
