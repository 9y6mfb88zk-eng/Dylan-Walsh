import net from "node:net";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** A port nothing is using, so test files can run side by side. */
const freePort = () => new Promise((ok, no) => { const t = net.createServer().once("error", no).listen(0, "127.0.0.1", () => { const { port } = t.address(); t.close(() => ok(port)); }); });
/** Start the real backend against the mocks, in a fresh data directory. */
export async function startServer(mock, extraEnv = {}, port = 0) {
  port ||= await freePort();
  // A server left running on this port by an interrupted run would answer instead of the new one (with its own,
  // already set-up data), so refuse to start rather than test the wrong server.
  try { await fetch(`http://127.0.0.1:${port}/api/health/ping`, { signal: AbortSignal.timeout(1500) }); throw new Error(`port ${port} is already in use by another server (a SABLE left over from an interrupted test run?)`); } catch (e) { if (/already in use/.test(e.message)) throw e; }
  const dataDir = extraEnv.JARVIS_DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-test-"));
  const proc = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(ROOT, "server/index.js")], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, PORT: String(port), JARVIS_DATA_DIR: dataDir, JARVIS_SETUP_TOKEN: "SETUP-1234", IDEAS_ENABLED: "false", REMINDER_POLL_SECONDS: "1", ...mock.env, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  proc.stdout.on("data", (d) => { out += d; if (process.env.DEBUG) process.stdout.write(d); });
  proc.stderr.on("data", (d) => { out += d; if (process.env.DEBUG) process.stderr.write(d); });
  const base = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 80 && proc.exitCode === null; i++) { try { if ((await fetch(base + "/api/health/ping")).ok) { up = true; break; } } catch {} await sleep(100); }
  // A server that crashed on start must fail the test run loudly, not leave it waiting forever.
  if (!up) { if (proc.exitCode === null) proc.kill(); throw new Error(`SABLE server didn't start (exit ${proc.exitCode}):\n${out.slice(-3000)}`); }
  const stop = () => new Promise((r) => { if (proc.exitCode !== null || proc.signalCode) return r(); proc.once("exit", r); proc.kill(); });
  return { proc, base, dataDir, port, output: () => out, stop };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A simple cookie-keeping API client, like one device. */
export class Device {
  static paid = true;
  constructor(base, ua = "Mozilla/5.0 (Windows NT 10.0) Chrome/130") { this.base = base; this.ua = ua; this.cookie = ""; }
  async call(p, { method = "GET", body, raw, headers = {}, csrf = true } = {}) {
    const res = await fetch(this.base + p, {
      method, redirect: "manual",
      headers: { "user-agent": this.ua, ...(body ? { "content-type": "application/json" } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...(csrf && method !== "GET" ? { "x-jarvis": "1" } : {}), ...headers },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
    const sc = res.headers.getSetCookie?.() || [];
    for (const c of sc) { const v = c.split(";")[0]; if (v.startsWith("jarvis_session=")) this.cookie = v.endsWith("=") ? "" : v; }
    const ct = res.headers.get("content-type") || "";
    // Most of these tests are about what Claude is asked to do, so their owner chooses Claude and sets the amounts below
    // which SABLE needn't ask, through the same settings a person would use. Tests of asking set Device.paid = false.
    if (p === "/api/setup" && res.status === 201 && Device.paid) await this.call("/api/ai/settings", { method: "PATCH", body: { provider: "claude", askAbovePence: 500, scheduledWithoutAsking: true, paidVoice: true } });
    return { status: res.status, headers: res.headers, data: ct.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  }
  ws() {
    const ws = new WebSocket(this.base.replace("http", "ws") + "/ws", { headers: { cookie: this.cookie, "user-agent": this.ua } });
    ws.messages = [];
    ws.on("message", (d) => ws.messages.push(JSON.parse(d)));
    return new Promise((resolve, reject) => { ws.once("open", () => resolve(ws)); ws.once("error", reject); ws.once("unexpected-response", (_r, res) => reject(new Error(`ws ${res.statusCode}`))); });
  }
}

export async function waitFor(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(50); }
  return null;
}
