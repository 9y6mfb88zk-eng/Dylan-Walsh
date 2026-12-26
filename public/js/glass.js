// Liquid Glass for the panels at the top and the sides. The browser can only blur what is behind a panel; real glass also
// bends it near the rim. So each panel gets a small picture of its own rim (how far, and which way, light is bent at each
// point) and the browser's displacement filter bends the background with it. Drawn once per size, then left alone.
// Without a graphics card, or with graphics on Low, panels keep the ordinary frosted look.
const NS = "http://www.w3.org/2000/svg", PANELS = ".sidebar, .sysbar, .desk .cc-col > .panel";
const lenses = new Map(), sizes = new WeakMap();
let svg = null, ro = null, mo = null, on = false, due = 0;

/** Red says how far left or right to look, green how far up or down; 128 means straight through. */
function rim(w, h, r, edge, onlyBottom) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = 0, ny = 0, depth;                                             // the way out of the glass, and how deep inside it we are
    if (onlyBottom) { depth = h - y - 0.5; ny = 1; }
    else {
      const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; depth = r - l; nx = (qx / l) * Math.sign(px); ny = (qy / l) * Math.sign(py); }
      else if (qx > qy) { depth = r - qx; nx = Math.sign(px); } else { depth = r - qy; ny = Math.sign(py); }
    }
    const t = Math.max(0, 1 - Math.max(0, depth) / edge), bend = 1 - Math.sqrt(1 - t * t), i = (y * w + x) * 4;   // a quarter-round edge: flat inside, steep at the rim
    d[i] = Math.round(128 - nx * bend * 127); d[i + 1] = Math.round(128 - ny * bend * 127); d[i + 2] = 128; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c.toDataURL();
}
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
function lens(w, h, r, edge, onlyBottom) {
  const key = [w, h, r, edge, +onlyBottom].join("x"); if (lenses.has(key)) return lenses.get(key);
  if (lenses.size > 60) { svg.replaceChildren(); lenses.clear(); $panels().forEach((p) => sizes.delete(p)); }
  const id = `lens-${key}`, f = el("filter", { id, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB", x: 0, y: 0, width: w, height: h });
  f.append(el("feGaussianBlur", { in: "SourceGraphic", stdDeviation: 2.2, result: "soft" }), el("feImage", { href: rim(w, h, r, edge, onlyBottom), x: 0, y: 0, width: w, height: h, preserveAspectRatio: "none", result: "rim" }), el("feDisplacementMap", { in: "soft", in2: "rim", scale: edge * 2.6, xChannelSelector: "R", yChannelSelector: "G" }));
  svg.append(f); lenses.set(key, `url(#${id})`); return lenses.get(key);
}
const $panels = () => [...document.querySelectorAll(PANELS)];
function fit(p) {
  const w = Math.round(p.offsetWidth), h = Math.round(p.offsetHeight); if (!w || !h || w > 4000 || h > 2400) return;
  if (sizes.get(p) === `${w}x${h}`) return; sizes.set(p, `${w}x${h}`);
  const bar = p.classList.contains("sysbar"), r = bar ? 0 : Math.min(parseFloat(getComputedStyle(p).borderTopLeftRadius) || 20, h / 2, w / 2);
  p.style.setProperty("--lens", lens(w, h, Math.round(r), bar ? 14 : Math.min(20, Math.round(r) || 20), bar));
}
function scan() { due = 0; if (on) for (const p of $panels()) { ro.observe(p); fit(p); } }
const soon = () => { due ||= setTimeout(scan, 60); };

/** Switch the glass on or off, to match the graphics settings. */
export function liquidGlass(want) {
  want = !!want && CSS.supports("backdrop-filter", "url(#x) blur(1px)");
  document.documentElement.classList.toggle("liquid", want);
  if (want === on) return; on = want;
  if (!on) { ro?.disconnect(); mo?.disconnect(); for (const p of $panels()) { p.style.removeProperty("--lens"); sizes.delete(p); } return; }
  if (!svg) { svg = el("svg", { width: 0, height: 0, "aria-hidden": "true" }); svg.style.position = "absolute"; document.body.append(svg); }
  let t = 0; ro = new ResizeObserver((list) => { clearTimeout(t); t = setTimeout(() => list.forEach((x) => x.target.isConnected && fit(x.target)), 90); });
  mo = new MutationObserver(soon); mo.observe(document.getElementById("view"), { childList: true, subtree: true }); scan();
}
