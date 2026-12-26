// The Home board: floating cards that can be dragged between columns, folded, opened larger, hidden and put back.
// Only the arrangement is kept here (on this device). What a card shows comes from its own draw function.
import { $, $$, esc, icon, toast } from "./util.js";

const KEY = "sabel.desk", COLS = ["left", "right"];
const EASE = "cubic-bezier(.2, .75, .2, 1)";
const calm = () => document.documentElement.classList.contains("reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

/**
 * defs: [{ id, title, col, tint, sub, tools }]. columns: { left: element, right: element }.
 * Cards keep the order saved on this device; a card added in a later version appears at the end of its own column.
 */
export function mountBoard(root, defs, columns, { onOpen } = {}) {
  const D = Object.fromEntries(defs.map((d) => [d.id, d])), saved = read(), known = (a) => (a || []).filter((x) => D[x]);
  const S = { left: known(saved.left), right: known(saved.right), shut: known(saved.shut), hidden: known(saved.hidden) };
  for (const d of defs) if (!S.left.includes(d.id) && !S.right.includes(d.id)) S[d.col].push(d.id);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const card = (id) => document.getElementById(id);

  const make = (d) => {
    const el = document.createElement("article");
    el.className = `panel w${d.tint ? " gb" : ""}${S.shut.includes(d.id) ? " shut" : ""}`; el.id = d.id; el.hidden = S.hidden.includes(d.id);
    el.innerHTML = `<header class="w-head"><span class="label">${esc(d.title)}<span class="sub"></span></span>${d.tools || ""}<span class="w-tools"><button class="w-big" aria-label="Open ${esc(d.title)} larger" title="Open larger">${icon("expand")}</button><button class="w-fold" aria-expanded="${!S.shut.includes(d.id)}" aria-label="Fold ${esc(d.title)}" title="Fold or unfold">${icon("fold")}</button></span></header><div class="w-body"><div class="body"><p class="empty">…</p></div></div>`;
    $(".w-fold", el).onclick = () => fold(d.id);
    $(".w-big", el).onclick = () => (el.classList.contains("open") ? close() : open(d.id));
    $(".w-head", el).addEventListener("pointerdown", (e) => grab(e, el));
    return el;
  };
  const place = () => { for (const c of COLS) { const foot = $(".w-foot", columns[c]); for (const id of S[c]) columns[c].insertBefore(card(id) || make(D[id]), foot); } };

  // ---- Fold
  function fold(id, shut = !S.shut.includes(id)) {
    S.shut = S.shut.filter((x) => x !== id); if (shut) S.shut.push(id); save();
    card(id).classList.toggle("shut", shut); $(".w-fold", card(id)).setAttribute("aria-expanded", String(!shut));
  }

  // ---- Open larger, as a floating window over the desktop
  let opened = null, veil = null;
  function open(id) {
    if (opened) close(true); const el = card(id); if (!el) return;
    if (el.hidden) { S.hidden = S.hidden.filter((x) => x !== id); save(); el.hidden = false; } if (S.shut.includes(id)) fold(id, false);
    const from = el.getBoundingClientRect(), slot = Object.assign(document.createElement("div"), { className: "w-slot" }); slot.style.cssText = `height:${from.height}px;opacity:.35`; el.before(slot);
    veil = Object.assign(document.createElement("div"), { className: "w-veil" }); veil.onclick = () => close(); columns.left.closest(".cc").append(veil);
    el.classList.add("open"); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", D[id].title); $(".w-big", el).innerHTML = icon("x"); $(".w-big", el).title = "Close"; opened = { id, el, slot, focus: document.activeElement };
    onOpen?.(id, true);
    const to = el.getBoundingClientRect();
    if (!calm() && from.width) el.animate([{ transform: `translate(-50%, -50%) translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})`, opacity: 0.6 }, { transform: "translate(-50%, -50%)", opacity: 1 }], { duration: 420, easing: EASE });
    $(".w-big", el).focus({ preventScroll: true });
  }
  function close(now = false) {
    if (!opened) return; const { id, el, slot, focus } = opened; opened = null; const from = el.getBoundingClientRect();
    el.classList.remove("open"); el.removeAttribute("role"); el.removeAttribute("aria-label"); $(".w-big", el).innerHTML = icon("expand"); $(".w-big", el).title = "Open larger"; slot.remove(); veil?.remove(); veil = null; onOpen?.(id, false);
    const to = el.getBoundingClientRect();
    if (!now && !calm() && to.width) el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, transformOrigin: "0 0", opacity: 0.6 }, { transform: "none", transformOrigin: "0 0", opacity: 1 }], { duration: 360, easing: EASE });
    focus?.focus?.({ preventScroll: true });
  }
  const onKey = (e) => { if (e.key === "Escape" && opened && !document.querySelector("dialog[open]")) { e.stopPropagation(); close(); } };
  addEventListener("keydown", onKey, true);

  // ---- Drag with a mouse or pen. On a touch screen the head scrolls the page as usual; use Arrange cards instead.
  function grab(e, el) {
    if (e.button || e.pointerType === "touch" || e.target.closest("button, a, input") || el.classList.contains("open")) return;
    const r = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let slot = null;
    const others = () => COLS.flatMap((c) => [...columns[c].querySelectorAll(":scope > .w:not(.drag):not([hidden])")]);
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!slot) {
        if (Math.hypot(dx, dy) < 6) return;
        slot = Object.assign(document.createElement("div"), { className: "w-slot" }); slot.style.height = `${r.height}px`; el.before(slot);
        el.classList.add("drag"); el.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`; getSelection()?.removeAllRanges();
      }
      el.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.max(-2, Math.min(2, dx / 160))}deg) scale(1.02)`;
      const col = COLS.find((c) => { const b = columns[c].getBoundingClientRect(); return ev.clientX > b.left - 30 && ev.clientX < b.right + 30; });
      if (col) {
        const box = columns[col], b = box.getBoundingClientRect(); if (ev.clientY > b.bottom - 70) box.scrollTop += 9; else if (ev.clientY < b.top + 110) box.scrollTop -= 9;
        const list = [...box.querySelectorAll(":scope > .w:not(.drag):not([hidden])")], next = list.find((o) => { const q = o.getBoundingClientRect(); return ev.clientY < q.top + q.height / 2; }) || $(".w-foot", box);
        if (slot.nextElementSibling !== next && slot !== next) flip(others(), () => box.insertBefore(slot, next));
      }
    };
    const drop = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", drop); removeEventListener("pointercancel", drop);
      if (!slot) return;
      const from = el.getBoundingClientRect(); el.classList.remove("drag"); el.style.cssText = ""; slot.replaceWith(el);
      const to = el.getBoundingClientRect(); if (!calm()) el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }], { duration: 320, easing: EASE });
      remember();
    };
    addEventListener("pointermove", move); addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
  }
  const remember = () => { for (const c of COLS) S[c] = [...columns[c].querySelectorAll(":scope > .w")].map((x) => x.id); save(); };
  /** Change the layout, then slide each card from where it was to where it is now. */
  function flip(els, change) {
    const at = els.map((x) => x.getBoundingClientRect()); change(); if (calm()) return;
    els.forEach((x, i) => { const b = x.getBoundingClientRect(), dx = at[i].left - b.left, dy = at[i].top - b.top; if (dx || dy) x.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 300, easing: EASE }); });
  }

  // ---- Arrange cards: the same thing without dragging, for keyboards and phones
  function arrange() {
    const dlg = $("#modal"); dlg.className = "modal";
    const draw = () => {
      dlg.innerHTML = `<h3>Arrange cards</h3><p class="muted" style="margin:0 0 14px;font-size:13.5px">On a computer you can also drag a card by its title.</p>${COLS.map((c) => `<div class="label" style="margin:12px 0 6px">${c === "left" ? "Left side" : "Right side"}</div><ul class="list">${S[c].map((id, i) => `<li class="item"><label class="switch"><input type="checkbox" data-see="${id}" ${S.hidden.includes(id) ? "" : "checked"} aria-label="Show ${esc(D[id].title)}"><span></span></label><span class="grow">${esc(D[id].title)}</span><button class="btn tiny" data-mv="${id}" data-d="-1" ${i ? "" : "disabled"}>Up</button><button class="btn tiny" data-mv="${id}" data-d="1" ${i < S[c].length - 1 ? "" : "disabled"}>Down</button><button class="btn tiny" data-side="${id}">To ${c === "left" ? "right" : "left"}</button></li>`).join("")}</ul>`).join("")}
        <div class="row end" style="margin-top:18px"><button class="btn ghost" id="deskReset">Put everything back</button><button class="btn primary" id="deskDone">Done</button></div>`;
      const step = () => { save(); place(); draw(); };
      $$("[data-see]", dlg).forEach((b) => b.onchange = () => { const id = b.dataset.see; S.hidden = S.hidden.filter((x) => x !== id); if (!b.checked) S.hidden.push(id); card(id).hidden = !b.checked; save(); });
      $$("[data-mv]", dlg).forEach((b) => b.onclick = () => { const c = COLS.find((k) => S[k].includes(b.dataset.mv)), i = S[c].indexOf(b.dataset.mv), j = i + Number(b.dataset.d); [S[c][i], S[c][j]] = [S[c][j], S[c][i]]; step(); });
      $$("[data-side]", dlg).forEach((b) => b.onclick = () => { const id = b.dataset.side, c = COLS.find((k) => S[k].includes(id)), o = c === "left" ? "right" : "left"; S[c] = S[c].filter((x) => x !== id); S[o].push(id); step(); });
      $("#deskReset", dlg).onclick = () => { for (const c of COLS) S[c] = defs.filter((d) => d.col === c).map((d) => d.id); S.shut = []; S.hidden = []; defs.forEach((d) => { card(d.id).hidden = false; card(d.id).classList.remove("shut"); }); step(); toast("Cards are back where they started."); };
      $("#deskDone", dlg).onclick = () => dlg.close();
    };
    draw(); dlg.showModal();
  }
  for (const c of COLS) { const f = document.createElement("div"); f.className = "w-foot"; f.innerHTML = `<button class="btn small">${icon("sliders")}Arrange cards</button>`; f.firstChild.onclick = arrange; columns[c].append(f); }
  place();
  return { open, close, arrange, get opened() { return opened?.id || null; }, destroy() { removeEventListener("keydown", onKey, true); } };
}
