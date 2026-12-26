import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const dbPath = path.join(config.dataDir, "jarvis.db");
const backupsDir = path.join(config.dataDir, "backups");

/** What went wrong with the database or its folder, in plain words, or null if it is some other kind of error. */
export function dbProblem(e, { starting = false } = {}) {
  const sqlite = e?.code === "ERR_SQLITE_ERROR" ? e.errcode & 0xff : null, sys = sqlite == null ? e?.code : null;
  if (sqlite === 13 || sys === "ENOSPC") return { status: 507, message: "The disk is full, so SABLE can't save anything. Free some space, then try again." };
  if (sqlite === 5 || sqlite === 6) return { status: 503, message: "Another program is using SABLE's database, such as a backup tool or a second copy of SABLE. Try again in a moment." };
  if (sqlite === 11 || sqlite === 26) return { status: 500, message: "SABLE's database file is damaged." };
  if (sqlite === 8 || sqlite === 10 || sqlite === 14 || sqlite === 3 || (starting && ["EACCES", "EPERM", "EROFS", "ENOTDIR", "EEXIST", "EIO"].includes(sys))) return { status: 500, message: "SABLE can't read or write its data folder. Check that the folder exists, that you may change files in it, and that no security program is blocking it." };
  return null;
}
/** Nothing works without the database: say why in one clear message and stop, leaving the data as it is. */
function cannotStart(e) {
  const p = dbProblem(e, { starting: true }), damaged = p?.message.includes("damaged");
  let copy = null;
  if (damaged) { try { copy = fs.readdirSync(backupsDir).filter((f) => f.endsWith(".db")).map((f) => [f, fs.statSync(path.join(backupsDir, f)).mtimeMs]).sort((a, b) => b[1] - a[1])[0]?.[0]; } catch {} }
  fs.writeSync(2, `\nSABLE can't start: ${p?.message || e.message}\n  Data folder: ${path.resolve(config.dataDir)}\n${damaged ? `  ${copy ? `Newest backup: ${path.join("backups", copy)}. To go back to it, copy it over jarvis.db and start SABLE again.` : "There is no backup in this folder yet."}\n` : ""}  Nothing has been deleted. (${e.message})\n\n`);
  process.exit(1);
}

/**
 * Restoring is copying a backup over jarvis.db. Windows always stops SABLE abruptly, which leaves the old database's
 * last changes beside it in jarvis.db-wal, and SQLite would write those into the restored copy and ruin it. Backups are
 * never in WAL mode and the live database always is, so a "-wal" file next to one that isn't belongs to the old database.
 */
function setAsideOldChanges() {
  const wal = `${dbPath}-wal`;
  if (!fs.existsSync(dbPath) || !fs.existsSync(wal) || !fs.statSync(wal).size) return;
  const head = Buffer.alloc(20), fd = fs.openSync(dbPath, "r");
  try { if (fs.readSync(fd, head, 0, 20, 0) < 20) return; } finally { fs.closeSync(fd); }
  if (head.toString("latin1", 0, 15) !== "SQLite format 3" || head[18] !== 1) return;
  fs.renameSync(wal, `${dbPath}.before-restore-${Date.now()}`);
  fs.rmSync(`${dbPath}-shm`, { force: true });
  console.log("[db] a backup was put back; the unsaved changes of the database it replaced were set aside");
}
/**
 * Only the person running SABLE may read its files. New files and folders are made that way; those left by earlier versions
 * are put right at each start. Windows ignores this: there, the folder is inside the user's own profile, which Windows protects.
 */
function ownerOnly() {
  try { process.umask(0o077); } catch {}                       // not allowed in a worker thread, which never makes files here
  const set = (p, mode) => { try { if (fs.statSync(p).mode & 0o077) fs.chmodSync(p, mode); } catch {} };
  for (const f of ["jarvis.db", "jarvis.db-wal", "jarvis.db-shm", "secret.key"]) set(path.join(config.dataDir, f), 0o600);
  for (const d of ["backups", "documents", "sounds", "studio"]) set(path.join(config.dataDir, d), 0o700);
}
function open() {
  ownerOnly();
  fs.mkdirSync(config.dataDir, { recursive: true });
  setAsideOldChanges();
  const d = new DatabaseSync(dbPath);
  d.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  return d;
}
export const db = (() => { try { return open(); } catch (e) { return cannotStart(e); } })();
// When a disk fills up SQLite has already undone the transaction; a second ROLLBACK would hide the real reason.
const rollback = () => { try { db.exec("ROLLBACK"); } catch {} };

// ---------------- Migrations: numbered .sql files applied once, in order, each in a transaction.
export function migrate() {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))");
  const done = new Set(db.prepare("SELECT version FROM schema_migrations").all().map((r) => r.version));
  const files = fs.readdirSync(path.join(here, "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
  const pending = files.filter((f) => !done.has(f.split("_")[0]));
  // Safety net: before changing an existing database, take a full copy of it.
  if (pending.length && done.size) {
    fs.mkdirSync(backupsDir, { recursive: true });
    const prefix = `pre-migration-${pending[0].split("_")[0]}-`, file = path.join(backupsDir, `${prefix}${new Date().toISOString().replace(/[:.]/g, "-")}.db`), part = `${file}.part`;
    // Copies left by earlier tries at this same upgrade are replaced, so repeated failures can't fill the disk.
    const earlier = fs.readdirSync(backupsDir).filter((f) => f.startsWith(prefix));
    for (const f of earlier.filter((f) => f.endsWith(".part"))) fs.rmSync(path.join(backupsDir, f), { force: true });
    try { db.exec(`VACUUM INTO '${part.replace(/'/g, "''")}'`); fs.renameSync(part, file); } catch (e) { fs.rmSync(part, { force: true }); throw e; }
    for (const f of earlier.filter((f) => f.endsWith(".db"))) fs.rmSync(path.join(backupsDir, f), { force: true });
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
      rollback();
      if (dbProblem(e)) throw e;
      throw new Error(`The database upgrade ${f} failed and was undone: ${e.message}`);
    }
  }
  return applied;
}
try { migrate(); } catch (e) { cannotStart(e); }

export function tx(fn) {
  db.exec("BEGIN");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { rollback(); throw e; }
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
  // How SABLE talks and listens. continuous: after "Hey JARVIS", follow-up questions need no wake word until
  // `timeoutSec` of silence; "Stay with me" extends that to `stayWithMeSec`.
  voice: { continuous: true, timeoutSec: 8, stayWithMeSec: 120, bargeIn: true, rate: 1, voiceName: "", speakReplies: true, speakBriefings: true, speakNotifications: true, chime: true, provider: "auto", speed: 1, volume: 1, pronunciations: [], interruptWords: true },
  personality: { style: "jarvis", humour: "dry", verbosity: "brief", sir: "occasionally" },
  appearance: { animation: "full", quality: "auto", reduceMotion: false, accent: "cyan", sidebar: "expanded", particles: 1, bloom: 1, updates: "normal", mapQuality: "auto" },
  interface: { transitions: true, transitionSpeed: "normal", sound: true, soundVolume: 0.5, silent: false, reducedSound: false, reducedEffects: false, mapAutoResize: true, mapAnimate: true, activation: "full" },
  startup: { screen: "cinematic", skipAnimation: false, sound: true, volume: 0.6, silent: false, reducedAudio: false, autoOpen: true, fullDiagnostics: false },
  alarms: { defaultSound: "chime", defaultVolume: 80, gradual: true, snoozeMinutes: 10, speak: true, wakeComputer: true },
  notifications: { sentinel: true, alarm: true, reminder: true, event: true, task: true, automation: true, project: true, system: true, research: true, idea: true, focus: true, habit: true, briefing: true, finance: true, agent: true, approval: true },
  focus: { workMinutes: 25, breakMinutes: 5 },
  // Which AI answers. Local AI on this computer is the default and is free; Claude is used only with permission.
  ai: { provider: "local", model: null, contextTokens: 8192, keepReady: true, askAbovePence: 0, scheduledWithoutAsking: false, paidVoice: false, offers: true },
  // SABLE platform. Money in pence. usdToGbp converts Anthropic's dollar prices for display and limits: check it now and then.
  sable: {
    usdToGbp: 0.8, monthlyCapPence: 3000, dailyCapPence: 500, dailyBackgroundCapPence: 500, runCapPence: 200, concurrency: 2, approvalHours: 24,
    targetProfitPence: 200000, cashPence: null, cashDate: null, vatRegistered: false,
    seller: { name: "", address: "", email: "", companyNumber: "", taxNumber: "", paymentDetails: "" },
  },
};
export const isGroup = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (!isGroup(a[k])) out[k] = v;
    else if (isGroup(v)) out[k] = deepMerge(a[k], v);          // anything else in a group's place is damage, and is ignored
  }
  return out;
}
export function getSettings() {
  const s = deepMerge(DEFAULT_SETTINGS, kvGet("settings", {}));
  if (!s.timezone || typeof s.timezone !== "string") s.timezone = DEFAULT_SETTINGS.timezone;      // earlier versions saved an emptied box
  return s;
}
export function updateSettings(patch) { const s = deepMerge(getSettings(), patch); kvSet("settings", s); return s; }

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
