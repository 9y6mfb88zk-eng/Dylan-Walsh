// Starting and scheduling agent work, shared by the web routes, the chat assistant and Automations.
import { db } from "../db.js";
import { claudeReady, needPermission, taskCovered } from "../ai/policy.js";
import * as ollama from "../ai/ollama.js";
import * as approvals from "./approvals.js";
import { projects } from "../services/work.js";
import * as runs from "./runs.js";
import * as market from "./market.js";
import { AGENTS } from "./agents.js";
import { isHalted } from "./usage.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });

export function startRun({ agent, objective, context = "", module = null, projectId = null, studioId = null, subjectId = null, opportunityId = null, permissionLevel = 2, budgetPence, origin = "user", idempotencyKey = null } = {}) {
  if (!AGENTS[agent]) throw bad("Choose one of the listed agents.");
  const local = AGENTS[agent].engine === "local";
  if (local && !ollama.chosen()) throw bad("This needs the free AI on this computer, which isn't set up yet. Set it up in AI & costs.", 503);
  if (!local && !claudeReady()) throw bad("This agent uses the Claude API, which isn't set up. Add an Anthropic key in API keys, or use the free Drafting agent, which runs on this computer.", 503);
  if (isHalted()) throw bad("The emergency stop is on. Turn it off in Agents before starting new work.", 409);
  if (projectId && !projects.get(Number(projectId))) throw bad("No such project.", 404);
  if (studioId) { const s = db.prepare("SELECT project_id FROM studio_projects WHERE id = ?").get(Number(studioId)); if (!s) throw bad("No such studio project.", 404); projectId = s.project_id; }
  else if (projectId && AGENTS[agent].tools.includes("list_files")) studioId = db.prepare("SELECT id FROM studio_projects WHERE project_id = ?").get(Number(projectId))?.id || null;
  if (agent === "qa" && !studioId) throw bad("Choose the project to check.");
  if (subjectId && !market.subjects.get(subjectId)) throw bad("No such subject.", 404);
  const input = Object.fromEntries(Object.entries({ module: AGENTS[module] ? module : null, context: String(context || "").slice(0, 8000), studioId: studioId && Number(studioId), subjectId: subjectId && Number(subjectId), opportunityId: opportunityId && Number(opportunityId) }).filter(([, v]) => v));
  const key = idempotencyKey ? `${origin}:${String(idempotencyKey).slice(0, 100)}` : null, prior = key && db.prepare("SELECT * FROM agent_runs WHERE idempotency_key = ?").get(key);
  if (prior) return runs.view(prior);
  if (String(objective || "").trim().length < 3) throw bad("Say what the task should achieve.");
  // Permission to spend. On a page the user is asked there and then; anything started by the assistant or a schedule is
  // saved, and waits in Approvals.
  const budget = runs.budgetOf(budgetPence);
  let paidOk = local || taskCovered(budget, { scheduled: origin === "schedule" });
  if (!paidOk && origin === "user") { needPermission({ purpose: `agent:${agent}`, what: `Background task: ${AGENTS[agent].label}`, reason: String(objective).slice(0, 200), maxPence: budget }); paidOk = true; }
  const run = runs.enqueue({ agent, objective, input, projectId: projectId ? Number(projectId) : null, permissionLevel, budgetPence: budget, origin, idempotencyKey: key, paidOk, hold: paidOk ? null : "Waiting for you to agree to its cost" });
  if (!paidOk) approvals.requestCost(runs.rawRun(run.id));
  return run;
}

/** The owner's limits for background work, and what happened while they were away. Added to the signed-in routes. */
export function mountBackground(router) {
  router.patch("/api/agents/limits", (req, res) => res.json(runs.saveLimits(req.body || {}, { by: req.auth.deviceId })));
  router.get("/api/agents/away", (_req, res) => res.json(runs.away()));
  router.post("/api/agents/away/seen", (req, res) => res.json(runs.awaySeen(req.body?.until)));
}

/** Work started before the job queue existed ran in memory only; say so instead of leaving it "running" for ever. */
export function closeLostWork() {
  const why = "SABLE restarted while this was running. Ask for it again.";
  const n = db.prepare("UPDATE research SET status = 'failed', error = ? WHERE status = 'running'").run(why).changes;
  const d = db.prepare("UPDATE op_records SET status = 'failed', data = json_set(data, '$.error', ?) WHERE op = 'blackbox' AND status = 'working'").run(why).changes;
  return n + d;
}
