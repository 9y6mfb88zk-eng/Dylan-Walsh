// Revenue Centre. Every figure is calculated from records you entered or that SABLE metered; nothing is projected
// into the actuals. Definitions are returned with the numbers so the interface can explain each one.
import { db, updateSettings } from "../db.js";
import { crud } from "../services/crud.js";
import { changed } from "../realtime.js";
import { audit } from "../security/audit.js";
import { localDate, addDays } from "../services/time.js";
import { sableSettings, microsToPence } from "./usage.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const E = "business";

/** Record who changed which financial record, in the append-only audit log. */
export function audited(service, name) {
  const log = (what, r) => audit(`finance.${name}.${what}`, { id: r?.id, amount: r?.amount ?? r?.total ?? r?.price, status: r?.status, date: r?.date ?? r?.issued });
  return {
    ...service,
    create(d) { const r = service.create(d); log("created", r); return r; },
    update(id, d) { const r = service.update(id, d); if (r) log("updated", r); return r; },
    remove(id) { const r = service.get(id); const ok = service.remove(id); if (ok) log("deleted", r); return ok; },
  };
}

export const products = audited(crud("products", { entity: E, order: "active DESC, name",
  fields: { name: { type: "text", required: true, max: 160 }, description: { type: "text", max: 2000 }, price: { type: "int", min: 0, default: 0 }, billing: { type: "enum", values: ["one_off", "month", "year"], default: "one_off" }, project_id: { type: "int" }, active: { type: "bool", default: true } } }), "product");

/** The first payment date from today on, counting whole months or years from the start; a 31st falls on a shorter month's last day. */
export function nextPayment({ started, interval, status }, today = localDate()) {
  if (status !== "active" || !/^\d{4}-\d{2}-\d{2}$/.test(started || "")) return null;
  const [y, m, d] = started.split("-").map(Number), step = interval === "year" ? 12 : 1, [ty, tm] = today.split("-").map(Number);
  for (let n = Math.max(0, Math.floor(((ty - y) * 12 + tm - m) / step)); ; n++) {
    const k = y * 12 + m - 1 + n * step, last = new Date(Date.UTC(Math.floor(k / 12), k % 12 + 1, 0)).getUTCDate();
    const date = new Date(Date.UTC(Math.floor(k / 12), k % 12, Math.min(d, last))).toISOString().slice(0, 10);
    if (date >= today) return date;
  }
}
const subBase = crud("subscriptions", { entity: E, order: "status = 'cancelled', started DESC",
  fields: { client_id: { type: "int", required: true, label: "Customer" }, product_id: { type: "int" }, project_id: { type: "int" }, amount: { type: "int", required: true, min: 0, label: "Amount" }, interval: { type: "enum", values: ["month", "year"], default: "month" },
    status: { type: "enum", values: ["trial", "active", "paused", "cancelled"], default: "active" }, started: { type: "date", required: true, label: "Start date" }, cancelled_on: { type: "date" }, notes: { type: "text", max: 2000 } },
  hydrate: (s) => ({ ...s, client_name: db.prepare("SELECT name FROM clients WHERE id = ?").get(s.client_id)?.name || null, product_name: s.product_id ? db.prepare("SELECT name FROM products WHERE id = ?").get(s.product_id)?.name : null, monthly: s.interval === "year" ? Math.round(s.amount / 12) : s.amount, next_payment: nextPayment(s) }) });
export const subscriptions = audited({ ...subBase,
  create(d) { if (!db.prepare("SELECT 1 FROM clients WHERE id = ?").get(Number(d.client_id))) throw bad("Choose a customer first."); return subBase.create({ started: localDate(), ...d }); },
  update(id, d) { const p = { ...d }; if (p.status === "cancelled" && !p.cancelled_on) p.cancelled_on = localDate(); if (p.status && p.status !== "cancelled") p.cancelled_on = null; return subBase.update(id, p); },
}, "subscription");

export const INCOME_TAX = ["sales", "services", "digital", "interest", "outside_scope"];
export const EXPENSE_TAX = ["uncategorised", "software", "ai_api", "hosting", "advertising", "equipment", "office", "travel", "professional_fees", "bank_charges", "training", "not_deductible"];
const incomeBase = crud("income", { entity: E, order: "date DESC, id DESC",
  fields: { date: { type: "date", required: true }, kind: { type: "enum", values: ["sale", "subscription", "refund", "other"], default: "sale" }, description: { type: "text", max: 300 }, amount: { type: "int", required: true, min: 0, label: "Amount" }, tax_amount: { type: "int", min: 0, default: 0 },
    tax_category: { type: "enum", values: INCOME_TAX, default: "sales" }, client_id: { type: "int" }, product_id: { type: "int" }, subscription_id: { type: "int" }, invoice_id: { type: "int" }, project_id: { type: "int" }, reference: { type: "text", max: 120 } } });
export const income = audited({ ...incomeBase,
  create(d) {
    // A paid invoice already counts as revenue, so only a refund may point at one.
    if (d.invoice_id && d.kind !== "refund") throw bad("A paid invoice counts as income by itself. Mark the invoice as paid instead, or record a refund against it.");
    return incomeBase.create({ date: localDate(), ...d });
  },
}, "income");

// ---------------------------------------------------------------- Calculations
const months = (n, end = localDate().slice(0, 7)) => { const [y, m] = end.split("-").map(Number); return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)); return d.toISOString().slice(0, 7); }); };
const count = (table, where = "1") => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;
const one = (sql, ...a) => db.prepare(sql).get(...a).v || 0;
const INV = "COALESCE(subtotal, total)";     // revenue excludes tax collected for the tax office

function aiCost(month, projectId) {
  const micros = one(`SELECT SUM(cost_micros) AS v FROM ai_usage WHERE substr(at,1,7) = ? ${projectId ? "AND project_id = ?" : ""}`, ...(projectId ? [month, projectId] : [month]));
  return Math.round(microsToPence(micros));
}
export function monthFigures(month) {
  const like = `${month}%`;
  const invoicesPaid = one(`SELECT SUM(${INV}) AS v FROM invoices WHERE status = 'paid' AND currency = 'GBP' AND paid_at LIKE ?`, like);
  const other = one("SELECT SUM(amount) AS v FROM income WHERE kind != 'refund' AND date LIKE ?", like);
  const refunds = one("SELECT SUM(amount) AS v FROM income WHERE kind = 'refund' AND date LIKE ?", like);
  const recorded = one("SELECT SUM(amount) AS v FROM business_expenses WHERE date LIKE ?", like);
  const aiRecorded = one("SELECT SUM(amount) AS v FROM business_expenses WHERE tax_category = 'ai_api' AND date LIKE ?", like);
  const aiMetered = aiCost(month);
  // If you've entered the real Anthropic bill for the month, that replaces the metered figure rather than adding to it.
  const ai = aiRecorded ? 0 : aiMetered;
  const gross = invoicesPaid + other, net = gross - refunds, opex = recorded + ai;
  return { month, gross, refunds, net, expenses: opex, recordedExpenses: recorded, aiCosts: aiRecorded || aiMetered, aiSource: aiRecorded ? "recorded" : "metered", profit: net - opex };
}
/** Business cash is only ever the figure you enter: a connected personal bank account is not business money. */
function cash() { const s = sableSettings(); return { pence: s.cashPence, source: s.cashPence == null ? "Not set" : "Entered by you", asOf: s.cashDate }; }
export function overview() {
  const today = localDate(), month = today.slice(0, 7), trend = months(12).map(monthFigures), cur = trend.at(-1), start = `${month}-01`;
  const active = subscriptions.list().filter((s) => s.status === "active" && s.started <= today);
  const mrr = active.reduce((n, s) => n + s.monthly, 0);
  const atStart = db.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE status != 'trial' AND started < ? AND (cancelled_on IS NULL OR cancelled_on >= ?)").get(start, start).n;
  const lost = db.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE started < ? AND cancelled_on LIKE ?").get(start, `${month}%`).n;
  const payers = new Set([
    ...db.prepare("SELECT DISTINCT client_id AS c FROM invoices WHERE status = 'paid' AND paid_at LIKE ? AND client_id IS NOT NULL").all(`${month}%`).map((r) => r.c),
    ...db.prepare("SELECT DISTINCT client_id AS c FROM income WHERE kind != 'refund' AND date LIKE ? AND client_id IS NOT NULL").all(`${month}%`).map((r) => r.c)]);
  const customers = new Set([...active.map((s) => s.client_id), ...db.prepare("SELECT DISTINCT client_id AS c FROM invoices WHERE status = 'paid' AND paid_at >= ? AND client_id IS NOT NULL").all(addDays(today, -365)).map((r) => r.c), ...db.prepare("SELECT DISTINCT client_id AS c FROM income WHERE kind != 'refund' AND date >= ? AND client_id IS NOT NULL").all(addDays(today, -365)).map((r) => r.c)]);
  const out = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS v FROM invoices WHERE status = 'sent' AND currency = 'GBP'").get();
  const overdue = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS v FROM invoices WHERE status = 'sent' AND currency = 'GBP' AND due < ?").get(today);
  const foreign = db.prepare("SELECT COUNT(*) AS n FROM invoices WHERE currency != 'GBP' AND status IN ('sent','paid')").get().n;
  const target = sableSettings().targetProfitPence;
  const records = db.prepare("SELECT (SELECT COUNT(*) FROM income) + (SELECT COUNT(*) FROM invoices) + (SELECT COUNT(*) FROM subscriptions) + (SELECT COUNT(*) FROM business_expenses) AS n").get().n;
  return {
    month, asOf: new Date().toISOString(), hasRecords: records > 0, current: cur, previous: trend.at(-2), trend,
    // Where the figures come from. Nothing here is read from a bank, and there is no example data.
    sources: { entered: { invoices: count("invoices", "status != 'draft'"), income: count("income"), expenses: count("business_expenses"), subscriptions: count("subscriptions") }, metered: { aiRequests: count("ai_usage", `substr(at,1,7) = '${month}'`) } },
    mrr, arr: mrr * 12, activeSubscriptions: active.length, customers: customers.size,
    arpu: payers.size ? Math.round(cur.net / payers.size) : null, payingThisMonth: payers.size,
    churn: atStart ? { rate: lost / atStart, lost, atStart } : null,
    outstanding: { count: out.n, pence: out.v, overdueCount: overdue.n, overduePence: overdue.v },
    cash: cash(), target: { pence: target, profit: cur.profit, fraction: target > 0 ? Math.max(0, cur.profit / target) : null },
    projects: projectProfit(), foreignInvoices: foreign,
    definitions: {
      gross: "Paid invoices plus other income this month, excluding tax.", net: "Gross revenue less refunds.",
      expenses: "Business expenses you recorded, plus metered AI costs. If you record the month's real AI bill under “AI services”, that is used instead.", profit: "Net revenue less operating expenses. Before tax on profits.",
      mrr: "Active subscriptions per month; yearly ones count as a twelfth. Trials are not counted.", arr: "Monthly recurring revenue × 12. A run rate, not a forecast.",
      customers: "Customers with an active subscription or a payment in the last 12 months.", arpu: "Net revenue this month ÷ customers who paid this month.",
      budget: "A project's recorded costs plus its metered AI cost, all time, against the budget you set.", churn: "Subscriptions cancelled this month ÷ subscriptions active when the month began.", cash: "The business balance you last entered. Your personal bank account is not included.",
    },
  };
}
export function projectProfit() {
  return db.prepare("SELECT p.id, p.title, p.status, p.budget, s.budget AS studio_budget FROM projects p LEFT JOIN studio_projects s ON s.project_id = p.id").all().map(({ studio_budget, budget, ...p }) => {
    const revenue = one(`SELECT SUM(${INV}) AS v FROM invoices WHERE status = 'paid' AND currency = 'GBP' AND project_id = ?`, p.id) + one("SELECT SUM(CASE kind WHEN 'refund' THEN -amount ELSE amount END) AS v FROM income WHERE project_id = ?", p.id);
    const costs = one("SELECT SUM(amount) AS v FROM business_expenses WHERE project_id = ?", p.id), aiExact = microsToPence(one("SELECT SUM(cost_micros) AS v FROM ai_usage WHERE project_id = ?", p.id)), ai = Math.round(aiExact);
    const limit = studio_budget ?? budget, spent = costs + ai;
    return { ...p, revenue, costs, ai, aiExact, profit: revenue - costs - ai, budget: limit || null, spent, left: limit ? limit - spent : null };
  }).filter((p) => p.revenue || p.costs || p.aiExact || p.budget).sort((a, b) => b.profit - a.profit);
}
/** The most you mean to spend on a project. It is something to compare with: SABLE doesn't stop you recording more. */
export function setProjectBudget(id, pence) {
  const n = pence == null || pence === "" ? 0 : ["number", "string"].includes(typeof pence) ? Math.round(Number(pence)) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1e11) throw bad("Give the budget as an amount of money, or leave it empty for none.");
  if (!db.prepare("UPDATE projects SET budget = ? WHERE id = ?").run(n, Number(id)).changes) throw bad("No such project.", 404);
  db.prepare("UPDATE studio_projects SET budget = ? WHERE project_id = ?").run(n, Number(id));
  audit("finance.project_budget.updated", { id: Number(id), amount: n }); changed("business", "projects", "studio");
  return projectProfit().find((p) => p.id === Number(id)) || { id: Number(id), budget: null };
}
export const auditTrail = (limit = 100) => db.prepare("SELECT id, action, detail, at FROM audit_log WHERE action LIKE 'finance.%' ORDER BY id DESC LIMIT ?").all(limit).map((r) => ({ ...r, detail: JSON.parse(r.detail) }));

export function setCash(pence) { updateSettings({ sable: { cashPence: pence == null ? null : Math.round(Number(pence)) || 0, cashDate: pence == null ? null : localDate() } }); audit("finance.cash.updated", {}); return cash(); }

// ---------------------------------------------------------------- Printable invoice
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function invoiceHtml(inv) {
  const seller = inv.seller || sableSettings().seller, c = inv.client_id ? db.prepare("SELECT * FROM clients WHERE id = ?").get(inv.client_id) : null;
  const m = (p) => new Intl.NumberFormat("en-GB", { style: "currency", currency: inv.currency || "GBP" }).format(p / 100);
  const gap = (label) => `<mark>${label} not filled in</mark>`;
  const subtotal = inv.subtotal ?? inv.total;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Invoice ${esc(inv.number)}</title><style>
body{font:15px/1.5 system-ui,sans-serif;color:#1a1f27;max-width:760px;margin:40px auto;padding:0 24px}h1{font-size:26px;margin:0}header{display:flex;justify-content:space-between;gap:24px;margin-bottom:32px}
table{width:100%;border-collapse:collapse;margin:24px 0}th,td{text-align:left;padding:9px 6px;border-bottom:1px solid #d9dde3;vertical-align:top}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}tfoot td{border:0}tfoot tr:last-child td{font-weight:700;border-top:2px solid #1a1f27}
.two{display:grid;grid-template-columns:1fr 1fr;gap:24px}.pre{white-space:pre-line}small{color:#5a6472}mark{background:#fff2c4}@media print{body{margin:0}mark{background:none;outline:1px dashed #b58a00}}</style></head><body>
<header><div><h1>Invoice</h1><div>${esc(inv.number)}</div></div><div class="pre">${seller.name ? `<b>${esc(seller.name)}</b>` : gap("Your business name")}\n${seller.address ? esc(seller.address) : gap("Your address")}${seller.email ? `\n${esc(seller.email)}` : ""}${seller.companyNumber ? `\nCompany no. ${esc(seller.companyNumber)}` : ""}${seller.taxNumber ? `\nVAT no. ${esc(seller.taxNumber)}` : inv.tax_rate ? `\n${gap("VAT number")}` : ""}</div></header>
<div class="two"><div><small>Bill to</small><div class="pre">${c ? `${esc(c.name)}${c.company ? `\n${esc(c.company)}` : ""}${c.email ? `\n${esc(c.email)}` : ""}` : gap("Customer")}</div></div><div><small>Issued</small><div>${esc(inv.issued)}</div><small>Due</small><div>${esc(inv.due)}</div></div></div>
<table><thead><tr><th>Description</th><th class="n">Quantity</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>${inv.items.map((i) => `<tr><td>${esc(i.description)}</td><td class="n">${i.quantity}</td><td class="n">${m(i.unit)}</td><td class="n">${m(Math.round(i.quantity * i.unit))}</td></tr>`).join("")}</tbody>
<tfoot><tr><td colspan="3" class="n">Subtotal</td><td class="n">${m(subtotal)}</td></tr>${inv.tax_rate ? `<tr><td colspan="3" class="n">VAT at ${inv.tax_rate}%</td><td class="n">${m(inv.tax_amount)}</td></tr>` : ""}<tr><td colspan="3" class="n">Total due</td><td class="n">${m(inv.total)}</td></tr></tfoot></table>
<p class="pre">${seller.paymentDetails ? `<b>How to pay</b>\n${esc(seller.paymentDetails)}` : gap("Payment details")}</p>${inv.notes ? `<p class="pre">${esc(inv.notes)}</p>` : ""}${inv.status === "draft" ? "<p><mark>Draft — not yet issued</mark></p>" : ""}</body></html>`;
}
