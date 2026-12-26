import express from "express";
import { config } from "../config.js";
import { db, kvGet, getSettings, updateSettings, pushSubs, DEFAULT_SETTINGS, isGroup } from "../db.js";
import { tasks, reminders, projects } from "../services/work.js";
import { conversations } from "../services/conversations.js";
import { memory } from "../services/memory.js";
import * as pending from "../services/pending.js";
import { healthReport } from "../services/health.js";
import { runComputerAction } from "../services/computer.js";
import { getWeather, geocode } from "../integrations/weather.js";
import { streamTTS, transcribe, transcribeDetailed, speechProvider, speechProviders } from "../voice.js";
import { isLocalVoice, localTtsStatus } from "../local-tts.js";
import { askFirst, needPermission } from "../ai/policy.js";
import { chat, briefing, startResearch, friendlyAiError, RESEARCH_PENCE } from "../brain.js";
import { notifyAll } from "../push.js";
import { runIdeaJob, runBriefingJob, fireDueReminders, backup } from "../scheduler.js";
import { tracked } from "../services/health.js";
import { desktopAgents, connectedDevices, changed } from "../realtime.js";
import { auditFromReq } from "../security/audit.js";
import { rateLimit } from "../security/ratelimit.js";
import { connections } from "../services/oauth.js";
import { ACTIONS, APPS, FOLDERS } from "../shared/computer-actions.js";
import { localAsrStatus } from "../local-asr.js";
import { onSettingsChanged } from "./upgrade.js";
import { appVersion } from "../services/boot.js";

export const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = (req) => Number(req.params.id);

// ---------------- Conversation
router.post("/api/chat", rateLimit({ name: "chat", limit: 30, windowMs: 60_000 }), wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim().slice(0, 4000);
  if (!text) return res.status(400).json({ error: "Say something, sir." });
  try { res.json(await chat({ text, conversationId: req.body?.conversationId, clientId: req.body?.clientId || null, deviceId: req.auth.deviceId, deviceKind: req.auth.kind, loc: req.body?.loc, engine: req.body?.engine === "claude" ? "claude" : null })); }
  catch (e) { throw friendlyAiError(e); }
}));
router.get("/api/conversations", (req, res) => res.json({ current: conversations.currentId(), list: conversations.list(60, req.query.q) }));
router.get("/api/conversations/:cid/messages", (req, res) => res.json(conversations.messages(req.params.cid, { afterId: Number(req.query.after || 0), limit: Math.min(Number(req.query.limit || 100), 300) })));
router.post("/api/conversations", (req, res) => res.status(201).json(conversations.create()));
router.post("/api/conversations/:cid/current", (req, res) => res.json({ ok: conversations.setCurrent(req.params.cid) }));
router.patch("/api/conversations/:cid", (req, res) => { const c = conversations.rename(req.params.cid, req.body?.title); c ? res.json(c) : res.status(404).json({ error: "Not found" }); });
router.delete("/api/conversations/:cid", (req, res) => { conversations.remove(req.params.cid); auditFromReq(req, "conversation.deleted"); res.json({ ok: true }); });

router.get("/api/briefing", wrap(async (req, res) => {
  try { res.json(await briefing({ ask: true, loc: req.query.lat ? { lat: +req.query.lat, lon: +req.query.lon, place: req.query.place } : null })); } catch (e) { throw friendlyAiError(e); }
}));
router.get("/api/briefing/latest", (req, res) => res.json(kvGet("briefing.latest") || null));

// ---------------- Voice
router.post("/api/tts", rateLimit({ name: "tts", limit: 60, windowMs: 60_000 }), wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim().slice(0, 2500);
  if (!text) return res.status(400).json({ error: "No text" });
  const ac = new AbortController();
  res.on("close", () => { if (!res.writableFinished) ac.abort(); });
  await streamTTS(text, res, ac.signal, { speedFactor: Number(req.body?.speed) || 1, provider: req.body?.preview && speechProviders().includes(req.body.preview) && req.body.preview !== "auto" && req.body.preview !== "browser" ? req.body.preview : null });
}));
const sttLimit = rateLimit({ name: "stt", limit: 40, windowMs: 60_000 }), partialLimit = rateLimit({ name: "stt-partial", limit: 90, windowMs: 60_000 });
router.post("/api/transcribe", (req, res, next) => (req.headers["x-partial"] === "1" ? partialLimit : sttLimit)(req, res, next), express.raw({ type: () => true, limit: "15mb" }), wrap(async (req, res) => {
  if (!req.body?.length) return res.status(400).json({ error: "No audio" });
  const partial = req.headers["x-partial"] === "1";
  const r = await transcribeDetailed(req.body, req.headers["content-type"] || "audio/webm", { localOnly: partial });
  res.json({ text: r.text, partial, confidence: r.confidence, latencyMs: r.latencyMs, engine: r.engine, audio: r.stats });
}));

// ---------------- Weather & settings
router.get("/api/weather", wrap(async (req, res) => {
  const s = getSettings();
  const loc = req.query.lat ? { lat: +req.query.lat, lon: +req.query.lon, place: req.query.place || "Current location" } : s.home;
  res.json(await getWeather({ ...loc, units: s.units }));
}));
router.get("/api/geocode", wrap(async (req, res) => res.json(await geocode(req.query.q || ""))));
router.get("/api/settings", (req, res) => res.json(getSettings()));
const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
const refuse = (m) => Object.assign(new Error(m), { status: 400, expose: true });
/** Settings that have no default of their own. */
const MORE = { personality: { mode: "", formality: 0, cinematic: 0 }, appearance: { startup: "" } };
/** Keep only settings that exist, each with the kind of value it is meant to hold: one bad value can stop whole pages. */
function tidy(value, shape, name) {
  if (isGroup(shape)) {
    if (!isGroup(value)) throw refuse(`${name} isn't a valid group of settings`);
    return Object.fromEntries(Object.entries(value).filter(([k]) => Object.hasOwn(shape, k)).map(([k, v]) => [k, tidy(v, shape[k], `${name}.${k}`)]));
  }
  if (Array.isArray(shape)) { if (!Array.isArray(value)) throw refuse(`${name} must be a list`); return value; }
  if (typeof shape === "boolean") return value === true || value === "true" || value === 1;
  if (name === "personality.humour" && typeof value === "number") return value;                // a level from 0 to 3, or one of the older words
  if (typeof shape === "number") { const n = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN; if (!Number.isFinite(n)) throw refuse(`${name} must be a number`); return n; }
  if (typeof value !== "string") throw refuse(`${name} must be text`);
  return value.slice(0, 200);
}
router.patch("/api/settings", (req, res) => {
  const allowed = ["home", "units", "briefing", "ideas", "finance", "memory", "computer", "timezone", "profile", "voice", "personality", "appearance", "alarms", "notifications", "focus", "awareness", "startup", "interface"];
  const patch = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)).map(([k, v]) => [k, tidy(v, MORE[k] ? { ...DEFAULT_SETTINGS[k], ...MORE[k] } : DEFAULT_SETTINGS[k], k)]));
  if (patch.units !== undefined && !["metric", "imperial"].includes(patch.units)) return res.status(400).json({ error: "Units must be metric or imperial" });
  if (patch.ideas?.everyMinutes !== undefined) patch.ideas.everyMinutes = clamp(Math.round(patch.ideas.everyMinutes), 30, 10080, 1440);
  if (patch.finance?.buffer !== undefined && !(patch.finance.buffer >= 0 && patch.finance.buffer <= 1e9)) return res.status(400).json({ error: "The safety buffer can't be negative" });
  if (patch.timezone !== undefined) { try { new Intl.DateTimeFormat("en", { timeZone: patch.timezone }); } catch { return res.status(400).json({ error: "Unknown time zone" }); } }
  if (patch.home && !(Math.abs(patch.home.lat) <= 90 && Math.abs(patch.home.lon) <= 180)) return res.status(400).json({ error: "Home needs lat and lon" });
  if (patch.briefing?.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.briefing.time)) return res.status(400).json({ error: "Briefing time must be HH:MM" });
  if (patch.profile) patch.profile = Object.fromEntries(Object.entries(patch.profile).filter(([k]) => ["name", "title", "city", "country"].includes(k)).map(([k, v]) => [k, String(v ?? "").trim().slice(0, 60)]));
  if (patch.profile?.title === "") patch.profile.title = "Sir";
  if (patch.voice) {
    const v = patch.voice;
    if (v.timeoutSec !== undefined) v.timeoutSec = clamp(v.timeoutSec, 3, 60, 8);
    if (v.stayWithMeSec !== undefined) v.stayWithMeSec = clamp(v.stayWithMeSec, 30, 900, 120);
    if (v.rate !== undefined) v.rate = clamp(v.rate, 0.6, 1.6, 1);
    if (v.voiceName !== undefined) v.voiceName = String(v.voiceName).slice(0, 120);
  }
  if (patch.alarms) {
    const a = patch.alarms;
    if (a.defaultVolume !== undefined) a.defaultVolume = clamp(a.defaultVolume, 5, 100, 80);
    if (a.snoozeMinutes !== undefined) a.snoozeMinutes = clamp(Math.round(a.snoozeMinutes), 1, 60, 10);
  }
  if (patch.focus) for (const k of ["workMinutes", "breakMinutes"]) if (patch.focus[k] !== undefined) patch.focus[k] = clamp(Math.round(patch.focus[k]), 1, 240, k === "workMinutes" ? 25 : 5);
  if (patch.appearance?.animation && !["full", "reduced", "off"].includes(patch.appearance.animation)) return res.status(400).json({ error: "Animation must be full, reduced or off" });
  if (patch.appearance?.startup && !["cinematic", "instant"].includes(patch.appearance.startup)) return res.status(400).json({ error: "Startup must be cinematic or instant" });
  if (patch.appearance?.quality && !["auto", "high", "medium", "low", "2d"].includes(patch.appearance.quality)) return res.status(400).json({ error: "Graphics quality must be auto, high, medium, low or 2d" });
  if (patch.appearance?.particles != null) patch.appearance.particles = clamp(patch.appearance.particles, 0.25, 1.5, 1);
  if (patch.appearance?.bloom != null) patch.appearance.bloom = clamp(patch.appearance.bloom, 0, 1.5, 1);
  if (patch.appearance?.updates && !["normal", "reduced"].includes(patch.appearance.updates)) return res.status(400).json({ error: "Background updates must be normal or reduced" });
  if (patch.appearance?.mapQuality && !["auto", "high", "low"].includes(patch.appearance.mapQuality)) return res.status(400).json({ error: "Map quality must be auto, high or low" });
  // Interface (Settings → Interface): Command Centre ⇄ Mission Control transitions, their sounds and the map.
  if (patch.interface) {
    const it = patch.interface, b = (v) => v === true || v === "true" || v === 1;
    const out = {};
    for (const k of ["transitions", "sound", "silent", "reducedSound", "reducedEffects", "mapAutoResize", "mapAnimate"]) if (k in it) out[k] = b(it[k]);
    if ("transitionSpeed" in it) { if (!["fast", "normal", "slow"].includes(it.transitionSpeed)) return res.status(400).json({ error: "Transition speed must be fast, normal or slow" }); out.transitionSpeed = it.transitionSpeed; }
    if ("soundVolume" in it) out.soundVolume = Math.max(0, Math.min(1, Number(it.soundVolume) || 0));
    if ("activation" in it) { if (!["full", "short", "off"].includes(it.activation)) return res.status(400).json({ error: "Mission Control activation must be full, short or off" }); out.activation = it.activation; }
    patch.interface = out;
  }
  if (patch.startup) {
    const st = patch.startup;
    if (st.screen && !["cinematic", "minimal", "off"].includes(st.screen)) return res.status(400).json({ error: "Startup screen must be cinematic, minimal or off" });
    if (st.volume != null) st.volume = clamp(st.volume, 0, 1, 0.6);
    for (const k of ["skipAnimation", "sound", "silent", "reducedAudio", "autoOpen", "fullDiagnostics"]) if (k in st) st[k] = !!st[k];
    patch.startup = Object.fromEntries(Object.entries(st).filter(([k]) => ["screen", "volume", "skipAnimation", "sound", "silent", "reducedAudio", "autoOpen", "fullDiagnostics"].includes(k)));
  }
  if (patch.personality?.mode && !["standard", "cinematic", "concise", "professional", "focus"].includes(patch.personality.mode)) return res.status(400).json({ error: "Unknown voice mode" });
  for (const k of ["formality", "humour", "cinematic"]) if (patch.personality?.[k] != null && typeof patch.personality[k] === "number") patch.personality[k] = clamp(patch.personality[k], 0, 3, 1);
  if (patch.memory?.mode && !["ask", "auto", "off"].includes(patch.memory.mode)) return res.status(400).json({ error: "Memory mode must be ask, auto or off" });
  // 6.8: how often SABLE says "Sir"; whether long conversations' summaries are kept as memories; voice delivery.
  if (patch.personality?.sir != null && !["never", "rarely", "occasionally", "often"].includes(patch.personality.sir)) return res.status(400).json({ error: "Form of address must be never, rarely, occasionally or often" });
  if (patch.memory && "saveSummaries" in patch.memory) patch.memory.saveSummaries = patch.memory.saveSummaries === true;
  if (patch.voice) {
    const v = patch.voice;
    if (v.provider != null && !["auto", "elevenlabs", "openai", "browser"].includes(v.provider) && !isLocalVoice(v.provider)) return res.status(400).json({ error: "Unknown speech provider" });
    if (v.speed != null) v.speed = clamp(v.speed, 0.7, 1.3, 1);
    if (v.volume != null) v.volume = clamp(v.volume, 0, 1, 1);
    if (v.pronunciations != null) {
      if (!Array.isArray(v.pronunciations) || v.pronunciations.length > 60) return res.status(400).json({ error: "Pronunciations must be a list of up to 60 entries" });
      v.pronunciations = v.pronunciations.map((x) => ({ from: String(x?.from || "").trim().slice(0, 60), to: String(x?.to || "").trim().slice(0, 80) })).filter((x) => x.from && x.to);
    }
  }
  const s = updateSettings(patch);
  onSettingsChanged(patch);
  auditFromReq(req, "settings.changed", { keys: Object.keys(patch) });
  changed("settings");
  res.json(s);
});

// ---------------- Tasks, reminders, projects
router.get("/api/tasks", (req, res) => res.json(tasks.list({ includeDone: req.query.all === "1", projectId: req.query.project ? Number(req.query.project) : undefined, category: req.query.category || undefined })));
router.post("/api/tasks", (req, res) => res.status(201).json(tasks.add({ ...req.body, projectId: req.body?.projectId, clientId: req.body?.clientId })));
router.patch("/api/tasks/:id", (req, res) => { const t = tasks.update(id(req), req.body || {}); t ? res.json(t) : res.status(404).json({ error: "Not found" }); });
router.delete("/api/tasks/:id", (req, res) => res.json({ ok: tasks.remove(id(req)) }));

router.get("/api/reminders", (req, res) => res.json({ upcoming: reminders.upcoming(), recent: reminders.recent() }));
router.post("/api/reminders", (req, res) => res.status(201).json(reminders.add({ text: req.body?.text, due_at: req.body?.due_at, clientId: req.body?.clientId, repeat: req.body?.repeat || "none" })));
router.delete("/api/reminders/:id", (req, res) => res.json({ ok: reminders.remove(id(req)) }));

router.get("/api/projects", (req, res) => res.json(projects.list()));
router.get("/api/projects/:id", (req, res) => { const p = projects.get(id(req)); p ? res.json(p) : res.status(404).json({ error: "Not found" }); });
router.get("/api/projects/:id/report", (req, res) => res.json(projects.report(id(req))));
router.post("/api/projects", (req, res) => res.status(201).json(projects.create(req.body || {})));
router.patch("/api/projects/:id", (req, res) => res.json(projects.update(id(req), req.body || {})));
router.delete("/api/projects/:id", (req, res) => res.json({ ok: projects.remove(id(req)) }));
router.post("/api/projects/:id/milestones", (req, res) => res.status(201).json(projects.addMilestone(id(req), req.body || {})));
router.patch("/api/milestones/:id", (req, res) => res.json(projects.setMilestoneDone(id(req), !!req.body?.done)));

// ---------------- Memory
router.get("/api/memories", (req, res) => res.json(memory.list()));
router.get("/api/memories/profile", (req, res) => res.json(memory.byCategory()));
router.get("/api/memories/recent", (req, res) => res.json(memory.recent(Math.min(Number(req.query.limit || 20), 100))));
router.get("/api/memories/search", wrap(async (req, res) => res.json(await memory.search(req.query.q || "", 20))));
router.post("/api/memories", wrap(async (req, res) => res.status(201).json(await memory.save({ ...req.body, source: "user", approved: true }))));
router.patch("/api/memories/:id", wrap(async (req, res) => res.json(await memory.update(id(req), req.body || {}))));
router.post("/api/memories/:id/approve", (req, res) => { auditFromReq(req, "memory.approved", { id: id(req) }); res.json({ ok: memory.approve(id(req)) }); });
router.delete("/api/memories/:id", (req, res) => { auditFromReq(req, "memory.deleted", { id: id(req) }); res.json({ ok: memory.remove(id(req)) }); });
router.delete("/api/memories", (req, res) => { memory.removeAll(); auditFromReq(req, "memory.deleted_all"); res.json({ ok: true }); });
router.get("/api/memories/export", (req, res) => {
  auditFromReq(req, "memory.exported");
  res.setHeader("content-disposition", `attachment; filename="sable-memories-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(memory.export());
});

// ---------------- Ideas & research
router.get("/api/ideas", (req, res) => res.json({ ideas: db.prepare("SELECT * FROM ideas ORDER BY id DESC LIMIT 60").all().map((i) => ({ ...i, mvp: JSON.parse(i.mvp), added_to_tasks: !!i.added_to_tasks })), lastRun: kvGet("ideas.lastRun", 0), settings: getSettings().ideas }));
router.post("/api/ideas/generate", wrap(async (req, res) => {
  await askFirst("idea", "Write one new business idea", { maxPence: null, params: { model: config.model, max_tokens: 6000, messages: [] } });
  let idea; try { idea = await runIdeaJob({ force: true }); } catch (e) { throw friendlyAiError(e); }
  idea ? res.status(201).json(idea) : res.status(409).json({ error: "No new idea right now (busy, or too similar to one you have)." });
}));
router.post("/api/ideas/:id/task", (req, res) => {
  const i = db.prepare("SELECT * FROM ideas WHERE id = ?").get(id(req));
  if (!i) return res.status(404).json({ error: "Not found" });
  const t = tasks.add({ title: i.first_move, notes: `From idea: ${i.title}`, source: `idea:${i.id}` });
  db.prepare("UPDATE ideas SET added_to_tasks = 1 WHERE id = ?").run(i.id);
  changed("ideas");
  res.status(201).json(t);
});
router.delete("/api/ideas/:id", (req, res) => { db.prepare("DELETE FROM ideas WHERE id = ?").run(id(req)); changed("ideas"); res.json({ ok: true }); });
router.get("/api/research", (req, res) => res.json(db.prepare("SELECT * FROM research ORDER BY id DESC LIMIT 50").all().map((r) => ({ ...r, sources: JSON.parse(r.sources) }))));
router.post("/api/research", rateLimit({ name: "research", limit: 5, windowMs: 10 * 60_000 }), (req, res) => {
  const q = String(req.body?.query || "").trim();
  if (!q) return res.status(400).json({ error: "What should I research?" });
  needPermission({ purpose: "research", what: `Research: ${q.slice(0, 150)}`, maxPence: RESEARCH_PENCE });
  res.status(202).json(startResearch(q));
});
router.delete("/api/research/:id", (req, res) => { db.prepare("DELETE FROM research WHERE id = ?").run(id(req)); changed("research"); res.json({ ok: true }); });

// ---------------- Confirmations
router.get("/api/pending", (req, res) => res.json(pending.list()));
router.post("/api/pending/:pid", wrap(async (req, res) => res.json(await pending.decide(req.params.pid, req.body?.decision === "confirm" ? "confirm" : "reject", { deviceId: req.auth.deviceId }))));

// ---------------- Computer (manual trigger from the UI uses the same allowlist)
router.get("/api/computer", (req, res) => res.json({ actions: ACTIONS, apps: Object.fromEntries(Object.entries(APPS).map(([k, v]) => [k, v.label])), folders: FOLDERS, desktops: desktopAgents() }));
router.post("/api/computer", rateLimit({ name: "computer", limit: 20, windowMs: 60_000 }), wrap(async (req, res) => res.json(await runComputerAction(req.body?.action, req.body?.args || {}, { requestedBy: req.auth.deviceId }))));

// ---------------- Push
router.post("/api/push/subscribe", (req, res) => {
  const sub = req.body;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !/^https:\/\//.test(sub.endpoint)) return res.status(400).json({ error: "Invalid subscription" });
  pushSubs.add(sub, req.auth.deviceId);
  res.json({ ok: true });
});
router.post("/api/push/unsubscribe", (req, res) => { if (req.body?.endpoint) pushSubs.remove(req.body.endpoint); res.json({ ok: true }); });
router.post("/api/push/test", wrap(async (req, res) => res.json({ sent: await notifyAll({ title: "SABLE", body: `Notifications are working, ${getSettings().profile?.title || "Sir"}.`, tag: "test", url: "/" }) })));

// ---------------- Health
router.get("/api/health", (req, res) => {
  const conns = connections.all().map(connections.view);
  res.json({
    server: { ok: true, uptime: Math.round(process.uptime()), version: appVersion(), env: config.env, node: process.version, hosting: config.hosting },
    services: healthReport(),
    desktops: desktopAgents(),
    connectedDevices: connectedDevices().length,
    integrations: {
      ai: { configured: !!config.anthropicKey, claude: !!config.anthropicKey, model: config.model },
      voice: { tts: speechProvider(), ttsProviders: speechProviders(), ttsLocal: localTtsStatus(), stt: !!config.openaiKey || localAsrStatus().available, sttLocal: localAsrStatus() },
      monzo: { configured: !!(config.monzoClientId && config.monzoClientSecret), connection: conns.find((c) => c.provider === "monzo") || null },
      google: { configured: !!(config.googleClientId && config.googleClientSecret), connection: conns.find((c) => c.provider === "google") || null },
      webSearch: config.webSearch,
    },
    backup: kvGet("backup.last"),
  });
});
router.post("/api/jobs/:job", wrap(async (req, res) => {
  const jobs = { backup: () => tracked("backup", backup), reminders: fireDueReminders, briefing: () => runBriefingJob({ kind: req.body?.kind || "morning" }), ideas: () => runIdeaJob({ force: true }) };
  if (!jobs[req.params.job]) return res.status(404).json({ error: "Unknown job" });
  res.json((await jobs[req.params.job]()) ?? null);
}));
