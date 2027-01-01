// Smoke test of what the installer ships, run with the BUNDLED Node on the build machine (Windows in CI):
//  1. local Whisper transcribes a recorded command,
//  2. the keyword spotter hears "JARVIS" on its own,
//  3. the bundled JARVIS server starts and answers.
// Usage: <desktop>/bundle/node/node[.exe] scripts/bundle-smoke.js
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.join(here, "..");
const app = path.join(desktop, "bundle", "server-app");
const require = createRequire(path.join(app, "package.json"));
const sherpa = require("sherpa-onnx-node");
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) failed++; };

// 1. On-device speech recognition (Parakeet TDT 0.6B v2)
const asr = path.join(desktop, "bundle", "asr");
const rec = await sherpa.OfflineRecognizer.createAsync({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: { transducer: { encoder: path.join(asr, "encoder.int8.onnx"), decoder: path.join(asr, "decoder.int8.onnx"), joiner: path.join(asr, "joiner.int8.onnx") }, tokens: path.join(asr, "tokens.txt"), modelType: "nemo_transducer", numThreads: 2, provider: "cpu", debug: 0 },
});
const w = sherpa.readWave(path.join(desktop, "..", "test", "fixtures", "command-48k.wav"));
const st = rec.createStream(); st.acceptWaveform({ sampleRate: w.sampleRate, samples: w.samples });
await rec.decodeAsync(st);
const text = rec.getResult(st).text;
check(`on-device speech recognition (Parakeet) on ${os.platform()}`, /call my mum/i.test(text), JSON.stringify(text));

// 2. Keyword spotter
const kd = path.join(desktop, "models", "kws");
const kws = new sherpa.KeywordSpotter({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: { transducer: { encoder: path.join(kd, "encoder.int8.onnx"), decoder: path.join(kd, "decoder.onnx"), joiner: path.join(kd, "joiner.int8.onnx") }, tokens: path.join(kd, "tokens.txt"), numThreads: 1, provider: "cpu", debug: 0 },
  keywordsFile: path.join(kd, "keywords.txt"),
});
const mic = sherpa.readWave(path.join(desktop, "test", "fixtures", "mic-jarvis-alone.wav"));
const ks = kws.createStream(); const hits = [];
for (let i = 0; i < mic.samples.length; i += 1280) {
  ks.acceptWaveform({ sampleRate: mic.sampleRate, samples: mic.samples.subarray(i, i + 1280) });
  while (kws.isReady(ks)) { kws.decode(ks); const r = kws.getResult(ks); if (r.keyword) { hits.push(r.keyword); kws.reset(ks); } }
}
check(`keyword spotter hears "JARVIS" on ${os.platform()}`, hits.includes("JARVIS"), hits.join(","));

// 3. Bundled server
const data = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-smoke-"));
const port = 47900 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(app, "server", "index.js")], {
  cwd: app, env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", JARVIS_DATA_DIR: data, JARVIS_ASR_DIR: asr, JARVIS_HOSTING: "laptop", NODE_ENV: "production", IDEAS_ENABLED: "false", JARVIS_SETUP_TOKEN: "SMOKE-1234" }, stdio: ["ignore", "pipe", "pipe"],
});
let srvLog = ""; srv.stdout.on("data", (d) => { srvLog += d; }); srv.stderr.on("data", (d) => { srvLog += d; });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { up = (await fetch(`http://127.0.0.1:${port}/api/health/ping`)).ok; } catch {} if (!up) await new Promise((r) => setTimeout(r, 250)); }
check(`bundled JARVIS server runs on ${os.platform()} (Node ${process.version})`, up);
// The SABLE workspaces and Trading Lab, read through the packaged server exactly as the app does (production mode,
// so a failure here shows the same generic error the user would see; the server log below gives the real cause).
if (up) {
  const base = `http://127.0.0.1:${port}`;
  let cookie = "";
  const call = async (p, { method = "GET", body } = {}) => {
    const r = await fetch(base + p, { method, headers: { "x-jarvis": "1", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130", ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    for (const c of r.headers.getSetCookie?.() || []) if (c.startsWith("jarvis_session=")) cookie = c.split(";")[0];
    const text = await r.text(); return { status: r.status, text };
  };
  const s = await call("/api/setup", { method: "POST", body: { code: "SMOKE-1234", password: "smoke test password 1", deviceName: "Smoke" } });
  check("bundled server: first-run setup", s.status === 201, `${s.status} ${s.text.slice(0, 120)}`);
  for (const p of ["/api/lab/meta", "/api/lab/items?workspace=business&status=draft,saved", "/api/lab/items?workspace=content&status=draft,saved", "/api/lab/items?workspace=game&status=draft,saved", "/api/lab/items?workspace=trading&status=saved", "/api/markets/watchlist", "/api/home"]) {
    const r = await call(p);
    check(`bundled server: GET ${p}`, r.status === 200, r.status === 200 ? "" : `${r.status} ${r.text.slice(0, 160)}`);
  }
  const c = await call("/api/lab/items", { method: "POST", body: { workspace: "business", title: "Smoke note", data: { summary: "x" } } });
  check("bundled server: save a workspace item", c.status === 201, c.status === 201 ? "" : `${c.status} ${c.text.slice(0, 160)}`);
  if (failed) console.log("---- bundled server log ----\n" + srvLog.split("\n").filter((l) => !/FIRST-RUN|┌|└|│/.test(l)).slice(-60).join("\n"));
}
srv.kill();
process.exit(failed ? 1 : 0);
