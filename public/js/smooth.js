// Smoothness: keeps SABLE at a steady frame rate on this device.
//
// Liquid Glass is the costliest thing SABLE draws: every blurred panel re-blurs whatever moves behind it, and on a
// laptop's built-in graphics that is what makes pages choppy. With the glass setting on "Auto" (the default), SABLE
// measures how quickly frames are really drawn while something is moving (a page change, scrolling, the core on Home)
// and, if this device can't keep up, steps the glass down one level and remembers it here:
//   Balanced (full blur)  →  Light (half the blur, deeper tint)  →  Solid (frosted tint, no live blur).
// It never steps up on its own within a week; after that it tries one level up again, in case it was a busy moment.
// Nothing here runs while nothing moves, and it stops watching once it reaches Solid.
const KEY = "sable.smooth.v1";
const AUTO = ["balanced", "light", "solid"];
const WEEK = 7 * 86400_000;
let pref = "auto", level = "balanced", samples = [], until = 0, raf = 0, last = 0;
const listeners = new Set();

function stored() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } }
function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} }

function autoLevel() {
  const s = stored();
  if (!AUTO.includes(s.level)) return "balanced";
  if (s.level !== "balanced" && Date.now() - (s.at || 0) > WEEK) {   // a week on: try one level up again
    const up = AUTO[AUTO.indexOf(s.level) - 1];
    save({ ...s, level: up, at: Date.now(), retried: true });
    return up;
  }
  return s.level;
}

function paint() {
  const h = document.documentElement.classList;
  h.toggle("glass-hi", level === "high");
  h.toggle("glass-light", level === "light");
  h.toggle("glass-solid", level === "solid");
  h.toggle("parallax", level === "high");
  for (const f of listeners) { try { f(status()); } catch {} }
}

/** Apply the user's glass setting ("auto", "high", "balanced", "light" or "solid"). */
export function applyGlass(glass) {
  pref = ["high", "balanced", "light", "solid"].includes(glass) ? glass : "auto";
  level = pref === "auto" ? autoLevel() : pref;
  paint();
}

/** What's in use, and why (for Settings). */
export function status() { const s = stored(); return { pref, level, reason: pref === "auto" ? s.reason || null : null, at: s.at || null }; }
export function onSmooth(f) { listeners.add(f); return () => listeners.delete(f); }

/** Start Auto again from Balanced (Settings → "Check again"). */
export function recheck() { save({}); if (pref === "auto") { level = "balanced"; paint(); } }

/** Measure frames for the next `ms` milliseconds. Cheap: one requestAnimationFrame callback per frame, only then. */
export function watch(ms = 1200) {
  if (pref !== "auto" || level === "solid" || document.hidden) return;
  until = Math.max(until, performance.now() + ms);
  if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
}
function tick(t) {
  if (last) { const dt = t - last; if (dt > 0 && dt < 250) samples.push(dt); }   // gaps over 250 ms are pauses, not frames
  last = t;
  if (t < until && !document.hidden) { raf = requestAnimationFrame(tick); return; }
  raf = 0; last = 0;
  judge();
}
/** The rule, on its own so it can be tested: given frame times (ms) and the current level, the level to step down to, or null. */
export function decide(frames, current) {
  // Decide on about 2.5 s of moving frames (by time, not count: a slow laptop shouldn't have to stutter for longer).
  if (frames.reduce((a, b) => a + b, 0) < 2500 || frames.length < 40) return undefined;   // not enough to judge yet
  const s = frames.slice().sort((a, b) => a - b), med = s[s.length >> 1], p75 = s[Math.floor(s.length * 0.75)];
  // Steady 60 Hz is ~16.7 ms a frame. Down a level when the typical frame takes over 24 ms (under ~40 fps) or a
  // quarter of frames take over 34 ms (30 fps or worse). Very slow (about 22 fps or worse): straight to Solid.
  if (med <= 24 && p75 <= 34) return { next: null, med, p75 };
  const next = med > 45 ? "solid" : AUTO[Math.min(AUTO.length - 1, AUTO.indexOf(current) + 1)];
  return { next: next === current ? null : next, med, p75 };
}
function judge() {
  const r = decide(samples, level);
  if (!r) return;                       // keep collecting
  samples = [];
  if (pref !== "auto" || !r.next) return;
  level = r.next;
  save({ level, at: Date.now(), reason: { median: Math.round(r.med), p75: Math.round(r.p75) } });
  console.info(`[smooth] frames took ${Math.round(r.med)} ms (typical), ${Math.round(r.p75)} ms (slowest quarter): glass set to ${level}`);
  paint();
}
