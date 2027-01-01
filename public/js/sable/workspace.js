// SABLE workspace framework — Business Lab, Content Studio and Game Studio share it.
//
//   Studio   : write a brief, pick a tool, press Generate → glass cards (or a document) appear. One AI request each.
//   Saved    : everything you kept; pick two to four to compare side by side.
//   Calendar : (Content Studio) saved content placed on publish dates.
// A card opens into a detail sheet (it grows out of the card): facts, sections, deep research with real sources,
// documents developed from it (script, GDD, business plan, code…), save, schedule, compare, turn into a project.
// Nothing here runs by itself: every AI action is a button press, and says so.
import { api } from "../api.js";
import { $, $$, esc, icon, toast, confirmDialog, ago, debounce } from "../util.js";
import { expand, reveal } from "./motion.js";
import { md, words } from "./md.js";

const META = {};
// Changes made here also come back over the realtime channel; skip that echo so the page doesn't redraw under the pointer.
let quiet = 0;
const call = (url, o) => { if (o?.method && o.method !== "GET") quiet = Date.now() + 2500; return api(url, o); };
// Cached once it succeeds; a failed load is forgotten so the next visit (or Try again) asks afresh.
async function meta(ws) { return (META[ws] ||= call("/api/lab/meta").then((m) => m[ws], (e) => { delete META[ws]; throw e; })); }
/** A failure inside a workspace: the page stays, the reason is shown, and it can be retried. */
export function failPanel(el, e, retry) {
  el.innerHTML = `<div class="glass-card ws-fail"><span class="ws-orb tint-red">${icon("shield")}</span><div><strong>This workspace couldn't load</strong><p>${esc(e?.message || String(e))}</p></div><button type="button" class="btn small" data-retry>${icon("refresh")}Try again</button></div>`;
  $("[data-retry]", el).onclick = retry;
}
const TOOL_ICON = { ideas: "bulb", market: "intel", competitors: "target", pricing: "money", plan: "documents", niche: "target", titles: "spark", calendar: "calendar", script: "pen", storyboard: "layers", production: "tasks", concepts: "game", monetisation: "money", characters: "spark", mechanics: "layers", gdd: "documents", devplan: "projects", code: "code" };
const excerpt = (s, n = 170) => { const t = String(s || "").replace(/[#*_`>|[\]-]+/g, " ").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n).trim()}…` : t; };
const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

// Evidence labels: every generated fact says what kind of statement it is.
const BASIS = { verified: ["Verified", "A well-established, checkable fact"], estimate: ["Estimate", "A figure from general knowledge — check before relying on it"], assumption: ["Assumption", "Taken as given — worth checking"], prediction: ["Prediction", "What might happen — not certain"], recommendation: ["Advice", "SABLE's recommendation"] };
const basisTag = (b) => (BASIS[b] ? `<span class="basis b-${b}" title="${esc(BASIS[b][1])}">${BASIS[b][0]}</span>` : "");
const BASIS_KEY = Object.keys(BASIS).map(basisTag).join("") + "<span>Hover a label for what it means. Deep research adds sources.</span>";

export function workspaceView(cfg) {
  const S = { view: "studio", tool: cfg.defaultTool, platform: cfg.platforms?.[0] || null, count: 4, picked: new Set(), month: null, busy: false, toolFilter: "" };
  let ROOT = null, CTX = null, M = null;

  async function render(root, ctx, params = {}) {
    ROOT = root; CTX = ctx;
    if (params.view && ["studio", "saved", "calendar"].includes(params.view)) S.view = params.view;
    root.innerHTML = `<div class="ws" data-ws="${cfg.ws}">
      <header class="ws-head">
        <div class="ws-title"><span class="ws-orb tint-${cfg.tint}">${icon(cfg.icon)}</span><div><h2 class="title">${esc(cfg.title)}</h2><p>${esc(cfg.lead)}</p></div></div>
        <div class="seg ws-views" id="wsViews">${[["studio", "Studio"], ["saved", "Saved"], ...(cfg.calendar ? [["calendar", "Calendar"]] : [])].map(([k, l]) => `<button type="button" data-view="${k}">${l}<i class="ws-n" data-n="${k}"></i></button>`).join("")}</div>
      </header>
      <div id="wsBody"></div></div>`;
    $$("[data-view]", root).forEach((b) => b.onclick = () => { if (S.view === b.dataset.view) return; S.view = b.dataset.view; draw(true); });
    await draw(false);
    if (!M) return;
    if (params.open) openItem(Number(params.open));
  }
  async function draw(animate) {
    if (!ROOT?.isConnected) return;
    $$("[data-view]", ROOT).forEach((b) => b.classList.toggle("active", b.dataset.view === S.view));
    const body = $("#wsBody", ROOT);
    let items;
    try { M = await meta(cfg.ws); items = await call(`/api/lab/items?workspace=${cfg.ws}&status=draft,saved`); }
    catch (e) { console.error(e); failPanel(body, e, () => draw(true)); return; }
    if (!body?.isConnected) return;                        // the page changed while loading (e.g. “Open project”)
    const saved = items.filter((i) => i.status === "saved"), drafts = items.filter((i) => i.status === "draft");
    const n = $('[data-n="saved"]', ROOT); if (n) n.textContent = saved.length ? ` ${saved.length}` : "";
    if (S.view === "studio") drawStudio(body, drafts, saved);
    else if (S.view === "saved") drawSaved(body, saved);
    else drawCalendar(body, saved);
    if (animate) reveal(body.children, { stagger: 40 });
  }

  // ---------------------------------------------------------------- Studio
  function drawStudio(body, drafts, saved) {
    const tools = Object.entries(M.tools).filter(([, t]) => t.from !== "item");
    if (!M.tools[S.tool] || M.tools[S.tool].from === "item") S.tool = tools[0][0];
    const T = M.tools[S.tool];
    body.innerHTML = `
      <section class="glass-card ws-brief tint-${cfg.tint}" data-motion>
        <div class="ws-tools" role="tablist">${tools.map(([k, t]) => `<button type="button" role="tab" class="ws-tool ${k === S.tool ? "active" : ""}" data-tool="${k}">${icon(TOOL_ICON[k] || "spark")}<span>${esc(t.label)}</span></button>`).join("")}</div>
        <form id="briefForm" class="ws-form" autocomplete="off">
          <textarea id="brief" class="ws-input" rows="2" placeholder="${esc(cfg.placeholder[S.tool] || cfg.placeholder.default)}" aria-label="Brief"></textarea>
          <div class="ws-form-row">
            ${cfg.platforms ? `<label class="ws-sel"><span>Platform</span><select id="platform" class="inp">${cfg.platforms.map((p) => `<option ${p === S.platform ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></label>` : ""}
            ${T.mode === "cards" ? `<label class="ws-sel"><span>Results</span><select id="count" class="inp">${[3, 4, 5, 6, 8].map((c) => `<option ${c === S.count ? "selected" : ""}>${c}</option>`).join("")}</select></label>` : ""}
            <span class="ws-cost">${icon("spark")}One AI request · runs only when you press Generate</span>
            <button class="btn primary ws-go" id="go">${icon("spark")}<span>${T.mode === "doc" ? "Write it" : "Generate"}</span></button>
          </div>
        </form>
        <div class="ws-examples">${(cfg.examples[S.tool] || cfg.examples.default || []).map((e) => `<button type="button" class="chip ws-ex">${esc(e)}</button>`).join("")}</div>
        <p class="error ws-err" id="wsErr" role="alert" hidden></p>
      </section>
      <section class="ws-results" data-motion>
        <div class="ws-sec-head"><span class="label">${drafts.length ? "Latest results" : "Results"}</span>${drafts.length ? `<span class="faint ws-small">Drafts are kept until you save or clear them</span><button class="btn tiny ghost" id="clearDrafts">${icon("trash")}Clear drafts</button>` : ""}</div>
        <div class="ws-grid" id="wsGrid">${drafts.length ? drafts.map(cardHtml).join("") : `<div class="ws-empty glass-card">${icon(cfg.icon)}<div><b>${esc(cfg.emptyTitle)}</b><p class="muted">${esc(cfg.emptyText)}</p></div></div>`}</div>
      </section>
      ${saved.length ? `<section class="ws-results" data-motion><div class="ws-sec-head"><span class="label">Recently saved</span><button class="btn tiny ghost" data-view-go="saved">All saved ${icon("chevron")}</button></div><div class="ws-grid compact">${saved.slice(0, 4).map(cardHtml).join("")}</div></section>` : ""}`;
    $$("[data-tool]", body).forEach((b) => b.onclick = () => { S.tool = b.dataset.tool; const v = $("#brief", body).value; drawStudio(body, drafts, saved); $("#brief", body).value = v; $("#brief", body).focus(); });
    $$(".ws-ex", body).forEach((b) => b.onclick = () => { $("#brief", body).value = b.textContent; $("#brief", body).focus(); });
    $("#platform", body)?.addEventListener("change", (e) => { S.platform = e.target.value; });
    $("#count", body)?.addEventListener("change", (e) => { S.count = Number(e.target.value); });
    $("#brief", body).addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("#briefForm", body).requestSubmit(); } });
    $("#briefForm", body).onsubmit = (e) => { e.preventDefault(); run({ tool: S.tool, prompt: $("#brief", body).value.trim() }); };
    $("#clearDrafts", body)?.addEventListener("click", async () => { if (await confirmDialog("Clear all drafts?", "Saved items are kept.", { ok: "Clear" })) { await call(`/api/lab/${cfg.ws}/clear-drafts`, { method: "POST" }); draw(true); } });
    $$("[data-view-go]", body).forEach((b) => b.onclick = () => { S.view = b.dataset.viewGo; draw(true); });
    wireCards(body);
  }
  async function run({ tool, prompt, parentId = null }) {
    if (S.busy) return;
    const T = M.tools[tool];
    if (!prompt && !parentId) { showErr("Tell SABLE what to work on first."); $("#brief", ROOT)?.focus(); return; }
    S.busy = true; showErr("");
    const btn = $("#go", ROOT); if (btn) { btn.disabled = true; btn.querySelector("span").textContent = "Working…"; }
    const grid = $("#wsGrid", ROOT);
    const n = T.mode === "cards" ? S.count : 1;
    if (grid && !parentId) { grid.querySelector(".ws-empty")?.remove(); grid.insertAdjacentHTML("afterbegin", Array.from({ length: n }, () => `<div class="glass-card lab-card skel" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`).join("")); }
    CTX.core.set("thinking", true);
    try {
      const { items } = await call(`/api/lab/${cfg.ws}/generate`, { method: "POST", body: { tool, prompt, parentId, options: { platform: S.platform, count: S.count } } });
      CTX.core.set("thinking", false);
      if (!ROOT?.isConnected) { toast(`${cfg.title}: ${items.length} result${items.length === 1 ? "" : "s"} ready.`); return items; }
      if (!parentId) {
        $$(".skel", ROOT).forEach((s) => s.remove());
        const grid2 = $("#wsGrid", ROOT);
        if (grid2) { grid2.insertAdjacentHTML("afterbegin", items.map(cardHtml).join("")); wireCards(grid2); reveal($$(".lab-card", grid2).slice(0, items.length)); }
        if (items.length === 1 && items[0].kind === "doc") openItem(items[0].id, $(`[data-id="${items[0].id}"]`, ROOT));
      }
      return items;
    } catch (e) {
      CTX.core.set("thinking", false);
      $$(".skel", ROOT).forEach((s) => s.remove());
      showErr(e.message); toast(e.message, 6000);
      return null;
    } finally {
      S.busy = false;
      const b2 = $("#go", ROOT); if (b2) { b2.disabled = false; b2.querySelector("span").textContent = M.tools[S.tool]?.mode === "doc" ? "Write it" : "Generate"; }
    }
  }
  function showErr(m) { const e = $("#wsErr", ROOT); if (e) { e.textContent = m; e.hidden = !m; } }

  // ---------------------------------------------------------------- Cards
  function cardHtml(it) {
    const d = it.data || {}, tool = M.tools[it.tool]?.label || "Note";
    if (it.kind === "doc") {
      return `<article class="glass-card lab-card doc lift tint-${it.tone || cfg.tint}" data-id="${it.id}" tabindex="0">
        <header><span class="chip">${icon(d.code ? "code" : TOOL_ICON[it.tool] || "documents")}${esc(tool)}</span>${it.status === "saved" ? `<span class="lab-saved" title="Saved">${icon("bookmark")}</span>` : ""}</header>
        <h3>${esc(it.title)}</h3>
        ${d.code ? `<pre class="lab-code">${esc(String(d.body || "").split("\n").slice(0, 5).join("\n"))}</pre>` : `<p class="lab-sum">${esc(excerpt(d.body))}</p>`}
        <footer><span class="faint">${d.code ? esc(d.language || "Code") : `${words(d.body)} words`}${d.parentTitle ? ` · from “${esc(d.parentTitle)}”` : ""}</span>${pickBox(it)}</footer></article>`;
    }
    return `<article class="glass-card lab-card lift tint-${it.tone || cfg.tint}" data-id="${it.id}" tabindex="0">
      <header><span class="chip">${icon(TOOL_ICON[it.tool] || "spark")}${esc(d.tag || tool)}</span>${d.score != null ? `<span class="lab-score" title="SABLE's score (a judgement, not data)" style="--s:${d.score}">${d.score}</span>` : ""}${it.status === "saved" ? `<span class="lab-saved" title="Saved">${icon("bookmark")}</span>` : ""}</header>
      <h3>${esc(it.title)}</h3>
      <p class="lab-sum">${esc(d.summary || "")}</p>
      ${(d.facts || []).length ? `<dl class="lab-facts">${d.facts.slice(0, 3).map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>` : ""}
      <footer><span class="faint">${it.scheduled_for ? `${icon("calendar")}${esc(fmtDate(it.scheduled_for))}` : it.project_id ? `${icon("projects")}In Projects` : d.research ? `${icon("intel")}Researched` : esc(ago(it.updated_at))}</span>
        ${it.status === "draft" ? `<button class="btn tiny lab-keep" data-keep="${it.id}">${icon("bookmark")}Save</button>` : ""}${pickBox(it)}</footer></article>`;
  }
  const pickBox = (it) => (it.status === "saved" && S.view === "saved" ? `<label class="lab-pick" title="Select to compare"><input type="checkbox" data-pick="${it.id}" ${S.picked.has(it.id) ? "checked" : ""}><span></span></label>` : "");
  function wireCards(el) {
    $$(".lab-card[data-id]", el).forEach((c) => {
      if (c.__wired) return; c.__wired = true;
      c.addEventListener("click", (e) => { if (e.target.closest("button, input, label, a")) return; openItem(Number(c.dataset.id), c); });
      c.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === c) openItem(Number(c.dataset.id), c); });
    });
    $$("[data-keep]", el).forEach((b) => b.onclick = async (e) => { e.stopPropagation(); await call(`/api/lab/items/${b.dataset.keep}`, { method: "PATCH", body: { status: "saved" } }); toast("Saved."); pulse(b.closest(".lab-card")); b.remove(); });
    $$("[data-pick]", el).forEach((x) => x.onchange = () => { const id = Number(x.dataset.pick); x.checked ? S.picked.add(id) : S.picked.delete(id); if (S.picked.size > 4) { S.picked.delete(id); x.checked = false; toast("Compare up to four at a time."); } compareBar(); });
  }
  const pulse = (el) => el?.animate?.([{ boxShadow: "0 0 0 0 rgba(var(--tint), .6)" }, { boxShadow: "0 0 0 14px rgba(var(--tint), 0)" }], { duration: 700, easing: "ease-out" });

  // ---------------------------------------------------------------- Saved + compare
  function drawSaved(body, saved) {
    const tools = [...new Set(saved.map((s) => s.tool))];
    const list = saved.filter((s) => !S.toolFilter || s.tool === S.toolFilter);
    body.innerHTML = `<div class="ws-sec-head" data-motion>
        <div class="seg mini">${[["", "All"], ...tools.map((t) => [t, M.tools[t]?.label || "Notes"])].map(([k, l]) => `<button type="button" data-tf="${k}" class="${k === S.toolFilter ? "active" : ""}">${esc(l)}</button>`).join("")}</div>
        <span class="faint ws-small">Tick two to four to compare them side by side</span></div>
      <div class="ws-grid" id="wsGrid">${list.length ? list.map(cardHtml).join("") : `<div class="ws-empty glass-card">${icon("bookmark")}<div><b>Nothing saved yet</b><p class="muted">Save results from the Studio and they'll collect here — and on Home under Saved ideas.</p></div></div>`}</div>
      <div class="ws-compare glass-card" id="cmpBar" hidden><span id="cmpN"></span><button class="btn small ghost" id="cmpClear">Clear</button><button class="btn small primary" id="cmpGo">${icon("compare")}Compare</button></div>`;
    $$("[data-tf]", body).forEach((b) => b.onclick = () => { S.toolFilter = b.dataset.tf; drawSaved(body, saved); reveal($$(".lab-card", body)); });
    wireCards(body); compareBar();
    $("#cmpClear", body).onclick = () => { S.picked.clear(); $$("[data-pick]", body).forEach((x) => { x.checked = false; }); compareBar(); };
    $("#cmpGo", body).onclick = () => runCompare($("#cmpBar", body));
  }
  function compareBar() {
    const bar = $("#cmpBar", ROOT); if (!bar) return;
    const show = S.picked.size >= 1;
    if (show && bar.hidden) { bar.hidden = false; bar.animate([{ opacity: 0, transform: "translate(-50%, 20px)" }, { opacity: 1, transform: "translate(-50%, 0)" }], { duration: 380, easing: "cubic-bezier(.2,.9,.25,1.08)" }); }
    if (!show) bar.hidden = true;
    $("#cmpN", bar).textContent = `${S.picked.size} selected`;
    $("#cmpGo", bar).disabled = S.picked.size < 2;
  }
  async function runCompare(from) {
    const sheet = expand(from, (b) => { b.innerHTML = `<div class="ws-loading">${icon("compare")}<b>Comparing…</b><span class="muted">One AI request</span></div>`; }, { wide: true, label: "Comparison" });
    CTX.core.set("thinking", true);
    try {
      const r = await call("/api/lab/compare", { method: "POST", body: { ids: [...S.picked] } });
      CTX.core.set("thinking", false);
      sheet.body.innerHTML = `<p class="label">Comparison</p><h2 class="sheet-title">${r.items.map((i) => esc(i.title)).join(" · ")}</h2><p class="muted">${esc(r.summary)}</p>
        <div class="md-table cmp"><table><thead><tr><th></th>${r.items.map((i) => `<th><span class="dot-t tint-${i.tone || cfg.tint}"></span>${esc(i.title)}</th>`).join("")}</tr></thead>
        <tbody>${r.criteria.map((c) => `<tr><th>${esc(c.name)}</th>${c.values.map((v, i) => `<td class="${c.best === i ? "best" : ""}">${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <div class="glass-card tint-green cmp-rec"><span class="label">Recommendation</span><p>${esc(r.recommendation)}</p></div>
        <p class="faint ws-small">SABLE's judgement from what it knows — use Deep research on an option to check it against sources.</p>`;
      reveal(sheet.body.children);
    } catch (e) { CTX.core.set("thinking", false); sheet.body.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
  }

  // ---------------------------------------------------------------- Calendar (Content Studio)
  function drawCalendar(body, saved) {
    const now = new Date();
    S.month ||= new Date(now.getFullYear(), now.getMonth(), 1);
    const m = S.month, first = new Date(m.getFullYear(), m.getMonth(), 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const byDay = {}; saved.filter((s) => s.scheduled_for).forEach((s) => (byDay[s.scheduled_for] ||= []).push(s));
    const unscheduled = saved.filter((s) => !s.scheduled_for && s.kind === "card");
    const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
    body.innerHTML = `<div class="ws-cal-wrap">
      <section class="glass-card ws-cal" data-motion>
        <div class="ws-sec-head"><button class="icon-btn" id="mPrev" aria-label="Previous month">${icon("chevronLeft")}</button><b class="ws-month">${m.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b><button class="icon-btn" id="mNext" aria-label="Next month">${icon("chevron")}</button><button class="btn tiny ghost" id="mToday">Today</button></div>
        <div class="ws-cal-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="ws-dow">${d}</div>`).join("")}
          ${days.map((d) => { const k = key(d), its = byDay[k] || []; return `<div class="ws-day ${d.getMonth() !== m.getMonth() ? "out" : ""} ${k === key(now) ? "today" : ""}" data-day="${k}"><span>${d.getDate()}</span>${its.map((it) => `<button class="ws-ev tint-${it.tone || cfg.tint}" data-open="${it.id}">${esc(it.title)}</button>`).join("")}</div>`; }).join("")}</div>
      </section>
      <aside class="glass-card ws-unsched" data-motion><span class="label">Not scheduled yet</span>
        ${unscheduled.length ? `<ul>${unscheduled.map((it) => `<li><button class="ws-ev tint-${it.tone || cfg.tint}" data-open="${it.id}">${esc(it.title)}</button><input type="date" class="inp" data-sched="${it.id}" aria-label="Schedule ${esc(it.title)}"></li>`).join("")}</ul>` : `<p class="muted ws-small">Saved ideas without a date appear here. Use “Content calendar” in the Studio to have SABLE plan a schedule.</p>`}
      </aside></div>`;
    $("#mPrev", body).onclick = () => { S.month = new Date(m.getFullYear(), m.getMonth() - 1, 1); drawCalendar(body, saved); };
    $("#mNext", body).onclick = () => { S.month = new Date(m.getFullYear(), m.getMonth() + 1, 1); drawCalendar(body, saved); };
    $("#mToday", body).onclick = () => { S.month = null; drawCalendar(body, saved); };
    $$("[data-open]", body).forEach((b) => b.onclick = () => openItem(Number(b.dataset.open), b));
    $$("[data-sched]", body).forEach((x) => x.onchange = async () => { await call(`/api/lab/items/${x.dataset.sched}`, { method: "PATCH", body: { scheduled_for: x.value } }); toast(`Scheduled for ${fmtDate(x.value)}.`); draw(false); });
  }

  // ---------------------------------------------------------------- Detail sheet
  async function openItem(id, from) {
    from ||= $(`.lab-card[data-id="${id}"]`, ROOT) || null;
    let it;
    try { it = await call(`/api/lab/items/${id}`); } catch (e) { toast(e.message); return; }
    const sheet = expand(from, (b) => fill(b, it), { accent: it.tone || cfg.tint, wide: it.kind === "doc", label: it.title });
    sheet.closed.then(() => draw(false));
    async function refill() { it = await call(`/api/lab/items/${id}`); fill(sheet.body, it); }
    function fill(b, it) {
      if (it.kind === "doc") return docEditor(b, it, refill);
      const d = it.data || {};
      const develop = Object.entries(M.tools).filter(([k, t]) => k !== it.tool && (t.from === "item" || t.mode === "doc" || ["market", "competitors", "pricing", "titles", "characters", "monetisation"].includes(k)));
      b.innerHTML = `<div class="lab-detail">
        <div class="lab-d-head"><span class="chip">${icon(TOOL_ICON[it.tool] || "spark")}${esc(d.tag || M.tools[it.tool]?.label || "Note")}</span>${d.platform ? `<span class="chip">${esc(d.platform)}</span>` : ""}${d.score != null ? `<span class="lab-score big" style="--s:${d.score}" title="SABLE's score — a judgement, not data">${d.score}</span>` : ""}</div>
        <h2 class="sheet-title" contenteditable="plaintext-only" spellcheck="false" id="dTitle">${esc(it.title)}</h2>
        ${d.summary ? `<p class="lab-d-sum">${esc(d.summary)}</p>` : ""}
        <div class="lab-actions">
          <button class="btn small ${it.status === "saved" ? "" : "primary"}" id="dSave">${icon("bookmark")}${it.status === "saved" ? "Saved" : "Save"}</button>
          <div class="lab-dev"><button class="btn small" id="dDev" aria-haspopup="menu">${icon("spark")}Develop${icon("chevron", "caret")}</button>
            <div class="lab-dev-menu glass-card" id="dDevMenu" hidden role="menu">${develop.map(([k, t]) => `<button role="menuitem" data-dev="${k}">${icon(TOOL_ICON[k] || "spark")}<span>${esc(t.label)}</span><small>${t.mode === "doc" ? "document" : "cards"}</small></button>`).join("")}</div></div>
          <button class="btn small" id="dResearch">${icon("intel")}${d.research ? "Research again" : "Deep research"}</button>
          <button class="btn small" id="dProject">${icon("projects")}${it.project_id ? "Open project" : "Make it a project"}</button>
          ${cfg.calendar ? `<label class="btn small lab-date">${icon("calendar")}<input type="date" id="dDate" value="${esc(it.scheduled_for || "")}" aria-label="Publish date"></label>` : ""}
          <button class="btn small ghost danger-ghost" id="dDel" title="Delete">${icon("trash")}</button>
        </div>
        <p class="faint ws-small lab-cost">Develop, Deep research and Make it a project each ask the AI (Deep research also searches the web). Nothing runs until you press one.</p>
        <p class="error" id="dErr" hidden></p>
        ${(d.facts || []).length ? `<dl class="lab-d-facts">${d.facts.map((f) => `<div><dt>${esc(f.label)}${basisTag(f.basis)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>
          ${d.facts.some((f) => f.basis) ? `<p class="basis-key faint ws-small">${BASIS_KEY}</p>` : ""}` : ""}
        ${(d.sections || []).map((s) => `<section class="lab-d-sec"><h4>${esc(s.heading)}</h4><p>${esc(s.body)}</p></section>`).join("")}
        ${d.next ? `<div class="glass-card tint-green lab-next"><span class="label">Next step</span><p>${esc(d.next)}</p></div>` : ""}
        <div id="dChildren">${childrenHtml(it.children || [])}</div>
        <div id="dResearchOut">${d.research ? researchHtml(d.research) : ""}</div>
        <p class="faint ws-small">${esc(M.tools[it.tool]?.label || "Note")} · generated ${esc(ago(d.generatedAt || it.created_at))}${d.prompt ? ` from “${esc(d.prompt)}”` : ""}. SABLE's figures are estimates unless a source is cited.</p>
      </div>`;
      const err = (m) => { const e = $("#dErr", b); e.textContent = m; e.hidden = !m; };
      const busy = async (btn, label, fn) => { const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${label}`; err(""); CTX.core.set("thinking", true); try { await fn(); } catch (e) { err(e.message); } finally { CTX.core.set("thinking", false); if (btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } } };
      $("#dTitle", b).addEventListener("blur", async (e) => { const t = e.target.textContent.trim(); if (t && t !== it.title) { await call(`/api/lab/items/${it.id}`, { method: "PATCH", body: { title: t } }); it.title = t; } });
      $("#dTitle", b).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
      $("#dSave", b).onclick = async () => { await call(`/api/lab/items/${it.id}`, { method: "PATCH", body: { status: it.status === "saved" ? "draft" : "saved" } }); toast(it.status === "saved" ? "Moved back to drafts." : "Saved."); refill(); };
      $("#dDev", b).onclick = (e) => { e.stopPropagation(); const m = $("#dDevMenu", b); m.hidden = !m.hidden; if (!m.hidden) reveal(m.children, { stagger: 18 }); };
      b.addEventListener("click", (e) => { if (!e.target.closest(".lab-dev")) { const m = $("#dDevMenu", b); if (m) m.hidden = true; } });
      $$("[data-dev]", b).forEach((x) => x.onclick = () => { $("#dDevMenu", b).hidden = true; busy($("#dDev", b), `${M.tools[x.dataset.dev].label}…`, async () => {
        const items = await run({ tool: x.dataset.dev, parentId: it.id });
        if (!items) throw new Error($("#wsErr", ROOT)?.textContent || "That didn't work.");
        toast(`${M.tools[x.dataset.dev].label} ready.`);
        await refill();
        if (items.length === 1 && items[0].kind === "doc") openItem(items[0].id, $(`[data-child="${items[0].id}"]`, b));
      }); });
      $("#dResearch", b).onclick = () => busy($("#dResearch", b), "Researching… (this can take a minute)", async () => { await call(`/api/lab/items/${it.id}/research`, { method: "POST" }); await refill(); $("#dResearchOut", sheet.body)?.scrollIntoView({ behavior: "smooth", block: "start" }); });
      $("#dProject", b).onclick = () => it.project_id ? (sheet.close(), CTX.go("projects", { focus: it.project_id })) : busy($("#dProject", b), "Planning…", async () => { const r = await call(`/api/lab/items/${it.id}/project`, { method: "POST" }); toast(`Project “${r.project.title}” created with ${r.project.progress.total} tasks.`); await refill(); });
      $("#dDate", b)?.addEventListener("change", async (e) => { await call(`/api/lab/items/${it.id}`, { method: "PATCH", body: { scheduled_for: e.target.value || null, status: "saved" } }); toast(e.target.value ? `Scheduled for ${fmtDate(e.target.value)}.` : "Unscheduled."); });
      $("#dDel", b).onclick = async () => { if (await confirmDialog(`Delete “${it.title}”?`, "Documents developed from it are kept.", { ok: "Delete", danger: true })) { await call(`/api/lab/items/${it.id}`, { method: "DELETE" }); sheet.close(); } };
      $$("[data-child]", b).forEach((c) => c.onclick = () => openItem(Number(c.dataset.child), c));
    }
  }
  const childrenHtml = (kids) => kids.length ? `<section class="lab-d-sec"><h4>Developed from this</h4><div class="lab-kids">${kids.map((k) => `<button class="lab-kid tint-${k.tone || cfg.tint}" data-child="${k.id}">${icon(k.data?.code ? "code" : TOOL_ICON[k.tool] || "documents")}<span><b>${esc(k.title)}</b><small>${esc(M.tools[k.tool]?.label || k.tool)} · ${esc(ago(k.created_at))}</small></span></button>`).join("")}</div></section>` : "";
  const researchHtml = (r) => `<section class="lab-research glass-card tint-blue"><div class="spread"><span class="label">Deep research · ${r.sources?.length || 0} sources</span><span class="faint ws-small">${esc(ago(r.at))}</span></div>
    <div class="md">${md(r.text)}</div>
    ${r.sources?.length ? `<ol class="lab-sources">${r.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a></li>`).join("")}</ol>` : `<p class="faint ws-small">No sources were returned, so treat this as unverified.</p>`}</section>`;

  // ---------------------------------------------------------------- Document editor (scripts, plans, GDDs, code)
  function docEditor(b, it, refill) {
    const d = it.data || {}, code = !!d.code, script = it.tool === "script";
    let mode = code ? "edit" : "preview";
    const ext = code ? ({ luau: "lua", lua: "lua", gdscript: "gd", javascript: "js", html: "html", "c#": "cs", typescript: "ts" }[String(d.language || "").toLowerCase()] || "txt") : "md";
    b.innerHTML = `<div class="doc">
      <div class="doc-bar">
        <span class="chip">${icon(code ? "code" : TOOL_ICON[it.tool] || "documents")}${esc(M.tools[it.tool]?.label || "Document")}${code && d.language ? ` · ${esc(d.language)}` : ""}</span>
        ${code ? "" : `<div class="seg mini" id="docMode"><button type="button" data-m="preview">Read</button><button type="button" data-m="edit">Edit</button></div>`}
        <span class="faint ws-small" id="docStats"></span>
        <span class="grow"></span>
        <span class="faint ws-small" id="docSaved"></span>
        <button class="btn tiny" id="docCopy">${icon("documents")}Copy</button>
        <button class="btn tiny" id="docDl">${icon("download")}Download</button>
        <button class="btn tiny ${it.status === "saved" ? "" : "primary"}" id="docKeep">${icon("bookmark")}${it.status === "saved" ? "Saved" : "Save"}</button>
      </div>
      <h2 class="sheet-title" contenteditable="plaintext-only" spellcheck="false" id="docTitle">${esc(it.title)}</h2>
      ${d.parentTitle ? `<p class="faint ws-small" style="margin:-4px 0 10px">Developed from “${esc(d.parentTitle)}”</p>` : ""}
      <div id="docArea"></div></div>`;
    let text = String(d.body || "");
    const stats = () => { const w = words(text); $("#docStats", b).textContent = code ? `${text.split("\n").length} lines` : `${w.toLocaleString("en-GB")} words${script ? ` · about ${Math.max(1, Math.round(w / 150))} min spoken` : ""}`; };
    const save = debounce(async () => { await call(`/api/lab/items/${it.id}`, { method: "PATCH", body: { data: { body: text } } }); const s = $("#docSaved", b); if (s) s.textContent = "Saved just now"; }, 700);
    const area = () => {
      const A = $("#docArea", b);
      $$("#docMode [data-m]", b).forEach((x) => x.classList.toggle("active", x.dataset.m === mode));
      if (mode === "edit") {
        A.innerHTML = `<textarea class="doc-edit ${code ? "code" : ""}" spellcheck="${code ? "false" : "true"}" aria-label="Document text"></textarea>`;
        const ta = $("textarea", A); ta.value = text;
        ta.addEventListener("input", () => { text = ta.value; stats(); $("#docSaved", b).textContent = "Editing…"; save(); });
        ta.addEventListener("keydown", (e) => { if (e.key === "Tab") { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText("  ", s, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); } });
        setTimeout(() => ta.focus({ preventScroll: true }), 60);
      } else A.innerHTML = `<div class="md doc-read">${md(text)}</div>`;
    };
    $$("#docMode [data-m]", b).forEach((x) => x.onclick = () => { mode = x.dataset.m; area(); });
    $("#docTitle", b).addEventListener("blur", async (e) => { const t = e.target.textContent.trim(); if (t && t !== it.title) await call(`/api/lab/items/${it.id}`, { method: "PATCH", body: { title: t } }); });
    $("#docTitle", b).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
    $("#docCopy", b).onclick = async () => { try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Couldn't reach the clipboard."); } };
    $("#docDl", b).onclick = () => { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "text/plain" })), download: `${it.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "document"}.${ext}` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    $("#docKeep", b).onclick = async () => { await call(`/api/lab/items/${it.id}`, { method: "PATCH", body: { status: it.status === "saved" ? "draft" : "saved" } }); toast(it.status === "saved" ? "Moved back to drafts." : "Saved."); refill(); };
    stats(); area();
  }

  return {
    render,
    refresh(entities) { if ((entities.includes("*") || entities.includes("lab")) && !S.busy && Date.now() > quiet && !document.querySelector(".sheet")) draw(false); },
  };
}
