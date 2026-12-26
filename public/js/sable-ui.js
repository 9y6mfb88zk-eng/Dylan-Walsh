// Pieces shared by SABLE's workspaces: task status, claim labels, safe rendering of written reports, and charts.
// Text from agents and web pages is untrusted: it only reaches the page through esc() or textContent.
import { esc, icon, gbp } from "./util.js";

/** Small AI costs need more precision than prices: "0.4p", "12p", "£1.32". */
export const cost = (p) => (p == null ? "—" : p === 0 ? "0p" : p < 0.1 ? "under 0.1p" : p < 10 ? `${p.toFixed(1)}p` : p < 100 ? `${Math.round(p)}p` : gbp(p));
export const pct = (x, d = 1) => (x == null ? "—" : `${x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(d)}%`);
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
export const words = (s) => { const t = String(s || "").replace(/_/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
export const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : null);
export const link = (u, text) => (safeUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${esc(text || u)}</a>` : esc(text || u || ""));

// ---------------------------------------------------------------- Tasks
export const RUN = {
  queued: ["Queued", "", "usage"], running: ["Working", "live", "spinner"], waiting_input: ["Has a question", "wait", "question"], waiting_approval: ["Waiting for approval", "wait", "approvals"],
  paused: ["Paused", "wait", "pause"], completed: ["Completed", "ok", "check"], failed: ["Failed", "bad", "warn"], cancelled: ["Cancelled", "", "x"],
};
export const PHASE = { researching: "Researching", executing: "Using a tool", thinking: "Thinking" };
export function runStatus(r) {
  const kids = r.waitingOn || [], key = r.status === "running" && kids.includes("waiting_approval") ? "waiting_approval" : r.status === "running" && kids.includes("waiting_input") ? "waiting_input" : r.status;
  const [label, cls, ic] = RUN[key] || [words(r.status), "", "usage"];
  return `<span class="st ${cls}">${icon(ic)}${esc(key === "running" && PHASE[r.phase] ? PHASE[r.phase] : label)}</span>`;
}
/** "Completed" means the agent finished; "checked" means the server verified the result itself. */
export function verified(v) {
  if (!v) return "";
  return v.status === "passed" ? `<span class="st ok" title="Checked by SABLE's own rules, not by the agent">${icon("check")}Checks passed</span>` : v.status === "failed" ? `<span class="st bad">${icon("warn")}Checks failed</span>` : `<span class="st wait">${icon("question")}Not verified</span>`;
}
export const runCard = (r, agents = {}, sel = false) => `<button class="run ${sel ? "sel" : ""}" data-run="${esc(r.id)}"><span class="t">${esc(r.objective)}</span><span class="m">${runStatus(r)}<span>${esc(agents[r.agent]?.label || words(r.agent))}</span>${r.childCount ? `<span>${plural(r.childCount, "step")}</span>` : ""}<span>${esc(r.costPence ? cost(r.costPence) : "")}</span></span></button>`;

// ---------------------------------------------------------------- Claims: where each statement comes from
export const KIND = {
  verified: ["Verified by a test", "check", "A tool run by SABLE produced this result"], external: ["External source", "globe", "Found on a page the agent actually opened or was shown by search"], recommendation: ["Recommendation", "intelligence", "The AI's own judgement"],
  estimate: ["Estimate", "usage", "Worked out from incomplete information"], assumption: ["Assumption", "question", "Taken as true without evidence"], unverified: ["Unverified", "warn", "No source or test supports this"],
};
export const kind = (k) => { const [l, i, t] = KIND[k] || KIND.unverified; return `<span class="kind ${esc(k)}" title="${esc(t)}">${icon(i)}${esc(l)}</span>`; };
const when = (s) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
export const source = (s) => (typeof s === "string" ? link(s) : `${link(s.url, s.title || s.url)}${s.retrievedAt || s.retrieved_at ? ` <span class="faint">read ${esc(when(s.retrievedAt || s.retrieved_at))}</span>` : ""}`);
export const claims = (list = []) => list.map((c) => `<div class="claim">${kind(c.label || c.kind)}<div>${esc(c.text || c.claim)}${(c.sources?.length ? c.sources : c.url ? [c] : []).map((s) => `<div class="src">${source(s)}</div>`).join("")}</div></div>`).join("");

// ---------------------------------------------------------------- Reports: a small, safe subset of Markdown
export function md(text) {
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${t}</a>`);
  const out = [], lines = String(text || "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) { const c = []; while (++i < lines.length && !/^```/.test(lines[i])) c.push(lines[i]); out.push(`<pre><code>${esc(c.join("\n"))}</code></pre>`); continue; }
    const h = l.match(/^(#{1,6})\s+(.*)/); if (h) { out.push(h[1].length < 3 ? `<h3>${inline(h[2])}</h3>` : `<h4>${inline(h[2])}</h4>`); continue; }
    if (/^\s*([-*]|\d+[.)])\s+/.test(l)) { const ol = /^\s*\d/.test(l), it = []; for (; i < lines.length && /^\s*([-*]|\d+[.)])\s+/.test(lines[i]); i++) it.push(`<li>${inline(lines[i].replace(/^\s*([-*]|\d+[.)])\s+/, ""))}</li>`); i--; out.push(ol ? `<ol>${it.join("")}</ol>` : `<ul>${it.join("")}</ul>`); continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) { const rows = []; for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) if (!/^[\s|:-]+$/.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split("|")); i--; out.push(`<table>${rows.map((r, k) => `<tr>${r.map((c) => (k ? `<td>${inline(c.trim())}</td>` : `<th>${inline(c.trim())}</th>`)).join("")}</tr>`).join("")}</table>`); continue; }
    if (!l.trim()) continue;
    const p = [l]; while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,6}\s|```|\s*([-*]|\d+[.)])\s+|\s*\|)/.test(lines[i + 1])) p.push(lines[++i]);
    out.push(`<p>${inline(p.join(" "))}</p>`);
  }
  return `<div class="prose">${out.join("")}</div>`;
}

export const fig = (value, label, note = "", lead = false) => `<div class="fig ${lead ? "lead" : ""}"><b>${value}</b><span>${esc(label)}</span>${note ? `<small>${note}</small>` : ""}</div>`;
export const blank = (text, button = "") => `<div class="blank"><p>${text}</p>${button}</div>`;
/** Run an action from a button: disabled while it works, errors shown in full. */
export async function act(btn, fn, toast) { if (btn) btn.disabled = true; try { return await fn(); } catch (e) { toast(e.message, 7000); } finally { if (btn?.isConnected) btn.disabled = false; } }

// ---------------------------------------------------------------- Charts
const NS = "http://www.w3.org/2000/svg";
const el = (n, a = {}, text) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const h = (n, cls, text) => { const e = document.createElement(n); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function ticks(lo, hi, n = 4) {
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((x) => x * m).find((x) => x >= raw), out = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
  return out;
}
function tooltip(box) {
  const t = h("div", "viz-tip"); t.hidden = true; t.setAttribute("aria-hidden", "true"); box.append(t);
  return { show(x, y, head, rows) { t.replaceChildren(h("em", "", head), ...rows.map(([name, value, color]) => { const d = h("div"); if (color) { const i = h("i"); i.style.background = color; d.append(i); } d.append(h("b", "", value), h("span", "", name)); return d; })); t.hidden = false; const w = t.offsetWidth, W = box.clientWidth; t.style.left = `${Math.max(0, Math.min(W - w, x + 14 + w > W ? x - w - 14 : x + 14))}px`; t.style.top = `${Math.max(0, y - 10)}px`; }, hide() { t.hidden = true; } };
}
function legend(series, line) { const l = h("div", "legend"); for (const s of series) { const sp = h("span"), i = h("i", line ? "line" : ""); i.style.background = s.color; sp.append(i, document.createTextNode(s.name)); l.append(sp); } return l; }
function table(head, rows) {
  const d = h("details", "tview"); d.append(h("summary", "", "Show as a table"));
  const w = h("div", "scroll-x"), t = h("table", "tbl"), tr = h("tr"); head.forEach((x, i) => tr.append(h("th", i ? "amt" : "", x))); const th = h("thead"); th.append(tr); const tb = h("tbody");
  d.addEventListener("toggle", () => { if (d.open && !tb.children.length) for (const r of rows()) { const q = h("tr"); r.forEach((x, i) => q.append(h("td", i ? "amt" : "", x))); tb.append(q); } });
  t.append(th, tb); w.append(t); d.append(w); return d;
}
function responsive(host, draw) { let w = 0; const go = () => { const n = host.clientWidth; if (n && n !== w) { w = n; draw(n); } }; new ResizeObserver(go).observe(host); go(); }

/**
 * Line chart with a crosshair. series: [{ name, color, points: [[label, value]…] }] sharing the same labels.
 * ref: { value, label } horizontal reference line. split: { at: label, text } vertical divider. bands of candles are not needed here.
 */
export function lineChart(host, { series, fmt = String, axis = fmt, height = 230, ref = null, split = null, label = "Chart", xfmt = (x) => x, marks = [] }) {
  host.replaceChildren(); if (!series[0]?.points.length) { host.append(h("p", "empty", "No data yet.")); return; }
  if (series.length > 1) host.append(legend(series, true));
  const box = h("div", "viz"), body = h("div"); box.append(body); host.append(box); const tip = tooltip(box), xs = series[0].points.map((p) => p[0]), all = series.flatMap((s) => s.points.map((p) => p[1])).filter((v) => v != null);
  const T = ticks(Math.min(...all, ...(ref ? [ref.value] : [])), Math.max(...all, ...(ref ? [ref.value] : []))), lo = T[0], hi = T.at(-1);
  responsive(box, (W) => {
    const L = Math.max(...T.map((t) => axis(t).length)) * 6.6 + 12, R = 14, top = 12, B = 24, H = height, x = (i) => L + (i / Math.max(1, xs.length - 1)) * (W - L - R), y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - B);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": `${label}. ${series.map((s) => `${s.name}: from ${fmt(s.points[0][1])} to ${fmt(s.points.at(-1)[1])}`).join(". ")}`, tabindex: 0 });
    for (const t of T) { svg.append(el("line", { class: t === 0 ? "g base" : "g", x1: L, x2: W - R, y1: y(t), y2: y(t) }), el("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end" }, axis(t))); }
    const n = Math.max(2, Math.min(6, Math.floor((W - L) / 110))); for (let k = 0; k < n; k++) { const i = Math.round((k / (n - 1)) * (xs.length - 1)); svg.append(el("text", { x: x(i), y: H - 6, "text-anchor": k === 0 ? "start" : k === n - 1 ? "end" : "middle" }, xfmt(xs[i]))); }
    if (split) { const i = xs.indexOf(split.at); if (i > 0) svg.append(el("line", { class: "ref", x1: x(i), x2: x(i), y1: top, y2: H - B }), el("text", { class: "reft", x: x(i) + 6, y: top + 10 }, split.text)); }
    if (ref) svg.append(el("line", { class: "ref", x1: L, x2: W - R, y1: y(ref.value), y2: y(ref.value) }), el("text", { class: "reft", x: W - R, y: y(ref.value) - 6, "text-anchor": "end" }, ref.label));
    // Gaps in the data stay gaps.
    for (const s of series) { let d = "", up = true; s.points.forEach(([, v], i) => { if (v == null) { up = true; return; } d += `${up ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; up = false; }); svg.append(el("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" })); }
    for (const m of marks) { const i = xs.indexOf(m.at); if (i < 0) continue; const v = series[0].points[i][1], up = m.side === "buy", c = [x(i), y(v) + (up ? 11 : -11)]; const g = el("path", { d: up ? `M${c[0]},${c[1] - 5}l5,8h-10z` : `M${c[0]},${c[1] + 5}l5,-8h-10z`, fill: "var(--ice)", stroke: "var(--s1)", "stroke-width": 1.5 }); g.append(el("title", {}, m.text)); svg.append(g); }
    const cross = el("line", { class: "cross", y1: top, y2: H - B, visibility: "hidden" }), dots = series.map((s) => el("circle", { r: 4.5, fill: s.color, stroke: "var(--s1)", "stroke-width": 2, visibility: "hidden" })); svg.append(cross, ...dots);
    let at = xs.length - 1;
    const show = (i) => { at = Math.max(0, Math.min(xs.length - 1, i)); cross.setAttribute("x1", x(at)); cross.setAttribute("x2", x(at)); cross.setAttribute("visibility", "visible"); series.forEach((s, k) => { const v = s.points[at][1]; dots[k].setAttribute("visibility", v == null ? "hidden" : "visible"); if (v != null) { dots[k].setAttribute("cx", x(at)); dots[k].setAttribute("cy", y(v)); } }); tip.show(x(at), top, xfmt(xs[at]), series.filter((s) => s.points[at][1] != null).map((s) => [series.length > 1 ? s.name : "", fmt(s.points[at][1]), series.length > 1 ? s.color : null])); };
    const hide = () => { tip.hide(); for (const e of [cross, ...dots]) e.setAttribute("visibility", "hidden"); };
    svg.addEventListener("pointermove", (e) => { const r = svg.getBoundingClientRect(); show(Math.round(((e.clientX - r.left - L) / (W - L - R)) * (xs.length - 1))); }); svg.addEventListener("pointerleave", hide); svg.addEventListener("focus", () => show(at)); svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (e) => { const s = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key]; if (s) { e.preventDefault(); show(at + s * (e.shiftKey ? 10 : 1)); } });
    body.replaceChildren(svg);
  });
  host.append(table(["", ...series.map((s) => s.name)], () => xs.map((k, i) => [xfmt(k), ...series.map((s) => (s.points[i][1] == null ? "" : fmt(s.points[i][1])))])));
}

/** Columns, grouped when there is more than one series. rows: [{ label, values: [n, …] }]. Negative values go below the baseline. */
export function columnChart(host, { rows, series, fmt = String, axis = fmt, height = 220, ref = null, label = "Chart", first = "" }) {
  host.replaceChildren(); if (!rows.length) { host.append(h("p", "empty", "No data yet.")); return; }
  if (series.length > 1) host.append(legend(series));
  const box = h("div", "viz"), body = h("div"); box.append(body); host.append(box); const tip = tooltip(box), all = rows.flatMap((r) => r.values), T = ticks(Math.min(0, ...all), Math.max(0, ...all, ...(ref ? [ref.value] : []))), lo = T[0], hi = T.at(-1);
  responsive(box, (W) => {
    const L = Math.max(...T.map((t) => axis(t).length)) * 6.6 + 12, R = 6, top = 14, B = 24, H = height, y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - B), slot = (W - L - R) / rows.length, bw = Math.max(2, Math.min(24, (slot * 0.68 - 2 * (series.length - 1)) / series.length));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "group", "aria-label": label });
    for (const t of T) svg.append(el("line", { class: t === 0 ? "g base" : "g", x1: L, x2: W - R, y1: y(t), y2: y(t) }), el("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end" }, axis(t)));
    const every = Math.ceil(rows.length / Math.max(1, Math.floor((W - L) / 52)));
    rows.forEach((r, i) => {
      const x0 = L + i * slot, w = series.length * bw + (series.length - 1) * 2, g = el("g");
      r.values.forEach((v, k) => { const x = x0 + (slot - w) / 2 + k * (bw + 2), a = y(0), b = y(v), hgt = Math.abs(a - b); if (hgt < 0.5) return; const rad = Math.min(4, bw / 2, hgt), s = v >= 0 ? 1 : -1; g.append(el("path", { class: "mark", fill: series[k].color, d: `M${x},${a}V${b + s * rad}Q${x},${b} ${x + rad},${b}H${x + bw - rad}Q${x + bw},${b} ${x + bw},${b + s * rad}V${a}Z` })); });
      const text = `${r.full || r.label}. ${series.map((s, k) => `${s.name} ${fmt(r.values[k])}`).join(", ")}`, hit = el("rect", { class: "hit", x: x0, y: top, width: slot, height: H - top - B, tabindex: 0, role: "img", "aria-label": text });
      const on = () => { g.classList.add("on"); tip.show(x0 + slot / 2, top + 4, r.full || r.label, series.map((s, k) => [series.length > 1 ? s.name : "", fmt(r.values[k]), series.length > 1 ? s.color : null])); }, off = () => { g.classList.remove("on"); tip.hide(); };
      hit.addEventListener("pointerenter", on); hit.addEventListener("focus", on); hit.addEventListener("pointerleave", off); hit.addEventListener("blur", off); g.append(hit); svg.append(g);
      if (i % every === 0) svg.append(el("text", { x: x0 + slot / 2, y: H - 6, "text-anchor": "middle" }, r.label));
    });
    if (ref && ref.value <= hi) svg.append(el("line", { class: "ref", x1: L, x2: W - R, y1: y(ref.value), y2: y(ref.value) }), el("text", { class: "reft", x: L + 4, y: y(ref.value) - 6 }, ref.label));
    body.replaceChildren(svg);
  });
  host.append(table([first, ...series.map((s) => s.name)], () => rows.map((r) => [r.full || r.label, ...r.values.map(fmt)])));
}
