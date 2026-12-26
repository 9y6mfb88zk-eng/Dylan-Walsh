import express from "express";
import fs from "node:fs";
// The app version, also when the server was started directly with node (not through npm or the Windows app).
const PKG_VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version || ""; } catch { return ""; } })();
import path from "node:path";
import QRCode from "qrcode";
import { startWorker, stopWorker } from "../sable/worker.js";
import { config, publicBase } from "../config.js";
import { speechProvider, speechProviders } from "../voice.js";
import * as auth from "../security/auth.js";
import { auditFromReq, recentAudit } from "../security/audit.js";
import { vapidPublicKey } from "../push.js";
import { brainReady } from "../brain.js";
import { aiSettings } from "../ai/policy.js";
import { aiBrief } from "./ai.js";
import { localAsrAvailable } from "../local-asr.js";
import { getSettings } from "../db.js";
import * as realtime from "../realtime.js";

export const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Public: what the app needs before sign-in, plus account state after. */
router.get("/api/session", (req, res) => {
  const base = { setupComplete: auth.isSetupComplete(), signedIn: !!req.auth };
  if (!req.auth) return res.json(base);
  res.json({
    ...base,
    device: { id: req.auth.deviceId, name: req.auth.deviceName, kind: req.auth.kind },
    brain: brainReady(), model: config.model, ai: aiBrief(), tts: speechProvider(), ttsProviders: speechProviders(), stt: (!!config.openaiKey && aiSettings().paidVoice) || localAsrAvailable(), sttLocal: localAsrAvailable(), webSearch: config.webSearch,
    vapidPublicKey, userName: config.userName, settings: getSettings(),
    publicUrl: publicBase(req), env: config.env, hosting: config.hosting,
    version: process.env.JARVIS_VERSION || process.env.npm_package_version || PKG_VERSION,
  });
});

router.post("/api/setup", wrap(async (req, res) => {
  const { token, device } = auth.createOwner({ password: req.body?.password, code: req.body?.code, deviceName: req.body?.deviceName, ua: req.get("user-agent") || "", ip: req.ip });
  auth.setSessionCookie(req, res, token);
  res.status(201).json({ ok: true, device, token: req.body?.wantToken ? token : undefined });
}));

router.post("/api/login", wrap(async (req, res) => {
  const { token, device } = auth.login({ username: req.body?.username, password: req.body?.password, deviceName: req.body?.deviceName, ua: req.get("user-agent") || "", ip: req.ip });
  auth.setSessionCookie(req, res, token);
  res.json({ ok: true, device, token: req.body?.wantToken ? token : undefined });
}));

router.post("/api/pair/redeem", wrap(async (req, res) => {
  const { token, device } = auth.redeemPairing({ code: req.body?.code, shortCode: req.body?.shortCode, deviceName: req.body?.deviceName, ua: req.get("user-agent") || "", ip: req.ip });
  auth.setSessionCookie(req, res, token);
  res.json({ ok: true, device, token: req.body?.wantToken ? token : undefined });
}));

router.post("/api/recover", wrap(async (req, res) => {
  const { token, device } = auth.recover({ code: req.body?.code, password: req.body?.password, ua: req.get("user-agent") || "", ip: req.ip });
  realtime.closeDevices?.();
  auth.setSessionCookie(req, res, token);
  res.json({ ok: true, device });
}));

// ---------------- Everything below needs a session
router.use("/api", (req, res, next) => (["/api/session", "/api/setup", "/api/login", "/api/pair/redeem", "/api/recover", "/api/health/ping"].includes(req.path) ? next() : auth.requireAuth(req, res, next)));

router.post("/api/logout", (req, res) => {
  if (req.auth?.token) auth.revokeToken(req.auth.token);
  realtime.closeDevices?.((id) => id === req.auth.deviceId);
  auditFromReq(req, "logout");
  auth.clearSessionCookie(res);
  res.json({ ok: true });
});

router.post("/api/pair/create", wrap(async (req, res) => {
  const p = auth.createPairing(req.auth.deviceId);
  const url = `${publicBase(req)}/pair#${p.code}`;
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1a0b2e", light: "#ffffff" } });
  res.json({ url, shortCode: p.shortCode, expiresAt: p.expiresAt, qrSvg });
}));

router.get("/api/devices", (req, res) => { const live = new Set(realtime.connectedDevices()); res.json(auth.listDevices().map((d) => ({ ...d, current: d.id === req.auth.deviceId, online: live.has(d.id) }))); });
router.patch("/api/devices/:id", (req, res) => { auth.renameDevice(req.params.id, req.body?.name || "Device"); auditFromReq(req, "device.renamed", { target: req.params.id }); res.json({ ok: true }); });
router.delete("/api/devices/:id", (req, res) => {
  const ok = auth.revokeDevice(req.params.id);
  auditFromReq(req, "device.revoked", { target: req.params.id });
  realtime.closeDevices?.((id) => id === req.params.id);
  if (req.params.id === req.auth.deviceId) auth.clearSessionCookie(res);
  res.json({ ok });
});
router.post("/api/password", wrap(async (req, res) => {
  auth.changePassword(req.auth.userId, req.body?.current, req.body?.next, req.auth.deviceId);
  realtime.closeDevices?.((id) => id !== req.auth.deviceId);
  auditFromReq(req, "password.changed");
  res.json({ ok: true });
}));
router.get("/api/recovery-codes", (req, res) => res.json({ left: auth.recoveryCodesLeft(req.auth.userId) }));
router.post("/api/recovery-codes", wrap(async (req, res) => {
  const codes = auth.createRecoveryCodes(req.auth.userId, req.body?.password);
  auditFromReq(req, "recovery.codes_created");
  res.status(201).json({ codes });
}));
router.post("/api/account/delete", wrap(async (req, res) => {
  if (req.body?.confirm !== "DELETE MY ACCOUNT") return res.status(400).json({ error: "Type DELETE MY ACCOUNT to confirm." });
  stopWorker();                                  // agents must not write into a database that is being emptied
  try { auth.deleteAccount(req.auth.userId, req.body?.password); } catch (e) { startWorker(); throw e; }
  // Everything SABLE keeps beside the database: files, backups, the copy set aside by a restore, and saved map pictures (they show where you looked).
  for (const d of ["studio", "documents", "sounds", "backups", "tiles", "cache", ...fs.readdirSync(config.dataDir).filter((f) => /^jarvis\.db\.before-restore-/.test(f))]) fs.rmSync(path.join(config.dataDir, d), { recursive: true, force: true });
  realtime.closeDevices?.();
  auth.clearSessionCookie(res);
  startWorker();
  res.json({ ok: true, setupCode: config.setupToken ? null : auth.setupCode() });
}));
router.get("/api/audit", (req, res) => res.json(recentAudit(Math.max(1, Math.min(Math.round(Number(req.query.limit)) || 100, 500)))));
