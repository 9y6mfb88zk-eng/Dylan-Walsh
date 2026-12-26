// Business Intelligence Lab: opportunities scored on ten published criteria. The model (or you) proposes each score with
// a reason; the server does the arithmetic, so the overall figure can always be reproduced from what is on screen.
import { db } from "../db.js";
import { crud } from "../services/crud.js";
import { projects } from "../services/work.js";
import { changed } from "../realtime.js";
import { logActivity } from "../services/notify.js";
import { localDate } from "../services/time.js";
import * as studio from "./studio.js";
import { income } from "./revenue.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const now = () => new Date().toISOString();

/** 10 is always the good end: 10 for "competition" means little of it, 10 for "cost" means cheap. */
export const CRITERIA = {
  demand: { label: "Demand evidence", weight: 18, good: "People demonstrably look for or complain about this" },
  willingness: { label: "Willingness to pay", weight: 16, good: "People already pay for something similar" },
  competition: { label: "Competitive intensity", weight: 10, good: "Few or weak competitors" },
  differentiation: { label: "Differentiation", weight: 10, good: "A clear reason to choose this one" },
  dev_cost: { label: "Development cost", weight: 10, good: "Cheap and quick to build" },
  acquisition: { label: "Customer acquisition cost", weight: 10, good: "Customers are cheap to reach" },
  recurring: { label: "Recurring revenue", weight: 9, good: "Customers pay every month" },
  operations: { label: "Operational complexity", weight: 6, good: "Little work to run" },
  regulatory: { label: "Regulatory risk", weight: 6, good: "Few rules or legal risks" },
  scalability: { label: "Scalability", weight: 5, good: "Grows without costs growing as fast" },
};
export const REPORT_SECTIONS = { market: "Market", customers: "Customers", competitors: "Competitors", pricing: "Pricing", costs: "Costs to build and run", channels: "Reaching customers", risks: "Risks", mvp: "First version", validation: "How to test it cheaply", projection: "Financial estimate" };

export function score(scores) {
  let sum = 0, weight = 0, evidenced = 0, total = 0;
  const clean = {};
  for (const [k, c] of Object.entries(CRITERIA)) {
    total += c.weight;
    const s = scores?.[k], n = Number(s?.score);
    if (!s || s.score === null || s.score === "" || !Number.isFinite(n)) continue;
    clean[k] = { score: Math.max(0, Math.min(10, Math.round(n * 10) / 10)), why: String(s.why || "").slice(0, 600), basis: ["evidence", "estimate", "assumption"].includes(s.basis) ? s.basis : "assumption", sources: (Array.isArray(s.sources) ? s.sources : []).map(String).slice(0, 8) };
    sum += clean[k].score * c.weight; weight += c.weight;
    if (clean[k].basis === "evidence") evidenced += c.weight;
  }
  return { scores: clean, overall: weight ? Math.round((sum / weight) * 100) / 10 : null, coverage: weight / total, evidenced: evidenced / total };
}

const parse = (r) => {
  if (!r) return null;
  const s = score(JSON.parse(r.scores));
  return { ...r, scores: s.scores, overall: s.overall, coverage: s.coverage, evidenced: s.evidenced, evidence: JSON.parse(r.evidence), report: JSON.parse(r.report), validation: db.prepare("SELECT * FROM opportunity_validation WHERE opportunity_id = ? ORDER BY date DESC, id DESC").all(r.id), project: r.project_id ? projects.get(r.project_id)?.title : null };
};
export const get = (id) => parse(db.prepare("SELECT * FROM opportunities WHERE id = ?").get(Number(id)));
export const list = ({ status } = {}) => db.prepare(`SELECT * FROM opportunities ${status ? "WHERE status = ?" : ""} ORDER BY status = 'rejected', COALESCE(overall, -1) DESC, id DESC`).all(...(status ? [status] : [])).map(parse);

const TEXT = ["title", "summary", "target_customer", "problem", "revenue_model"];
function fields(d) {
  const out = {};
  for (const k of TEXT) if (d[k] !== undefined) out[k] = String(d[k]).trim().slice(0, k === "title" ? 200 : 4000);
  if (d.scores) { const s = score(d.scores); out.scores = JSON.stringify(s.scores); out.overall = s.overall; }
  if (d.evidence) out.evidence = JSON.stringify((Array.isArray(d.evidence) ? d.evidence : []).slice(0, 40).map((e) => ({ claim: String(e.claim || "").slice(0, 600), kind: ["external", "assumption", "estimate", "recommendation", "unverified", "verified"].includes(e.kind) ? e.kind : "unverified", url: /^https?:\/\//.test(e.url || "") ? String(e.url).slice(0, 600) : null, retrieved_at: e.retrieved_at || null })));
  if (d.report) out.report = JSON.stringify(Object.fromEntries(Object.keys(REPORT_SECTIONS).filter((k) => d.report[k]).map((k) => [k, String(d.report[k]).slice(0, 8000)])));
  return out;
}
export function create(d = {}, { runId = null, origin = "user" } = {}) {
  const f = fields(d);
  if (!f.title) throw bad("Give the opportunity a title.");
  const cols = { ...f, run_id: runId, origin };
  const id = db.prepare(`INSERT INTO opportunities (${Object.keys(cols).join(", ")}) VALUES (${Object.keys(cols).map(() => "?").join(", ")})`).run(...Object.values(cols)).lastInsertRowid;
  changed("opportunities");
  return get(id);
}
export function update(id, d = {}) {
  const cur = get(id);
  if (!cur) throw bad("No such opportunity.", 404);
  const f = fields(d);
  if (d.status) {
    if (!["new", "shortlisted", "validating", "rejected"].includes(d.status)) throw bad("Use Turn into a project to convert an opportunity.");
    if (cur.status === "converted") throw bad("This opportunity is already a project.", 409);
    f.status = d.status; f.status_reason = String(d.status_reason || "").slice(0, 500) || null;
  }
  if (Object.keys(f).length) db.prepare(`UPDATE opportunities SET ${Object.keys(f).map((k) => `${k} = ?`).join(", ")}, updated_at = ? WHERE id = ?`).run(...Object.values(f), now(), cur.id);
  changed("opportunities");
  return get(id);
}
export const remove = (id) => { const ok = db.prepare("DELETE FROM opportunities WHERE id = ?").run(Number(id)).changes > 0; changed("opportunities"); return ok; };

const validation = crud("opportunity_validation", { entity: "opportunities", order: "date DESC",
  fields: { opportunity_id: { type: "int", required: true }, kind: { type: "enum", values: ["interview", "landing_page", "survey", "presale", "competitor", "experiment", "feedback", "other"], default: "interview" }, date: { type: "date", required: true }, result: { type: "text", required: true, max: 3000, label: "What you learned" }, signal: { type: "enum", values: ["positive", "neutral", "negative"], default: "neutral" }, people: { type: "int", min: 0 }, amount: { type: "int", min: 0 } } });
export function addValidation(id, d) {
  const o = get(id);
  if (!o) throw bad("No such opportunity.", 404);
  validation.create({ date: localDate(), ...d, opportunity_id: o.id });
  if (["new", "shortlisted"].includes(o.status)) update(id, { status: "validating" });
  return get(id);
}
export const removeValidation = (vid) => validation.remove(vid);

/** Turn an opportunity into a real project, with a workspace when a studio type is chosen. */
export function convert(id, { type = null } = {}) {
  const o = get(id);
  if (!o) throw bad("No such opportunity.", 404);
  if (o.project_id && projects.get(o.project_id)) throw bad("This opportunity is already a project.", 409);
  const tasks = [{ title: "Talk to five potential customers about the problem", priority: 1 }, { title: "Agree what the first version must do, and what it won't", priority: 2 }, { title: "Decide what result would make you stop", priority: 2 }];
  const goal = [o.summary, o.target_customer && `For: ${o.target_customer}`].filter(Boolean).join("\n").slice(0, 2000);
  let projectId, studioId = null;
  if (type) { const s = studio.create({ title: o.title, type, goal, design: { problem: o.problem, customer: o.target_customer, revenue: o.revenue_model } }); projectId = s.projectId; studioId = s.id; }
  else projectId = projects.create({ title: o.title, goal, kind: "business", tasks }).id;
  db.prepare("UPDATE projects SET opportunity_id = ? WHERE id = ?").run(o.id, projectId);
  db.prepare("UPDATE opportunities SET status = 'converted', project_id = ?, updated_at = ? WHERE id = ?").run(projectId, now(), o.id);
  changed("opportunities", "projects");
  logActivity("project", `Opportunity became a project: ${o.title}`, { id: projectId });
  return { projectId, studioId, opportunity: get(id) };
}
export const revenueOf = (projectId) => income.list({ project_id: projectId });
