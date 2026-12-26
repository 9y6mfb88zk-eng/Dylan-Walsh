// The 2D SABLE core (canvas): used for small cores (HUD, sign-in) and as the fallback when WebGL isn't available.
// Same states and the same real audio levels as the 3D core.
import { core } from "./corestate.js";
import { NEURAL } from "./neural.js";

const WHITE = [255, 255, 255];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const css = (c, a) => `rgba(${c.map(Math.round).join(",")},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export function mountCore(canvas, { animation = "full" } = {}) {
  const g = canvas.getContext("2d");
  let w = 0, h = 0, level = 0, raf = 0, last = performance.now(), t = 0, flow = 0, gone = false;
  const reduced = animation === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches, still = animation === "off";
  const cur = { key: rgb(NEURAL.idle[0]), fil: rgb(NEURAL.idle[1]), rate: 0.1, reach: 1, edge: 0.75, hold: 0 };
  const F = Array.from({ length: 46 }, (_, i) => { const a = (i % 9) / 9 * Math.PI * 2 + Math.sin(i * 12.9) * 0.42, len = 0.55 + Math.abs(Math.sin(i * 78.2)) * 1.15; return { a, len, bend: Math.sin(i * 37.7) * 0.7, seed: Math.abs(Math.sin(i * 4.1)) }; });
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2); w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr)); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (still) frame(performance.now());
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  function frame(now) {
    if (gone) return;
    if (!still) raf = requestAnimationFrame(frame);
    if (reduced && now - last < 60) return;
    const dt = Math.min(0.06, (now - last) / 1000) * (reduced ? 0.35 : 1); last = now; t += dt;
    const st = core.state, S = NEURAL[st] || NEURAL.idle, k = still ? 1 : 1 - Math.pow(0.004, dt), { level: real } = core.levels();
    const target = real ?? (st === "speaking" ? 0.25 + 0.2 * Math.abs(Math.sin(t * 7)) : 0.03);
    level += (target - level) * (target > level ? 0.45 : 0.12);
    if (w > 200) document.documentElement.style.setProperty("--level", level.toFixed(3));
    cur.key = mix(cur.key, rgb(S[0]), k); cur.fil = mix(cur.fil, rgb(S[1]), k); cur.rate += (S[2] * S[3] - cur.rate) * k; cur.reach += (S[4] - cur.reach) * k; cur.edge += (S[5] - cur.edge) * k; cur.hold += ((S[2] ? 0 : 1) - cur.hold) * k;
    flow += dt * cur.rate;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.2, light = 2.75 + 0.5 * Math.sin(t * 0.21);
    g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    const hx = cx + Math.cos(light) * R * 0.75, hy = cy - Math.sin(light) * R * 0.75, halo = g.createRadialGradient(hx, hy, 0, hx, hy, R * 2.1);
    halo.addColorStop(0, css(cur.fil, (0.36 + level * 0.4) * cur.edge)); halo.addColorStop(0.45, css(cur.fil, 0.12 * cur.edge)); halo.addColorStop(1, css(cur.fil, 0)); g.fillStyle = halo; g.fillRect(0, 0, w, h);
    for (const f of F) {
      const n = 14, len = R * f.len * 1.45 * (cur.reach + level * 0.08), sway = 0.09 * Math.sin(t * 0.6 + f.seed * 40), pt = (u) => { const a = f.a + (f.bend * 0.55 + sway) * u * u, d = R * 0.97 + len * u; return [cx + Math.cos(a) * d, cy - Math.sin(a) * d]; };
      for (let i = 0; i < n; i++) { const u = i / n, [x0, y0] = pt(u), [x1, y1] = pt((i + 1) / n); g.strokeStyle = css(cur.fil, 0.5 * (1 - u) ** 1.2); g.lineWidth = Math.max(0.6, R * 0.014); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      const u = cur.hold > 0.5 ? 0.3 + 0.38 * f.seed : (((flow * (0.7 + f.seed * 0.6) + f.seed * 13.7) % 1) + 1) % 1, [px, py] = pt(u), pr = R * (0.028 + level * 0.02);
      const pg = g.createRadialGradient(px, py, 0, px, py, pr * 2); pg.addColorStop(0, css(mix(cur.key, WHITE, 0.4), (1 - u) * (st === "offline" ? 0.1 : 0.95))); pg.addColorStop(1, css(cur.key, 0)); g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr * 2, 0, 7); g.fill();
    }
    // The dark sphere, then its lit crescent.
    g.globalCompositeOperation = "source-over"; const body = g.createRadialGradient(hx, hy, 0, cx, cy, R * 1.3); body.addColorStop(0, css(mix([6, 10, 18], cur.fil, 0.4 * cur.edge), 1)); body.addColorStop(1, "rgba(5,8,14,1)"); g.fillStyle = body; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.globalCompositeOperation = "lighter";
    for (const [lw, a] of [[0.5, 0.05], [0.4, 0.06], [0.3, 0.08], [0.21, 0.12], [0.13, 0.22], [0.06, 0.9]]) { g.strokeStyle = css(mix(cur.key, WHITE, 0.4), a * cur.edge * (0.8 + level * 0.8)); g.lineCap = "round"; g.lineWidth = R * lw; g.beginPath(); g.ellipse(cx, cy, R * 0.72, R * 1.02, -light, -1.32, 1.32); g.stroke(); }
    g.restore();
  }
  const off = still ? core.on(() => frame(performance.now())) : () => {};
  if (!still) raf = requestAnimationFrame(frame);
  return { kind: "2d", firstFrame: new Promise((r) => requestAnimationFrame(() => r({ ms: 0, tier: "2d" }))), pulse() {}, setPalette() {}, setBoost() {}, setDesign() {}, assemble: () => Promise.resolve(), design: "classic", destroy() { gone = true; cancelAnimationFrame(raf); ro.disconnect(); off(); } };
}

/** Core options from settings (Settings → Performance): quality, particle density, bloom, animation. */
export const coreOptions = (settings = {}) => { const a = settings.appearance || {}; return { quality: a.quality || "auto", animation: a.animation || "full", density: a.particles ?? 1, bloom: a.bloom ?? 1 }; };
/** The best core this device can show: 3D with a 2D fallback. */
export async function mountBestCore(canvas, opts = {}) {
  if (opts.animation !== "off" && opts.quality !== "2d") {
    try { const { mountCore3D } = await import("./core3d.js"); const c = await mountCore3D(canvas, opts); canvas.__core = c; return c; }
    catch (e) { console.warn("[core] 3D unavailable, using 2D:", e.message); }
  }
  const c = mountCore(canvas, opts); canvas.__core = c; return c;
}
