// AI & costs: which engine answers, the local model, and permission to spend. Signed-in people only, like every /api
// route; agents have no tool that reaches any of this.
import express from "express";
import { config, CLAUDE_MODELS } from "../config.js";
import { db, getSettings, updateSettings } from "../db.js";
import { rateLimit } from "../security/ratelimit.js";
import { auditFromReq } from "../security/audit.js";
import { changed } from "../realtime.js";
import { localAsrAvailable } from "../local-asr.js";
import { localTtsAvailable } from "../local-tts.js";
import { speechProvider } from "../voice.js";
import * as usage from "../sable/usage.js";
import * as policy from "../ai/policy.js";
import * as ollama from "../ai/ollama.js";
import * as hw from "../ai/hardware.js";
import { warm } from "../ai/assistant.js";

export const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);

/** The short version, for the status bar. */
export function aiBrief() {
  const s = policy.aiSettings(), ready = ollama.ready(), claude = policy.claudeReady();
  const active = s.provider === "claude" ? (claude ? "claude" : "none") : ready ? "local" : "none";
  return { provider: s.provider, active, model: active === "claude" ? config.model : active === "local" ? ollama.chosen() : null, localReady: ready, localProblem: ready ? null : ollama.why(), claudeReady: claude, noCredit: !!policy.noCredit() };
}

const LAPTOP = config.hosting === "laptop";
/** Where each part of SABLE runs, and whether the computer has to be on for it. */
function places() {
  const voice = speechProvider(), paidVoice = policy.aiSettings().paidVoice, on = LAPTOP ? "This computer must be on" : "Runs on the server SABLE is installed on";
  return [
    ...policy.FEATURES.map((f) => ({ label: f.label, note: f.local ? f.note || "" : f.why, where: f.local ? "This computer" : "Claude (cloud)", cost: f.local ? "Free" : "Paid, asks first", needs: f.local ? "The computer that runs the local AI must be on" : `${on}, and the internet` })),
    { label: "Listening: speech to text", note: "", where: localAsrAvailable() ? "This computer" : paidVoice && config.openaiKey ? "OpenAI (cloud)" : "Not available here", cost: localAsrAvailable() ? "Free" : paidVoice && config.openaiKey ? "Paid" : "", needs: on },
    { label: "Speaking: SABLE's voice", note: "", where: ["elevenlabs", "openai"].includes(voice) ? `${voice === "openai" ? "OpenAI" : "ElevenLabs"} (cloud)` : localTtsAvailable() && voice === "piper" ? "This computer" : "The browser or Windows voice", cost: ["elevenlabs", "openai"].includes(voice) ? "Paid" : "Free", needs: on },
    { label: "Tasks, reminders, alarms, records and scheduled routines", note: "No AI is involved.", where: "SABLE's own database", cost: "Free", needs: on },
    { label: "Prices, weather, flights and maps", note: "", where: "Free public services", cost: "Free", needs: `${on}, and the internet` },
  ];
}

router.get("/api/ai", wrap(async (_req, res) => {
  await ollama.current(3000);
  const h = hw.lastAssessment(), b = hw.benchmarks(), s = policy.aiSettings(), L = ollama.last();
  res.json({
    ...aiBrief(), settings: s, hosting: LAPTOP ? "laptop" : "server", platform: process.platform,
    engine: { running: L.running, installed: L.running || !!hw.installedEngine(), version: L.version, problem: L.error, loaded: L.loaded, address: ollama.BASE },
    installed: L.models, hardware: h, speed: ollama.lastSpeed(), testing: hw.benchmarking(), download: ollama.pulling(),
    models: hw.MODELS.map((m) => ({ ...m, installed: ollama.has(m.name), fit: h ? hw.fits(m, h) : null, test: b[m.name] || null, recommended: h?.choice?.model === m.name })), otherTests: Object.values(b).filter((x) => !hw.modelInfo(x.model)),
    smaller: s.model && b[s.model]?.verdict?.level === "bad" ? hw.smallerThan(s.model) : null, claude: { ready: policy.claudeReady(), model: config.model, researchModel: config.researchModel, models: CLAUDE_MODELS.map((m) => { const p = usage.priceOf(m.id); return { ...m, inUsd: p.in, outUsd: p.out }; }), talkedPence: +usage.microsToPence(usage.chatToday()).toFixed(2), noCreditSince: policy.noCredit() },
    places: places(), answers: Object.fromEntries(db.prepare("SELECT provider, COUNT(*) AS n FROM api_calls WHERE provider IN ('local','anthropic') AND purpose LIKE 'chat%' AND ok = 1 AND at >= date('now','start of month') GROUP BY provider").all().map((r) => [r.provider, r.n])),
  });
}));
router.patch("/api/ai/settings", wrap(async (req, res) => {
  if ("model" in (req.body || {})) await ollama.refresh();
  const p = policy.saveSettings(req.body || {}, { deviceId: req.auth.deviceId });
  updateSettings({ ai: p }); changed("ai", "settings", "usage");
  if ("model" in p || "contextTokens" in p || p.keepReady) warm();
  res.json(getSettings().ai);
}));
const slow = rateLimit({ name: "ai-setup", limit: 30, windowMs: 10 * 60_000 });
router.post("/api/ai/hardware", slow, wrap(async (_req, res) => { await ollama.refresh(); res.json(await hw.assess()); }));
router.post("/api/ai/start", slow, wrap(async (_req, res) => { await hw.startEngine(); warm(); res.json({ ok: true }); }));
router.post("/api/ai/models", slow, wrap(async (req, res) => {
  const m = hw.modelInfo(String(req.body?.model || "")); if (!m) return res.status(400).json({ error: "Choose one of the listed models." });
  const h = hw.lastAssessment() || (await hw.assess()), f = hw.fits(m, h); if (!f.ok && req.body?.anyway !== true) return res.status(409).json({ error: f.why, code: "does_not_fit" });
  auditFromReq(req, "ai.model_download", { model: m.name });
  res.status(202).json(await ollama.download(m.name, { onDone: hw.settle }));
}));
router.post("/api/ai/models/stop", (_req, res) => res.json({ ok: ollama.stopDownload() }));
router.delete("/api/ai/models/:name", wrap(async (req, res) => {
  const name = String(req.params.name); if (!hw.modelInfo(name) || !ollama.has(name)) return res.status(404).json({ error: "SABLE only removes models it offers, and that one isn't here." });
  await ollama.removeModel(name); if (ollama.chosen() === name) updateSettings({ ai: { model: null } });
  auditFromReq(req, "ai.model_removed", { model: name }); changed("settings"); res.json({ ok: true });
}));
router.post("/api/ai/test", slow, wrap(async (req, res) => {
  const name = String(req.body?.model || ollama.chosen() || ""); await ollama.refresh();
  if (!ollama.has(name) || ollama.isCloudModel(name)) return res.status(404).json({ error: "That model isn't on this computer yet." });
  if (hw.benchmarking()) return res.status(409).json({ error: "A speed test is already running." });
  if (!hw.lastAssessment()) await hw.assess();
  hw.benchmark(name).catch(() => {}); res.status(202).json(hw.benchmarking());
}));

// ---------------------------------------------------------------- Permission to spend
router.post("/api/ai/permits/:id", wrap((req, res) => res.json(policy.decide(req.params.id, req.body?.decision, { deviceId: req.auth.deviceId }))));
