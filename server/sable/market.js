// Market Intelligence: things you follow (competitors, markets, topics) and what agents found, with dates and sources.
// Research runs when you ask for it. Repeating it on a schedule is an Automation, which shows its cost before you agree.
import { db } from "../db.js";
import { crud } from "../services/crud.js";
import { changed } from "../realtime.js";

const parse = (s) => { try { return JSON.parse(s); } catch { return {}; } };
const base = crud("market_subjects", { entity: "market", order: "kind, name", touch: false,
  fields: { kind: { type: "enum", values: ["competitor", "market", "topic"], default: "competitor" }, name: { type: "text", required: true, max: 160, label: "Name" }, url: { type: "text", max: 400 }, focus: { type: "text", max: 1000 } },
  hydrate: (r) => ({ ...r, profile: parse(r.profile) }) });
const checkUrl = (d) => { if (d.url && !/^https?:\/\/[^\s]+$/i.test(d.url)) throw Object.assign(new Error("The web address must start with http:// or https://"), { status: 400, expose: true }); return d; };
export const subjects = {
  ...base,
  create: (d) => base.create(checkUrl(d)), update: (id, d) => base.update(id, checkUrl(d)),
  full(id) { const s = base.get(id); return s && { ...s, snapshots: db.prepare("SELECT id, run_id, findings, at FROM market_snapshots WHERE subject_id = ? ORDER BY id DESC LIMIT 20").all(s.id).map((x) => ({ ...x, findings: parse(x.findings) })) }; },
};
/** Save what a research run found. Earlier findings are kept so changes can be compared. */
export function saveFindings(id, findings, runId) {
  const at = new Date().toISOString();
  db.prepare("INSERT INTO market_snapshots (subject_id, run_id, findings, at) VALUES (?,?,?,?)").run(Number(id), runId, JSON.stringify(findings), at);
  db.prepare("UPDATE market_subjects SET profile = ?, last_run_id = ?, last_checked_at = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(findings), runId, at, at, Number(id));
  changed("market");
}
export function brief(s) {
  const what = { competitor: "the competitor", market: "the market", topic: "the topic" }[s.kind];
  return `Research ${what} "${s.name}"${s.url ? ` (${s.url})` : ""}. ${s.focus ? `Focus on: ${s.focus}. ` : ""}${s.kind === "competitor" ? "Cover what they sell, who to, current prices and plans, recent changes, and what customers praise and complain about in public reviews." : "Cover size and direction with dates, who is active, prices, recent news, and what buyers say."} Save what you find against this subject.`;
}
