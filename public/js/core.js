// The 2D SABLE core (canvas): used for small cores (HUD, sign-in) and as the fallback when WebGL isn't available.
// Same states and the same real audio levels as the 3D core.
import { core } from "./corestate.js";
import { NEURAL } from "./neural.js";
import { drawSimply } from "./graphics.js";

const WHITE = [255, 255, 255];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const css = (c, a) => `rgba(${c.map(Math.round).join(",")},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export function mountCore(canvas, { animation = "full", simple = false } = {}) {
  const g = canvas.getContext("2d");
  let w = 0, h = 0, level = 0, raf = 0, last = performance.now(), t = 0, flow = 0, gone = false;
  const reduced = animation === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches, still = animation === "off";
  const cur = { key: rgb(NEURAL.idle[0]), fil: rgb(NEURAL.idle[1]), rate: 0.1, reach: 1, edge: 0.75, hold: 0 };
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2); w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr)); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (still) frame(performance.now());
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  function frame(now) {
    if (gone) return;
    if (!still) raf = requestAnimationFrame(frame);
    if (document.hidden && !still) { last = now; return; }
    if (!still && now - last < (reduced || simple ? 60 : 0)) return;   // about 16 pictures a second when the processor draws them
    const dt = Math.min(0.06, (now - last) / 1000) * (reduced ? 0.35 : 1); last = now; t += dt;
    const st = core.state, S = NEURAL[st] || NEURAL.idle, k = still ? 1 : 1 - Math.pow(0.004, dt), { level: real } = core.levels();
    const target = real ?? (st === "speaking" ? 0.25 + 0.2 * Math.abs(Math.sin(t * 7)) : 0.03);
    level += (target - level) * (target > level ? 0.45 : 0.12);
    if (w > 200) document.documentElement.style.setProperty("--level", level.toFixed(3));
    cur.key = mix(cur.key, rgb(S[0]), k); cur.fil = mix(cur.fil, rgb(S[1]), k); cur.rate += (S[2] * S[3] - cur.rate) * k; cur.reach += (S[4] - cur.reach) * k; cur.edge += (S[5] - cur.edge) * k; cur.hold += ((S[2] ? 0 : 1) - cur.hold) * k;
    flow += dt * cur.rate;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.39, turn = flow * 0.9, swell = cur.reach * (1 + level * 0.5), dim = cur.edge;
    g.clearRect(0, 0, w, h); g.globalCompositeOperation = "source-over";
    const halo = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.28); halo.addColorStop(0, css(mix(cur.fil, cur.key, 0.4), 0.42 * dim)); halo.addColorStop(1, css(cur.fil, 0)); g.fillStyle = halo; g.fillRect(0, 0, w, h);
    const deep = cur.fil.map((v, i) => v * [0.2, 0.34, 0.6][i]), body = g.createRadialGradient(cx, cy, 0, cx, cy, R); body.addColorStop(0, css(mix(deep, cur.fil, 0.35 + level * 0.4), 0.8)); body.addColorStop(0.7, css(deep, 0.78)); body.addColorStop(1, css(mix(cur.fil, cur.key, 0.3), 0.92));
    g.fillStyle = body; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    // Three folding sheets, each drawn as a bundle of lines that gather and spread.
    g.save(); g.beginPath(); g.arc(cx, cy, R * 0.985, 0, 7); g.clip(); g.globalCompositeOperation = "lighter"; const lines = R > 60 ? 13 : 7, steps = R > 60 ? 40 : 22, T = t * (0.55 + cur.rate) + flow;
    for (let s = 0; s < 3; s++) for (let j = 0; j < lines; j++) {
      const v = j / (lines - 1) * 2 - 1; g.beginPath();
      for (let i = 0; i <= steps; i++) { const x = i / steps * 2 - 1, env = Math.sqrt(Math.max(0, 1 - x * x)), k = s * 2.13, tw = 1.25 * Math.sin(x * 1.7 + T * 0.5 + k) + (s - 1) * 0.45, y = (0.5 * Math.sin(x * 2 + T * 0.55 + k) + v * 0.55 * Math.cos(tw) - (v * v - 0.33) * 0.3 * Math.sin(tw)) * env * Math.min(1.1, swell), ta = 0.3 + (s - 1) * 0.16; g.lineTo(cx + (x * Math.cos(ta) + y * Math.sin(ta)) * R, cy - (x * Math.sin(ta) * -1 + y * Math.cos(ta)) * R); }
      g.strokeStyle = css(mix(cur.fil, cur.key, Math.abs(v) > 0.95 ? 0.85 : 0.45), (Math.abs(v) > 0.95 ? 0.75 : 0.26) * dim); g.lineWidth = Math.max(0.5, R * (Math.abs(v) > 0.95 ? 0.02 : 0.009)); g.stroke();
    }
    g.restore();
    g.strokeStyle = css(mix(cur.key, WHITE, 0.4), 0.95 * dim); g.lineWidth = Math.max(1, R * 0.03); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
    if (R > 34) { g.strokeStyle = css(cur.key, 0.4 * dim); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R * 1.19, 0, 7); g.stroke(); g.lineWidth = Math.max(1.5, R * 0.018); g.strokeStyle = css(WHITE, 0.9 * dim); for (const [a, l] of [[0.1 + turn, 0.4], [2.2 - turn * 0.6, 0.4], [3.3 + turn * 0.7, 0.35]]) { g.beginPath(); g.arc(cx, cy, R * 1.19, a, a + l); g.stroke(); } }
  }
  const off = still ? core.on(() => frame(performance.now())) : () => {};
  if (!still) raf = requestAnimationFrame(frame);
  return { kind: "2d", firstFrame: new Promise((r) => requestAnimationFrame(() => r({ ms: 0, tier: "2d" }))), pulse() {}, setPalette() {}, setBoost() {}, setDesign() {}, assemble: () => Promise.resolve(), design: "classic", destroy() { gone = true; cancelAnimationFrame(raf); ro.disconnect(); off(); } };
}

/** Core options from settings (Settings → Performance): quality, particle density, bloom, animation. */
export const coreOptions = (settings = {}) => { const a = settings.appearance || {}; const simple = drawSimply(settings); return { simple, quality: simple ? "2d" : a.quality || "auto", animation: a.animation || "full", density: a.particles ?? 1, bloom: a.bloom ?? 1 }; };
/** The best core this device can show: 3D with a 2D fallback. */
export async function mountBestCore(canvas, opts = {}) {
  if (opts.animation !== "off" && opts.quality !== "2d") {
    try { const { mountCore3D } = await import("./core3d.js"); const c = await mountCore3D(canvas, opts); canvas.__core = c; return c; }
    catch (e) { console.warn("[core] 3D unavailable, using 2D:", e.message); }
  }
  const c = mountCore(canvas, opts); canvas.__core = c; return c;
}
