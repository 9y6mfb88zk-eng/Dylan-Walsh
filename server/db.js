import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
fs.mkdirSync(config.dataDir, { recursive: true });
export const dbPath = path.join(config.dataDir, "jarvis.db");
export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

// ---------------- Migrations: numbered .sql files applied once, in order, each in a transaction.
export function migrate() {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))");
  const done = new Set(db.prepare("SELECT version FROM schema_migrations").all().map((r) => r.version));
  const files = fs.readdirSync(path.join(here, "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
  const pending = files.filter((f) => !done.has(f.split("_")[0]));
  // Safety net: before changing an existing database, take a full copy of it.
  if (pending.length && done.size) {
    const dir = path.join(config.dataDir, "backups");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `pre-migration-${pending[0].split("_")[0]}-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    console.log(`[db] backed up database to ${file} before applying ${pending.length} migration(s)`);
  }
  const applied = [];
  for (const f of files) {
    const version = f.split("_")[0];
    if (done.has(version)) continue;
    const sql = fs.readFileSync(path.join(here, "migrations", f), "utf8");
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (version) VALUES (?)").run(version);
      db.exec("COMMIT");
      applied.push(f);
    } catch (e) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${f} failed: ${e.message}`);
    }
  }
  return applied;
}
migrate();

// ---------------- Schema repair: every table the migrations create must exist.
// A database can end up with a migration recorded as applied while its table is missing (seen on a 6.9 → 7.0 upgrade:
// "no such table: lab_items"). Rather than depend on how that happened, each start checks the tables and recreates any
// that are missing from their original CREATE statement, then re-applies later column additions and indexes for them.
// Nothing that exists is touched, and no migration drops or renames tables, so this only ever adds what should be there.
function statementAt(sql, start) {
  let depth = 0;
  for (let i = start; i < sql.length; i++) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") { const nl = sql.indexOf("\n", i); i = nl < 0 ? sql.length : nl; continue; }
    if (c === "'") { i = sql.indexOf("'", i + 1); if (i < 0) return null; continue; }
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === ";" && depth === 0) return sql.slice(start, i + 1);
  }
  return null;
}
export function ensureSchema() {
  const exists = (name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  const files = fs.readdirSync(path.join(here, "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
  const texts = files.map((f) => fs.readFileSync(path.join(here, "migrations", f), "utf8"));
  const repaired = [];
  texts.forEach((sql, fi) => {
    for (const m of sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\s*\(/gi)) {
      const table = m[1];
      if (exists(table)) continue;
      const create = statementAt(sql, m.index);
      if (!create) { console.error(`[db] ${table} is missing and its definition in ${files[fi]} couldn't be read`); continue; }
      try {
        db.exec("BEGIN");
        db.exec(create.replace(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?/i, "CREATE TABLE IF NOT EXISTS "));
        // Later migrations that added columns to this table, then every index on it.
        for (const later of texts.slice(fi + 1)) {
          for (const a of later.matchAll(new RegExp(`ALTER TABLE\\s+${table}\\s+ADD COLUMN\\s+(\\w+)`, "gi"))) {
            const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
            const stmt = statementAt(later, a.index);
            if (stmt && !cols.includes(a[1])) db.exec(stmt);
          }
        }
        for (const t of texts) {
          for (const ix of t.matchAll(new RegExp(`CREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+(?:IF NOT EXISTS\\s+)?\\w+\\s+ON\\s+${table}\\s*\\(`, "gi"))) {
            const stmt = statementAt(t, ix.index);
            if (stmt) db.exec(stmt.replace(/INDEX\s+(?:IF NOT EXISTS\s+)?/i, "INDEX IF NOT EXISTS "));
          }
        }
        db.exec("COMMIT");
        repaired.push(table);
      } catch (e) {
        try { db.exec("ROLLBACK"); } catch {}
        console.error(`[db] couldn't recreate missing table ${table}: ${e.message}`);
      }
    }
  });
  if (repaired.length) console.warn(`[db] recreated missing table(s): ${repaired.join(", ")}`);
  return repaired;
}
ensureSchema();

export function tx(fn) {
  db.exec("BEGIN");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
}
export const nowIso = () => new Date().toISOString();

export function kvGet(k, fallback = null) {
  const row = db.prepare("SELECT v FROM kv WHERE k = ?").get(k);
  return row ? JSON.parse(row.v) : fallback;
}
export function kvSet(k, v) {
  db.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(k, JSON.stringify(v));
}

// ---------------- User settings (synced across devices)
export const DEFAULT_SETTINGS = {
  profile: { name: "", title: "Sir", city: "Dhekelia", country: "Cyprus" },
  home: { lat: config.defaultLat, lon: config.defaultLon, place: config.defaultPlace },
  units: "metric",                 // metric | imperial
  briefing: { time: config.briefingTime, enabled: true, sections: { weather: true, calendar: true, tasks: true, finance: true, projects: true, news: false } },
  ideas: { enabled: config.ideasEnabled, everyMinutes: config.ideasEveryMinutes },
  finance: { enabled: true, buffer: 5000 },     // keep £50 aside in affordability checks
  memory: { autoSave: true, mode: "ask", saveSummaries: false },
  awareness: { integrationAlerts: true, headsUp: true },   // proactive notices: integration failures, upcoming events     // ask = ask before remembering things you mention; auto; off = memory disabled
  computer: { enabled: true },
  timezone: config.timezone,
  // How JARVIS talks and listens. continuous: after "Hey JARVIS", follow-up questions need no wake word until
  // `timeoutSec` of silence; "Stay with me" extends that to `stayWithMeSec`.
  voice: { continuous: true, timeoutSec: 8, stayWithMeSec: 120, bargeIn: true, rate: 1, voiceName: "", speakReplies: true, speakBriefings: true, speakNotifications: true, chime: true, provider: "auto", speed: 1, volume: 1, pronunciations: [], interruptWords: true },
  personality: { style: "jarvis", humour: "dry", verbosity: "brief", sir: "occasionally" },
  appearance: { animation: "full", glass: "auto", quality: "auto", reduceMotion: false, accent: "cyan", sidebar: "expanded", particles: 1, bloom: 1, updates: "normal", mapQuality: "auto" },
  interface: { transitions: true, transitionSpeed: "normal", sound: true, soundVolume: 0.5, silent: false, reducedSound: false, reducedEffects: false, mapAutoResize: true, mapAnimate: true, activation: "full" },
  startup: { screen: "cinematic", skipAnimation: false, sound: true, volume: 0.6, silent: false, reducedAudio: false, autoOpen: false, fullDiagnostics: true },
  alarms: { defaultSound: "chime", defaultVolume: 80, gradual: true, snoozeMinutes: 10, speak: true, wakeComputer: true },
  notifications: { sentinel: true, alarm: true, reminder: true, event: true, task: true, automation: true, project: true, system: true, research: true, idea: true, focus: true, habit: true, briefing: true, finance: true },
  focus: { workMinutes: 25, breakMinutes: 5 },
};
function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" ? deepMerge(a[k], v) : v;
  return out;
}
export function getSettings() { return deepMerge(DEFAULT_SETTINGS, kvGet("settings", {})); }
export function updateSettings(patch) { const s = deepMerge(getSettings(), patch); kvSet("settings", s); return s; }
// 7.1: glass "auto" became the default. Saving any setting used to store every default too, so a stored "balanced"
// almost always means "never chosen": move it to "auto" once (Auto starts at Balanced and only lightens when needed).
{
  const st = kvGet("settings", null);
  if (st?.appearance?.glass === "balanced" && !kvGet("migrated.glassAuto", false)) { st.appearance.glass = "auto"; kvSet("settings", st); }
  kvSet("migrated.glassAuto", true);
}

// Compatibility with the prototype's push module
export const pushSubs = {
  all() { return db.prepare("SELECT sub FROM push_subs").all().map((r) => JSON.parse(r.sub)); },
  add(sub, deviceId = null) {
    db.prepare("INSERT INTO push_subs (endpoint, sub, device_id) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET sub = excluded.sub, device_id = excluded.device_id")
      .run(sub.endpoint, JSON.stringify(sub), deviceId);
  },
  remove(endpoint) { db.prepare("DELETE FROM push_subs WHERE endpoint = ?").run(endpoint); },
  removeForDevice(deviceId) { db.prepare("DELETE FROM push_subs WHERE device_id = ?").run(deviceId); },
};
