// Project continuity: each project keeps its own conversation with SABLE, and every time you talk about it SABLE is
// given a briefing of everything the project holds — its goal, stage, milestones and tasks, notes, and the workspace
// items it came from or has produced (the original opportunity or concept, research, scripts, design documents…).
//
// Storage is the existing tables: projects (conversation_id, stage), conversations/messages, lab_items (project_id).
// Nothing here calls the AI on its own; it only prepares context for a conversation the user starts.
import { db } from "../db.js";
import { projects } from "./work.js";
import { conversations } from "./conversations.js";

const trim = (s, n) => { s = String(s || ""); return s.length > n ? `${s.slice(0, n)}…` : s; };
const parse = (r) => r && { ...r, data: JSON.parse(r.data || "{}") };

/** Workspace items linked to a project, the source (oldest card) first. */
export function projectItems(projectId) {
  return db.prepare("SELECT * FROM lab_items WHERE project_id = ? ORDER BY kind = 'doc', created_at, id").all(Number(projectId)).map(parse);
}

/** The project's own conversation, created on first use. It never becomes the main chat's current conversation. */
export function conversationFor(projectId) {
  const p = db.prepare("SELECT id, title, conversation_id FROM projects WHERE id = ?").get(Number(projectId));
  if (!p) return null;
  if (p.conversation_id && conversations.get(p.conversation_id)) return p.conversation_id;
  const c = conversations.create(`Project · ${p.title}`.slice(0, 80), { current: false });
  db.prepare("UPDATE projects SET conversation_id = ? WHERE id = ?").run(c.id, p.id);
  return c.id;
}

function describeItem(it, full) {
  const d = it.data || {};
  const head = `• [${it.workspace} · ${it.tool || it.kind}] “${it.title}” (workspace item ${it.id})`;
  if (!full) return `${head}${d.summary ? ` — ${trim(d.summary, 240)}` : d.body ? ` — ${trim(d.body.replace(/\s+/g, " "), 240)}` : ""}`;
  return [head,
    d.summary && `  Summary: ${d.summary}`,
    ...(d.facts || []).map((f) => `  ${f.label}: ${f.value}${f.basis ? ` (${f.basis})` : ""}`),
    ...(d.sections || []).map((s) => `  ${s.heading}: ${trim(s.body, 900)}`),
    d.next && `  Next step suggested: ${d.next}`,
    d.body && `  Document:\n${trim(d.body, 5000)}`,
    d.research && `  Deep research (${d.research.sources?.length || 0} sources, ${String(d.research.at).slice(0, 10)}):\n${trim(d.research.text, 3000)}`,
  ].filter(Boolean).join("\n");
}

/** The briefing SABLE gets when the user talks about this project. */
export function projectBrief(projectId) {
  const p = projects.get(Number(projectId));
  if (!p) return "";
  const items = projectItems(p.id);
  const open = p.tasks.filter((t) => !t.done);
  return `PROJECT CONTEXT — the user is talking to you inside their project “${p.title}” (project id ${p.id}). Continue helping with THIS project: build on what's below, keep its decisions, don't start from scratch or contradict it without saying why.
Type: ${p.kind}. Status: ${p.status}.${p.stage ? ` Current stage: ${p.stage}.` : ""}${p.deadline ? ` Deadline: ${p.deadline}.` : ""} Progress: ${p.progress.done}/${p.progress.total} tasks, ${p.progress.milestonesDone}/${p.progress.milestonesTotal} milestones.
Goal: ${p.goal || "(none written)"}
Milestones:
${p.milestones.map((m) => `- ${m.done ? "[done] " : ""}${m.title}${m.due ? ` (due ${m.due})` : ""}: ${m.tasks.map((t) => `${t.done ? "✓" : "○"} ${t.title} [task ${t.id}]`).join("; ") || "no tasks"}`).join("\n") || "- none yet"}
${open.filter((t) => !t.milestone_id).length ? `Other open tasks: ${open.filter((t) => !t.milestone_id).map((t) => `${t.title} [task ${t.id}]`).join("; ")}\n` : ""}Project notes (the user's and earlier decisions):
${trim(p.notes, 6000) || "(none yet)"}
Workspace material in this project:
${items.map((it, i) => describeItem(it, i === 0 || items.length <= 3)).join("\n") || "(none linked)"}
When the user agrees to something lasting (a decision, a name, a direction), record it with update_project append_note (project_id ${p.id}). Add agreed actions with add_task (project_id ${p.id}). Keep estimates labelled as estimates.
This project conversation is READ ON SCREEN, not spoken: here Markdown is welcome and overrides the spoken-style rule — short headings, bullet points, a small table where it helps comparisons, fenced code blocks for code. Keep it scannable.`;
}

/** Everything the Projects page shows for one project. */
export function projectContext(projectId) {
  const p = projects.get(Number(projectId));
  if (!p) return null;
  const messages = p.conversation_id ? conversations.messages(p.conversation_id, { limit: 80 }) : [];
  return { project: p, items: projectItems(p.id).map(({ data, ...r }) => ({ ...r, data: { summary: data.summary, tag: data.tag, score: data.score, platform: data.platform, code: data.code, research: !!data.research, words: data.body ? String(data.body).split(/\s+/).length : 0 } })), messages };
}
