import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config, isProd, applyModels } from "./config.js";
import { dbProblem, getSettings } from "./db.js";
import { authenticate, csrf, isSetupComplete, setupCode } from "./security/auth.js";
import { rateLimit } from "./security/ratelimit.js";
import { attachRealtime, closeRealtime } from "./realtime.js";
import { router as authRoutes } from "./routes/auth.js";
import { router as coreRoutes } from "./routes/core.js";
import { router as financeRoutes, callback as monzoCallback } from "./routes/finance.js";
import { router as calendarRoutes, callback as googleCallback } from "./routes/calendar.js";
import { router as upgradeRoutes } from "./routes/upgrade.js";
import { router as globalopsRoutes } from "./routes/globalops.js";
import { router as opsRoutes } from "./routes/ops.js";
import { router as sableRoutes, publicRouter as siteRoutes } from "./routes/sable.js";
import { startWorker, stopWorker } from "./sable/worker.js";
import { startMarketRefresh } from "./sable/trading.js";
import { closeLostWork } from "./sable/service.js";
import { logError } from "./services/diagnostics.js";
import { startScheduler } from "./scheduler.js";
import { withUsageContext } from "./sable/usage.js";
import { permitContext, claudeReady, aiSettings } from "./ai/policy.js";
import { router as aiRoutes } from "./routes/ai.js";
import * as ollama from "./ai/ollama.js";
import { installedEngine, startEngine } from "./ai/hardware.js";
import { warm } from "./ai/assistant.js";
import { preloadLocalAsr, localAsrAvailable } from "./local-asr.js";
import { speechProvider } from "./voice.js";
import { isLocalVoice, warmLocalTts } from "./local-tts.js";
import { demoAllowed } from "./finance/service.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

// ---------------- Security headers
app.use((req, res, next) => {
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "same-origin");
  res.setHeader("x-frame-options", "DENY");
  res.setHeader("permissions-policy", "camera=(self), microphone=(self), geolocation=(self)");
  res.setHeader("content-security-policy", [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    // Images: Wikimedia (dossier pictures with their licence) and Windy webcam previews. Frames: only the official
    // YouTube (privacy-enhanced) and Windy timelapse players, for public webcams that permit embedding.
    "img-src 'self' data: blob: https://upload.wikimedia.org https://imgproxy.windy.com https://images-webcams.windy.com",
    "frame-src 'self' https://www.youtube-nocookie.com https://webcams.windy.com",
    "media-src 'self' blob:", "connect-src 'self' ws: wss:", "worker-src 'self' blob:", "font-src 'self' data:",
    "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
  ].join("; "));
  if (req.secure) res.setHeader("strict-transport-security", "max-age=31536000; includeSubDomains");
  next();
});
app.get("/api/health/ping", (_req, res) => res.json({ ok: true }));

app.use(siteRoutes);                                    // generated sites: no sign-in, no cookies, their own sandboxed origin
// Two routes take larger bodies and parse them themselves.
const json = express.json({ limit: "200kb" });
app.use((req, res, next) => (/^\/api\/studio\/\d+\/files$/.test(req.path) ? next() : json(req, res, next)));
app.use(authenticate);
app.use("/api", csrf);
app.use("/api", rateLimit({ name: "api", limit: 600, windowMs: 60_000 }));

app.use(permitContext(withUsageContext));             // which request this is, and any permission to spend that came with it

app.use(monzoCallback);
app.use(googleCallback);
app.use(authRoutes);
app.use(coreRoutes);
app.use(financeRoutes);
app.use(calendarRoutes);
app.use(upgradeRoutes);
app.use(globalopsRoutes);
app.use(opsRoutes);
app.use(sableRoutes);
app.use(aiRoutes);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, req, res, _next) => {
  const data = dbProblem(err);                          // a full disk or a locked database: say so, since the user can put it right
  if (data) err = Object.assign(new Error(data.message, { cause: err }), { status: data.status, expose: true });
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : err.type === "entity.too.large" ? 413 : 500;
  // Its own message quotes what was sent, which can be a password.
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "SABLE couldn't read that request." });
  if (status >= 500) { console.error("[error]", err); logError("http", err.message, { path: req.path, method: req.method, status }); }
  // Deliberate, user-facing errors (err.expose) always show their message; unexpected ones are hidden in production.
  res.status(status).json({ ...(err.request ? { request: err.request } : {}), error: status >= 500 && isProd && !err.expose ? "Something unexpected went wrong in SABLE. Details are in the server log." : err.message || "Internal error", code: err.code });
});

// ---------------- Static PWA
app.use(express.static(path.join(here, "..", "public"), {
  setHeaders(res, file) {
    if (file.endsWith("sw.js")) { res.setHeader("cache-control", "no-cache"); res.setHeader("service-worker-allowed", "/"); }
    if (file.endsWith(".webmanifest")) res.setHeader("content-type", "application/manifest+json");
  },
}));
app.get(/^\/(?!api\/|ws|site\/|preview\/).*/, (_req, res) => res.sendFile(path.join(here, "..", "public", "index.html")));

export const server = http.createServer(app);
attachRealtime(server);

if (isProd && demoAllowed()) console.warn("[config] Demo finance requested but refused in production.");
let stop = () => {};
/** Background work begins only once the port is ours, so a second copy of SABLE can't disturb the first one's tasks. */
function startWork() {
  stop = startScheduler();
  closeLostWork();
  startWorker();
  startMarketRefresh();
  // The free AI on this computer: find it, and have it ready before the first question. Looked at again every minute.
  ollama.refresh().then(async (s) => {
    // Installed, wanted, but not running: start it, so the assistant is there when SABLE is.
    if (!s.running && !process.env.SABLE_LOCAL_AI_URL && ollama.chosen() && aiSettings().provider !== "claude" && installedEngine()) await startEngine().catch((e) => console.warn(`[local ai] ${e.message}`));
    warm();
  });
  setInterval(() => ollama.refresh(), 60_000).unref();
  preloadLocalAsr();
  // The local voice loads in the background when it is the voice in use, so the first reply isn't delayed.
  if (isLocalVoice(speechProvider())) warmLocalTts(speechProvider());
}
server.on("error", (e) => {
  const why = e.code === "EADDRINUSE" ? `Another program is already using port ${config.port}. SABLE may be open already. If it isn't, restart the computer, or choose another port with PORT.` : e.code === "EACCES" ? `This computer doesn't allow SABLE to use port ${config.port}. Choose another port with PORT.` : e.message;
  fs.writeSync(2, `\nSABLE can't start: ${why}\n  Nothing has been changed. (${e.message})\n\n`);
  process.exit(1);
});
applyModels(getSettings().ai);
server.listen(config.port, config.host, () => {
  console.log(`SABLE backend listening on http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${config.port} (${config.env}, ${config.hosting})`);
  console.log(`  AI: ${aiSettings().provider} (Claude ${claudeReady() ? `${config.model}, asks first` : "not set up"}) · voice: ${speechProvider() || "browser"} · speech: ${localAsrAvailable() ? "local Whisper" : config.openaiKey ? "OpenAI Whisper" : "off"} · Monzo: ${config.monzoClientId ? "configured" : "not configured"} · Google: ${config.googleClientId ? "configured" : "not configured"}`);
  if (!isSetupComplete()) {
    console.log("\n  ┌──────────────────────────────────────────────────────────┐");
    console.log(`  │  FIRST-RUN SETUP CODE: ${setupCode().padEnd(34)}│`);
    console.log("  │  Open SABLE in your browser and enter this code.        │");
    console.log("  └──────────────────────────────────────────────────────────┘\n");
  }
  if (!config.publicUrl && config.hosting !== "laptop") console.log("  PUBLIC_URL not set: OAuth redirects and pairing links will use the request's own address.");
  startWork();
});
process.on("unhandledRejection", (e) => { console.error("[unhandledRejection]", e); logError("process", e?.message || String(e)); });
let closing = false;
const shutDown = () => {
  if (closing) return; closing = true;
  stop(); stopWorker(); closeRealtime();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
};
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, shutDown);
// Started by the Windows app: its end of this pipe closes when it asks SABLE to stop, and also if it crashes, so a server is
// never left running on its own with a second one opened beside it.
if (process.env.SABLE_APP_PIPE === "1") process.stdin.on("end", shutDown).on("close", shutDown).on("error", shutDown).resume();
