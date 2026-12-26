// All Ideas: one view over the ideas you already keep in the Game Studio, Opportunity Lab, projects and the idea engine.
// It has no store of its own: every card opens the place where that idea really lives.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, formDialog, ago, debounce, parseDb } from "../util.js";
import { blank, act } from "../sable-ui.js";

let CTX = null, show = "";
const G = { game: ["Game", "games"], business: ["Business", "opportunity"], creative: ["Creative", "edit"], other: ["Other", "projects"], found: ["Suggested", "intelligence"] };
export async function render(root, ctx, params = {}) {
  CTX = ctx; show = G[params.kind] ? params.kind : "";
  root.innerHTML = `<div class="page-head"><div><h2 class="title">Ideas</h2><p>Everything you're thinking about, in one place. Open an idea to work on it where it lives.</p></div><button class="btn primary" id="ni">${icon("plus")}New idea</button></div>
    <div class="seg" style="margin-bottom:16px">${[["", "All"], ...Object.entries(G).map(([k, v]) => [k, v[0]])].map(([k, l]) => `<button data-k="${k}">${l}</button>`).join("")}</div><div id="idl"><p class="empty">Loading…</p></div>`;
  $$("[data-k]", root).forEach((b) => b.onclick = () => { show = b.dataset.k; load(); }); $("#ni", root).onclick = add; await load();
}
const soon = debounce(() => load(), 300);
export function refresh(e) { if (e.includes("*") || e.some((x) => ["studio", "opportunities", "projects", "ideas"].includes(x))) soon(); }

async function add() {
  const v = await formDialog("New idea", [{ name: "kind", label: "What kind?", type: "select", value: show === "game" || show === "creative" || show === "other" ? show : "business", options: [["game", "Game"], ["business", "Business"], ["creative", "Creative"], ["other", "Something else"]] }, { name: "title", label: "Name", required: true }, { name: "goal", label: "The idea in a few sentences", type: "textarea" }], { ok: "Save idea" });
  if (!v) return;
  act(null, async () => {
    if (v.kind === "game") { const s = await api("/api/studio", { method: "POST", body: { title: v.title, type: "web_game", goal: v.goal, budget: 0 } }); return CTX.go("games", { id: s.id, view: "design" }); }
    if (v.kind === "business") { const o = await api("/api/opportunities", { method: "POST", body: { title: v.title, summary: v.goal || v.title } }); return CTX.go("opportunities", { id: o.id }); }
    const p = await api("/api/projects", { method: "POST", body: { title: v.title, goal: v.goal, kind: v.kind === "creative" ? "creative" : "idea" } }); CTX.go("projects", { focus: p.id, kind: p.kind });
  }, toast);
}

async function load() {
  const V = $("#idl"); if (!V) return;
  const [games, opps, projects, found] = await Promise.all([api("/api/studio?game=1"), api("/api/opportunities"), api("/api/projects"), api("/api/ideas")]); if (!V.isConnected) return;
  $$("[data-k]").forEach((b) => b.classList.toggle("active", b.dataset.k === show));
  const taken = new Set(games.map((g) => g.projectId)), iso = (s) => (/T/.test(s || "") ? s : parseDb(s)?.toISOString() || "");
  const all = [...games.map((g) => ({ k: "game", t: g.title, d: g.goal, at: iso(g.updatedAt), s: g.typeLabel, go: ["games", { id: g.id }] })),
    ...opps.map((o) => ({ k: "business", t: o.title, d: o.summary, at: iso(o.updated_at), s: o.overall == null ? "Not scored" : `${Math.round(o.overall)} / 100`, go: ["opportunities", { id: o.id }] })),
    ...projects.filter((p) => ["creative", "idea"].includes(p.kind) && !taken.has(p.id)).map((p) => ({ k: p.kind === "creative" ? "creative" : "other", t: p.title, d: p.goal, at: iso(p.updated_at), s: p.progress.total || p.progress.milestonesTotal ? `${p.progress.percent}% done` : "Not planned yet", go: ["projects", { focus: p.id, kind: p.kind }] })),
    ...found.ideas.map((i) => ({ k: "found", t: i.title, d: i.pitch, at: iso(i.created_at), s: i.budget || "", go: ["intelligence", { view: "ideas", idea: i.id }] }))].filter((x) => !show || x.k === show).sort((a, b) => (a.at < b.at ? 1 : -1));
  V.innerHTML = all.length ? `<div class="tiles">${all.map((x, i) => `<button class="panel tile clickable" data-i="${i}"><span class="spread"><span class="kindtag">${icon(G[x.k][1])}${G[x.k][0]}</span><span class="faint">${esc(x.s)}</span></span><b class="t">${esc(x.t)}</b><span class="d">${esc((x.d || "No description yet.").slice(0, 170))}</span><span class="m">${x.at ? `Updated ${esc(ago(x.at))}` : ""}</span></button>`).join("")}</div>`
    : `<article class="panel">${blank(show === "found" ? (found.settings.enabled ? "No suggestions yet. The idea engine adds one at a time." : "The idea engine is off. Turn it on in Settings, or ask for one idea now.") : "Nothing here yet. Write the first one down.", show === "found" ? '<button class="btn" id="gen">Suggest an idea now</button>' : '<button class="btn primary" id="n2">New idea</button>')}</article>`;
  $$("[data-i]", V).forEach((b) => b.onclick = () => CTX.go(...all[Number(b.dataset.i)].go)); $("#n2", V)?.addEventListener("click", add);
  $("#gen", V)?.addEventListener("click", (e) => { e.target.textContent = "Thinking…"; act(e.target, async () => { await api("/api/ideas/generate", { method: "POST" }); load(); }, toast).finally(() => { if (e.target.isConnected) e.target.textContent = "Suggest an idea now"; }); });
}
