// The local AI engine: a small client for Ollama running on this same computer. Nothing here costs money or leaves the
// machine. Two rules keep that true: only a loopback address is ever used, and models that Ollama would run on its own
// (paid) cloud service are refused.
import { kvGet, kvSet, getSettings } from "../db.js";
import { recordApiCall } from "../services/diagnostics.js";
import { changed } from "../realtime.js";

const DEFAULT_URL = "http://127.0.0.1:11434";
function loopback(raw) {
  try { const u = new URL(raw || DEFAULT_URL); if (u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) return u.origin; } catch {}
  console.warn("[local ai] SABLE_LOCAL_AI_URL must be a plain http address on this computer; using the usual one instead.");
  return DEFAULT_URL;
}
export const BASE = loopback(process.env.SABLE_LOCAL_AI_URL);

export const localError = (message, extra = {}) => Object.assign(new Error(message), { status: 503, expose: true, code: "local_unavailable", ...extra });
/** Ollama can also run models on its own servers. Those aren't local, so SABLE never uses them. */
export const isCloudModel = (m) => /[:-]cloud$/i.test(m?.name || m?.model || String(m || "")) || !!m?.remote_host || !!m?.remote_model;
/** "qwen3:4b-instruct" and "qwen3:4b-instruct-q4_K_M" are different; "llama3.2" means "llama3.2:latest". */
const same = (a, b) => (a.includes(":") ? a : `${a}:latest`) === (b.includes(":") ? b : `${b}:latest`);

/** A connection kept open from before can be dead (the engine restarted). That isn't "not running", so try once more. */
async function reach(url, o) {
  try { return await fetch(url, o); }
  catch (e) { if (o.signal?.aborted || !/UND_ERR_SOCKET|ECONNRESET|EPIPE/.test(e.cause?.code || "")) throw e; return fetch(url, o); }
}
async function call(path, { method = "GET", body, signal, timeout = 5000 } = {}) {
  let r;
  try { r = await reach(BASE + path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) }); }
  catch (e) { if (signal?.aborted) throw e; throw localError(e.name === "TimeoutError" ? "The AI on this computer took too long to answer." : "The AI on this computer isn't running."); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw localError(plain(j.error || `it answered with error ${r.status}`), { http: r.status }); }
  return r;
}
function plain(m) {
  m = String(m);
  if (/requires more system memory|out of memory|insufficient memory|unable to allocate/i.test(m)) return "This computer hasn't enough free memory for the chosen local model. Close something, or choose a smaller model in AI & costs.";
  if (/not found/i.test(m)) return "The chosen local model isn't on this computer. Download it in AI & costs.";
  if (/does not support tools/i.test(m)) return "The chosen local model can't use SABLE's tools. Choose another in AI & costs.";
  return `The AI on this computer had a problem: ${m.slice(0, 200)}`;
}

// ---------------------------------------------------------------- What is there
let state = { checkedAt: 0, running: false, version: null, models: [], loaded: [], error: null };
let checking = null;
/** Look at the engine again. Cheap (three requests to this computer), and shared by everyone who asks at once. */
export function refresh() {
  return checking ||= (async () => {
    const was = `${state.running}${state.models.map((m) => m.name)}`;
    try {
      const v = await (await call("/api/version", { timeout: 2500 })).json(), tags = await (await call("/api/tags")).json(), ps = await call("/api/ps").then((r) => r.json()).catch(() => ({}));
      state = { checkedAt: Date.now(), running: true, version: String(v.version || ""), error: null,
        models: (tags.models || []).filter((m) => !isCloudModel(m)).map((m) => ({ name: m.name || m.model, size: m.size, params: m.details?.parameter_size, quant: m.details?.quantization_level, family: m.details?.family })),
        loaded: (ps.models || []).map((m) => ({ name: m.name || m.model, size: m.size, vram: m.size_vram || 0, until: m.expires_at })) };
    } catch (e) { state = { checkedAt: Date.now(), running: false, version: null, models: [], loaded: [], error: e.message }; }
    if (was !== `${state.running}${state.models.map((m) => m.name)}`) changed("ai");
    return state;
  })().finally(() => { checking = null; });
}
/** The engine's state, looked at again if it is more than a few seconds old. */
export const current = async (maxAge = 5000) => (Date.now() - state.checkedAt > maxAge ? refresh() : state);
export const last = () => state;
export const has = (name) => !!name && state.models.some((m) => same(m.name, name));
/** The model in use: the one the user chose, and only that one, so a surprise model never answers. */
export const chosen = () => getSettings().ai.model || null;
export const ready = () => state.running && !isCloudModel(chosen()) && has(chosen());
export function why() {
  if (!state.running) return "The AI on this computer isn't running.";
  if (!chosen()) return "No local model has been chosen yet.";
  if (!has(chosen())) return `The local model ${chosen()} isn't on this computer.`;
  return null;
}

// ---------------------------------------------------------------- Asking it something
export const contextSize = () => getSettings().ai.contextTokens || 8192;
const KEEP = () => (getSettings().ai.keepReady === false ? "2m" : "45m");
const num = (n) => (Number.isFinite(n) ? n : 0);

/**
 * One request to the local model. onText gets the words as they arrive.
 * Returns { text, toolCalls, stats }, where stats are the engine's own measurements.
 */
export async function ask({ model = chosen(), messages, tools, format, purpose = "chat", signal, onText, maxTokens = 800, temperature = 0.6, ctx = contextSize(), first = 180_000 } = {}) {
  if (!model) throw localError("No local model has been chosen yet. Choose one in AI & costs.");
  if (isCloudModel(model)) throw localError("That model runs on Ollama's servers, not on this computer, so SABLE won't use it.");
  const t0 = performance.now();
  let text = "", toolCalls = [], end = null, firstAt = null, thinking = false;
  // The time limit covers silence, not the whole answer: a slow computer may take minutes over a long one.
  const quiet = new AbortController(); let timer = setTimeout(() => quiet.abort(), first);
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => quiet.abort(), 60_000); };
  try {
    let r;
    try {
      r = await reach(`${BASE}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, signal: signal ? AbortSignal.any([signal, quiet.signal]) : quiet.signal,
        body: JSON.stringify({ model, messages, ...(tools?.length ? { tools } : {}), ...(format ? { format } : {}), stream: true, think: false, keep_alive: KEEP(), options: { num_ctx: ctx, num_predict: maxTokens, temperature } }) });
    } catch (e) { if (signal?.aborted) throw e; throw localError(quiet.signal.aborted ? "The AI on this computer took too long to start answering." : "The AI on this computer isn't running."); }
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw localError(plain(j.error || `error ${r.status}`)); }
    const dec = new TextDecoder(); let buf = "";
    const line = (l) => {
      if (!l.trim()) return;
      const j = JSON.parse(l);
      if (j.error) throw localError(plain(j.error));
      for (const t of j.message?.tool_calls || []) if (t.function?.name) toolCalls.push({ name: String(t.function.name), input: typeof t.function.arguments === "string" ? safeJson(t.function.arguments) : t.function.arguments || {} });
      let d = j.message?.content || "";
      // Some models write their working between <think> tags even when asked not to. It isn't part of the answer.
      if (d.includes("<think>")) { thinking = true; d = d.replace(/<think>[\s\S]*$/, ""); }
      if (thinking) { const i = d.indexOf("</think>"); if (i >= 0) { thinking = false; d = d.slice(i + 8); } else d = ""; }
      if (d) { firstAt ??= performance.now(); text += d; onText?.(d); }
      if (j.done) end = j;
    };
    try {
      for await (const chunk of r.body) { alive(); buf += dec.decode(chunk, { stream: true }); let i; while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }
      line(buf);
    } catch (e) { if (signal?.aborted || e.code) throw e; throw localError(quiet.signal.aborted ? "The AI on this computer stopped answering." : "The AI on this computer stopped in the middle of its answer."); }
    if (!end) throw localError("The AI on this computer stopped in the middle of its answer.");
    const ns = 1e9, stats = {
      firstWordMs: firstAt == null ? null : Math.round(firstAt - t0), totalMs: Math.round(performance.now() - t0), loadMs: Math.round(num(end.load_duration) / 1e6),
      promptTokens: num(end.prompt_eval_count), promptPerSec: end.prompt_eval_duration ? end.prompt_eval_count / (end.prompt_eval_duration / ns) : null,
      tokens: num(end.eval_count), perSec: end.eval_duration ? end.eval_count / (end.eval_duration / ns) : null, stop: end.done_reason || "stop",
    };
    recordApiCall({ provider: "local", model, purpose, latencyMs: stats.totalMs, ok: true });
    return { text: text.trim(), toolCalls, stats };
  } catch (e) {
    if (!signal?.aborted) recordApiCall({ provider: "local", model, purpose, latencyMs: performance.now() - t0, ok: false, error: e.message });
    if (e.code === "local_unavailable") state.checkedAt = 0;
    throw e;
  } finally { clearTimeout(timer); }
}
const safeJson = (s) => { try { return JSON.parse(s); } catch { return {}; } };

// ---------------------------------------------------------------- Models: download, remove, free the memory
let pull = null;            // { model, status, done, total, startedAt, error }
export const pulling = () => pull && { ...pull, ac: undefined };
/** Download a model. The caller has already checked it is one SABLE offers. */
export async function download(model, { onDone } = {}) {
  if (pull && !pull.finished) throw Object.assign(new Error(`${pull.model} is still downloading.`), { status: 409, expose: true });
  const s = await refresh(); if (!s.running) throw localError("The AI engine isn't running, so nothing can be downloaded yet.");
  const ac = new AbortController(), parts = new Map(); let told = 0;
  pull = { model, status: "Starting", done: 0, total: 0, startedAt: Date.now(), error: null, finished: false, ac };
  const p = pull;
  (async () => {
    try {
      const r = await fetch(`${BASE}/api/pull`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model, stream: true }), signal: ac.signal });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `error ${r.status}`);
      const dec = new TextDecoder(); let buf = "", ok = false;
      const line = (l) => {
        if (!l.trim()) return; const j = JSON.parse(l); if (j.error) throw new Error(j.error);
        if (j.digest && j.total) { parts.set(j.digest, [j.completed || 0, j.total]); p.done = [...parts.values()].reduce((n, x) => n + x[0], 0); p.total = [...parts.values()].reduce((n, x) => n + x[1], 0); }
        p.status = /^pulling/.test(j.status || "") ? "Downloading" : /verif/i.test(j.status || "") ? "Checking" : /success/i.test(j.status || "") ? "Finished" : p.status; ok ||= j.status === "success";
        if (Date.now() - told > 1000) { told = Date.now(); changed("ai"); }
      };
      for await (const c of r.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }
      line(buf);
      if (!ok) throw new Error("the download stopped early");
      Object.assign(p, { finished: true, status: "Finished" });
    } catch (e) { Object.assign(p, { finished: true, status: ac.signal.aborted ? "Stopped" : "Failed", error: ac.signal.aborted ? "You stopped the download. What was fetched is kept, so it can carry on later." : `The download failed: ${String(e.message).slice(0, 200)}` }); }
    await refresh(); changed("ai");
    if (!p.error) await Promise.resolve(onDone?.(model)).catch(() => {});
  })();
  return pulling();
}
export const stopDownload = () => { if (!pull || pull.finished) return false; pull.ac.abort(); return true; };
export async function removeModel(name) { await call("/api/delete", { method: "DELETE", body: { model: name }, timeout: 30_000 }); await refresh(); changed("ai"); return true; }
/** Take a model out of memory straight away. */
export const unload = (name) => call("/api/generate", { method: "POST", body: { model: name, keep_alive: 0 }, timeout: 15_000 }).then(() => refresh()).catch(() => {});

export const noteSpeed = (model, stats) => { if (stats?.perSec && stats.tokens > 15) kvSet("ai.lastSpeed", { model, perSec: +stats.perSec.toFixed(1), firstWordMs: stats.firstWordMs, at: new Date().toISOString() }); };
export const lastSpeed = () => { const s = kvGet("ai.lastSpeed"); return s && s.model === chosen() ? s : null; };
