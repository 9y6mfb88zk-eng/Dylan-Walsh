// Video and Content Studio: from an idea to a script, a thumbnail, a production plan and a date in the calendar.
// SABLE isn't connected to a channel. You publish, and you type in what happened.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, formDialog, confirmDialog, fmtDay, ago, debounce, localDateStr, addDaysStr } from "../util.js";
import { blank, act, claims, plural } from "../sable-ui.js";
import { askBar } from "../askbar.js";
import { newRun } from "./agents.js";

let CTX = null, META = null, id = null, tab = "board", part = "idea", dirty = false, touched = false, bar = null, month = null;
const GROUPS = { idea: ["Idea", ["premise", "audience", "originality", "competition", "difficulty", "potential"]], titles: ["Titles and thumbnail", ["titles", "thumbnail"]], script: ["Script", ["outline", "script", "storyboard"]], plan: ["Production", ["production"]], publish: ["Publishing", ["description", "tags"]], results: ["Results", ["results"]] };
const TALL = { script: 420, storyboard: 180, outline: 150, production: 260, description: 150 };
const tone = { idea: "", research: "live", script: "live", production: "live", ready: "wait", published: "ok", dropped: "bad" };
const st = (s) => `<span class="st ${tone[s]}">${esc(META.statuses[s])}</span>`;
const length = (m) => (m.words ? `${plural(m.words, "word")}, about ${Math.floor(m.seconds / 60)} min ${m.seconds % 60} s spoken` : "No script yet");

export async function render(root, ctx, params = {}) {
  CTX = ctx; id = params.id ? Number(params.id) : null; tab = params.view === "calendar" ? "calendar" : "board"; part = "idea"; dirty = false; month = localDateStr().slice(0, 7); META = await api("/api/content/meta");
  root.innerHTML = '<div id="ct"></div>'; await load(); if (params.new) add();
  return () => { dirty = false; bar = null; };
}
// New data never redraws the page over something half typed: it waits until that is saved or left.
const busy = () => dirty || touched || !!(id && $("#ct")?.contains(document.activeElement?.closest?.("textarea,input,select")));
const soon = debounce(() => { if (busy()) { if ($("#ct")) setTimeout(soon, 1500); } else load(true); }, 300);
export function refresh(e) { if (e.includes("*") || e.includes("content")) soon(); if (e.includes("*") || e.includes("runs")) bar?.refresh(); }
const load = (live = false) => (id ? item(live) : list());

async function add() {
  const v = await formDialog("New content", [{ name: "title", label: "Working title", required: true }, { name: "format", label: "Type", type: "select", value: "youtube", options: Object.entries(META.formats) }, { name: "premise", label: "What is it about?", type: "textarea" }], { ok: "Save idea" });
  if (v) act(null, async () => { const c = await api("/api/content", { method: "POST", body: v }); CTX.go("content", { id: c.id }); }, toast);
}
async function list() {
  const S = $("#ct"); if (!S) return; const all = await api("/api/content"); if (!S.isConnected) return;
  if (!$("#ctBody", S)) {
    S.innerHTML = `<div class="page-head"><div><h2 class="title">Content Studio</h2><p>Video and content ideas, scripts and plans. SABLE prepares them; you film and publish.</p></div><button class="btn primary" id="new">${icon("plus")}Add your own</button></div><div id="ask"></div><div class="tabs" style="margin-top:18px"><button data-t="board">Ideas and scripts</button><button data-t="calendar">Calendar</button></div><div id="ctBody"></div>`;
    $("#new", S).onclick = add; $$("[data-t]", S).forEach((b) => b.onclick = () => { tab = b.dataset.t; list(); });
    askBar($("#ask", S), { agent: "content", ctx: CTX, label: "What should SABLE find or write?", placeholder: "Give me five original documentary ideas about places people have forgotten", examples: ["Give me ten original YouTube documentary ideas", "Find a documentary niche with little good coverage, and show the evidence", "Plan six months of videos with dates"] }).then((b) => { bar = b; });
  }
  $$("[data-t]", S).forEach((b) => b.classList.toggle("active", b.dataset.t === tab));
  const B = $("#ctBody", S); if (tab === "calendar") return calendar(B, all);
  B.innerHTML = all.length ? `<div class="tiles">${all.map((c) => `<button class="panel tile clickable" data-c="${c.id}"><span class="spread"><span class="kindtag">${icon("media")}${esc(META.formats[c.format])}</span>${st(c.status)}</span><b class="t">${esc(c.title)}</b><span class="d">${esc((c.premise || "No premise written yet.").slice(0, 170))}</span><span class="m">${esc(length(c.measures))}${c.publish_on ? `, planned for ${esc(fmtDay(`${c.publish_on}T12:00:00`))}` : ""}</span></button>`).join("")}</div>`
    : `<article class="panel">${blank("Nothing here yet. Ask for ideas above, or add your own.")}</article>`;
  $$("[data-c]", B).forEach((b) => b.onclick = () => CTX.go("content", { id: b.dataset.c }));
}
function calendar(B, all) {
  const [y, m] = month.split("-").map(Number), first = `${month}-01`, lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate(), start = addDaysStr(first, -lead), cells = Math.ceil((lead + days) / 7) * 7, today = localDateStr(), loose = all.filter((c) => !c.publish_on && !["published", "dropped"].includes(c.status));
  const move = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); month = d.toISOString().slice(0, 7); calendar(B, all); };
  B.innerHTML = `<article class="panel"><div class="spread"><h3 class="h3" style="margin:0">${new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</h3><div class="row"><button class="btn small" id="mb" aria-label="Previous month">‹</button><button class="btn small" id="mn">This month</button><button class="btn small" id="mf" aria-label="Next month">›</button></div></div>
    <div class="scroll-x"><div class="ccal"><b>Mon</b><b>Tue</b><b>Wed</b><b>Thu</b><b>Fri</b><b>Sat</b><b>Sun</b>${Array.from({ length: cells }, (_, i) => { const d = addDaysStr(start, i); return `<div class="${d.startsWith(month) ? "" : "out"} ${d === today ? "now" : ""}"><span>${Number(d.slice(8))}</span>${all.filter((c) => c.publish_on === d).map((c) => `<button data-c="${c.id}" class="${c.status}" title="${esc(META.statuses[c.status])}">${esc(c.title)}</button>`).join("")}</div>`; }).join("")}</div></div>
    ${loose.length ? `<div class="sect"><h3>No date yet</h3><div class="row wrap">${loose.map((c) => `<button class="btn small" data-d="${c.id}">${esc(c.title)}</button>`).join("")}</div></div>` : ""}</article>`;
  $("#mb", B).onclick = () => move(-1); $("#mf", B).onclick = () => move(1); $("#mn", B).onclick = () => { month = today.slice(0, 7); calendar(B, all); };
  $$("[data-c]", B).forEach((b) => b.onclick = () => CTX.go("content", { id: b.dataset.c }));
  $$("[data-d]", B).forEach((b) => b.onclick = async () => { const v = await formDialog(`When will “${b.textContent}” come out?`, [{ name: "d", label: "Date", type: "date", value: today, required: true }]); if (v?.d) act(b, async () => { await api(`/api/content/${b.dataset.d}`, { method: "PATCH", body: { publish_on: v.d } }); month = v.d.slice(0, 7); list(); }, toast); });
}
const leave = async () => !dirty || (await confirmDialog("Leave without saving?", "Your changes to this page will be lost.", { ok: "Discard changes", danger: true }));
async function item(live = false) {
  const S = $("#ct"); if (!S) return; let c; try { c = await api(`/api/content/${id}`); } catch (e) { S.innerHTML = `<article class="panel">${blank(e.status === 404 ? "This no longer exists." : esc(e.message), '<button class="btn" id="bk">All content</button>')}</article>`; $("#bk", S).onclick = () => CTX.go("content"); return; }
  if (!S.isConnected || c.id !== id || (live && busy())) return; touched = false; const m = c.measures;
  S.innerHTML = `<div class="page-head"><div><button class="link" id="back" style="font-size:13px">All content</button><h2 class="title" style="margin-top:4px">${esc(c.title)}</h2><p>${esc(META.formats[c.format])}. ${st(c.status)} ${m.done} of ${m.total} parts written. ${esc(length(m))}.</p></div><div class="row wrap"><a class="btn" href="/api/content/${c.id}/export.md" download>${icon("download")}Export</a>${c.project_id ? '<button class="btn" id="proj">Open project</button>' : '<button class="btn" id="conv">Turn into a project</button>'}<button class="btn primary" id="ask1">${icon("intelligence")}Ask the agent</button></div></div>
    <div class="tabs">${Object.entries(GROUPS).map(([k, [l]]) => `<button data-p="${k}" class="${k === part ? "active" : ""}">${l}</button>`).join("")}</div>
    <div class="split wide-left"><form class="panel stack" id="cf">${GROUPS[part][1].map((k) => `<label class="field"><span>${esc(META.parts[k])}${k === "titles" ? ", one per line" : ""}</span><textarea class="inp" name="${k}" style="min-height:${TALL[k] || 76}px">${esc(c[k])}</textarea></label>`).join("")}${part === "titles" && m.titles.length ? `<ul class="note" style="margin:0;padding-left:18px">${m.titles.map((t) => `<li>${t.length} characters${t.long ? ", may be cut short in search results" : ""}: ${esc(t.text)}</li>`).join("")}</ul>` : ""}<div class="row"><button class="btn primary" id="sv" disabled>Save</button><span class="note" id="dt" role="status"></span></div></form>
    <div class="stack"><form class="panel stack" id="cm"><label class="field"><span>Working title</span><input class="inp" name="title" value="${esc(c.title)}" required maxlength="200"></label><label class="field"><span>Stage</span><select class="inp" name="status">${Object.entries(META.statuses).map(([k, l]) => `<option value="${k}" ${k === c.status ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label><label class="field"><span>Type</span><select class="inp" name="format">${Object.entries(META.formats).map(([k, l]) => `<option value="${k}" ${k === c.format ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label><label class="field"><span>Channel</span><input class="inp" name="channel" value="${esc(c.channel)}" maxlength="120"></label><label class="field"><span>Publishing date</span><input class="inp" type="date" name="publish_on" value="${esc(c.publish_on || "")}"></label><div class="row"><button class="btn">Update</button><button type="button" class="btn ghost" id="del">Delete</button></div></form>
      ${m.missing.length ? `<article class="panel"><h3 class="h3">Still to write</h3><p class="note" style="margin:0">${esc(m.missing.join(", "))}</p></article>` : ""}${c.evidence.length ? `<article class="panel"><h3 class="h3">Evidence</h3>${claims(c.evidence)}</article>` : ""}<p class="note">Changed ${esc(ago(c.updated_at))}${c.origin === "agent" ? ". Started by an agent" : ""}.</p></div></div>`;
  $("#back", S).onclick = async () => { if (await leave()) { dirty = false; CTX.go("content"); } };
  $$("[data-p]", S).forEach((b) => b.onclick = async () => { if (await leave()) { dirty = false; part = b.dataset.p; item(); } });
  const F = $("#cf", S); F.oninput = () => { dirty = true; $("#sv", S).disabled = false; $("#dt", S).textContent = "Unsaved changes"; };
  F.onsubmit = (e) => { e.preventDefault(); act(null, async () => { await api(`/api/content/${id}`, { method: "PATCH", body: Object.fromEntries(new FormData(F)) }); dirty = false; if (touched) $("#sv", S).disabled = true; else await item(); $("#dt").textContent = "Saved"; }, toast); };
  $("#cm", S).oninput = () => { touched = true; };
  $("#cm", S).onsubmit = async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); if (dirty) Object.assign(d, Object.fromEntries(new FormData(F))); act(e.submitter, async () => { await api(`/api/content/${id}`, { method: "PATCH", body: d }); dirty = false; toast("Saved."); item(); }, toast); };
  $("#ask1", S).onclick = async () => { if (!(await leave())) return; dirty = false; const want = m.missing[0] || "a stronger opening"; newRun({ agent: "content", projectId: c.project_id, objective: `Work on “${c.title}” (content ${c.id}). Read it first, then write: ${want.toLowerCase()}. Save it to the same item.` }); };
  $("#proj", S)?.addEventListener("click", () => CTX.go("projects", { focus: c.project_id }));
  $("#conv", S)?.addEventListener("click", (e) => act(e.target, async () => { await api(`/api/content/${id}/convert`, { method: "POST" }); toast("Created a project with the remaining steps as tasks.", 4500); item(); }, toast));
  $("#del", S).onclick = async (e) => { if (await confirmDialog(`Delete “${c.title}”?`, "The script and plans are removed for good. A project made from it stays.", { ok: "Delete", danger: true })) act(e.target, async () => { await api(`/api/content/${id}`, { method: "DELETE" }); dirty = false; CTX.go("content"); }, toast); };
}
