// Approvals: exactly what an agent wants to do, why, what follows, and what it costs. Each approval covers that one action.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, fmtWhen, fmtRel, debounce, gbp } from "../util.js";
import { words, blank, act } from "../sable-ui.js";
let CTX = null, focus = null, A = {}, hours = null;
const DONE = { approved: ["ok", "Approved"], executed: ["ok", "Approved and done"], rejected: ["bad", "Rejected"], expired: ["", "Expired"], failed: ["bad", "Approved, but it failed"], cancelled: ["", "Withdrawn"] };
const show = (v) => (v && typeof v === "object" ? JSON.stringify(v) : String(v));

export async function render(root, ctx, params = {}) {
  const META = await api("/api/agents"); CTX = ctx; focus = params.id || null; hours = META.worker?.limits; A = Object.fromEntries(META.agents.map((a) => [a.id, a]));
  root.innerHTML = `<div class="page-head"><div><h2 class="title">Approvals</h2><p>Agents stop here before anything spends money you haven't agreed to, becomes public, reaches an outside account or repeats at a cost. Approving allows this exact action once.</p></div></div><div class="stack" id="pend" style="max-width:900px"></div><div class="sect" style="max-width:900px"><h3>History</h3><div id="hist"></div></div>`;
  await load();
}
const soon = debounce(() => load(), 200);
export function refresh(e) { if (e.includes("*") || e.some((x) => ["approvals", "runs"].includes(x))) soon(); }

async function load() {
  const P = $("#pend"); if (!P) return;
  const all = await api("/api/approvals?status=all"); if (!P.isConnected) return;   // the owner has gone to another page
  const pend = all.filter((a) => a.status === "pending"), notes = Object.fromEntries($$("[data-note]", P).map((i) => [i.dataset.note, i.value]));
  P.innerHTML = pend.map((a) => `<article class="panel approve" id="ap-${esc(a.id)}"${a.action === "spend_on_claude" ? " data-cost" : ""}><div class="spread"><span class="st wait">${icon("approvals")}${esc(A[a.agent]?.label || words(a.agent))} is waiting</span><span class="muted" style="font-size:12.5px">Expires ${esc(fmtRel(a.expiresAt))}</span></div>
    <h3>${esc(a.title)}</h3><dl class="kvs"><dt>Why</dt><dd>${esc(a.reason || "No reason given")}</dd><dt>What happens</dt><dd>${esc(a.consequences)}</dd><dt>Cost</dt><dd>${esc(a.costNote || "No charge known")}</dd><dt>Can be undone</dt><dd>${a.reversible ? "Yes" : "No"}</dd><dt>Part of</dt><dd><button class="link" data-run="${esc(a.runId)}">${esc(a.objective || "the task")}</button></dd></dl>
    <details class="tview"><summary>Exact details that will be used</summary><dl class="kvs" style="margin-top:8px">${Object.entries(a.payload || {}).map(([k, v]) => `<dt>${k === "limitPence" ? "Most it can spend" : esc(words(k))}</dt><dd class="mono" style="font-size:12.5px;white-space:pre-wrap">${esc(k === "limitPence" ? gbp(v) : show(v))}</dd>`).join("")}</dl></details>
    <div class="row wrap" style="margin-top:16px"><button class="btn primary" data-yes="${esc(a.id)}">Approve once</button><button class="btn" data-no="${esc(a.id)}">Reject</button><input class="inp" style="flex:1;min-width:200px" data-note="${esc(a.id)}" maxlength="500" placeholder="Note for the agent (optional)" aria-label="Note for the agent" value="${esc(notes[a.id] || "")}"></div></article>`).join("") || `<article class="panel">${blank("Nothing is waiting for you.")}</article>`;
  const past = all.filter((a) => a.status !== "pending");
  $("#hist").innerHTML = past.length ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>Action</th><th>Agent</th><th>Decision</th><th>When</th></tr></thead><tbody>${past.map((a) => { const [c, l] = DONE[a.executedAt && a.status === "approved" ? "executed" : a.status] || ["", words(a.status)]; return `<tr><td>${esc(a.title)}${a.objective ? `<div class="src">${esc(a.objective.slice(0, 120))}</div>` : ""}${a.decisionNote ? `<div class="src">“${esc(a.decisionNote)}”</div>` : ""}</td><td>${esc(A[a.agent]?.label || a.agent)}</td><td><span class="st ${c}">${esc(l)}</span></td><td class="nowrap muted">${esc(fmtWhen(a.decidedAt || (a.status === "expired" ? a.expiresAt : a.createdAt)))}</td></tr>`; }).join("")}</tbody></table></div>` : '<p class="note">Decisions you make are listed here.</p>';
  const decide = (b, id, decision) => act(b, async () => { await api(`/api/approvals/${id}`, { method: "POST", body: { decision, note: $(`[data-note="${id}"]`, P)?.value || "" } }); const cost = b.closest("[data-cost]"); toast(decision === "approve" ? (cost ? hours?.from ? `Approved. The task starts in your working hours, ${hours.from} to ${hours.to}. Run now in Agents starts it sooner.` : "Approved. The task is starting." : "Approved. The agent is carrying on.") : cost ? "Rejected. The task is cancelled, and nothing more is spent." : "Rejected. The agent will finish without it."); load(); }, toast);
  $$("[data-yes]", P).forEach((b) => b.onclick = () => decide(b, b.dataset.yes, "approve")); $$("[data-no]", P).forEach((b) => b.onclick = () => decide(b, b.dataset.no, "reject"));
  $$("[data-run]", P).forEach((b) => b.onclick = () => CTX.go("agents", { id: b.dataset.run }));
  if (focus) { document.getElementById(`ap-${focus}`)?.scrollIntoView({ block: "center" }); focus = null; }
}
