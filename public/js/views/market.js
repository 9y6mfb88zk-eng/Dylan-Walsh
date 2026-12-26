// Market Intelligence: competitors, markets and topics you follow, what agents found, when, and where.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, formDialog, confirmDialog, fmtWhen, ago, debounce } from "../util.js";
import { source, link, blank, act, words } from "../sable-ui.js";
let CTX = null, sel = null;
const KINDS = [["competitor", "Competitor"], ["market", "Market"], ["topic", "Topic"]];
export async function render(root, ctx, params = {}) {
  CTX = ctx; if (params.id) sel = Number(params.id);
  root.innerHTML = `<div class="page-head"><div><h2 class="title">Market Intelligence</h2><p>Follow competitors, markets and topics. Research uses public pages only, keeps its sources and dates, and is kept so you can see what changed.</p></div><button class="btn primary" id="addM">${icon("plus")}Follow something</button></div><div class="split"><div class="stack stick" style="gap:6px" id="mL"></div><div id="mD"></div></div>`;
  $("#addM", root).onclick = () => edit(); await load();
}
const soon = debounce(() => load(), 250);
export function refresh(e) { if (e.includes("*") || e.some((x) => ["market", "runs"].includes(x))) soon(); }
async function load() {
  const L = $("#mL"); if (!L) return; const list = await api("/api/market"); if (!L.isConnected) return;
  if (sel && !list.some((s) => s.id === sel)) sel = null; sel ??= list[0]?.id ?? null;
  L.innerHTML = list.map((s) => `<button class="run ${s.id === sel ? "sel" : ""}" data-s="${s.id}"><span class="t">${esc(s.name)}</span><span class="m"><span>${esc(words(s.kind))}</span><span>${s.last_checked_at ? `Researched ${esc(ago(s.last_checked_at))}` : "Not researched yet"}</span></span></button>`).join("");
  $$("[data-s]", L).forEach((b) => b.onclick = () => { sel = Number(b.dataset.s); load(); });
  if (!sel) { $("#mD").innerHTML = `<article class="panel">${blank("You aren't following anything yet. Add a competitor's name and website to start.")}</article>`; return; }
  const [s, runs] = await Promise.all([api(`/api/market/${sel}/full`), api("/api/runs?limit=40")]), D = $("#mD"); if (!D || s.id !== sel) return;
  const run = runs.find((r) => r.input?.subjectId === s.id && ["queued", "running", "waiting_input", "paused"].includes(r.status));
  D.innerHTML = `<article class="panel"><div class="spread" style="align-items:flex-start"><div><span class="muted" style="font-size:12.5px">${esc(words(s.kind))}</span><h3 style="font-size:20px;margin:4px 0">${esc(s.name)}</h3>${s.url ? `<div class="src">${link(s.url)}</div>` : ""}${s.focus ? `<p class="note" style="margin-top:6px">Focus: ${esc(s.focus)}</p>` : ""}</div><div class="row wrap">${run ? `<button class="btn" id="toRun">${icon("spinner")}Research in progress</button>` : `<button class="btn primary" id="go">${s.last_checked_at ? "Research again" : "Research now"}</button>`}<button class="btn ghost" id="ed">Edit</button><button class="btn ghost" id="del">Delete</button></div></div>
    ${s.snapshots.length ? findings(s.snapshots[0], true) : `<div class="sect">${blank("No findings yet. Research takes a few minutes and asks nothing of you.")}</div>`}</article>${s.snapshots.length > 1 ? `<article class="panel" style="margin-top:14px"><h3 class="h3">Earlier findings</h3>${s.snapshots.slice(1).map((x) => `<details class="tview"><summary>${esc(fmtWhen(x.at))}</summary>${findings(x)}</details>`).join("")}</article>` : ""}`;
  $("#toRun", D)?.addEventListener("click", () => CTX.go("agents", { id: run.id }));
  $("#go", D)?.addEventListener("click", (e) => act(e.target, async () => { await api(`/api/market/${s.id}/research`, { method: "POST" }); toast("Research started."); load(); }, toast));
  $("#ed", D).onclick = () => edit(s); $("#del", D).onclick = async (e) => { if (await confirmDialog(`Stop following ${s.name}?`, "Its saved findings are deleted.", { ok: "Delete", danger: true })) act(e.target, async () => { await api(`/api/market/${s.id}`, { method: "DELETE" }); sel = null; load(); }, toast); };
}
function findings(x, main = false) {
  const f = x.findings, list = (t, items) => (items?.length ? `<div class="sect"><h3>${t}</h3><ul class="prose">${items.map((i) => `<li>${esc(typeof i === "string" ? i : i.what)}${i.when ? ` <span class="faint">${esc(i.when)}</span>` : ""}${i.source ? ` <span class="src">${link(i.source, "source")}</span>` : ""}</li>`).join("")}</ul></div>` : "");
  return `<div ${main ? 'class="sect"' : ""}><p style="font-size:15px;max-width:72ch">${esc(f.summary || "")}</p><p class="note">Researched ${esc(fmtWhen(x.at))}. Prices and facts may have changed since.</p>
    ${f.prices?.length ? `<div class="sect"><h3>Prices seen</h3><table class="tbl"><thead><tr><th>Plan or product</th><th>Price</th><th>Source</th></tr></thead><tbody>${f.prices.map((p) => `<tr><td>${esc(p.item)}</td><td class="num">${esc(p.price)}</td><td class="src">${source({ url: p.source, title: p.source, retrieved_at: p.retrieved_at })}</td></tr>`).join("")}</tbody></table></div>` : ""}
    ${list("Recent developments", f.developments)}<div class="grid cols-2">${list("Strengths", f.strengths)}${list("Weaknesses", f.weaknesses)}</div>${list("Looked for but not found", f.not_found)}${f.sources?.length ? `<div class="sect"><h3>Sources</h3>${f.sources.map((s) => `<div class="src" style="padding:3px 0">${source(s)}</div>`).join("")}</div>` : ""}</div>`;
}
async function edit(s = null) {
  const v = await formDialog(s ? "Edit" : "Follow something", [{ name: "kind", label: "Type", type: "select", value: s?.kind || "competitor", options: KINDS }, { name: "name", label: "Name", required: true, value: s?.name }, { name: "url", label: "Website (optional)", value: s?.url || "", placeholder: "https://" }, { name: "focus", label: "What do you want to know?", type: "textarea", value: s?.focus || "", placeholder: "Pricing plans and what customers complain about" }]);
  if (v) try { const r = s ? await api(`/api/market/${s.id}`, { method: "PATCH", body: v }) : await api("/api/market", { method: "POST", body: v }); sel = r.id; load(); } catch (e) { toast(e.message, 6000); }
}
