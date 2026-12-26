// Approval centre. An approval covers one exact action: the payload is hashed when it is proposed and checked again
// when it runs, it can be used once, and it expires. Agents can only create requests; deciding needs a signed-in
// person (the decide route), so no model output can ever approve anything.
import { db } from "../db.js";
import { randomId, sha256 } from "../security/crypto.js";
import { audit } from "../security/audit.js";
import { changed, broadcast } from "../realtime.js";
import { notify } from "../services/notify.js";
import * as runs from "./runs.js";
import { sableSettings, isHalted, microsToPence } from "./usage.js";

const now = () => new Date().toISOString();
const bad = (m, status) => Object.assign(new Error(m), { status, expose: true });
/** Key order must not matter, so sort keys before hashing. */
const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}` : JSON.stringify(v ?? null));
export const payloadHash = (action, payload) => sha256(`${action}\n${canonical(payload)}`);

const view = (a) => a && ({
  id: a.id, runId: a.run_id, agent: a.agent, action: a.action, title: a.title, reason: a.reason, payload: JSON.parse(a.payload), consequences: a.consequences, costNote: a.cost_note, reversible: !!a.reversible,
  status: a.status, createdAt: a.created_at, expiresAt: a.expires_at, decidedAt: a.decided_at, decidedBy: a.decided_by, decisionNote: a.decision_note, executedAt: a.executed_at, result: a.result ? JSON.parse(a.result) : null,
  objective: a.run_id ? runs.rawRun(a.run_id)?.objective : null,
});

export function expireOld() {
  const due = db.prepare("SELECT id, run_id, action FROM approvals WHERE status IN ('pending','approved') AND expires_at < ?").all(now());
  for (const a of due) {
    db.prepare("UPDATE approvals SET status = 'expired' WHERE id = ? AND status IN ('pending','approved')").run(a.id);
    if (a.action === COST) { if (a.run_id && runs.rawRun(a.run_id)?.status === "waiting_approval") runs.pause(a.run_id, { reason: "Nobody answered the question about its cost" }); }
    else if (a.run_id) runs.wake(a.run_id, "The approval request expired");
  }
  if (due.length) changed("approvals");
  return due.length;
}

/** Ask before a background task spends anything on Claude. Approving covers this task's own limit and nothing else. */
export const COST = "spend_on_claude";
export function requestCost(run, reason) {
  if (db.prepare("SELECT 1 FROM approvals WHERE run_id = ? AND action = ? AND status = 'pending'").get(run.id, COST)) return;
  const max = `£${(microsToPence(run.budget_micros) / 100).toFixed(2)}`;
  return request({ run, toolUseId: `cost:${run.id}:${randomId()}`, action: COST, payload: { limitPence: Math.round(microsToPence(run.budget_micros)) }, title: `Spend up to ${max} on Claude for a background task`, reason: reason || run.objective,
    consequences: `The task starts and can use the Claude API until it finishes or reaches ${max}. It can't go over that, and your daily and monthly limits still apply.`, costNote: `At most ${max}`, reversible: false });
}
export function request({ run, toolUseId, action, payload, title, reason, consequences, costNote = null, reversible = false }) {
  const prior = db.prepare("SELECT * FROM approvals WHERE tool_use_id = ?").get(toolUseId);
  if (prior) return view(prior);
  const id = randomId();
  const hours = sableSettings().approvalHours;
  db.prepare("INSERT INTO approvals (id, run_id, tool_use_id, agent, action, title, reason, payload, payload_hash, consequences, cost_note, reversible, expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, run.id, toolUseId, run.agent, action, String(title).slice(0, 200), String(reason).slice(0, 1000), JSON.stringify(payload), payloadHash(action, payload), consequences, costNote, reversible ? 1 : 0, new Date(Date.now() + hours * 3600_000).toISOString());
  audit("approval.requested", { approval: id, action, run: run.id });
  changed("approvals");
  broadcast({ type: "approval", id, status: "pending" });
  // The preview names the action only; amounts and message contents stay inside SABLE.
  notify({ kind: "approval", title: "SABLE needs your approval", body: String(title).slice(0, 100), url: `/?tab=approvals&id=${id}`, urgency: "high", tag: `approval-${id}` }).catch(() => {});
  return view(db.prepare("SELECT * FROM approvals WHERE id = ?").get(id));
}
export const forToolUse = (toolUseId) => { expireOld(); return view(db.prepare("SELECT * FROM approvals WHERE tool_use_id = ?").get(toolUseId)); };

export function decide(id, decision, { deviceId, note = "" } = {}) {
  expireOld();
  const a = db.prepare("SELECT * FROM approvals WHERE id = ?").get(String(id));
  if (!a) throw bad("No such approval request.", 404);
  if (!["approve", "reject"].includes(decision)) throw bad("Decision must be approve or reject.", 400);
  if (a.status === "expired") throw bad("That request has expired. The task has been told, and can ask again.", 410);
  if (a.status !== "pending") throw bad(`That request is already ${a.status}.`, 409);
  if (decision === "approve" && isHalted()) throw bad("The emergency stop is on. Turn it off before approving actions.", 409);
  const to = decision === "approve" ? "approved" : "rejected";
  const ok = db.prepare("UPDATE approvals SET status = ?, decided_at = ?, decided_by = ?, decision_note = ? WHERE id = ? AND status = 'pending'").run(to, now(), deviceId || null, String(note).slice(0, 500) || null, a.id).changes;
  if (!ok) throw bad("That request was just decided elsewhere.", 409);
  audit(`approval.${to}`, { deviceId, approval: a.id, action: a.action, hash: a.payload_hash });
  changed("approvals");
  broadcast({ type: "approval", id: a.id, status: to });
  if (a.action === COST) {
    if (to === "approved") { runs.allowSpending(a.run_id); finish(a.id, { ok: true, result: { allowed: true } }); runs.wake(a.run_id, "You agreed to its cost"); }
    else if (["waiting_approval", "paused"].includes(runs.rawRun(a.run_id)?.status)) runs.cancel(a.run_id, { reason: "You said no to its cost", by: deviceId });
  } else if (a.run_id) runs.wake(a.run_id, to === "approved" ? "You approved the action" : "You rejected the action");
  return view(db.prepare("SELECT * FROM approvals WHERE id = ?").get(a.id));
}

/** Use an approval, once. Throws unless it is approved, in date and for exactly this action and payload. */
export function consume(id, action, payload) {
  expireOld();
  const a = db.prepare("SELECT * FROM approvals WHERE id = ?").get(id);
  if (!a || a.action !== action || a.payload_hash !== payloadHash(action, payload)) { audit("approval.mismatch", { approval: id, action }); throw bad("This action doesn't match what was approved.", 403); }
  const ok = db.prepare("UPDATE approvals SET status = 'executed', executed_at = ? WHERE id = ? AND status = 'approved' AND expires_at >= ?").run(now(), id, now()).changes;
  if (!ok) throw bad(`This approval can't be used: it is ${a.status}.`, 403);
  audit("approval.executed", { approval: id, action });
  changed("approvals");
}
export function finish(id, { ok, result }) {
  db.prepare("UPDATE approvals SET status = ?, result = ? WHERE id = ?").run(ok ? "executed" : "failed", JSON.stringify(result ?? null).slice(0, 8000), id);
  changed("approvals");
}

export function list({ status = "pending", limit = 100 } = {}) {
  expireOld();
  return (status === "all" ? db.prepare("SELECT * FROM approvals ORDER BY created_at DESC LIMIT ?").all(limit)
    : db.prepare("SELECT * FROM approvals WHERE status = ? ORDER BY created_at LIMIT ?").all(status, limit)).map(view);
}
export const get = (id) => view(db.prepare("SELECT * FROM approvals WHERE id = ?").get(String(id)));
export const pendingCount = () => { expireOld(); return db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE status = 'pending'").get().n; };
