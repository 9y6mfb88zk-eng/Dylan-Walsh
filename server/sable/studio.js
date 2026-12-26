// Creation Studio: isolated workspaces with version history, checks, sandboxed tests, preview and publishing.
// Files live in <data>/studio/<id>/ and every save is a commit in the database (content-addressed, like git), so any
// version can be compared or restored. Generated code never runs with SABEL's own permissions.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import zlib from "node:zlib";
import { config } from "../config.js";
import { db, tx } from "../db.js";
import { projects } from "../services/work.js";
import { sha256, randomToken } from "../security/crypto.js";
import { changed } from "../realtime.js";
import { logActivity } from "../services/notify.js";
import { runFile, capabilities } from "./sandbox.js";
import { TYPES, starter } from "./templates.js";

const ROOT = path.resolve(config.dataDir, "studio");
const MAX_FILE = 400_000, MAX_FILES = 300, MAX_TOTAL = 12_000_000;
const bad = (m, status = 400) => Object.assign(new Error(m), { status, expose: true });
const now = () => new Date().toISOString();
const TEXT = /\.(html?|css|m?js|json|md|txt|svg|csv|xml|lua|luau|ts|tsx|jsx|py|ya?ml|toml|webmanifest)$/i;

export const row = (id) => { const s = db.prepare("SELECT * FROM studio_projects WHERE id = ?").get(Number(id)); if (!s) throw bad("No such studio project.", 404); return s; };
const dirOf = (id) => path.join(ROOT, String(Number(id)));

/** A safe relative path inside the workspace: no absolute paths, no "..", no hidden files, known text types only. */
export function cleanPath(p) {
  const s = String(p || "").replace(/\\/g, "/").replace(/^\.\//, "");
  const parts = s.split("/");
  if (!s || s.length > 160 || s.startsWith("/") || /^[a-z]:/i.test(s) || parts.some((x) => !x || x === "." || x === ".." || x.startsWith(".") || /[<>:"|?*\u0000-\u001f]/.test(x) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x))) throw bad(`"${s.slice(0, 80)}" isn't a valid file path.`);
  if (!TEXT.test(s)) throw bad("Only text files (code, styles, markup, data and documents) can be saved here.");
  return s;
}
function onDisk(id, rel) {
  const base = dirOf(id), full = path.join(base, cleanPath(rel));
  // Refuse to follow a link out of the workspace.
  for (let d = full; d.length > base.length; d = path.dirname(d)) if (fs.lstatSync(d, { throwIfNoEntry: false })?.isSymbolicLink()) throw bad("Links aren't allowed in a workspace.");
  return full;
}
const manifestOf = (commitId) => (commitId ? JSON.parse(db.prepare("SELECT manifest FROM studio_commits WHERE id = ?").get(commitId)?.manifest || "{}") : {});
const blob = (hash) => { const b = db.prepare("SELECT content FROM studio_blobs WHERE hash = ?").get(hash); return b ? Buffer.from(b.content).toString("utf8") : ""; };

export function files(id) {
  const s = row(id), m = manifestOf(s.head);
  return Object.entries(m).map(([p, hash]) => ({ path: p, hash, size: db.prepare("SELECT size FROM studio_blobs WHERE hash = ?").get(hash)?.size || 0 })).sort((a, b) => a.path.localeCompare(b.path));
}
export function readFile(id, p, commitId = null) {
  const s = row(id), rel = cleanPath(p);
  if (commitId && !db.prepare("SELECT 1 FROM studio_commits WHERE id = ? AND studio_id = ?").get(Number(commitId), s.id)) throw bad("No such version.", 404);
  const hash = manifestOf(commitId ? Number(commitId) : s.head)[rel];
  if (!hash) throw bad(`There is no file called ${rel}.`, 404);
  return blob(hash);
}

/** Save a set of changes ({path: content | null to delete}) as one version. */
export function commit(id, changes, { message = "Update", author = "you", runId = null } = {}) {
  const s = row(id), base = manifestOf(s.head), next = { ...base };
  for (const [p, content] of Object.entries(changes)) {
    const rel = cleanPath(p);
    if (content === null) { if (!next[rel]) throw bad(`There is no file called ${rel}.`, 404); delete next[rel]; continue; }
    const text = String(content);
    if (Buffer.byteLength(text) > MAX_FILE) throw bad(`${rel} is too large (the limit is 400 KB per file).`);
    next[rel] = sha256(text);
  }
  const lower = new Set(); for (const p of Object.keys(next)) { if (lower.has(p.toLowerCase())) throw bad(`Two files differ only by capital letters: ${p}`); lower.add(p.toLowerCase()); }
  if (Object.keys(next).length > MAX_FILES) throw bad(`A project can have up to ${MAX_FILES} files.`);
  if (JSON.stringify(next) === JSON.stringify(base) && s.head) return { id: s.head, unchanged: true };
  const cid = tx(() => {
    const put = db.prepare("INSERT OR IGNORE INTO studio_blobs (hash, size, content) VALUES (?, ?, ?)");
    for (const content of Object.values(changes)) if (content !== null) { const b = Buffer.from(String(content)); put.run(sha256(String(content)), b.length, b); }
    const total = Object.values(next).reduce((n, h) => n + (db.prepare("SELECT size FROM studio_blobs WHERE hash = ?").get(h)?.size || 0), 0);
    if (total > MAX_TOTAL) throw bad("This project is over the 12 MB workspace limit.");
    const c = Number(db.prepare("INSERT INTO studio_commits (studio_id, parent, message, author, run_id, manifest) VALUES (?,?,?,?,?,?)").run(s.id, s.head, String(message).slice(0, 200), author, runId, JSON.stringify(next)).lastInsertRowid);
    db.prepare("UPDATE studio_projects SET head = ?, updated_at = ? WHERE id = ?").run(c, now(), s.id);
    return c;
  });
  materialise(s.id, next);
  changed("studio");
  return { id: cid, files: Object.keys(changes) };
}
/** Make the folder on disk match a version (the database is the source of truth; the folder can always be rebuilt). */
function materialise(id, manifest) {
  const base = dirOf(id);
  fs.mkdirSync(base, { recursive: true });
  const keep = new Set(Object.keys(manifest));
  for (const e of fs.readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (e.isDirectory()) continue;
    const full = path.join(e.parentPath, e.name), rel = path.relative(base, full).split(path.sep).join("/");
    if (!rel.startsWith(".sandbox/") && !keep.has(rel)) fs.rmSync(full);
  }
  for (const [rel, hash] of Object.entries(manifest)) {
    const full = onDisk(id, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const text = blob(hash);
    if (fs.existsSync(full) && fs.readFileSync(full, "utf8") === text) continue;
    fs.writeFileSync(full, text);
  }
}
export function history(id, limit = 60) {
  const s = row(id);
  return db.prepare("SELECT id, parent, message, author, run_id, at, manifest FROM studio_commits WHERE studio_id = ? ORDER BY id DESC LIMIT ?").all(s.id, limit).map((c) => {
    const a = manifestOf(c.parent), b = JSON.parse(c.manifest);
    return { id: c.id, message: c.message, author: c.author, runId: c.run_id, at: c.at, head: c.id === s.head, added: Object.keys(b).filter((p) => !a[p]), changed: Object.keys(b).filter((p) => a[p] && a[p] !== b[p]), removed: Object.keys(a).filter((p) => !b[p]) };
  });
}
export function restore(id, commitId, author = "you") {
  const s = row(id), c = db.prepare("SELECT * FROM studio_commits WHERE id = ? AND studio_id = ?").get(Number(commitId), s.id);
  if (!c) throw bad("No such version.", 404);
  const target = JSON.parse(c.manifest), cur = manifestOf(s.head), changes = {};
  for (const [p, h] of Object.entries(target)) if (cur[p] !== h) changes[p] = blob(h);
  for (const p of Object.keys(cur)) if (!target[p]) changes[p] = null;
  return commit(id, changes, { message: `Restored version ${c.id}`, author });
}

// ---------------------------------------------------------------- Projects
export function create({ title, type = "website", goal = "", projectId = null, budget = 0, design = {} } = {}) {
  if (!TYPES[type]) throw bad("Choose one of the listed project types.");
  if (projectId && db.prepare("SELECT 1 FROM studio_projects WHERE project_id = ?").get(Number(projectId))) throw bad("That project already has a workspace.", 409);
  const p = projectId ? projects.get(Number(projectId)) : projects.create({ title, goal, kind: TYPES[type].kind, milestones: TYPES[type].milestones.map((t) => ({ title: t })) });
  if (!p) throw bad("No such project.", 404);
  const id = Number(db.prepare("INSERT INTO studio_projects (project_id, type, preview_token, budget, design) VALUES (?,?,?,?,?)").run(p.id, type, randomToken(18), Math.max(0, Math.round(Number(budget) || 0)), JSON.stringify(design)).lastInsertRowid);
  commit(id, starter(type, { title: p.title, goal: p.goal || goal }), { message: "Starter files", author: "SABEL" });
  logActivity("project", `Studio project created: ${p.title}`, { id });
  return get(id);
}
export function list({ game } = {}) {
  return db.prepare("SELECT s.*, p.title, p.status AS project_status, p.goal FROM studio_projects s JOIN projects p ON p.id = s.project_id ORDER BY s.updated_at DESC").all()
    .filter((s) => game === undefined || !!TYPES[s.type]?.game === game).map(brief);
}
function brief(s) {
  const last = db.prepare("SELECT ok, at, commit_id FROM studio_checks WHERE studio_id = ? ORDER BY id DESC LIMIT 1").get(s.id);
  return { id: s.id, projectId: s.project_id, title: s.title, type: s.type, typeLabel: TYPES[s.type]?.label || s.type, status: s.project_status, goal: s.goal, files: Object.keys(manifestOf(s.head)).length, updatedAt: s.updated_at,
    checks: last ? { ok: !!last.ok, at: last.at, current: last.commit_id === s.head } : null, published: s.published_slug ? { slug: s.published_slug, at: s.published_at, current: s.published_commit === s.head } : null };
}
export function get(id) {
  const s = db.prepare("SELECT s.*, p.title, p.status AS project_status, p.goal FROM studio_projects s JOIN projects p ON p.id = s.project_id WHERE s.id = ?").get(Number(id));
  if (!s) throw bad("No such studio project.", 404);
  return { ...brief(s), budget: s.budget, design: JSON.parse(s.design), head: s.head, previewToken: s.preview_token, previewable: !!manifestOf(s.head)["index.html"], fileList: files(id), project: projects.get(s.project_id),
    lastChecks: checks(id, 1)[0] || null };
}
export function update(id, patch = {}) {
  const s = row(id);
  if (patch.design && typeof patch.design === "object") db.prepare("UPDATE studio_projects SET design = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(patch.design).slice(0, 60_000), now(), s.id);
  if (patch.budget !== undefined) db.prepare("UPDATE studio_projects SET budget = ? WHERE id = ?").run(Math.max(0, Math.round(Number(patch.budget) || 0)), s.id);
  if (["title", "goal", "status"].some((k) => k in patch)) projects.update(s.project_id, patch);
  changed("studio");
  return get(id);
}
/** Removes the workspace and its history. The project itself (tasks, costs, income) stays. */
export function remove(id) {
  const s = row(id);
  db.prepare("DELETE FROM studio_projects WHERE id = ?").run(s.id);
  fs.rmSync(dirOf(s.id), { recursive: true, force: true });
  const used = new Set(db.prepare("SELECT manifest FROM studio_commits").all().flatMap((c) => Object.values(JSON.parse(c.manifest))));
  for (const b of db.prepare("SELECT hash FROM studio_blobs").all()) if (!used.has(b.hash)) db.prepare("DELETE FROM studio_blobs WHERE hash = ?").run(b.hash);
  changed("studio");
  return true;
}

// ---------------------------------------------------------------- Checks (build verification + tests)
/** Static checks that need no code to run. Each returns [{name, ok, detail, warn}]. */
export async function staticChecks(manifest, read) {
  const out = [], paths = Object.keys(manifest);
  const add = (name, ok, detail = "", warn = false) => out.push({ name, ok, detail, warn });
  for (const p of paths) {
    const src = read(p);
    if (/\.json$|\.webmanifest$/.test(p)) { try { JSON.parse(src); add(`${p} is valid JSON`, true); } catch (e) { add(`${p} is valid JSON`, false, e.message); } }
    if (/\.m?js$/.test(p)) {
      const e = await syntaxError(src);
      add(`${p} has valid syntax`, !e, e || "");
    }
    if (/\.html?$/.test(p)) {
      const refs = [...src.matchAll(/<(?:script|link|img|source|a|iframe)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'#?]+)[^"']*["']/gi)].map((m) => m[1]).filter((r) => r && !/^(https?:|mailto:|tel:|data:|\/\/)/i.test(r));
      const missing = refs.filter((r) => { const t = path.posix.normalize(r.startsWith("/") ? r.slice(1) : path.posix.join(path.posix.dirname(p), r)); return !manifest[t] && !manifest[`${t.replace(/\/$/, "")}/index.html`] && t !== "." && t !== ""; });
      add(`${p}: every local link and file exists`, !missing.length, missing.length ? `Missing: ${[...new Set(missing)].slice(0, 6).join(", ")}` : `${refs.length} checked`);
      add(`${p}: page basics`, /<title>[^<]+<\/title>/i.test(src) && /<html[^>]+lang=/i.test(src) && /name=["']viewport["']/i.test(src), "Needs a title, a language and a viewport");
      const noAlt = [...src.matchAll(/<img\b[^>]*>/gi)].filter((m) => !/\balt\s*=/.test(m[0])).length;
      add(`${p}: images have text descriptions`, !noAlt, noAlt ? `${noAlt} without alt text` : "", true);
      const remote = [...src.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](https?:)?\/\/[^"']+/gi)].length;
      add(`${p}: no scripts loaded from other sites`, !remote, remote ? `${remote} external script(s)` : "");
    }
    if (/(sk-ant-|sk_live_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{30})/.test(src)) add(`${p}: no secret keys in the code`, false, "This looks like a real credential. Remove it and rotate the key.");
  }
  return out;
}
/** Parse a file as a module with `node --check`, which reads it but never runs it. */
async function syntaxError(src) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sable-check-")), f = path.join(dir, "file.mjs");
  try {
    fs.writeFileSync(f, src);
    return await new Promise((r) => execFile(process.execPath, ["--check", f], { timeout: 10_000, env: process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {} }, (e, _o, stderr) => r(e ? (stderr.match(/file\.mjs:(\d+)/)?.[1] ? `Line ${stderr.match(/file\.mjs:(\d+)/)[1]}: ` : "") + (stderr.match(/^\w*Error: .*$/m)?.[0] || "Couldn't be parsed") : null)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

export async function runChecks(id, { runId = null, signal } = {}) {
  const s = row(id), manifest = manifestOf(s.head), t0 = performance.now();
  materialise(s.id, manifest);
  const results = await staticChecks(manifest, (p) => blob(manifest[p]));
  const tests = Object.keys(manifest).filter((p) => /(^|\/)tests?\/.*\.m?js$|\.test\.m?js$/.test(p)).slice(0, 20);
  let log = "";
  const cap = await capabilities();
  for (const t of tests) {
    if (!cap.available) { results.push({ name: `Tests: ${t}`, ok: false, detail: "Not run: this Node.js version can't isolate generated code." }); continue; }
    const r = await runFile(dirOf(s.id), t, { signal });
    const n = r.output.match(/^# pass (\d+)|ℹ pass (\d+)/m), f = r.output.match(/^# fail (\d+)|ℹ fail (\d+)/m);
    const passed = Number(n?.[1] ?? n?.[2] ?? 0), failed = Number(f?.[1] ?? f?.[2] ?? 0);
    // A test file that checks nothing doesn't count as a pass.
    results.push({ name: `Tests: ${t}`, ok: r.ok && passed > 0, detail: r.reason || (r.ok && !passed ? "The file ran but contained no tests" : `${passed} passed, ${failed} failed`), ms: r.ms, test: true, passed, failed });
    log += `── ${t} (${r.ms} ms, exit ${r.code})\n${r.output.trim().slice(0, 12_000)}\n\n`;
    if (signal?.aborted) break;
  }
  const ok = results.every((r) => r.ok || r.warn) && !signal?.aborted;
  const cid = db.prepare("INSERT INTO studio_checks (studio_id, commit_id, ok, results, log, duration_ms, run_id) VALUES (?,?,?,?,?,?,?)").run(s.id, s.head, ok ? 1 : 0, JSON.stringify(results), log.slice(0, 60_000), Math.round(performance.now() - t0), runId).lastInsertRowid;
  changed("studio");
  return checkView(db.prepare("SELECT * FROM studio_checks WHERE id = ?").get(cid), s.head);
}
const checkView = (c, head) => ({ id: c.id, commitId: c.commit_id, current: c.commit_id === head, ok: !!c.ok, results: JSON.parse(c.results), log: c.log, durationMs: c.duration_ms, at: c.at, tested: JSON.parse(c.results).some((r) => r.test) });
export const checks = (id, limit = 20) => { const s = row(id); return db.prepare("SELECT * FROM studio_checks WHERE studio_id = ? ORDER BY id DESC LIMIT ?").all(s.id, limit).map((c) => checkView(c, s.head)); };

// ---------------------------------------------------------------- Preview, publish, export
const MIME = { html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json", svg: "image/svg+xml", md: "text/plain", txt: "text/plain", csv: "text/csv", webmanifest: "application/manifest+json", xml: "application/xml" };
function serve(manifest, rel) {
  let p = rel.replace(/^\/+/, "") || "index.html";
  if (p.endsWith("/")) p += "index.html";
  const hash = manifest[p] || manifest[`${p}/index.html`] || manifest[`${p}.html`];
  if (!hash) return null;
  const ext = (manifest[p] ? p : "x.html").split(".").pop().toLowerCase();
  return { body: blob(hash), type: `${MIME[ext] || "text/plain"}; charset=utf-8` };
}
export function previewFile(token, rel) { const s = db.prepare("SELECT head FROM studio_projects WHERE preview_token = ?").get(String(token)); return s && serve(manifestOf(s.head), rel); }
export function publishedFile(slug, rel) { const s = db.prepare("SELECT published_commit FROM studio_projects WHERE published_slug = ?").get(String(slug)); return s?.published_commit ? serve(manifestOf(s.published_commit), rel) : null; }

export const slugOf = (t) => String(t).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "site";
export function publish(id, { slug, commitId } = {}) {
  const s = row(id), c = Number(commitId || s.head), want = slugOf(slug || get(id).title);
  if (!db.prepare("SELECT 1 FROM studio_commits WHERE id = ? AND studio_id = ?").get(c, s.id)) throw bad("No such version.", 404);
  if (!manifestOf(c)["index.html"]) throw bad("Only a project with an index.html page can be published here.");
  const taken = db.prepare("SELECT id FROM studio_projects WHERE published_slug = ? AND id != ?").get(want, s.id);
  if (taken) throw bad(`The address "${want}" is already used by another project.`, 409);
  db.prepare("UPDATE studio_projects SET published_slug = ?, published_commit = ?, published_at = ? WHERE id = ?").run(want, c, now(), s.id);
  changed("studio");
  logActivity("project", `Published ${get(id).title} at /site/${want}/`, { id: s.id });
  return { ok: true, path: `/site/${want}/`, version: c };
}
export function unpublish(id) { db.prepare("UPDATE studio_projects SET published_slug = NULL, published_commit = NULL, published_at = NULL WHERE id = ?").run(row(id).id); changed("studio"); return get(id); }

/** The workspace as a .zip, ready to upload to a host. */
export function zip(id) {
  const s = row(id), m = manifestOf(s.head), parts = [], central = [];
  let off = 0;
  for (const [name, hash] of Object.entries(m)) {
    const data = Buffer.from(blob(hash)), comp = zlib.deflateRawSync(data), n = Buffer.from(name), crc = zlib.crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x5a21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(0x5a21, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, n, comp); central.push(c, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22), count = Object.keys(m).length;
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(count, 8); e.writeUInt16LE(count, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
