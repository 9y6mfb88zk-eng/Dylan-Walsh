// SABLE start-up: darkness, a blue light, the core forming, light trails, the name, then what is really happening, and
// through glass into the Command Centre.
// The five lines on screen each stand for real checks (server checks via /api/boot, device checks here) and show their
// real results; there is no percentage, because nobody knows how long a network answer will take. The Command Centre is
// built underneath at the same time. It opens as soon as what it needs is ready; anything slower carries on behind it.
import { api } from "./api.js";
import * as sync from "./sync.js";
import { sounds } from "./sounds.js";
import { esc } from "./util.js";

export const STARTUP_DEFAULTS = { screen: "cinematic", skipAnimation: false, sound: true, volume: 0.6, silent: false, reducedAudio: false, autoOpen: true, fullDiagnostics: false };
/** The sequence, in milliseconds from the first frame. Opening waits for the name to have appeared, and never longer. */
const INTRO = 2300, GLASS = 750, ESSENTIAL = ["runtime", "database", "storage"];
const GOOD = ["operational", "connected"], LIMITED = ["degraded", "permission_required", "initialising"], BAD = ["failed", "offline"];
const WORD = { operational: "Working", connected: "Connected", degraded: "Limited", not_configured: "Not set up", permission_required: "Needs permission", offline: "Offline", failed: "Failed", initialising: "Starting", pending: "Checking" };
const light = (s) => (GOOD.includes(s) ? "ok" : s === "not_configured" ? "off" : BAD.includes(s) ? "bad" : s === "pending" ? "pending" : "warn");
const tone = (s) => (GOOD.includes(s) ? "ok" : BAD.includes(s) ? "bad" : s === "not_configured" ? null : "warn");
// A timeout that can't be fooled by a frozen page: if the timer itself fires late (the page was busy, e.g. a GPU
// driver compiling shaders), answers that already arrived get a moment to be processed before anything is failed.
const timeout = (p, ms, label) => {
  const start = performance.now();
  let timer;
  const expire = new Promise((_, rej) => {
    const fire = (graceUsed) => {
      const late = performance.now() - start - ms;
      if (late > 400 && !graceUsed) { timer = setTimeout(() => fire(true), 1500); return; }
      rej(Object.assign(new Error(`${label} didn't respond within ${Math.round(ms / 1000)} s`), { code: "timeout" }));
    };
    timer = setTimeout(() => fire(false), ms);
  });
  return Promise.race([p.finally?.(() => clearTimeout(timer)) ?? p, expire]);
};

// ---------------------------------------------------------------- Device-side checks (this computer / browser)
async function checkMicrophone(ctx) {
  if (ctx.desktop) {
    const st = ctx.agent || (await timeout(ctx.desktop.getStatus(), 4000, "The Windows audio service").catch(() => null));
    if (!st) return { status: "degraded", detail: "the Windows audio service isn't reporting yet" };
    if (st.muted) return { status: "degraded", detail: "microphone available · muted by you" };
    if (st.wakeWord === "listening") return { status: "operational", detail: `available · permission granted · listening for “Hey JARVIS”${st.mic ? ` · ${st.mic}` : ""}` };
    if (/denied|permission/i.test(st.wakeWord || "")) return { status: "permission_required", detail: "Windows is blocking microphone access — Settings → Privacy → Microphone" };
    return { status: "initialising", detail: `wake word ${st.wakeWord || "starting"}` };
  }
  if (!navigator.mediaDevices?.enumerateDevices) return { status: "failed", detail: "this browser can't use a microphone" };
  let perm = "unknown";
  try { perm = (await navigator.permissions.query({ name: "microphone" })).state; } catch {}
  const inputs = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === "audioinput");
  if (!inputs.length && perm !== "granted") return { status: perm === "denied" ? "permission_required" : "offline", detail: perm === "denied" ? "microphone access is blocked for SABLE in this browser" : "no microphone found" };
  if (perm === "granted") return { status: "operational", detail: `${inputs.length} microphone${inputs.length === 1 ? "" : "s"} available · permission granted` };
  if (perm === "denied") return { status: "permission_required", detail: `${inputs.length} microphone${inputs.length === 1 ? "" : "s"} found · access blocked in this browser's settings` };
  return { status: "permission_required", detail: `${inputs.length} microphone${inputs.length === 1 ? "" : "s"} found · permission will be asked the first time you talk` };
}
async function systemVoices() {
  if (!("speechSynthesis" in window)) return [];
  let v = speechSynthesis.getVoices();
  if (!v.length) await new Promise((r) => { speechSynthesis.addEventListener?.("voiceschanged", r, { once: true }); setTimeout(r, 1500); });
  return speechSynthesis.getVoices();
}
function checkWebGL() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return { status: "failed", detail: "no WebGL — the 2D core will be used" };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || "GPU";
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 3060 Laptop GPU"
    const inner = String(gpu).replace(/^ANGLE \((.*)\)$/, "$1"), parts = inner.split(", ");
    const name = (parts.length >= 2 ? parts[1] : inner).replace(/\s*\(0x[0-9a-f]+\)\)?/ig, "").replace(/\s*(Direct3D\S*|vs_\S+|ps_\S+)/g, "").trim().slice(0, 70);
    const software = /SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { status: software ? "degraded" : "operational", detail: `${gl instanceof WebGL2RenderingContext ? "WebGL 2" : "WebGL"} · ${name}${software ? " — software rendering, animations will be slower" : ""}` };
  } catch (e) { return { status: "failed", detail: e.message }; }
}

// ---------------------------------------------------------------- The screen
function buildScreen(st) {
  const el = document.createElement("section");
  el.className = `boot2 ${st.screen === "minimal" ? "minimal" : ""} ${st.skipAnimation ? "still" : ""}`;
  el.setAttribute("aria-label", "SABLE is starting");
  el.innerHTML = `<div class="b2-bg" aria-hidden="true"></div><canvas class="b2-fx" aria-hidden="true"></canvas><div class="b2-glass" aria-hidden="true"></div>
    <div class="b2-inner">
      <header class="b2-brand"><h1 class="b2-title">SABLE</h1><div class="b2-sub">Personal Intelligence System</div></header>
      <ul class="b2-steps" id="b2Steps">${STEPS.map((x) => `<li class="pending" data-k="${x.key}"><span class="b2-dot"></span><span class="b2-name">${x.label}</span><span class="b2-status"></span></li>`).join("")}</ul>
      <div class="b2-final" id="b2Final" hidden></div>
      <details class="b2-more" ${st.fullDiagnostics ? "open" : ""}><summary>Every check</summary><div class="b2-log" id="b2Log"></div></details>
    </div>
    <button class="b2-skip" id="b2Skip" type="button">Skip</button>`;
  document.body.append(el);
  return el;
}
/** The five lines. Each is finished when the checks it stands for are, and says what they found. */
const count = (rows) => rows.filter((r) => GOOD.includes(r.status)).length;
const STEPS = [
  { key: "ai", label: "Initialising intelligence", rows: ["ai", "init-memory"], say: ([ai]) => (GOOD.includes(ai.status) ? "Claude connected" : ai.status === "not_configured" ? "Claude not set up" : `Claude ${WORD[ai.status].toLowerCase()}`) },
  { key: "services", label: "Connecting to services", rows: ["weather", "calendar", "notifications", "stt", "tts", "world"], say: (r) => { const off = r.filter((x) => x.status === "not_configured").length; return `${count(r)} of ${r.length} ready${off ? `, ${off} not set up` : ""}`; } },
  { key: "workspace", label: "Restoring workspace", rows: ["database", "storage", "init-tasks", "init-cc"], say: (r) => (count(r) === r.length ? "Restored" : "Partly restored") },
  { key: "agents", label: "Checking background agents", rows: ["scheduler", "init-agents"], say: ([, a]) => a.short || WORD[a.status] },
  { key: "personal", label: "Loading personal environment", rows: ["init-config", "init-prefs", "mic", "core"], say: (r) => (count(r) === r.length ? "Loaded" : `Loaded, ${r.filter((x) => !GOOD.includes(x.status)).map((x) => ({ mic: "microphone", core: "3D core" })[x.key] || "settings").join(" and ")} limited`) },
];

/**
 * The core and its light. Shapes follow the time since the first frame; how brightly the core burns follows the checks
 * that have really finished. A slow computer gets fewer trails, then a still picture. It never delays anything.
 */
function scene(canvas, still) {
  const g = canvas.getContext("2d"); if (!g) return { progress() {}, freeze() {}, leave() {}, stop() {} };
  const rnd = (a, b) => a + Math.random() * (b - a), ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3, INK = ["255,72,72", "236,243,255", "58,132,255", "84,204,255"];
  const N = 78, T = Array.from({ length: N }, (_, i) => ({ c: INK[i % 9 < 2 ? 0 : i % 9 < 4 ? 1 : i % 9 < 7 ? 2 : 3], a0: rnd(0, Math.PI * 2), far: rnd(2.6, 6), near: rnd(1.06, 1.5), sweep: rnd(1.5, 3.1), lift: rnd(-0.2, 0.2), w: rnd(0.8, 2.8), at: rnd(0, 1.2), v: rnd(0.16, 0.34), len: rnd(0.26, 0.55) }));
  let w = 0, h = 0, raf = 0, t0 = 0, last = 0, stopped = false, goal = 0, p = 0, live = N, slow = 0, frames = 0, out = 0; const dpr = Math.min(devicePixelRatio || 1, 1.75), tilt = -0.34, cs = Math.cos(tilt), sn = Math.sin(tilt);
  const size = () => { w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); if (still) paint(9e3, 0); };
  // A trail falls inwards on a tilted orbit: far away at u = 0, circling the core at u = 1.
  const at = (x, u, R) => { const r = R * (x.near + (x.far - x.near) * (1 - u) ** 2.2), a = x.a0 + x.sweep * u, px = Math.cos(a) * r, py = Math.sin(a) * r * 0.36 + x.lift * R; return [px * cs - py * sn, px * sn + py * cs, Math.sin(a)]; };
  function paint(t, dt) {
    const cx = w / 2, cy = h * (h < 620 ? 0.27 : 0.34), R = Math.min(w * 0.17, h * 0.135, 128) * (1 + out * 0.5), glow = ease(t / 900), form = ease((t - 350) / 1000), flow = ease((t - 700) / 900);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.translate(cx, cy);
    const light = (r, stops) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, c]) => q.addColorStop(o, c)); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); };
    light(R * 5.2, [[0, `rgba(30,98,220,${0.34 * glow})`], [0.35, `rgba(18,60,150,${0.16 * glow})`], [1, "rgba(8,24,66,0)"]]);
    const draw = (front) => {
      g.globalCompositeOperation = "lighter"; g.lineCap = "round";
      for (let i = 0; i < live; i++) {
        const x = T[i], head = still ? 0.35 + ((i * 0.37) % 0.65) : x.at, from = Math.max(0, head - x.len), to = Math.min(1, head); if (from >= 1) continue;
        const n = 12; let a = at(x, from, R);
        for (let k = 1; k <= n; k++) { const b = at(x, from + ((to - from) * k) / n, R); if (b[2] > 0 === front) { g.strokeStyle = `rgba(${x.c},${(0.95 * flow * (k / n) ** 1.6 * (head > 1 ? Math.max(0, 1 - (head - 1) / x.len) : 1)).toFixed(3)})`; g.lineWidth = x.w * (0.45 + (0.55 * k) / n); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } a = b; }
      }
      g.globalCompositeOperation = "source-over";
    };
    if (!still) for (const x of T) { x.at += x.v * dt * (0.5 + flow); if (x.at > 1 + x.len) { x.at = 0; x.a0 = rnd(0, Math.PI * 2); } }
    draw(false);
    g.globalAlpha = form; const S = R * (0.86 + 0.14 * form);
    light(S * 1.6, [[0.55, `rgba(70,150,255,${0.3 + 0.3 * p})`], [1, "rgba(40,110,240,0)"]]);
    g.beginPath(); g.arc(0, 0, S, 0, Math.PI * 2); const body = g.createRadialGradient(-S * 0.25, S * 0.3, S * 0.1, 0, 0, S); body.addColorStop(0, "#02050d"); body.addColorStop(0.72, "#050d20"); body.addColorStop(1, "#123a86"); g.fillStyle = body; g.fill();
    // The crescent: a bright disc with the dark sphere laid over it, slightly to one side.
    g.save(); g.beginPath(); g.arc(0, 0, S, 0, Math.PI * 2); g.clip(); const c = g.createRadialGradient(-S * 0.2, S * 0.26, S * 0.86, -S * 0.2, S * 0.26, S * 1.34); c.addColorStop(0, "rgba(60,140,255,0)"); c.addColorStop(0.45, `rgba(84,168,255,${0.45 + 0.3 * p})`); c.addColorStop(1, `rgba(240,248,255,${0.8 + 0.2 * p})`); g.fillStyle = c; g.fillRect(-S, -S, S * 2, S * 2); g.restore();
    g.globalAlpha = 1; draw(true); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  size(); addEventListener("resize", size);
  const frame = (t) => {
    if (stopped || still) return; raf = requestAnimationFrame(frame); t0 ||= t; const gap = last ? t - last : 16; last = t;
    if (++frames > 6) { slow = slow * 0.85 + gap * 0.15; if (slow > 60 && live > 20) { live = Math.round(live / 2); slow = 30; } else if (slow > 90) { freeze(); return; } }
    const dt = Math.min(0.05, gap / 1000); p += (goal - p) * Math.min(1, dt * 4); if (out) out = Math.min(1, out + dt * 1.8); paint(t - t0, dt);
  };
  function freeze() { cancelAnimationFrame(raf); still = true; p = goal; paint(9e3, 0); }
  if (still) paint(9e3, 0); else raf = requestAnimationFrame(frame);
  return { progress(v) { goal = v; if (still) { p = v; paint(9e3, 0); } }, freeze, leave() { out = 0.01; }, stop() { stopped = true; cancelAnimationFrame(raf); removeEventListener("resize", size); } };
}

/**
 * Run the start-up. hooks: { view: Promise (Command Centre built), core: () => Promise<{kind, tier, ms}> }.
 * Resolves with the result when the Command Centre opens; result.finished resolves once every check is done.
 */
export async function runStartup(ctx, hooks) {
  const st = { ...STARTUP_DEFAULTS, ...(ctx.settings.startup || {}) };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");
  if (reduce) st.skipAnimation = true;
  sounds.configure({ volume: st.volume, reduced: st.reducedAudio, enabled: st.sound && !st.silent });
  const headless = st.screen === "off", hidden = document.hidden;
  const el = headless ? null : buildScreen(st);
  const fx = el ? scene(el.querySelector(".b2-fx"), st.skipAnimation || st.screen === "minimal") : { progress() {}, freeze() {}, leave() {}, stop() {} };
  let skipped; const skip = new Promise((r) => { skipped = r; });
  // Skipping skips the pictures. Every check still runs, and SABLE opens the moment what it needs is ready.
  el?.querySelector("#b2Skip").addEventListener("click", (e) => { e.stopPropagation(); st.skipAnimation = true; el.classList.add("still"); e.currentTarget.hidden = true; fx.freeze(); skipped(true); });
  const T0 = performance.now();
  const lines = new Map(), result = { lines: [], steps: {}, sound: "off", startedAt: new Date().toISOString() };
  window.__jarvisBoot = result;
  let total = 0, done = 0;
  const log = el?.querySelector("#b2Log");
  const progress = () => {
    if (!el) return; fx.progress(total ? done / total : 0);
    for (const x of STEPS) {
      const li = el.querySelector(`[data-k="${x.key}"]`), rows = x.rows.map((k) => lines.get(k)); if (!li || rows.some((r) => !r || ["pending", "initialising"].includes(r.status))) continue;
      const worst = rows.find((r) => BAD.includes(r.status)) || rows.find((r) => LIMITED.includes(r.status)) || (x.key === "ai" && rows[0].status === "not_configured" ? rows[0] : null);
      li.className = worst ? light(worst.status) : "ok"; li.querySelector(".b2-status").textContent = x.say(rows); result.steps[x.key] = x.say(rows);
    }
  };
  const stamp = () => `${((performance.now() - T0) / 1000).toFixed(3).padStart(7, " ")}s`;
  // Text appears progressively (fast, and never slower than the work behind it). Skipped → instant.
  // Each line types itself over at most 220 ms of real time, independently, so text never lags behind the results.
  const typeInto = (node, text) => {
    if (!node) return;
    if (st.skipAnimation || st.screen === "minimal") { node.textContent = text; return; }
    const t0 = performance.now(), dur = Math.min(220, text.length * 12);
    const step = () => { const k = Math.min(1, (performance.now() - t0) / dur); node.textContent = text.slice(0, Math.ceil(text.length * k)); if (k < 1 && !st.skipAnimation) requestAnimationFrame(step); else node.textContent = text; };
    step();
  };
  const heading = (text) => { if (!log) return; const h = document.createElement("div"); h.className = "b2-head"; log.append(h); typeInto(h, text); };
  const line = (key, label, { critical = false, group = "check" } = {}) => {
    total++;
    const row = { key, label, status: "pending", detail: "", critical, group, ms: null };
    lines.set(key, row); result.lines.push(row);
    if (log) {
      row.el = document.createElement("div"); row.el.className = "b2-line pending";
      row.el.innerHTML = `<span class="b2-t">${stamp()}</span><span class="b2-dot"></span><span class="b2-name"></span><span class="b2-status">Checking</span><span class="b2-detail"></span>`;
      log.append(row.el); typeInto(row.el.querySelector(".b2-name"), label);
    }
    progress();
    return row;
  };
  const settle = (row, r) => {
    Object.assign(row, { status: r.status, detail: r.detail || "", ms: r.ms ?? Math.round(performance.now() - T0) });
    if (r.short) row.short = r.short;
    if (row.status !== "initialising") { done++; progress(); }
    if (row.el) {
      row.el.className = `b2-line ${light(row.status)} ${row.status}`;
      row.el.querySelector(".b2-status").textContent = WORD[row.status] || row.status;
      row.el.querySelector(".b2-detail").textContent = row.detail;
      row.el.querySelector(".b2-t").textContent = stamp();
    }
    const t = tone(row.status); if (t && row.status !== "initialising") sounds.check(t);
  };

  // ---- Stage 1 · POWER ON
  heading("Starting");
  // Launched hidden (Start with Windows → tray): no sound out of nowhere; it plays when you open SABLE and enter.
  const soundState = document.hidden ? "deferred" : await sounds.unlock();
  result.sound = soundState;
  const audioRow = el && document.createElement("div");
  const AUDIO = {
    playing: ["Playing", "ok", (lvl) => `start-up sound playing through the default output device · signal peak ${lvl}`],
    checking: ["Starting", "pending", () => "starting the start-up sound…"],
    blocked: ["Blocked", "warn", () => "this browser blocks sound until you tap or press a key"],
    off: ["Off", "info", () => "start-up sound off in Settings → Startup"],
    unavailable: ["Unavailable", "warn", () => "this device can't play generated sound"],
    deferred: ["Waiting", "info", () => "SABLE started in the background, so it stayed quiet"],
    "no signal": ["No signal", "warn", () => "the audio system started but no sound signal was measured"],
  };
  const showAudio = (state, lvl) => {
    if (!audioRow) return;
    const [word, cls, text] = AUDIO[state];
    audioRow.className = `b2-line ${cls}`;
    audioRow.querySelector(".b2-status").textContent = word;
    audioRow.querySelector(".b2-detail").textContent = text(lvl);
  };
  if (audioRow) {
    audioRow.innerHTML = `<span class="b2-t">${stamp()}</span><span class="b2-dot"></span><span class="b2-name">Sound</span><span class="b2-status"></span><span class="b2-detail"></span>`;
    log.append(audioRow);
  }
  // The sound is reported as playing only once a real signal is measured leaving SABLE (checked alongside the system checks).
  if (soundState === "playing") {
    sounds.powerOn(); showAudio("checking");
    sounds.measure(450).then((lvl) => { result.soundLevel = lvl; result.sound = lvl ? "playing" : "no signal"; showAudio(result.sound, lvl); });
  } else showAudio(soundState);

  // ---- Stage 2 · SYSTEM CHECK (all started at once; each line updates as its result arrives)
  heading("System check");
  let list = null;
  try { list = await timeout(api("/api/boot"), 8000, "The SABLE server"); }
  catch (e) { list = null; result.serverError = e.status === 0 ? "the SABLE server can't be reached" : e.message; }
  const serverRows = new Map();
  const ORDER = ["runtime", "os", "hardware", "database", "storage", "ai", "stt", "tts", "mic", "scheduler", "notifications", "weather", "calendar", "world", "webgl", "core"];
  const labels = { tts: "Speech synthesis", mic: "Microphone", world: "World Explorer", webgl: "3D rendering", core: "Neural core rendering" };
  const serverDefs = Object.fromEntries((list?.checks || []).map((c) => [c.name, c]));
  // Everything that will be checked is listed first, so the five lines know what they are waiting for.
  for (const k of ORDER) {
    if (serverDefs[k] && k !== "tts") serverRows.set(k, line(k, serverDefs[k].label, { critical: serverDefs[k].critical }));
    else if (k === "runtime" && !list) serverRows.set(k, line(k, "Application runtime", { critical: true }));
    else if (labels[k]) line(k, labels[k]);
  }
  const serverCheck = async (name, row) => {
    const t = performance.now();
    for (let attempt = 0; ; attempt++) {
      let r;
      try { r = await timeout(api(`/api/boot/check/${name}`), name === "ai" || name === "weather" || name === "tts" || name === "calendar" ? 15000 : 10000, row?.label || name); }
      catch (e) { r = { status: e.status === 0 ? "offline" : "failed", detail: e.status === 0 ? "the SABLE server can't be reached" : e.message }; }
      if (r.status === "initialising" && performance.now() - t < 45000) { if (row) settle(row, r); await new Promise((res) => setTimeout(res, 1200)); continue; }
      if (r.status === "initialising") r = { status: "degraded", detail: `${r.detail} — still loading after 45 s; it will finish in the background` };
      r.ms = Math.round(performance.now() - t);
      if (row) settle(row, r);
      return r;
    }
  };
  if (!list) settle(lines.get("runtime"), { status: "failed", detail: result.serverError });
  const serverResults = {};
  const serverP = list ? Promise.all(list.checks.map(async (c) => { serverResults[c.name] = await serverCheck(c.name, serverRows.get(c.name)); })) : Promise.resolve();
  const ttsP = list ? serverCheck("tts", null).then((r) => (serverResults.tts = r)) : Promise.resolve(null);
  const clientP = [
    (async () => { const t = performance.now(); const r = await checkMicrophone(ctx).catch((e) => ({ status: "failed", detail: e.message })); settle(lines.get("mic"), { ...r, ms: Math.round(performance.now() - t) }); })(),
    (async () => {
      const t = performance.now(); const [voices, cloud] = await Promise.all([systemVoices(), ttsP]);
      const sys = voices.find((v) => /en-GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || voices[0];
      let r;
      if (cloud?.status === "connected") r = { status: "connected", detail: `${cloud.detail}${sys ? ` · system voice ${sys.name} as backup` : ""}` };
      else if (sys) r = { status: cloud && cloud.status !== "not_configured" ? "degraded" : "operational", detail: `system voice: ${sys.name}${cloud && cloud.status !== "not_configured" ? ` · cloud voice ${cloud.status}: ${cloud.detail}` : ""}` };
      else r = { status: cloud && BAD.includes(cloud.status) ? cloud.status : "failed", detail: cloud?.status === "not_configured" || !cloud ? "no voice available on this device and no cloud voice set" : cloud.detail };
      settle(lines.get("tts"), { ...r, ms: Math.round(performance.now() - t) });
    })(),
    (async () => { const t = performance.now(); const r = checkWebGL(); settle(lines.get("webgl"), { ...r, ms: Math.round(performance.now() - t) }); })(),
    (async () => {
      const t = performance.now();
      let local = null;
      try { const res = await timeout(fetch("/vendor/world-lines.json", { credentials: "same-origin" }), 8000, "Map data"); if (!res.ok) throw new Error(`HTTP ${res.status}`); const j = await res.json(); local = j.lines?.length || 0; }
      catch (e) { settle(lines.get("world"), { status: "failed", detail: `map application available, but its map data didn't load: ${e.message}`, ms: Math.round(performance.now() - t) }); return; }
      await serverP;
      const w = serverResults.weather;
      settle(lines.get("world"), { status: w && GOOD.includes(w.status) ? "operational" : "degraded", detail: `globe ready · ${local} coastline paths loaded (stored locally) · live place data ${w && GOOD.includes(w.status) ? "connected" : `unavailable (${w?.detail || "not checked"})`}`, ms: Math.round(performance.now() - t) });
    })(),
    (async () => {
      const t = performance.now(); const row = lines.get("core");
      settle(row, { status: "initialising", detail: "building the neural core…" });
      try {
        const c = await timeout(hooks.core(), 25000, "The neural core");
        settle(row, { status: c.kind === "3d" ? "operational" : "degraded", detail: c.kind === "3d" ? `3D core live · ${c.tier} quality · first frame after ${c.ms ?? "?"} ms` : "WebGL isn't available — the 2D core is running instead", ms: Math.round(performance.now() - t) });
      } catch (e) { settle(row, { status: "failed", detail: `${e.message} — the rest of SABLE works without it`, ms: Math.round(performance.now() - t) }); }
    })(),
  ];
  const checked = Promise.all([serverP, ...clientP]);

  // ---- Stage 3 · RESTORING (each item restores something real; none waits for a check it doesn't need)
  heading("Loading your workspace");
  if (result.sound === "playing") sounds.rise();
  const s = ctx.settings, server = (n) => serverResults[n];
  const init = [
    ["engine", "Initialise AI engine", async () => { await serverP; const ai = server("ai"); return !ai ? { status: "failed", detail: "the AI check didn't run" } : ai.status === "connected" ? { status: "operational", detail: ai.detail } : { status: ai.status, detail: ai.detail }; }],
    ["config", "Load application configuration", async () => ({ status: ctx.session?.signedIn ? "operational" : "failed", detail: `SABLE ${list?.version || ctx.session?.version || ""} · ${ctx.session?.hosting === "laptop" ? "running on this laptop" : "server"} · ${s.timezone || "time zone not set"}` })],
    ["memory", "Load persistent memory", async () => {
      if ((s.memory?.mode || "ask") === "off") return { status: "not_configured", detail: "memory is switched off by you" };
      const p = await timeout(api("/api/memories/profile"), 8000, "Memory"); const n = Object.values(p).flat().length;
      return { status: "operational", detail: `${n} fact${n === 1 ? "" : "s"} restored · ${Object.keys(p).length} categories` };
    }],
    ["prefs", "Restore saved preferences", async () => ({ status: "operational", detail: `addressed as “${s.profile?.title || "Sir"}” · ${s.personality?.mode || "standard"} voice mode · ${s.appearance?.quality || "auto"} graphics` })],
    ["tasks", "Restore pending tasks and reminders", async () => {
      const [h, r] = await Promise.all([timeout(api("/api/home"), 10000, "Tasks"), timeout(api("/api/reminders"), 10000, "Reminders")]);
      ctx.homePrefetch = h;
      return { status: "operational", detail: `${h.tasks.total} open task${h.tasks.total === 1 ? "" : "s"} (${h.tasks.overdue.length} overdue) · ${r.upcoming.length} reminder${r.upcoming.length === 1 ? "" : "s"} · ${h.alarms?.next ? `next alarm ${new Date(h.alarms.next.at).toLocaleString("en-GB", { timeZone: s.timezone, weekday: "short", hour: "2-digit", minute: "2-digit" })}` : "no alarm set"}` };
    }],
    ["agents", "Check background agents", async () => {
      const r = await timeout(api("/api/sable/overview"), 8000, "Background agents"), n = (...k) => k.reduce((a, x) => a + (r.counts[x] || 0), 0), busy = n("queued", "running"), wait = n("waiting_input", "waiting_approval");
      if (r.halted) return { status: "degraded", short: "Stopped by you", detail: "all agent work is stopped until you start it again" };
      const short = wait ? `${wait} waiting for you` : busy ? `${busy} working` : "None running"; return { status: "operational", short, detail: `${busy} working · ${wait} waiting for you · spent ${(r.usage.pence / 100).toFixed(2)} of ${(r.usage.capPence / 100).toFixed(0)} pounds this month` };
    }],
    ["voice", "Initialise voice interface", async () => {
      await checked;
      const mic = lines.get("mic"), stt = serverResults.stt;
      if (stt && BAD.includes(stt.status)) return { status: "degraded", detail: `speech recognition unavailable (${stt.detail}) · typing works` };
      if (ctx.desktop) return mic.status === "operational" ? { status: "operational", detail: "“Hey JARVIS”, push-to-talk (Ctrl+Shift+Space) and tap-to-talk ready" } : { status: mic.status === "initialising" ? "degraded" : mic.status, detail: mic.detail };
      return { status: mic.status === "operational" || mic.status === "permission_required" ? "operational" : "degraded", detail: mic.status === "permission_required" ? "tap the core to talk · the browser will ask for the microphone" : mic.detail };
    }],
    ["neural", "Initialise neural energy core", async () => { await checked; const c = lines.get("core"); return { status: c.status, detail: c.detail }; }],
    ["cc", "Prepare the Command Centre", async () => { await timeout(hooks.view, 20000, "The Command Centre"); const n = document.querySelectorAll("#view .panel").length; return { status: n ? "operational" : "degraded", detail: `${n} panels loaded with live data` }; }],
  ];
  const initRows = init.map(([k, label]) => line(`init-${k}`, label, { group: "init" }));
  progress();
  const restored = Promise.all(init.map(async ([, , fn], i) => { const t = performance.now(); let r; try { r = await fn(); } catch (e) { r = { status: e.status === 0 ? "offline" : "failed", detail: e.message }; } settle(initRows[i], { ...r, ms: Math.round(performance.now() - t) }); }));

  // ---- Stage 4 · THE RESULT (from the real results only), whenever the last check comes in
  const summarise = () => {
    const all = result.lines, criticalDown = all.filter((r) => r.critical && BAD.includes(r.status)), failed = all.filter((r) => BAD.includes(r.status) && !r.critical), limited = all.filter((r) => LIMITED.includes(r.status)), notSet = all.filter((r) => r.status === "not_configured");
    const summary = criticalDown.length ? "SABLE couldn't start fully" : failed.length ? "Ready, with problems to look at" : limited.length ? "Ready, with some services limited" : "Ready";
    Object.assign(result, { summary, tone: criticalDown.length || failed.length ? "bad" : limited.length ? "warn" : "ok", problems: [...criticalDown, ...failed, ...limited].map((r) => ({ label: r.label, status: r.status, detail: r.detail, critical: r.critical })), notConfigured: notSet.map((r) => r.label) });
    return result;
  };
  const finished = Promise.all([checked, restored]).then(() => { result.durationMs = Math.round(performance.now() - T0); summarise(); heading("Result"); window.__jarvisBootReady = true; return result; });
  if (headless) { const r = await finished; fx.stop(); return { ...r, finished }; }

  // What the Command Centre can't work without: the server, its database and storage, and the page itself.
  const essential = (async () => { if (!list) return false; await timeout(Promise.all([hooks.view, ...ESSENTIAL.map(async (k) => { while (["pending", "initialising"].includes(lines.get(k)?.status)) await new Promise((r) => setTimeout(r, 40)); })]), 20000, "The Command Centre").catch(() => {}); return !ESSENTIAL.some((k) => BAD.includes(lines.get(k)?.status)); })();
  const shown = st.skipAnimation || hidden ? Promise.resolve() : Promise.race([skip, new Promise((r) => setTimeout(r, Math.max(0, (st.screen === "minimal" ? 600 : INTRO) - (performance.now() - T0))))]);
  const [ok] = await Promise.all([essential, shown]);
  result.essentialMs = Math.round(performance.now() - T0);
  const fin = el.querySelector("#b2Final"), h = Number(new Date().toLocaleString("en-GB", { timeZone: s.timezone, hour: "2-digit", hour12: false }));
  const show = () => {
    const P = result.problems || [], waiting = !window.__jarvisBootReady;
    fin.innerHTML = `<div class="b2-summary ${ok ? result.tone : "bad"}" role="status">${esc(ok ? (waiting ? "Ready. Some services are still connecting" : result.summary) : "SABLE couldn't start fully")}</div>
      ${P.length && !waiting ? `<ul class="b2-problems">${P.slice(0, 6).map((r) => `<li><b>${esc(r.label)}</b>: ${esc(r.detail)}</li>`).join("")}</ul>` : ""}
      ${!waiting && result.notConfigured.length ? `<div class="b2-note">Not set up: ${esc(result.notConfigured.join(", "))}</div>` : ""}
      <div class="b2-greet">Good ${h < 5 ? "evening" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}, ${esc(s.profile?.title || "Sir")}.</div>
      <div class="b2-row"><button class="b2-go" id="b2Go" type="button">${ok ? "Open SABLE" : "Open anyway"}</button>${ok ? "" : '<button class="b2-diag" id="b2Retry" type="button">Try again</button>'}${P.length && !waiting ? '<button class="b2-diag" id="b2Diag" type="button">Open diagnostics</button>' : ""}</div>`;
    fin.hidden = false;
  };

  // ---- Stage 5 · THROUGH THE GLASS
  return new Promise((resolve) => {
    let entered = false;
    const enter = async (goTo) => {
      if (entered) return; entered = true; removeEventListener("keydown", onKey);
      result.enteredAt = new Date().toISOString(); result.enteredMs = Math.round(performance.now() - T0);
      fx.leave(); el.classList.add("leaving"); setTimeout(() => { fx.stop(); el.remove(); }, st.skipAnimation ? 0 : GLASS);
      resolve({ ...result, goTo, finished });
      const state = hidden ? "deferred" : await sounds.unlock();
      if (state === "playing") { sounds.activate(); if (result.sound !== "playing") result.sound = "played after tap"; }
    };
    const onKey = (e) => { if (["Enter", "Escape"].includes(e.key) && !e.target.closest?.("button, summary")) { e.preventDefault(); enter(); } };
    if (ok && st.autoOpen) return enter();
    summarise(); show(); el.classList.add("ready"); el.querySelector("#b2Skip").hidden = true; addEventListener("keydown", onKey); finished.then(() => { if (!entered) show(); });
    el.addEventListener("click", (e) => { if (e.target.closest("#b2Go")) enter(); else if (e.target.closest("#b2Diag")) enter("diagnostics"); else if (e.target.closest("#b2Retry")) { try { sessionStorage.removeItem("jarvis.booted"); } catch {} location.reload(); } });
  });
}
void sync;
