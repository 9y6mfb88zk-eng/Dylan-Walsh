// SABLE motion: view transitions, staggered panels, card light and the card → detail expansion.
//
// Everything here uses the Web Animations API (already used by Mission Control) — no animation library, no
// continuous loops. Animations run only while something changes and are cancelled as soon as they finish, so nothing
// keeps the page compositing in the background. With reduced motion (system setting or Settings → Appearance), every
// movement becomes a short fade.
const EASE = "cubic-bezier(.22,.8,.24,1)";          // calm deceleration
const SPRING = "cubic-bezier(.2,.9,.25,1.08)";      // a slight, settled overshoot
export const reduced = () => document.documentElement.classList.contains("reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;

const TARGETS = ".page-head, .ws-head, .panel, .glass-card, .lab-card, [data-motion]";
/** Top-level movable blocks of a view: the outermost panels/cards (at most 24), or its direct children. */
export function targets(root) {
  const all = [...root.querySelectorAll(TARGETS)].filter((el) => !el.parentElement.closest(TARGETS) || el.parentElement.closest(TARGETS) === root);
  const top = all.filter((el) => el.offsetParent !== null).slice(0, 24);
  return top.length ? top : [...root.children].slice(0, 24);
}
const done = (a) => a.finished.catch(() => {});

/** The outgoing view dissolves: a quick fade into blur with a slight recession. */
export async function leave(root) {
  const els = targets(root);
  if (!els.length) return;
  if (reduced()) { await Promise.all(els.map((el) => done(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: "forwards" })))); return; }
  const anims = els.map((el, i) => el.animate(
    [{ opacity: 1, filter: "blur(0px)", transform: "none" }, { opacity: 0, filter: "blur(10px)", transform: "translateY(-6px) scale(.985)" }],
    { duration: 190, delay: Math.min(i, 6) * 12, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }));
  await Promise.race([Promise.all(anims.map(done)), new Promise((r) => setTimeout(r, 320))]);
}
/** The incoming view materialises: panels resolve out of blur, rising a little, one after another. */
export function enter(root, { stagger = 38, from = "below" } = {}) {
  const els = targets(root);
  const out = [];
  els.forEach((el, i) => {
    const a = reduced()
      ? el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: "backwards" })
      : el.animate([
        { opacity: 0, filter: "blur(12px)", transform: from === "below" ? "translateY(16px) scale(.985)" : "scale(.97)" },
        { opacity: 1, filter: "blur(0px)", transform: "none" }],
      { duration: 560, delay: Math.min(i * stagger, 380), easing: EASE, fill: "backwards" });
    a.onfinish = () => a.cancel();              // never leave a filter or transform behind
    out.push(a);
  });
  return Promise.all(out.map(done));
}
/** Stagger a freshly rendered set of cards inside a view (results appearing). */
export function reveal(els, { stagger = 45 } = {}) {
  return Promise.all([...els].slice(0, 30).map((el, i) => {
    const a = reduced() ? el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: "backwards" })
      : el.animate([{ opacity: 0, filter: "blur(8px)", transform: "translateY(12px) scale(.98)" }, { opacity: 1, filter: "blur(0px)", transform: "none" }],
        { duration: 520, delay: Math.min(i * stagger, 500), easing: SPRING, fill: "backwards" });
    a.onfinish = () => a.cancel();
    return done(a);
  }));
}

// ---------------------------------------------------------------- Card light: the glass catches the pointer
// One passive listener for the whole app, throttled to one update per frame, writing two custom properties on the
// card under the pointer. CSS draws the highlight; nothing runs when the pointer is still.
let lightRaf = 0, lastEv = null, lit = null;
addEventListener("pointermove", (e) => {
  lastEv = e;
  if (lightRaf) return;
  lightRaf = requestAnimationFrame(() => {
    lightRaf = 0;
    const card = lastEv.target.closest?.(".lift");
    if (lit && lit !== card) { lit.style.removeProperty("--mx"); lit.style.removeProperty("--my"); }
    lit = card || null;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${(((lastEv.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    card.style.setProperty("--my", `${(((lastEv.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  });
}, { passive: true });

// ---------------------------------------------------------------- Card → detail (spatial continuity)
let openSheet = null;
/**
 * Open a detail sheet that grows out of `card` and returns into it when closed.
 * render(body, sheet) fills the sheet; it may return a cleanup function. Resolves when the sheet has closed.
 */
export function expand(card, render, { accent = "", wide = false, label = "Details" } = {}) {
  openSheet?.close(true);
  const scrim = Object.assign(document.createElement("div"), { className: "sheet-scrim" });
  const sheet = Object.assign(document.createElement("section"), { className: `sheet ${wide ? "wide" : ""}` });
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", label);
  if (accent) sheet.dataset.accent = accent;
  sheet.innerHTML = `<button class="sheet-x" type="button" aria-label="Close">×</button><div class="sheet-body"></div>`;
  document.body.append(scrim, sheet);
  const body = sheet.querySelector(".sheet-body");
  const prevFocus = document.activeElement;
  let cleanup = null, closing = false, resolveClosed;
  const closed = new Promise((r) => (resolveClosed = r));

  const from = card?.isConnected ? card.getBoundingClientRect() : null;
  const to = sheet.getBoundingClientRect();
  const still = reduced() || !from || !from.width;
  // FLIP: the sheet starts exactly over the card, then grows to its place. Content fades in once it has room.
  const invert = from ? `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` : "scale(.96)";
  body.style.opacity = "0";
  try { cleanup = render(body, sheet) || null; } catch (e) { body.innerHTML = `<p class="error">${e.message}</p>`; }
  if (still) { sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); body.style.opacity = ""; }
  else {
    sheet.animate([{ transform: invert, borderRadius: "22px", opacity: 0.6 }, { transform: "none", borderRadius: "26px", opacity: 1 }], { duration: 480, easing: SPRING });
    body.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: 220, easing: EASE, fill: "backwards" })
      .onfinish = () => { body.style.opacity = ""; };
  }
  scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 120 : 360, easing: EASE });
  card?.classList.add("is-source");

  async function close(instant = false) {
    if (closing) return; closing = true;
    if (openSheet === api) openSheet = null;
    removeEventListener("keydown", onKey, true);
    try { cleanup?.(); } catch {}
    const back = card?.isConnected ? card.getBoundingClientRect() : null, now = sheet.getBoundingClientRect();
    if (!instant) {
      const anims = [scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" })];
      if (reduced() || !back || !back.width) anims.push(sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }));
      else {
        body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
        anims.push(sheet.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${back.left - now.left}px, ${back.top - now.top}px) scale(${back.width / now.width}, ${back.height / now.height})`, opacity: 0.2 }], { duration: 340, easing: EASE, fill: "forwards" }));
      }
      await Promise.all(anims.map(done));
    }
    card?.classList.remove("is-source");
    scrim.remove(); sheet.remove();
    if (prevFocus?.isConnected) prevFocus.focus?.({ preventScroll: true });
    resolveClosed();
  }
  const onKey = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) { e.stopPropagation(); close(); } };
  addEventListener("keydown", onKey, true);
  scrim.addEventListener("click", () => close());
  sheet.querySelector(".sheet-x").addEventListener("click", () => close());
  setTimeout(() => sheet.querySelector(".sheet-x").focus({ preventScroll: true }), 40);
  const api = { sheet, body, close, closed };
  openSheet = api;
  return api;
}
export const closeSheet = () => openSheet?.close();
