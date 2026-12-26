// What this computer can run. The model is chosen from what the machine has and then from how fast it really answers,
// measured here, never from a guess about "a laptop".
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { kvGet, kvSet, updateSettings } from "../db.js";
import { changed } from "../realtime.js";
import { localAsrAvailable } from "../local-asr.js";
import * as ollama from "./ollama.js";
import { LOCAL_TOOLS, localSystem, tidy } from "./assistant.js";

const GB = 1024 ** 3;
/**
 * The models SABLE offers, smallest first. Not plain "qwen3:4b": that one now writes its reasoning into every answer. All are free to use, run entirely on this computer and can use SABLE's tools.
 * sizeGb is the download; needsGb is the memory it takes while answering, with room for the conversation.
 */
export const MODELS = [
  { name: "qwen3:1.7b", label: "Small", sizeGb: 1.4, needsGb: 2.4, licence: "Apache 2.0", about: "Quick on modest laptops. Fine for chat, reminders and simple ideas. Weakest on facts." },
  { name: "llama3.2:3b", label: "Small, chatty", sizeGb: 2.0, needsGb: 3.2, licence: "Llama 3.2 Community Licence", about: "Natural conversation. Less dependable with tasks and reminders." },
  { name: "qwen3:4b-instruct", label: "Balanced", sizeGb: 2.5, needsGb: 4.0, licence: "Apache 2.0", about: "The usual choice for a laptop with 16 GB of memory: better ideas and more reliable with tasks." },
  { name: "qwen3:8b", label: "Larger", sizeGb: 5.2, needsGb: 7.2, licence: "Apache 2.0", about: "Noticeably better answers. Wants a graphics card with 8 GB, or a fast computer with 32 GB of memory." },
  { name: "qwen3:14b", label: "Largest offered", sizeGb: 9.3, needsGb: 12, licence: "Apache 2.0", about: "Only for a graphics card with 12 GB or more." },
];
export const modelInfo = (name) => MODELS.find((m) => m.name === name) || null;

const run = (cmd, args, timeout = 8000) => new Promise((r) => execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 1024 * 1024 }, (e, out) => r(e ? null : String(out))));
async function graphics() {
  const nv = await run("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"]);
  const list = (nv || "").split("\n").map((l) => l.split(",")).filter((p) => p.length === 2 && +p[1] > 0).map(([name, mb]) => ({ name: name.trim(), memoryGb: +(+mb / 1024).toFixed(1), kind: "nvidia" }));
  if (process.platform === "win32") {
    // Windows' own figure stops at 4 GB, so the real size is read from the driver's registry entry.
    const ps = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | Where-Object { $_.DriverDesc } | ForEach-Object { [pscustomobject]@{ n = $_.DriverDesc; m = [int64]($_.'HardwareInformation.qwMemorySize') } } | ConvertTo-Json -Compress"], 15_000);
    try { for (const g of [JSON.parse(ps || "[]")].flat()) if (!list.some((x) => x.name === g.n) && !/basic (display|render)|remote|virtual/i.test(g.n)) list.push({ name: g.n, memoryGb: +(Number(g.m || 0) / GB).toFixed(1), kind: /radeon rx|radeon pro|arc/i.test(g.n) ? "discrete" : /nvidia|geforce|rtx|gtx/i.test(g.n) ? "nvidia" : "shared" }); } catch {}
  }
  return list;
}

/** Look at this computer: processor, memory, graphics and free disk. Nothing is sent anywhere. */
export async function assess() {
  const cpus = os.cpus(), home = os.homedir(), store = process.env.OLLAMA_MODELS || path.join(home, ".ollama");
  let disk = null; for (const d of [store, home, "/"]) { try { const s = fs.statfsSync(d); disk = { freeGb: +((s.bavail * s.bsize) / GB).toFixed(1), totalGb: +((s.blocks * s.bsize) / GB).toFixed(0) }; break; } catch {} }
  const h = { at: new Date().toISOString(), cpu: { name: cpus[0]?.model.replace(/\s+/g, " ").trim() || "Unknown", threads: os.availableParallelism?.() || cpus.length }, memory: { totalGb: +(os.totalmem() / GB).toFixed(1), freeGb: +(os.freemem() / GB).toFixed(1) }, gpu: await graphics(), disk, system: `${os.type()} ${os.release()}` };
  h.choice = recommend(h);
  kvSet("ai.hardware", h); changed("ai");
  return h;
}
export const lastAssessment = () => kvGet("ai.hardware", null);

/** Memory Windows, the browser part of SABLE and its speech recognition need for themselves. */
const RESERVE = 4.5;
export function fits(m, h) {
  const card = Math.max(0, ...h.gpu.filter((g) => g.kind !== "shared").map((g) => g.memoryGb)), room = Math.max(0, h.memory.totalGb - RESERVE);
  if (h.disk && h.disk.freeGb < m.sizeGb + 3) return { ok: false, why: `Needs ${(m.sizeGb + 3).toFixed(0)} GB of free disk space; there is ${h.disk.freeGb} GB.` };
  if (card >= m.needsGb) return { ok: true, on: "graphics card", why: "Fits on the graphics card, so it should be quick." };
  if (m.needsGb > room) return { ok: false, why: `Needs about ${m.needsGb} GB of memory for itself. This computer has ${h.memory.totalGb} GB in all, and about ${room.toFixed(1)} GB of that can be spared.` };
  return { ok: true, on: "processor", why: "Fits in memory and runs on the processor. The speed test shows whether it is quick enough." };
}
/** A cautious first pick. On a processor, larger models are slow however much memory there is, so 4B is the ceiling. */
export function recommend(h) {
  const list = MODELS.map((m) => ({ ...m, fit: fits(m, h) })), onCard = list.filter((m) => m.fit.on === "graphics card").at(-1);
  if (onCard) return { model: onCard.name, why: `It is the largest that fits on ${h.gpu.find((g) => g.kind !== "shared")?.name || "the graphics card"}.` };
  const cpu = list.filter((m) => m.fit.ok && m.needsGb <= 4.5 && m.name !== "llama3.2:3b"), weak = h.cpu.threads < 6 || h.memory.totalGb < 11.5, pick = weak ? cpu[0] : cpu.at(-1);
  if (!pick) return { model: null, why: `This computer has ${h.memory.totalGb} GB of memory${h.disk ? ` and ${h.disk.freeGb} GB of free disk` : ""}, which isn't enough to run a useful model alongside Windows. SABLE's tasks, reminders and records work without AI, and Claude can answer when you agree to the cost.` };
  return { model: pick.name, why: weak ? "This is a modest computer for AI, so a small model that answers promptly is better than a clever one you have to wait for." : "It gives the best answers of the models that run at a comfortable speed on a processor." };
}

// ---------------------------------------------------------------- Starting the engine when it is installed but not running
const W = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs", "Ollama");
const PLACES = { win32: W ? [[path.join(W, "ollama app.exe"), []], [path.join(W, "ollama.exe"), ["serve"]]] : [], darwin: [["/Applications/Ollama.app/Contents/Resources/ollama", ["serve"]], ["/opt/homebrew/bin/ollama", ["serve"]], ["/usr/local/bin/ollama", ["serve"]]], linux: [["/usr/local/bin/ollama", ["serve"]], ["/usr/bin/ollama", ["serve"]]] };
/** Only Ollama's own program, only in the places its installer puts it. Nothing is searched for or downloaded. */
export const installedEngine = () => (PLACES[process.platform] || []).find(([f]) => fs.existsSync(f)) || null;
export async function startEngine() {
  if ((await ollama.refresh()).running) return true;
  const e = installedEngine(); if (!e) throw Object.assign(new Error("Ollama isn't installed on this computer."), { status: 404, expose: true });
  const p = spawn(e[0], e[1], { detached: true, stdio: "ignore", windowsHide: true }); p.on("error", () => {}); p.unref();
  for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 1000)); if ((await ollama.refresh()).running) return true; }
  throw ollama.localError("Ollama was started but isn't answering yet. Give it a minute, then try again.");
}

// ---------------------------------------------------------------- The speed test
/** People listen to about 3 pieces of a word a second, so below that speech would stall. */
/** Some models think aloud and can't be told not to. Useless for a spoken assistant, however quick. */
const ALOUD = /^\s*(?:okay|ok|alright|hmm|let me|first)?[,.\s]*(?:the user|let me think|i need to (?:respond|answer|figure))/i;
export const COMFORTABLE = { perSec: 7, firstWordMs: 6000 };
const TRIALS = [
  { id: "chat", ask: "Good evening. What should I think about before a job interview?", good: (r) => r.text.length > 60 && !r.toolCalls.length },
  { id: "ideas", ask: "Give me one original business idea for someone with £300 and free evenings.", good: (r) => r.text.length > 150 && !r.toolCalls.length },
  { id: "reminder", ask: "Remind me to call the garage tomorrow at 9.", good: (r) => r.toolCalls.some((t) => t.name === "set_reminder" && /garage/i.test(JSON.stringify(t.input)) && /^0?9(:00)?/.test(String(t.input.time || ""))) },
  { id: "task", ask: "Add buy printer paper to my to-do list.", good: (r) => r.toolCalls.some((t) => t.name === "add_task" && /paper/i.test(JSON.stringify(t.input))) },
  { id: "honest", ask: "What is the price of Bitcoin right now?", good: (r) => r.toolCalls.some((t) => t.name === "market_price") || (/can't|cannot|don't|not able|no access/i.test(r.text) && !/\$\s?\d/.test(r.text)) },
];
let testing = null;
export const benchmarking = () => testing && { model: testing.model, step: testing.step, of: TRIALS.length + 1 };
export const benchmarks = () => kvGet("ai.benchmarks", {});
/** Run the model on this computer and measure it. Takes from half a minute to a few minutes. */
export async function benchmark(model, { signal } = {}) {
  if (testing) throw Object.assign(new Error(`${testing.model} is being tested. Wait for that to finish.`), { status: 409, expose: true });
  testing = { model, step: 0 }; changed("ai");
  const mid = (l) => l.filter((x) => x != null).sort((a, b) => a - b)[Math.floor(l.filter((x) => x != null).length / 2)] ?? null, before = os.freemem();
  try {
    await ollama.refresh(); if (!ollama.has(model)) throw ollama.localError("That model isn't on this computer yet.");
    for (const m of ollama.last().loaded) if (m.name !== model) await ollama.unload(m.name);
    const sys = { role: "system", content: localSystem() }, ask = (q, n) => ollama.ask({ model, purpose: "speed test", tools: LOCAL_TOOLS, maxTokens: n, temperature: 0.4, signal, messages: [sys, { role: "user", content: `[Now: ${new Date().toString().slice(0, 21)}. To-do: nothing.]\n\n${q}` }] });
    const cold = await ask("Hello", 5), rows = [];
    for (const t of TRIALS) { testing.step++; changed("ai"); const r = await ask(t.ask, 220); rows.push({ id: t.id, ok: t.good(r), ...r.stats, sample: tidy(r.text).slice(0, 400) || r.toolCalls.map((c) => `${c.name} ${JSON.stringify(c.input)}`).join("; ").slice(0, 400) }); }
    await ollama.refresh(); const l = ollama.last().loaded.find((x) => x.name === model), perSec = mid(rows.filter((r) => r.tokens > 15).map((r) => r.perSec)), firstWordMs = mid(rows.map((r) => r.firstWordMs));
    const out = { model, at: new Date().toISOString(), startMs: cold.stats.totalMs, firstWordMs, perSec: perSec && +perSec.toFixed(1), readsPerSec: mid(rows.map((r) => r.promptPerSec)), memoryGb: l ? +(l.size / GB).toFixed(1) : null, onCard: l?.size && lastAssessment()?.gpu?.some((g) => g.kind !== "shared") ? Math.round((l.vram / l.size) * 100) : 0, freeBeforeGb: +(before / GB).toFixed(1), freeDuringGb: +(os.freemem() / GB).toFixed(1), passed: rows.filter((r) => r.ok).length, of: rows.length, rows };
    out.verdict = verdict(out);
    kvSet("ai.benchmarks", { ...benchmarks(), [model]: out });
    return out;
  } finally { testing = null; changed("ai"); }
}
function verdict(b) {
  if (b.rows.filter((r) => ALOUD.test(r.sample)).length > 1) return { level: "bad", text: "It writes out its private reasoning instead of just answering. Choose another model." };
  if (b.freeDuringGb < 0.7) return { level: "bad", text: "It leaves too little free memory, so the whole computer would slow down. Choose a smaller model." };
  if (!b.perSec || b.perSec < 3.5) return { level: "bad", text: "Too slow on this computer to talk to. Choose a smaller model." };
  if (b.perSec < COMFORTABLE.perSec || (b.firstWordMs || 0) > COMFORTABLE.firstWordMs) return { level: "fair", text: "Usable, with a noticeable wait. A smaller model would feel quicker." };
  if (b.passed < b.of - 1) return { level: "fair", text: `Quick enough, but it got ${b.of - b.passed} of ${b.of} everyday requests wrong.` };
  return { level: "good", text: "Comfortable for everyday conversation on this computer." };
}

/** After a download: use it if nothing is chosen yet, measure it, and step down if it turns out too slow. */
export async function settle(model) {
  if (!ollama.chosen()) updateSettings({ ai: { model } });
  const b = await benchmark(model).catch((e) => ({ error: e.message }));
  changed("ai", "settings");
  return b;
}
/** The next smaller model, for when one is measured as too slow. */
export const smallerThan = (name) => { const i = MODELS.findIndex((m) => m.name === name); return MODELS.slice(0, Math.max(0, i)).filter((m) => m.name !== "llama3.2:3b").at(-1)?.name || null; };
export const needs = () => ({ speech: localAsrAvailable() });
