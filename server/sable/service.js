// Starting and scheduling agent work, shared by the web routes, the chat assistant and Automations.
import { db } from "../db.js";
import { brainReady } from "../brain.js";
import { projects } from "../services/work.js";
import * as runs from "./runs.js";
import * as market from "./market.js";
import { AGENTS } from "./agents.js";
import { isHalted } from "./usage.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });

export function startRun({ agent, objective, context = "", projectId = null, studioId = null, subjectId = null, opportunityId = null, permissionLevel = 2, budgetPence, origin = "user", idempotencyKey = null } = {}) {
  if (!AGENTS[agent]) throw bad("Choose one of the listed agents.");
  if (!brainReady()) throw bad("Agents need an Anthropic API key. Add one in API keys & AI model, then try again.", 503);
  if (isHalted()) throw bad("The emergency stop is on. Turn it off in Agents before starting new work.", 409);
  if (projectId && !projects.get(Number(projectId))) throw bad("No such project.", 404);
  if (studioId) { const s = db.prepare("SELECT project_id FROM studio_projects WHERE id = ?").get(Number(studioId)); if (!s) throw bad("No such studio project.", 404); projectId = s.project_id; }
  else if (projectId && AGENTS[agent].tools.includes("list_files")) studioId = db.prepare("SELECT id FROM studio_projects WHERE project_id = ?").get(Number(projectId))?.id || null;
  if (agent === "qa" && !studioId) throw bad("Choose the project to check.");
  if (subjectId && !market.subjects.get(subjectId)) throw bad("No such subject.", 404);
  const input = Object.fromEntries(Object.entries({ context: String(context || "").slice(0, 8000), studioId: studioId && Number(studioId), subjectId: subjectId && Number(subjectId), opportunityId: opportunityId && Number(opportunityId) }).filter(([, v]) => v));
  return runs.enqueue({ agent, objective, input, projectId: projectId ? Number(projectId) : null, permissionLevel, budgetPence, origin, idempotencyKey: idempotencyKey ? `${origin}:${String(idempotencyKey).slice(0, 100)}` : null });
}

/** Work started before the job queue existed ran in memory only; say so instead of leaving it "running" for ever. */
export function closeLostWork() {
  const why = "SABEL restarted while this was running. Ask for it again.";
  const n = db.prepare("UPDATE research SET status = 'failed', error = ? WHERE status = 'running'").run(why).changes;
  const d = db.prepare("UPDATE op_records SET status = 'failed', data = json_set(data, '$.error', ?) WHERE op = 'blackbox' AND status = 'working'").run(why).changes;
  return n + d;
}
