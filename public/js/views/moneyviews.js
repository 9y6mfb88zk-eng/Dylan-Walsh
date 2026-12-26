// The Finance pages other than the overview. They read the same bank data and entries, and reuse the same category and budget actions.
import { api } from "../api.js";
import { $, $$, esc, gbp, fmtDay } from "../util.js";
import { fig, columnChart, plural } from "../sable-ui.js";

const mon = (m, o = { month: "short" }) => new Date(`${m}-15`).toLocaleDateString("en-GB", o);
const F = { q: "", dir: "", cat: "" };
const money = (v) => gbp(Math.round(v * 100)), axis = (v) => `£${v.toLocaleString("en-GB")}`;
const row = (t, f, L) => `<tr style="${t.declined ? "opacity:.5" : ""}"><td class="nowrap muted">${esc(fmtDay(t.created))}</td><td>${esc(t.merchant || t.description)}${t.internal ? ' <span class="pill">between your accounts</span>' : ""}${t.declined ? ' <span class="pill bad">declined</span>' : ""}${t.settled ? "" : ' <span class="pill">pending</span>'}</td><td><select class="inp" data-tx="${esc(t.id)}" aria-label="Category" style="padding:4px 8px;font-size:13px;width:auto">${f.categories.map((c) => `<option value="${c}" ${c === t.category ? "selected" : ""}>${L[c] || c}</option>`).join("")}</select></td><td class="amt ${t.amount > 0 ? "pos" : ""}">${gbp(t.amount, { sign: true })}</td></tr>`;
const tableOf = (list, f, L) => `<div class="scroll-x"><table class="tbl"><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amt">Amount</th></tr></thead><tbody>${list.map((t) => row(t, f, L)).join("")}</tbody></table></div>`;

export async function transactions(el, f, { L, wire }) {
  const all = await api("/api/finance/transactions?limit=500"); if (!el.isConnected) return;
  el.innerHTML = `<article class="panel"><div class="row wrap" style="margin-bottom:14px"><input class="inp" id="fq" type="search" placeholder="Search descriptions" aria-label="Search transactions" value="${esc(F.q)}" style="width:min(280px,100%)"><div class="seg">${[["", "All"], ["in", "Incoming"], ["out", "Outgoing"]].map(([k, l]) => `<button data-dir="${k}">${l}</button>`).join("")}</div><select class="inp" id="fc" aria-label="Category" style="width:auto"><option value="">Every category</option>${f.categories.map((c) => `<option value="${c}" ${c === F.cat ? "selected" : ""}>${L[c] || c}</option>`).join("")}</select></div><p class="note" id="fs" style="margin:0 0 6px"></p><div id="ft"></div></article>`;
  const draw = () => {
    const q = F.q.trim().toLowerCase();
    const list = all.filter((t) => (!q || `${t.merchant || ""} ${t.description || ""}`.toLowerCase().includes(q)) && (!F.cat || t.category === F.cat) && (!F.dir || (F.dir === "in" ? t.amount > 0 : t.amount < 0)));
    const real = list.filter((t) => !t.internal && !t.declined), sum = (up) => real.filter((t) => (up ? t.amount > 0 : t.amount < 0)).reduce((n, t) => n + Math.abs(t.amount), 0);
    $$("[data-dir]", el).forEach((b) => b.classList.toggle("active", b.dataset.dir === F.dir));
    $("#fs", el).textContent = `${plural(list.length, "transaction")}. ${gbp(sum(true))} in, ${gbp(sum(false))} out, not counting moves between your own accounts.`;
    $("#ft", el).innerHTML = list.length ? tableOf(list, f, L) : '<p class="empty">Nothing matches.</p>'; wire($("#ft", el), f);
  };
  $("#fq", el).oninput = (e) => { F.q = e.target.value; draw(); };
  $("#fc", el).onchange = (e) => { F.cat = e.target.value; draw(); };
  $$("[data-dir]", el).forEach((b) => b.onclick = () => { F.dir = b.dataset.dir; draw(); });
  draw();
}

export async function spending(el, f, { L, wire }) {
  const r = await api("/api/finance/report?months=6"); if (!el.isConnected) return;
  const c = f.comparison, top = Math.max(1, ...f.month.byCategory.map((x) => x.amount));
  el.innerHTML = `<div class="figs">${fig(gbp(f.month.spent), "Spent this month", c.change ? `${gbp(Math.abs(c.change))} ${c.change > 0 ? "more" : "less"} than this point last month` : "Same as this point last month", true)}${fig(Object.keys(f.budgets).length ? gbp(f.position.budgetRemaining) : "—", "Budget left", Object.keys(f.budgets).length ? "Across your category budgets" : "No budgets set")}${fig(gbp(r.averages.spent), "Average month", `Estimate from ${plural(r.averages.basedOnMonths, "full month")}`)}</div>
    <div class="split wide-left" style="margin-top:14px"><article class="panel"><h3 class="h3">Spending by month</h3><div id="ch"></div></article>
      <article class="panel"><div class="spread"><h3 class="h3">This month by category</h3><button class="btn tiny" id="budgets">Budgets</button></div><div class="cat-bars">${f.month.byCategory.map((x) => { const b = f.budgets[x.category]; return `<div class="cat-row"><span>${L[x.category] || x.category}</span><div class="bar ${b && x.amount > b ? "bad" : ""}"><i style="width:${Math.min(100, (x.amount / (b || top)) * 100)}%"></i></div><span class="num">${gbp(x.amount)}${b ? `<span class="faint"> / ${gbp(b)}</span>` : ""}</span></div>`; }).join("") || '<p class="note">Nothing spent yet this month.</p>'}</div></article></div>
    <article class="panel" style="margin-top:14px"><h3 class="h3">Repeating payments</h3>${f.subscriptions.length ? `<ul class="list">${f.subscriptions.map((s) => `<li class="item"><div class="grow"><b style="font-weight:500">${esc(s.name)}</b><div class="meta">Last paid ${esc(s.lastDate)}</div></div><b class="num">${gbp(s.amount)}</b></li>`).join("")}</ul>` : '<p class="note">None spotted yet. SABLE looks for the same payment repeating.</p>'}</article>`;
  columnChart($("#ch", el), { rows: r.history.map((h) => ({ label: mon(h.month), full: `${mon(h.month, { month: "long", year: "numeric" })}${h.partial ? " so far" : ""}`, values: [h.spent / 100] })), series: [{ name: "Spent", color: "var(--c1)" }], fmt: money, axis, height: 240, label: "Spending by month", first: "Month" });
  wire(el, f);
}

export async function income(el, f, { L, wire }) {
  const [r, all] = await Promise.all([api("/api/finance/report?months=6"), api("/api/finance/transactions?limit=500")]); if (!el.isConnected) return;
  const inn = all.filter((t) => t.amount > 0 && !t.internal && !t.declined);
  el.innerHTML = `<div class="figs">${fig(gbp(f.month.income), "Received this month", "", true)}${fig(gbp(f.month.income - f.month.spent, { sign: true }), "Income less spending", "This month so far")}${fig(gbp(r.averages.income), "Average month", `Estimate from ${plural(r.averages.basedOnMonths, "full month")}`)}</div>
    <article class="panel" style="margin-top:14px"><h3 class="h3">Income and spending by month</h3><div id="ch"></div></article>
    <article class="panel" style="margin-top:14px"><h3 class="h3">Money received</h3>${inn.length ? tableOf(inn.slice(0, 80), f, L) : '<p class="note">No income seen yet. Money moved between your own accounts isn\'t counted.</p>'}</article>`;
  columnChart($("#ch", el), { rows: r.history.map((h) => ({ label: mon(h.month), full: `${mon(h.month, { month: "long", year: "numeric" })}${h.partial ? " so far" : ""}`, values: [h.income / 100, h.spent / 100] })), series: [{ name: "Income", color: "var(--c1)" }, { name: "Spending", color: "var(--c3)" }], fmt: money, axis, height: 240, label: "Income and spending by month", first: "Month" });
  wire(el, f);
}

export async function savings(el, f, { go }) {
  const r = await api("/api/finance/report?months=6"); if (!el.isConnected) return;
  const s = f.position.balances.savings, n = r.netWorth;
  if (!n) { el.innerHTML = '<article class="panel"><p class="note">No bank account is shared with SABLE, so savings and net worth are unknown. Turn an account on under Overview.</p></article>'; return; }
  el.innerHTML = `<div class="figs">${fig(gbp(s.total), "Savings and pots", "", true)}${fig(gbp(f.position.month?.savedToPots ?? 0), "Moved to pots this month")}${fig(gbp(n.total), "Net worth", "Cash and savings, less credit and debts")}</div>
    <div class="split" style="margin-top:14px"><article class="panel"><h3 class="h3">Where it is</h3>${s.pots.length ? `<ul class="list">${s.pots.map((x) => `<li class="item"><div class="grow">${esc(x.name)}</div><b class="num">${gbp(x.balance)}</b></li>`).join("")}</ul>` : '<p class="note">No pots or savings accounts are shared with SABLE.</p>'}
        <dl class="kvs" style="margin-top:14px"><dt>Cash</dt><dd class="num">${gbp(n.cash)}</dd><dt>Savings</dt><dd class="num">${gbp(n.savings)}</dd><dt>Owed on credit</dt><dd class="num">${gbp(n.credit)}</dd><dt>Other debts</dt><dd class="num">${gbp(n.debts)}</dd></dl><p class="note">${esc(n.note)}</p></article>
      <article class="panel"><h3 class="h3">If you carry on as you are</h3><p class="note" style="margin-top:0">${esc(r.projection.note)}</p><div class="figs">${[["in3Months", "In 3 months"], ["in6Months", "In 6 months"], ["in12Months", "In 12 months"]].map(([k, l]) => fig(gbp(r.projection[k], { sign: true }), l, "Estimate")).join("")}</div>
        <div class="sect"><div class="spread"><h3 class="h3">Goals</h3><button class="btn tiny" id="tg">${r.goals.length ? "Manage goals" : "Set a goal"}</button></div>${r.goals.map((g) => `<div style="margin-top:12px"><div class="spread"><span>${esc(g.name)}</span><span class="num muted">${gbp(g.saved)} of ${gbp(g.target)}</span></div><div class="bar" style="margin-top:6px"><i style="width:${g.percent}%"></i></div></div>`).join("") || '<p class="note">No savings goals yet.</p>'}</div></article></div>`;
  $("#tg", el).onclick = () => go("goals");
}
