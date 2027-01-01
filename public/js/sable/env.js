// SABLE environments: the world behind the interface.
//
// Home is a panoramic command room overlooking the mountains; AI Core keeps the bright pavilion, dimmed; each workspace is its own room (Business, Content, Game, Trading, Projects).
// Two stacked layers crossfade so a change of place is a gentle dissolve, never a jump. Each room is one still image
// (no video, no WebGL, nothing animating while you work), loaded only when it's first needed and kept by the browser's
// cache afterwards. Until an image arrives — or if it's missing — a tuned gradient in the room's colours stands in.
const ROOMS = {
  home:     { file: "panorama", tone: "pano" },        // 7.3: the panoramic command room (warm interior, mountain view)
  core:     { file: "home",     tone: "dusk" },        // AI Core: the home vista, dimmed so the conversation reads
  business: { file: "business", tone: "dark", accent: "gold" },
  content:  { file: "content",  tone: "dark", accent: "purple" },
  game:     { file: "game",     tone: "dark", accent: "blue" },
  trading:  { file: "trading",  tone: "dark", accent: "green" },
  projects: { file: "projects", tone: "dark", accent: "blue" },
};
// Which room each section lives in. Anything not listed uses the Projects room (the neutral living room).
const SECTION_ROOM = {
  home: "home", talk: "core",
  bizlab: "business", business: "business",
  content: "content",
  game: "game",
  trading: "trading", money: "trading",
};
export const roomFor = (section) => SECTION_ROOM[section] || "projects";
export const roomInfo = (room) => ROOMS[room] || ROOMS.projects;

const decoded = new Map();     // file → Promise<url | null>
const wide = () => (innerWidth * Math.min(2, devicePixelRatio || 1)) > 1700;
function load(file) {
  const url = `/env/${file}${wide() ? "" : "-1600"}.webp`;
  if (!decoded.has(url)) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    decoded.set(url, img.decode().then(() => url, () => null));
  }
  return decoded.get(url);
}
/** Warm the image for a section before it's opened (e.g. when the pointer rests on its navigation button). */
export function prefetch(section) { load(roomInfo(roomFor(section)).file); }

let current = null, active = 0, token = 0;
/** Move to a room. Resolves when the crossfade has been started (it finishes on its own). */
export function setRoom(room, { instant = false } = {}) {
  if (!ROOMS[room]) room = "projects";
  if (room === current) return;
  const info = ROOMS[room], html = document.documentElement;
  const sameImage = current && ROOMS[current]?.file === info.file;
  current = room;
  html.dataset.env = room;
  html.dataset.tone = info.tone;
  html.dataset.accent = info.accent || "blue";
  const layers = [...document.querySelectorAll("#env .env-layer")];
  if (layers.length < 2) return;
  if (sameImage) return;                       // home ↔ AI Core: same view, only the shade changes (CSS transition)
  const my = ++token;
  const next = layers[1 - active], prev = layers[active];
  next.dataset.room = info.file;
  next.classList.remove("loaded");
  next.style.removeProperty("--img");
  const still = instant || html.classList.contains("reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  next.classList.toggle("instant", still); prev.classList.toggle("instant", still);
  next.classList.add("on"); prev.classList.remove("on");
  active = 1 - active;
  load(info.file).then((url) => {
    if (my !== token || !url) return;
    next.style.setProperty("--img", `url("${url}")`);
    next.classList.add("loaded");
  });
}
export const currentRoom = () => current;
