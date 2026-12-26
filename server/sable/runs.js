// Agent runs: the durable job queue. Everything about a run lives in SQLite, so closing the browser, signing out or
// restarting the server never loses work. State changes only happen through move(), which enforces the table below.
import { db, kvSet } from "../db.js";
import { randomId } from "../security/crypto.js";
import { broadcast, changed } from "../realtime.js";
import { audit } from "../security/audit.js";
import { sableSettings, penceToMicros, microsToPence, spentByRun, spentByFamily, isHalted } from "./usage.js";

export const TRANSITIONS = {
  queued: ["running", "paused", "cancelled", "failed"],
  running: ["queued", "waiting_input", "waiting_approval", "paused", "completed", "failed", "cancelled"],
  waiting_input: ["queued", "paused", "cancelled"],
  waiting_approval: ["queued", "paused", "cancelled"],
  paused: ["queued", "cancelled"],
  failed: ["queued"],
  completed: [],
  cancelled: [],
};
export const ACTIVE = ["queued", "running", "waiting_input", "waiting_approval", "paused"];
const TERMINAL = ["completed", "failed", "cancelled"];
const LEASE_MS = 60_000;
const now = () => new Date().toISOString();
const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });

export const WORKER_ID = `${process.env.HOSTNAME || "host"}:${process.pid}:${randomId().slice(0, 6)}`;

const parse = (s, d) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };
export const rawRun = (id) => db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(String(id));

export function view(r, { full = false } = {}) {
  if (!r) return null;
  const o = {
    id: r.id, parentId: r.parent_id, stepKey: r.step_key, dependsOn: parse(r.depends_on, []), agent: r.agent, objective: r.objective, input: parse(r.input, {}), projectId: r.project_id,
    permissionLevel: r.permission_level, status: r.status, statusReason: r.status_reason, phase: r.phase, origin: r.origin, attempts: r.attempts, maxAttempts: r.max_attempts, steps: r.steps, maxSteps: r.max_steps,
    budgetPence: microsToPence(r.budget_micros), costPence: microsToPence(full && !r.parent_id ? spentByFamily(r.id) : spentByRun(r.id)), question: r.question, error: r.error, verification: parse(r.verification, null), model: r.model,
    paidOk: !!r.paid_ok, createdAt: r.created_at, startedAt: r.started_at, finishedAt: r.finished_at, updatedAt: r.updated_at, notBefore: r.not_before,
    summary: parse(r.output, null)?.summary || null,
  };
  if (full) {
    Object.assign(o, {
      output: parse(r.output, null), plan: parse(r.plan, null),
      events: db.prepare("SELECT id, at, kind, message, detail FROM run_events WHERE run_id = ? ORDER BY id").all(r.id).map((e) => ({ ...e, detail: parse(e.detail, null) })),
      tools: db.prepare("SELECT tool, level, status, started_at, finished_at FROM run_tool_calls WHERE run_id = ? ORDER BY started_at").all(r.id),
      sources: db.prepare("SELECT url, title, retrieved_at, cited FROM run_sources WHERE run_id = ? ORDER BY cited DESC, id").all(r.id),
      children: db.prepare("SELECT * FROM agent_runs WHERE parent_id = ? ORDER BY created_at, rowid").all(r.id).map((c) => view(c)),
      approvals: db.prepare("SELECT id, title, status, expires_at FROM approvals WHERE run_id = ? ORDER BY created_at").all(r.id),
    });
  }
  return o;
}

export function event(runId, kind, message, detail = null) {
  db.prepare("INSERT INTO run_events (run_id, kind, message, detail) VALUES (?, ?, ?, ?)").run(runId, kind, String(message).slice(0, 1000), detail == null ? null : JSON.stringify(detail).slice(0, 8000));
}
function announce(r) {
  broadcast({ type: "run", run: { id: r.id, parentId: r.parent_id, agent: r.agent, objective: r.objective.slice(0, 160), status: r.status, phase: r.phase } });
  changed("runs");
}

/** The limit a task really gets: what was asked for, or the usual one, and never more than the month's. */
export function budgetOf(pence) { const s = sableSettings(); return Math.min(Math.max(1, Math.round(Number(pence ?? s.runCapPence)) || s.runCapPence), s.monthlyCapPence); }

/** Queue a run. With hold it is saved but waits, for the reason given. paidOk records that a person agreed to its cost. The same idempotency key always returns the same run, so a double click or a retried request can't start two. */
export function enqueue({ agent, objective, input = {}, projectId = null, parentId = null, stepKey = null, dependsOn = [], permissionLevel = 2, priority = 5, origin = "user", idempotencyKey = null, budgetPence, maxSteps = 24, paidOk = false, hold = null, id = randomId() }) {
  objective = String(objective || "").trim();
  if (objective.length < 3) throw bad("Say what the task should achieve.");
  if (![1, 2].includes(Number(permissionLevel))) throw bad("Permission level must be 1 or 2. Level 3 actions are switched off.");
  if (idempotencyKey) { const prior = db.prepare("SELECT * FROM agent_runs WHERE idempotency_key = ?").get(idempotencyKey); if (prior) return view(prior); }
  const pence = budgetOf(budgetPence);
  db.prepare(`INSERT INTO agent_runs (id, parent_id, step_key, depends_on, agent, objective, input, project_id, permission_level, priority, origin, idempotency_key, budget_micros, max_steps, paid_ok, status, status_reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, parentId, stepKey, JSON.stringify(dependsOn), agent, objective.slice(0, 4000), JSON.stringify(input).slice(0, 60_000), projectId, Number(permissionLevel), priority, origin, idempotencyKey, penceToMicros(pence), maxSteps, paidOk ? 1 : 0, hold ? "waiting_approval" : "queued", hold);
  event(id, "status", hold || "Queued");
  const r = rawRun(id);
  announce(r);
  if (!hold) poke();
  return view(r);
}
/** A person agreed that this task may spend up to its limit on Claude. */
export const allowSpending = (id) => { db.prepare("UPDATE agent_runs SET paid_ok = 1 WHERE id = ?").run(id); event(id, "status", `You allowed it to spend up to £${(microsToPence(rawRun(id).budget_micros) / 100).toFixed(2)} on Claude`); };

/** Change state, atomically and only along an allowed edge. Returns the new row, or null when the run had already moved on. */
export function move(id, to, { from, reason = null, owner, set = {} } = {}) {
  const cur = rawRun(id);
  if (!cur) return null;
  if (from && cur.status !== from) return null;
  if (owner && cur.lease_owner !== owner) return null;
  if (!TRANSITIONS[cur.status].includes(to)) return null;
  const cols = { status: to, status_reason: reason, updated_at: now(), ...set };
  if (to !== "running") Object.assign(cols, { lease_owner: null, lease_until: null });
  if (TERMINAL.includes(to)) Object.assign(cols, { finished_at: now(), phase: null });
  if (["paused", "waiting_input", "waiting_approval"].includes(to) && !("phase" in set)) cols.phase = null;
  if (to === "queued") cols.finished_at = null;
  const keys = Object.keys(cols);
  const ok = db.prepare(`UPDATE agent_runs SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND status = ?`).run(...keys.map((k) => cols[k]), id, cur.status).changes > 0;
  if (!ok) return null;
  event(id, "status", LABEL[to] + (reason ? `: ${reason}` : ""));
  const r = rawRun(id);
  announce(r);
  return r;
}
const LABEL = { queued: "Queued", running: "Started", waiting_input: "Waiting for your answer", waiting_approval: "Waiting for your approval", paused: "Paused", completed: "Completed", failed: "Failed", cancelled: "Cancelled" };

/** Update a run's working fields, only while this worker still holds it. */
export function patch(id, owner, set) {
  const keys = Object.keys(set);
  return db.prepare(`UPDATE agent_runs SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = ? WHERE id = ? AND lease_owner = ?`).run(...keys.map((k) => set[k]), now(), id, owner).changes > 0;
}
export function setPhase(id, owner, phase) {
  if (rawRun(id)?.phase !== phase && patch(id, owner, { phase })) announce(rawRun(id));
}

/** Take the next runnable job. The single UPDATE … WHERE status='queued' means two workers can never hold the same one. */
export function claim(owner, skip = new Set()) {
  const rows = db.prepare("SELECT * FROM agent_runs WHERE status = 'queued' AND (not_before IS NULL OR not_before <= ?) ORDER BY priority, created_at, rowid LIMIT 50").all(now());
  for (const r of rows) {
    if (skip.has(r.id)) continue;
    const deps = parse(r.depends_on, []).map(rawRun);
    const dead = deps.find((d) => !d || ["failed", "cancelled"].includes(d.status));
    if (dead !== undefined) { const why = `The step it needed (${dead?.step_key || "earlier step"}) did not complete`; move(r.id, "failed", { reason: why, set: { error: why } }); continue; }
    if (deps.some((d) => d.status !== "completed")) continue;
    const got = db.prepare("UPDATE agent_runs SET status = 'running', status_reason = NULL, lease_owner = ?, lease_until = ?, started_at = COALESCE(started_at, ?), updated_at = ? WHERE id = ? AND status = 'queued'")
      .run(owner, new Date(Date.now() + LEASE_MS).toISOString(), now(), now(), r.id).changes;
    if (!got) continue;
    if (!r.started_at) event(r.id, "status", "Started");
    const cur = rawRun(r.id);
    announce(cur);
    return cur;
  }
  return null;
}
export const renew = (id, owner) => db.prepare("UPDATE agent_runs SET lease_until = ? WHERE id = ? AND lease_owner = ?").run(new Date(Date.now() + LEASE_MS).toISOString(), id, owner).changes > 0;

const alive = (owner) => {
  const [host, pid] = String(owner).split(":");
  if (host !== (process.env.HOSTNAME || "host")) return true;                 // another machine: wait for its lease to expire
  if (Number(pid) === process.pid) return owner === WORKER_ID;
  try { process.kill(Number(pid), 0); return true; } catch (e) { return e.code === "EPERM"; }
};
/** Put back runs whose worker died (crash, power cut, restart). They continue from their last checkpoint. */
export function recover() {
  let n = 0;
  for (const r of db.prepare("SELECT * FROM agent_runs WHERE status = 'running' AND lease_owner IS NOT NULL").all()) {
    if (alive(r.lease_owner) && r.lease_until > now()) continue;
    if (r.lease_owner === WORKER_ID) continue;
    const attempts = r.attempts + 1;
    if (attempts >= r.max_attempts) move(r.id, "failed", { reason: "Interrupted too many times", set: { attempts, error: `Its worker stopped ${attempts} times, so SABLE has stopped retrying. Its progress is saved: use Retry to continue.` } });
    else { move(r.id, "queued", { reason: "SABLE restarted; continuing from the last saved step", set: { attempts } }); n++; }
  }
  return n;
}

// ---------------------------------------------------------------- Control
const aborters = new Map();            // runId → AbortController, filled by the worker
export const registerAborter = (id, ac) => { aborters.set(id, ac); return () => aborters.delete(id); };
export const isActive = (id) => aborters.has(id);
let poke = () => {};
export const onPoke = (fn) => { poke = fn; };

const childrenOf = (id) => db.prepare("SELECT id FROM agent_runs WHERE parent_id = ?").all(id).map((c) => c.id);
const need = (id) => { const r = rawRun(id); if (!r) throw bad("No such task", 404); return r; };
const stopWork = (id, why) => aborters.get(id)?.abort(why);

export function pause(id, { reason = "Paused by you", by } = {}) {
  need(id);
  const ok = !!move(id, "paused", { reason });
  stopWork(id, "paused");
  for (const c of childrenOf(id)) pause(c, { reason, by });
  if (ok) audit("agent.paused", { deviceId: by, run: id });
  return ok;
}
export function cancel(id, { reason = "Cancelled by you", by } = {}) {
  need(id);
  const ok = !!move(id, "cancelled", { reason });
  stopWork(id, "cancelled");
  db.prepare("UPDATE approvals SET status = 'cancelled' WHERE run_id = ? AND status IN ('pending','approved')").run(id);
  for (const c of childrenOf(id)) cancel(c, { reason, by });
  if (ok) { audit("agent.cancelled", { deviceId: by, run: id }); changed("approvals"); }
  return ok;
}
export function resume(id, { by, budgetPence } = {}) {
  const r = need(id);
  if (isHalted()) throw bad("The emergency stop is on. Turn it off first.", 409);
  if (!["paused", "failed"].includes(r.status)) throw bad(`Only a paused or failed task can be started again (this one is ${r.status.replace("_", " ")}).`, 409);
  const set = { not_before: null, error: null };
  if (r.status === "failed") Object.assign(set, { attempts: 0, steps: 0 });
  if (budgetPence) set.budget_micros = penceToMicros(Math.min(Math.max(1, Math.round(Number(budgetPence))), sableSettings().monthlyCapPence));
  const kids = childrenOf(id);
  // A coordinating parent goes straight back to coordinating; its children carry the work.
  move(id, "queued", { reason: r.status === "failed" ? "Retrying from the last saved step" : "Resumed", set });
  for (const c of kids) if (["paused", "failed"].includes(rawRun(c).status)) resume(c, { by });
  audit("agent.resumed", { deviceId: by, run: id });
  poke();
  return view(rawRun(id));
}
export function answer(id, text, { by } = {}) {
  need(id);
  if (!String(text || "").trim()) throw bad("Type an answer first.");
  const r = move(id, "queued", { from: "waiting_input", reason: "You answered", set: { answer: String(text).trim().slice(0, 8000), question: null } });
  if (!r) throw bad("This task isn't waiting for an answer.", 409);
  audit("agent.answered", { deviceId: by, run: id });
  poke();
  return view(r);
}
export const wake = (id, reason) => { const r = move(id, "queued", { from: "waiting_approval", reason }); if (r) poke(); return r; };

/** Emergency stop: nothing new starts, everything running stops at its next safe point, nothing is deleted. */
export function halt({ by, reason = "Stopped by you" } = {}) {
  kvSet("sable.halt", { at: now(), reason: String(reason).slice(0, 200) });
  let paused = 0;
  for (const r of db.prepare("SELECT id FROM agent_runs WHERE status IN ('queued','running') ORDER BY parent_id IS NOT NULL").all()) if (pause(r.id, { reason: "Emergency stop", by })) paused++;
  audit("agents.emergency_stop", { deviceId: by, paused });
  broadcast({ type: "halt", on: true });
  changed("runs", "approvals");
  return { halted: true, paused };
}
export function unhalt({ by, resumeAll = false } = {}) {
  kvSet("sable.halt", null);
  audit("agents.emergency_stop_released", { deviceId: by, resumeAll });
  let resumed = 0;
  if (resumeAll) for (const r of db.prepare("SELECT id FROM agent_runs WHERE status = 'paused' AND status_reason = 'Emergency stop' ORDER BY parent_id IS NOT NULL").all()) { if (rawRun(r.id).status === "paused") { resume(r.id, { by }); resumed++; } }
  broadcast({ type: "halt", on: false });
  changed("runs");
  return { halted: false, resumed };
}

export function list({ status, projectId, limit = 60, roots = true } = {}) {
  const where = [], a = [];
  if (roots) where.push("parent_id IS NULL");
  if (status === "active") where.push(`status IN (${ACTIVE.map((s) => `'${s}'`).join(",")})`);
  else if (status) { where.push("status = ?"); a.push(status); }
  if (projectId) { where.push("project_id = ?"); a.push(Number(projectId)); }
  return db.prepare(`SELECT * FROM agent_runs ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, rowid DESC LIMIT ?`).all(...a, limit).map((r) => {
    const v = view(r), kids = db.prepare("SELECT status FROM agent_runs WHERE parent_id = ?").all(r.id);
    v.waitingOn = [...new Set([r, ...kids].map((k) => k.status).filter((x) => /^waiting/.test(x)))];
    if (kids.length) Object.assign(v, { steps: kids.filter((k) => k.status === "completed").length, childCount: kids.length, costPence: microsToPence(spentByFamily(r.id)) });
    return v;
  });
}
/** What the agents are doing right now, for the core on screen. */
export function currentPhase() {
  const p = db.prepare("SELECT phase FROM agent_runs WHERE status = 'running' AND lease_owner IS NOT NULL").all().map((r) => r.phase || "thinking");
  return ["researching", "executing", "thinking"].find((x) => p.includes(x)) || p[0] || null;
}
export function counts() {
  const c = Object.fromEntries(db.prepare("SELECT status, COUNT(*) AS n FROM agent_runs GROUP BY status").all().map((r) => [r.status, r.n]));
  return { ...Object.fromEntries(Object.keys(TRANSITIONS).map((s) => [s, 0])), ...c };
}
export function remove(id) {
  const r = need(id);
  if (!TERMINAL.includes(r.status)) throw bad("Cancel the task before deleting it.", 409);
  db.prepare("DELETE FROM agent_runs WHERE id = ?").run(id);       // events, tool calls and sources go with it; approvals and spending stay
  changed("runs");
  return true;
}
