// Business Overview: one page that reads the existing projects, revenue, tasks, opportunities and customers. It stores nothing itself.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, formDialog, gbp, fmtDay, debounce, localDateStr } from "../util.js";
import { fig, blank, columnChart, plural, act, runCard } from "../sable-ui.js";
import { agentMap } from "./agents.js";

let CTX = null;
export const isBusiness = (p) => ["business", "client"].includes(p.kind) || !!p.opportunity_id;

export async function render(root, ctx) {
  CTX = ctx;
  root.innerHTML = `<div class="page-head"><div><h2 class="title">Business Overview</h2><p>What you're building, what it earns and what's due next. Every figure comes from your own records.</p></div>
    <div class="row wrap" id="make">${[["projects", "Project"], ["tasks", "Task"], ["revenue", "Income"], ["bank", "Expense"], ["opportunity", "Opportunity"]].map(([ic, l]) => `<button class="btn small" data-make="${l}">${icon(ic)}${l}</button>`).join("")}</div></div><div id="ven"><p class="empty">Loading…</p></div>`;
  $$("[data-make]", root).forEach((b) => b.onclick = () => make(b.dataset.make));
  await load();
}
const soon = debounce(() => load(), 300);
export function refresh(e) { if (e.includes("*") || e.some((x) => ["projects", "tasks", "business", "opportunities", "runs"].includes(x))) soon(); }

async function make(what) {
  if (what === "Income") return CTX.go("revenue", { new: "1" });
  if (what === "Opportunity") return CTX.go("opportunities", { new: "1" });
  if (what === "Project") { const v = await formDialog("New business project", [{ name: "title", label: "Name", required: true }, { name: "goal", label: "What should it achieve?", type: "textarea" }, { name: "deadline", label: "Deadline", type: "date" }], { ok: "Create" }); if (v) act(null, async () => { const p = await api("/api/projects", { method: "POST", body: { title: v.title, goal: v.goal, deadline: v.deadline || null, kind: "business" } }); CTX.go("projects", { focus: p.id, kind: "business" }); }, toast); return; }
  if (what === "Task") { const v = await formDialog("New business task", [{ name: "title", label: "Task", required: true }, { name: "due", label: "Due", type: "date" }, { name: "priority", label: "Priority", type: "select", value: "2", options: [["1", "High"], ["2", "Normal"], ["3", "Low"]] }], { ok: "Add" }); if (v) act(null, async () => { await api("/api/tasks", { method: "POST", body: { title: v.title, due: v.due || null, priority: Number(v.priority), category: "business" } }); toast("Added."); }, toast); return; }
  CTX.go("revenue", { view: "expenses" });
}

async function load() {
  const V = $("#ven"); if (!V) return;
  const [P, R, T, O, S, runs, A] = await Promise.all([api("/api/projects"), api("/api/revenue"), api("/api/tasks?category=business"), api("/api/opportunities"), api("/api/business/summary"), api("/api/runs?limit=6"), agentMap()]);
  if (!V.isConnected) return;
  const mine = P.filter(isBusiness), money = Object.fromEntries(R.projects.map((x) => [x.id, x])), c = R.current, today = localDateStr();
  const open = O.filter((o) => !["rejected", "converted"].includes(o.status)).sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1));
  const pipe = S.pipeline.filter((x) => !["lost", "past", "won", "active"].includes(x.stage));
  const due = [...mine.filter((p) => p.deadline && p.status !== "done").map((p) => [p.deadline, p.title, "Project deadline", "projects", { focus: p.id }]), ...mine.flatMap((p) => p.milestones.filter((m) => m.due && !m.done).map((m) => [m.due, m.title, p.title, "projects", { focus: p.id }])),
    ...T.filter((t) => t.due && !t.done).map((t) => [t.due, t.title, t.project_title || "Task", "tasks", { cat: "business" }]), ...S.followUps.map((x) => [x.next_follow_up, `Follow up ${x.name}`, "Customer", "business", { focus: x.id }])].filter((x) => x[0]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 8);
  V.innerHTML = `
    <div class="figs">${fig(R.hasRecords ? gbp(c.net) : "—", "Revenue this month", R.hasRecords ? `Last month ${gbp(R.previous.net)}` : "Nothing recorded yet", true)}${fig(R.hasRecords ? gbp(c.expenses) : "—", "Expenses this month")}${fig(R.hasRecords ? gbp(c.profit) : "—", "Profit this month", `Target ${gbp(R.target.pence)}`)}${fig(gbp(R.outstanding.pence), "Waiting to be paid", R.outstanding.overdueCount ? `${gbp(R.outstanding.overduePence)} overdue` : plural(R.outstanding.count, "invoice"))}${fig(String(pipe.reduce((n, x) => n + x.count, 0)), "Leads in progress")}</div>
    <div class="sect"><div class="spread"><h3>Projects</h3><button class="btn tiny" data-go="projects" data-kind="business">All business projects</button></div>
      ${mine.length ? `<div class="tiles">${mine.slice(0, 9).map((p) => { const m = money[p.id], g = p.progress, pc = g.milestonesTotal ? Math.round((g.milestonesDone / g.milestonesTotal) * 100) : g.percent, next = p.milestones.find((x) => !x.done); return `<button class="panel tile clickable" data-p="${p.id}"><span class="spread"><span class="pill ${p.status === "done" ? "ok" : p.status === "paused" ? "warn" : "info"}">${esc(p.status)}</span><span class="faint">${p.deadline ? `due ${esc(fmtDay(p.deadline))}` : ""}</span></span><b class="t">${esc(p.title)}</b><span class="d">${esc((p.goal || "No goal written yet.").slice(0, 120))}</span><span class="prog"><span class="bar"><i style="width:${pc}%"></i></span><span>${pc}%</span></span><span class="spread m"><span>${next ? `Next: ${esc(next.title)}` : g.total ? `${g.done} of ${plural(g.total, "task")}` : ""}</span>${m ? `<span class="num">${gbp(m.profit)} profit</span>` : ""}</span></button>`; }).join("")}</div>`
        : `<article class="panel">${blank("No business projects yet. Start one yourself, or turn a scored opportunity into a project.", '<button class="btn primary" id="np">New project</button>')}</article>`}</div>
    <div class="split wide-left" style="margin-top:16px"><div class="stack">
      <article class="panel"><div class="spread"><h3 class="h3">Revenue and expenses</h3><button class="btn tiny" data-go="revenue">Revenue Centre</button></div><div id="vc"></div></article>
      <article class="panel"><div class="spread"><h3 class="h3">Business tasks</h3><button class="btn tiny" data-go="tasks" data-cat="business">All</button></div>${T.length ? `<ul class="todo">${T.slice(0, 7).map((t) => `<li><button class="check" data-done="${t.id}" aria-label="Complete ${esc(t.title)}"></button><span class="t">${esc(t.title)}</span>${t.due ? `<small style="${t.due < today ? "color:var(--bad)" : ""}">${t.due < today ? "overdue" : esc(fmtDay(t.due))}</small>` : ""}</li>`).join("")}</ul>` : '<p class="note">No business tasks. Tasks you put in the Business category appear here.</p>'}</article></div>
      <div class="stack"><article class="panel"><h3 class="h3">Coming up</h3>${due.length ? `<ul class="todo">${due.map((x, i) => `<li><span class="grow"><button class="link" data-due="${i}" style="text-align:left">${esc(x[1])}</button><span class="faint" style="display:block;font-size:12.5px">${esc(x[2])}</span></span><small style="${x[0] < today ? "color:var(--bad)" : ""}">${x[0] < today ? "overdue" : esc(fmtDay(x[0]))}</small></li>`).join("")}</ul>` : '<p class="note">No deadlines set on your business projects, tasks or customers.</p>'}</article>
      <article class="panel"><div class="spread"><h3 class="h3">Best opportunities</h3><button class="btn tiny" data-go="opportunities">All</button></div>${open.length ? open.slice(0, 4).map((o) => `<button class="run" data-op="${o.id}" style="margin-top:6px"><span class="t">${esc(o.title)}</span><span class="m"><span>${o.overall == null ? "Not scored" : `${Math.round(o.overall)} / 100`}</span><span>${o.overall == null ? "" : `${Math.round(o.evidenced * 100)}% on evidence`}</span></span></button>`).join("") : '<p class="note">Nothing scored yet.</p>'}</article>
      <article class="panel"><div class="spread"><h3 class="h3">Agent work</h3><button class="btn tiny" data-go="agents">All</button></div>${runs.length ? `<div class="stack" style="gap:6px">${runs.slice(0, 4).map((r) => runCard(r, A)).join("")}</div>` : '<p class="note">No agent tasks yet.</p>'}</article></div></div>`;
  const rows = R.trend.map((m) => ({ label: new Date(`${m.month}-15`).toLocaleDateString("en-GB", { month: "short" }), full: new Date(`${m.month}-15`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), values: [m.net / 100, m.expenses / 100] }));
  if (R.hasRecords) columnChart($("#vc", V), { rows, series: [{ name: "Net revenue", color: "var(--c1)" }, { name: "Expenses", color: "var(--c3)" }], fmt: (v) => gbp(Math.round(v * 100)), axis: (v) => `£${v.toLocaleString("en-GB")}`, height: 230, label: "Revenue and expenses by month", first: "Month" });
  else $("#vc", V).innerHTML = `${blank("The chart starts when you record your first income or expense.", '<button class="btn" id="ri">Record income</button>')}`;
  $("#np", V)?.addEventListener("click", () => make("Project")); $("#ri", V)?.addEventListener("click", () => make("Income"));
  $$("[data-p]", V).forEach((b) => b.onclick = () => CTX.go("projects", { focus: b.dataset.p, kind: "business" }));
  $$("[data-go]", V).forEach((b) => b.onclick = () => CTX.go(b.dataset.go, { ...(b.dataset.kind ? { kind: b.dataset.kind } : {}), ...(b.dataset.cat ? { cat: b.dataset.cat } : {}) }));
  $$("[data-op]", V).forEach((b) => b.onclick = () => CTX.go("opportunities", { id: b.dataset.op })); $$("[data-run]", V).forEach((b) => b.onclick = () => CTX.go("agents", { id: b.dataset.run }));
  $$("[data-due]", V).forEach((b) => b.onclick = () => { const x = due[Number(b.dataset.due)]; CTX.go(x[3], x[4]); });
  $$("[data-done]", V).forEach((b) => b.onclick = () => { b.classList.add("on"); api(`/api/tasks/${b.dataset.done}`, { method: "PATCH", body: { done: true } }).then(() => toast("Done.")).catch((e) => { b.classList.remove("on"); toast(e.message); }); });
}
