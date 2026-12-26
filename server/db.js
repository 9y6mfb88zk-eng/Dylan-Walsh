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
function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" ? deepMerge(a[k], v) : v;
  return out;
}
export function getSettings() { return deepMerge(DEFAULT_SETTINGS, kvGet("settings", {})); }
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
