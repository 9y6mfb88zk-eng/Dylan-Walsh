// Video and Content Studio: ideas, scripts, thumbnails, production plans and the publishing calendar.
// SABLE prepares content. It has no connection to any channel, so it can't publish or read viewing figures.
import { db } from "../db.js";
import { crud } from "../services/crud.js";
import { projects } from "../services/work.js";
import { logActivity } from "../services/notify.js";

const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
export const FORMATS = { youtube: "YouTube video", documentary: "Documentary", short: "Short video", series: "Series", podcast: "Podcast", article: "Article", other: "Other" };
export const STATUSES = { idea: "Idea", research: "Researching", script: "Scripting", production: "In production", ready: "Ready to publish", published: "Published", dropped: "Dropped" };
/** The parts of a piece of content, in working order. */
export const PARTS = {
  premise: "Premise", audience: "Who it's for", originality: "What makes it different", competition: "What already exists", difficulty: "How hard it is to make", potential: "What it could lead to",
  titles: "Title options", thumbnail: "Thumbnail idea", outline: "Structure", script: "Script", storyboard: "Storyboard", production: "Production plan", description: "Description for search", tags: "Search terms", results: "Results after publishing",
};
const long = new Set(["script", "storyboard", "outline", "production"]);
const parse = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };
const base = crud("content_items", { entity: "content", order: "status = 'dropped', updated_at DESC, id DESC",
  fields: { title: { type: "text", required: true, max: 200, label: "Title" }, format: { type: "enum", values: Object.keys(FORMATS), default: "youtube" }, channel: { type: "text", max: 120 }, status: { type: "enum", values: Object.keys(STATUSES), default: "idea" }, publish_on: { type: "date" },
    ...Object.fromEntries(Object.keys(PARTS).map((k) => [k, { type: "text", max: long.has(k) ? 120_000 : 6000 }])) },
  hydrate: (r) => ({ ...r, evidence: parse(r.evidence), measures: measures(r) }) });

/** Facts about the draft that can be counted, so nobody has to guess them. */
export function measures(r) {
  // Spoken words only: headings, [stage directions] and "NARRATOR:" labels aren't read aloud.
  const spoken = String(r.script || "").replace(/^\s*#+.*$/gm, "").replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/^\s*[A-Z][A-Z .'-]{1,30}:/gm, "").trim();
  const words = spoken ? spoken.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  const titles = String(r.titles || "").split("\n").map((t) => t.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim()).filter(Boolean).map((t) => ({ text: t, length: t.length, long: t.length > 60 }));
  const need = ["premise", "audience", "titles", "outline", "script", "thumbnail", "production", "description"], done = need.filter((k) => String(r[k] || "").trim());
  return { words, seconds: Math.round((words / 150) * 60), titles, done: done.length, total: need.length, missing: need.filter((k) => !done.includes(k)).map((k) => PARTS[k]) };
}
const touch = (id) => db.prepare("UPDATE content_items SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(Number(id));
function meta(id, { runId, origin, evidence }) {
  if (runId) db.prepare("UPDATE content_items SET run_id = ?, origin = ? WHERE id = ?").run(runId, origin || "agent", Number(id));
  if (evidence) db.prepare("UPDATE content_items SET evidence = ? WHERE id = ?").run(JSON.stringify(evidence.slice(0, 40)), Number(id));
}
export const content = {
  ...base,
  create(d, extra = {}) { const c = base.create(d); meta(c.id, extra); return base.get(c.id); },
  update(id, d, extra = {}) { const c = base.update(id, d); if (!c) return null; touch(id); meta(id, extra); return base.get(id); },
};

/** Turn a piece of content into a project whose tasks follow the parts that are still missing. */
export function convert(id) {
  const c = content.get(id);
  if (!c) throw bad("No such content.", 404);
  if (c.project_id && projects.get(c.project_id)) throw bad("This is already a project.", 409);
  const steps = [["outline", "Agree the structure"], ["script", "Write the script"], ["thumbnail", "Design the thumbnail"], ["production", "Plan filming, footage and sound"]].filter(([k]) => !c[k]).map(([, title]) => ({ title, priority: 2 }));
  const p = projects.create({ title: c.title, goal: [c.premise, c.audience && `For: ${c.audience}`].filter(Boolean).join("\n").slice(0, 2000), kind: "creative", tasks: [...steps, { title: "Record and edit", priority: 2 }, { title: "Check facts, music and image rights", priority: 1 }, { title: "Publish, then note the results", priority: 3, due: c.publish_on || undefined }] });
  db.prepare("UPDATE content_items SET project_id = ? WHERE id = ?").run(p.id, c.id); touch(c.id);
  logActivity("project", `Content became a project: ${c.title}`, { id: p.id });
  return { projectId: p.id, content: content.get(id) };
}
/** Everything about one piece as a Markdown file. */
export function markdown(id) {
  const c = content.get(id);
  if (!c) throw bad("No such content.", 404);
  const m = c.measures, facts = [FORMATS[c.format], c.channel, STATUSES[c.status], c.publish_on && `Planned for ${c.publish_on}`, m.words && `Script: ${m.words} words, about ${Math.floor(m.seconds / 60)} min ${m.seconds % 60} s at 150 words a minute`].filter(Boolean);
  return { name: c.title, text: `# ${c.title}\n\n${facts.map((f) => `- ${f}`).join("\n")}\n\n${Object.entries(PARTS).filter(([k]) => c[k]).map(([k, l]) => `## ${l}\n\n${c[k]}`).join("\n\n")}\n${c.evidence.length ? `\n## Evidence\n\n${c.evidence.map((e) => `- ${e.claim} (${e.kind}${e.url ? `, ${e.url}` : ""})`).join("\n")}\n` : ""}` };
}
