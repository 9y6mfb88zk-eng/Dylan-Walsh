// Agents: give a task, watch it work, answer its questions, and read results with where each claim came from.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, formDialog, confirmDialog, toPence, pounds, fmtWhen, ago, debounce } from "../util.js";
import { runCard, runStatus, verified, claims, md, cost, link, blank, act, plural, words, kind } from "../sable-ui.js";

let CTX = null, META = null, sel = null, filter = "", runs = [], draft = {};
const TOOL_STATUS = { ok: ["ok", "Done"], error: ["bad", "Failed"], running: ["live", "Running"], waiting: ["wait", "Waiting"], rejected: ["bad", "Declined"] };
export const agentMap = async () => Object.fromEntries((await api("/api/agents")).agents.map((a) => [a.id, a]));

export async function render(root, ctx, params = {}) {
  CTX = ctx; sel = params.id || null; META = await api("/api/agents");
  root.innerHTML = `<div class="page-head"><div><h2 class="title">Agents</h2><p>Give a specialist a task. It keeps working when you close this window, and stops to ask before anything becomes public or costs more than you allowed.</p></div><button class="btn primary" id="newRun">${icon("plus")}New task</button></div>
    <div id="agHome"></div><div class="split" id="agSplit"><div class="stack stick"><div class="seg" id="agFilter">${[["", "All"], ["active", "Active"], ["completed", "Completed"], ["failed", "Failed"]].map(([k, l]) => `<button data-f="${k}">${l}</button>`).join("")}</div><div class="stack" style="gap:6px" id="runList"></div></div><div id="runDetail"></div></div>`;
  $("#newRun", root).onclick = () => newRun();
  $$("[data-f]", root).forEach((b) => b.onclick = () => { filter = b.dataset.f; load(); });
  await load();
  if (params.new) newRun({ agent: params.agent, objective: params.objective });
}
const soon = debounce(() => load(), 250);
export function refresh(e) { if (e.includes("*") || e.some((x) => ["runs", "approvals"].includes(x))) soon(); }
export function onRun(r) { if (r.id === sel || r.parentId === sel) soon(); }

async function load() {
  const L = $("#runList"); if (!L) return;
  runs = await api("/api/runs"); if (!L.isConnected) return;
  const A = Object.fromEntries(META.agents.map((a) => [a.id, a])), active = (r) => !["completed", "failed", "cancelled"].includes(r.status);
  const list = runs.filter((r) => !filter || (filter === "active" ? active(r) : filter === "failed" ? ["failed", "cancelled"].includes(r.status) : r.status === filter));
  $$("[data-f]").forEach((b) => b.classList.toggle("active", b.dataset.f === filter));
  $("#agHome").innerHTML = runs.length ? "" : `<div class="agents" style="margin-bottom:20px">${[...META.agents].sort((a, b) => (b.engine === "local") - (a.engine === "local")).map((a) => `<button class="agent" data-agent="${a.id}">${icon(a.icon)}<b>${esc(a.label)}</b><span>${esc(a.about)}<br><i class="faint" style="font-style:normal">${a.engine === "local" ? (META.engine.localReady ? "Free" : "Free. Needs the local AI, which isn't ready") : META.engine.claudeReady ? "Paid, uses Claude. SABLE shows the most it can cost" : "Paid, uses Claude, which isn't set up"}</i></span></button>`).join("")}</div>${levels()}`;
  $("#agSplit").hidden = !runs.length;
  $$("[data-agent]").forEach((b) => b.onclick = () => newRun({ agent: b.dataset.agent }));
  if (!runs.length) return;
  if (!sel) sel = (list.find(active) || list[0])?.id || null;
  L.innerHTML = list.map((r) => runCard(r, A, r.id === sel)).join("") || '<p class="empty">No tasks here.</p>';
  $$("[data-run]", L).forEach((b) => b.onclick = () => { sel = b.dataset.run; load(); if (CTX.isPhone()) $("#runDetail").scrollIntoView({ behavior: "smooth" }); });
  await detail(A);
}
/** A free draft's summary is its own first sentence; showing both would say it twice. */
const says = (report, summary) => { const t = (s) => String(s || "").replace(/[#*\s]+/g, " ").trim(); return !!t(report) && t(report).startsWith(t(summary)); };
const levels = () => `<article class="panel"><div class="lvl">${META.levels.map((l) => `<div><h4>${esc(l.title)}</h4><ul>${l.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}</div></article>`;

async function detail(A) {
  const D = $("#runDetail"); if (!D) return;
  if (!sel) { D.innerHTML = `<article class="panel">${blank("Choose a task to see what the agent did.")}</article>`; return; }
  let r; try { r = await api(`/api/runs/${encodeURIComponent(sel)}`); } catch (e) { D.innerHTML = `<article class="panel">${blank(e.status === 404 ? "This task no longer exists." : esc(e.message))}</article>`; return; }
  if (!D.isConnected || r.id !== sel) return;
  if (D.contains(document.activeElement) && document.activeElement.id === "ansText") draft[r.id] = document.activeElement.value;
  const a = A[r.agent], live = ["queued", "running", "waiting_input", "waiting_approval", "paused"].includes(r.status), o = r.output;
  D.innerHTML = `<article class="panel"><div class="spread head-wrap"><div class="grow"><div class="row wrap" style="margin-bottom:8px">${runStatus(r)}${r.status === "completed" ? verified(r.verification) : ""}<span class="muted" style="font-size:12.5px">${esc(a?.label || r.agent)}${r.stepKey ? ", part of a larger task" : ""}</span></div><h3 style="font-size:18px;line-height:1.4">${esc(r.objective)}</h3></div>
      <div class="row" style="flex:none">${r.parentId ? `<button class="btn small ghost" id="toParent">Whole task</button>` : ""}${["queued", "running"].includes(r.status) ? '<button class="btn small" data-act="pause">Pause</button>' : ""}${["paused", "failed"].includes(r.status) ? `<button class="btn small primary" data-act="resume">${r.status === "failed" ? "Try again" : "Resume"}</button>` : ""}${live ? '<button class="btn small ghost" data-act="cancel">Cancel</button>' : '<button class="btn small ghost" data-act="again">Run again</button><button class="btn small ghost" data-act="delete">Delete</button>'}</div></div>
    ${(r.error || r.statusReason) && (["paused", "failed", "cancelled"].includes(r.status) || (r.status === "queued" && r.notBefore && r.statusReason)) ? `<p class="note ${r.status === "failed" ? "red" : "amber"}" style="margin-top:10px">${esc(r.status === "queued" ? r.statusReason : r.error || r.statusReason)}</p>` : ""}
    ${r.question ? `<form id="ans" class="stack" style="margin-top:14px"><label class="field"><span style="font-size:14px;color:var(--text)">${esc(r.question)}</span><textarea class="inp" id="ansText" required maxlength="4000" placeholder="Your answer">${esc(draft[r.id] || "")}</textarea></label><div><button class="btn primary">Send answer</button></div></form>` : ""}
    ${(r.approvals || []).filter((x) => x.status === "pending").map((x) => `<div class="spread" style="margin-top:14px;padding:12px 14px;border:1px solid rgba(226,169,74,.4);border-radius:8px"><div>${esc(x.title)}</div><button class="btn small" data-appr="${esc(x.id)}">Review</button></div>`).join("")}
    ${o ? `<div class="sect" style="margin-top:16px">${says(o.report, o.summary) ? "" : `<p style="font-size:15px;line-height:1.6;margin:0 0 12px;max-width:76ch">${esc(o.summary)}</p>`}${o.report ? md(o.report) : ""}</div>${o.statements?.length ? `<div class="sect"><h3>What this is based on</h3>${claims(o.statements)}</div>` : ""}${o.next_steps?.length ? `<div class="sect"><h3>Suggested next steps</h3><div class="stack" style="gap:6px">${o.next_steps.map((s, i) => `<div class="item"><div class="grow">${esc(s)}</div><button class="btn tiny" data-task="${i}">Add to tasks</button></div>`).join("")}</div></div>` : ""}` : ""}
    ${r.children?.length ? `<div class="sect"><h3>Plan${r.plan?.approach ? ` <span class="muted" style="font-weight:400">${esc(r.plan.approach)}</span>` : ""}</h3><div class="plan">${r.children.map((c) => runCard(c, A)).join("")}</div></div>` : ""}
    ${r.verification?.checks?.length ? `<div class="sect"><h3>${r.verification.status === "none" ? "Not checked" : "Checks made by SABLE"}</h3>${r.verification.checks.map((c) => `<div class="claim">${r.verification.status === "none" ? `<span class="st">${icon("question")}Note</span>` : `<span class="st ${c.ok ? "ok" : "bad"}">${icon(c.ok ? "check" : "warn")}${c.ok ? "Passed" : "Failed"}</span>`}<div>${esc(words(c.name))}<div class="src">${esc(c.detail || "")}</div></div></div>`).join("")}</div>` : ""}
    ${r.sources?.length ? `<div class="sect"><h3>Pages used</h3>${r.sources.map((s) => `<div class="src" style="padding:4px 0">${link(s.url, s.title || s.url)}</div>`).join("")}</div>` : ""}
    <div class="sect"><h3>Activity</h3><ul class="tl">${r.events.map((e) => `<li><time>${esc(new Date(e.at).toLocaleTimeString("en-GB", { timeZone: CTX.settings?.timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" }))}</time><span>${esc(e.message)}</span></li>`).join("")}</ul>${r.tools?.length ? `<details class="tview"><summary>${plural(r.tools.length, "tool call")}</summary><div class="stack" style="gap:4px;margin-top:8px">${r.tools.map((t) => { const [c, l] = TOOL_STATUS[t.status] || ["", words(t.status)]; return `<div class="row"><span class="st ${c}" style="width:90px">${esc(l)}</span><span class="mono" style="font-size:12.5px">${esc(t.tool)}</span></div>`; }).join("")}</div></details>` : ""}</div>
    <p class="note" style="margin-top:16px">${a?.engine === "local" ? "Free, done on this computer." : `Used ${esc(cost(r.costPence))} of its ${esc(cost(r.budgetPence))} limit.`} Started ${esc(r.startedAt ? fmtWhen(r.startedAt) : "not yet")}${r.finishedAt ? `, finished ${esc(ago(r.finishedAt))}` : ""}. ${esc(r.model || "")}</p></article>`;
  $("#toParent", D)?.addEventListener("click", () => { sel = r.parentId; load(); });
  $$("[data-run]", D).forEach((b) => b.onclick = () => { sel = b.dataset.run; load(); });
  $$("[data-appr]", D).forEach((b) => b.onclick = () => CTX.go("approvals", { id: b.dataset.appr }));
  $$("[data-task]", D).forEach((b) => b.onclick = () => act(b, async () => { await api("/api/tasks", { method: "POST", body: { title: o.next_steps[b.dataset.task].slice(0, 300) } }); b.replaceWith(document.createTextNode("Added")); }, toast));
  $("#ans", D)?.addEventListener("submit", (e) => { e.preventDefault(); act(e.submitter, async () => { await api(`/api/runs/${r.id}/answer`, { method: "POST", body: { text: $("#ansText", D).value } }); delete draft[r.id]; toast("Sent. The agent is carrying on."); load(); }, toast); });
  $$("[data-act]", D).forEach((b) => b.onclick = () => action(b, r));
}
async function action(b, r) {
  const k = b.dataset.act;
  if (k === "again") return newRun({ agent: r.agent, objective: r.objective, studioId: r.input?.studioId, projectId: r.projectId, opportunityId: r.input?.opportunityId, module: r.input?.module });
  if (k === "delete") { if (!(await confirmDialog("Delete this task?", "Its result and activity are removed. What it already saved, such as tasks or opportunities, stays.", { ok: "Delete task", danger: true }))) return; await act(b, () => api(`/api/runs/${r.id}`, { method: "DELETE" }), toast); sel = null; return load(); }
  if (k === "cancel" && !(await confirmDialog("Cancel this task?", "Work already saved stays. A cancelled task can't be resumed.", { ok: "Cancel task", danger: true }))) return;
  if (k === "resume" && /task's own spending limit/i.test(r.statusReason || r.error || "")) {
    const v = await formDialog("Raise this task's limit?", [{ name: "b", label: "Spending limit for the whole task (£)", type: "number", step: "0.10", min: 0.1, max: 200, value: pounds(Math.max(r.budgetPence * 2, r.costPence + 50)), required: true, hint: `Used so far: ${cost(r.costPence)}. Daily and monthly limits still apply.` }], { ok: "Raise and resume" });
    if (!v) return; await act(b, () => api(`/api/runs/${r.id}/resume`, { method: "POST", body: { budgetPence: toPence(v.b) } }), toast); return load();
  }
  await act(b, () => api(`/api/runs/${r.id}/${k}`, { method: "POST", body: {} }), toast); load();
}

/** The new-task form. Other workspaces open it with the agent and context already chosen. It only offers agents that can work now. */
export async function newRun({ agent = null, objective = "", studioId = null, projectId = null, opportunityId = null, module = null, level = "2", budget = null, problem = "" } = {}) {
  let studios, E;
  try { [META, E, studios] = await Promise.all([api("/api/agents"), api("/api/ai"), api("/api/studio").catch(() => [])]); } catch (e) { toast(e.message, 7000); return null; }
  const can = (a) => (a.engine === "local" ? E.localReady : E.claudeReady), ready = META.agents.filter(can), want = META.agents.find((a) => a.id === agent), draft = ready.find((a) => a.engine === "local");
  // The free drafter can take over an open question, such as ideas, but not work that needs the web, a project's files or saved records.
  const open = !want || want.engine === "local" || (!objective && !studioId && ["orchestrator", "business_research", "game_design", "content"].includes(want.id));
  if (want && !can(want) && !open) { toast(`${want.label} uses Claude, which is paid and isn't set up. Add an Anthropic key in API keys if you want it. The free local AI can write drafts, but it can't open your saved work or look things up.`, 9000); return null; }
  if (!ready.length || (want?.engine === "local" && !can(want))) { toast(`Free drafts need the local AI. ${E.localProblem || ""} Set it up in System, AI & costs.${ready.length ? "" : " Claude is optional and paid."}`, 9000); return null; }
  if (want && !can(want)) { module ||= want.id; agent = draft.id; }
  agent = ready.some((a) => a.id === agent) ? agent : ready.some((a) => a.id === "orchestrator") && !(E.active === "local" && draft) ? "orchestrator" : (draft || ready[0]).id;
  const v = await formDialog("New agent task", [
    { name: "objective", label: "What should it achieve?", type: "textarea", value: objective, hint: problem, placeholder: "Find three problems independent gyms pay to solve, with evidence and rough costs" },
    { name: "agent", label: "Who should do it", type: "select", value: agent, options: ready.map((a) => [a.id, `${a.label}: ${a.about}`]), hint: !E.claudeReady ? "Free. The specialist agents use Claude, which is paid and isn't set up." : draft ? "Drafting is free. Every other agent uses Claude, which costs money." : "These agents use Claude, which costs money. Free drafting needs the local AI, which isn't ready." },
    ...(E.claudeReady ? [{ name: "studioId", label: "Studio project it can work on", type: "select", value: String(studioId || ""), options: [["", "None"], ...studios.map((s) => [String(s.id), s.title])] },
      { name: "level", label: "What it may do", type: "select", value: String(level), options: [["2", "Work alone, and ask me before publishing or scheduling"], ["1", "Research and drafts only"]] },
      { name: "budget", label: "Most it may spend (£)", type: "number", step: "0.10", min: 0.1, max: 200, value: budget ?? pounds(META.settings.runCapPence), required: true, hint: "It pauses before going over. Most tasks use far less. Free drafts cost nothing." }] : []),
  ], { ok: "Start task" });
  if (!v) return null;
  const again = (why) => newRun({ agent: v.agent, objective: v.objective, studioId: v.studioId ? Number(v.studioId) : null, projectId, opportunityId, module, level: v.level, budget: v.budget, problem: why });
  if (!v.objective.trim()) return again("Write what the task should achieve.");
  try {
    const r = await api("/api/runs", { method: "POST", body: { agent: v.agent, module, objective: v.objective, studioId: v.studioId ? Number(v.studioId) : null, projectId, opportunityId, permissionLevel: Number(v.level || 2), ...(v.budget ? { budgetPence: toPence(v.budget) } : {}), idempotencyKey: crypto.randomUUID?.() } });
    toast("Started. You can close this window; the agent keeps working on the server."); sel = r.id; filter = "";
    if (CTX?.current?.() === "agents") load(); return r;
  } catch (e) {
    if (e.data?.code === "paid_declined") { toast(e.message); return null; }
    return again(e.message);            // keep what was typed
  }
}
void kind;
