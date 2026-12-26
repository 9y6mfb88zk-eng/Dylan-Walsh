// Asking before money is spent. Every request that would use Claude comes back from the server unanswered, with what it is
// for and the most it can cost; this shows that and waits. The server checks the answer, so nothing here can be skipped.
import { esc, icon, $$ } from "./util.js";

let queue = Promise.resolve();
/** Resolves true only when the user presses the button that names the cost. Closing it in any other way is a no. */
export function askPaid(r, { signal } = {}) { const p = queue.then(() => (signal?.aborted ? false : show(r, signal))); queue = p.catch(() => {}); return p; }
function show(r, signal) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog"); d.className = "modal paid"; d.setAttribute("aria-labelledby", "paidT");
    d.innerHTML = `<h3 id="paidT">Use Claude for this?</h3><p class="paid-what">${esc(r.what)}</p>${r.reason && r.reason !== r.what ? `<p class="muted">${esc(r.reason)}</p>` : ""}
      <p class="paid-cost">${icon("money")}<span>${esc(r.text)}</span></p><p class="note">Nothing has been sent yet. This covers ${/background task/i.test(r.what) ? "this task" : "one request"} only${r.optional ? ". If you say no, SABLE carries on without Claude" : ""}.</p>
      <div class="row wrap" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-no>No, don't spend</button><button class="btn primary" data-yes>Yes, use Claude</button></div>`;
    let done = false;
    const end = (v) => { if (done) return; done = true; signal?.removeEventListener("abort", no); d.close(); d.remove(); resolve(v); }, no = () => end(false);
    d.querySelector("[data-yes]").onclick = () => end(true); d.querySelector("[data-no]").onclick = no; d.onclose = no; signal?.addEventListener("abort", no);
    document.body.append(d); d.showModal(); d.querySelector("[data-no]").focus();
  });
}

/** Things SABLE could do with Claude, offered as buttons after a reply. Pressing one still asks, with the price. */
export function offerBar(offers, pick) {
  document.getElementById("offers")?.remove(); if (!offers?.length) return;
  const el = document.createElement("div"); el.id = "offers"; el.className = "offers"; el.setAttribute("role", "region"); el.setAttribute("aria-label", "Optional next step");
  el.innerHTML = `${offers.slice(0, 2).map((o, i) => `<button class="btn small" data-o="${i}" title="${esc(o.note || "")}">${esc(o.label)}</button>`).join("")}<span class="note">Paid. SABLE shows the price first.</span><button class="icon-btn" aria-label="No thanks">${icon("x")}</button>`;
  $$("[data-o]", el).forEach((b) => b.onclick = () => { el.remove(); pick(offers[b.dataset.o]); }); el.querySelector(".icon-btn").onclick = () => el.remove();
  // On the Conversation page it sits above the message box; elsewhere it floats.
  const box = document.querySelector(".convo > .stack:last-child"); if (box) { el.classList.add("inline"); box.prepend(el); } else document.body.append(el);
}
/** "Local AI · free" or "Claude · 0.6p", for one reply. */
export function answeredBy(m) {
  if (!m?.engine || m.engine === "none") return "";
  const p = m.pence; return m.engine === "local" ? "Local AI, free" : `Claude${p == null ? "" : p < 0.1 ? ", under 0.1p" : p < 100 ? `, ${p.toFixed(1)}p` : `, £${(p / 100).toFixed(2)}`}`;
}
