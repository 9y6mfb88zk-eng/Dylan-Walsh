// Conversation: the shared transcript (laptop + phone), live streaming replies, voice controls and history.
import { api } from "../api.js";
import { voice } from "../voice.js";
import { core, STATE_LABEL } from "../corestate.js";
import { mountCore } from "../core.js";
import { $, esc, icon, fmtWhen, toast, confirmDialog } from "../util.js";
import { md } from "../sable/md.js";

let convId = null, CTX = null;

const msgHtml = (m) => `<div class="msg ${m.role}" data-id="${m.id}"><div class="who">${m.role === "user" ? esc(m.device_name || "You") : "SABLE"} · ${esc(fmtWhen(m.created_at.replace(" ", "T") + (m.created_at.includes("Z") ? "" : "Z")))}</div><div class="txt ${m.role === "assistant" ? "md" : ""}">${m.role === "assistant" ? md(m.content) : esc(m.content)}</div>${m.role === "assistant" ? `<button class="btn tiny ghost msg-copy" data-copy title="Copy reply">${icon("documents")}Copy</button>` : ""}${m.sources?.length ? `<div class="sources">${m.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join("")}</div>` : ""}</div>`;
const STARTERS = ["What's on my plate today?", "Give me three business ideas I could start this month", "Plan a short documentary about Cyprus", "Help me turn an idea into a project"];

export async function render(root, ctx) {
  CTX = ctx;
  const s = ctx.settings.voice || {};
  root.innerHTML = `<div class="convo aic">
    <header class="aic-head glass-card">
      <div class="conv-state"><canvas id="miniCore"></canvas><div><div class="aic-name">SABLE <span class="aic-dot"></span><b id="cState" class="label">${STATE_LABEL[core.state]}</b></div><div class="faint aic-mode" id="cMode">${s.continuous === false ? "Single question mode" : `Continuous conversation · ends after ${s.timeoutSec || 8}s of silence or “End conversation”`}</div></div></div>
      <div class="aic-conv"><select class="inp" id="convSel" aria-label="Conversation"></select><button class="btn small" id="newC">${icon("plus")}New</button><button class="btn small ghost" id="delC" title="Delete this conversation" aria-label="Delete this conversation">${icon("trash")}</button></div>
    </header>
    <div class="messages" id="msgs" aria-live="polite"></div>
    <div class="aic-foot">
      <div class="composer">
        <form class="pill-input" id="f" autocomplete="off"><input id="t" placeholder="Ask SABLE anything…" enterkeyhint="send" aria-label="Message"><button class="icon-btn" aria-label="Send">${icon("send")}</button></form>
        <button class="mic" id="mic" aria-label="Speak">${icon("mic")}</button>
      </div>
      <div class="aic-ctl">
        <button class="btn tiny ghost" id="stop">${icon("stop")}Stop</button>
        <button class="btn tiny ghost" id="end">End conversation</button>
        <button class="btn tiny ghost" id="repeat">Repeat that</button>
        <span class="faint" title="Voice commands">Say “Stop listening”, “Stay with me”, “Stop speaking” or “Repeat that”</span>
      </div>
    </div></div>`;
  const mini = mountCore($("#miniCore", root), { animation: ctx.settings.appearance?.animation });
  $("#f", root).addEventListener("submit", (e) => {
    e.preventDefault(); voice.ensureAudio();
    const v = $("#t", root).value.trim(); if (!v) return;
    $("#t", root).value = "";
    ctx.converse(v);
  });
  $("#mic", root).addEventListener("click", () => ctx.listen());
  $("#msgs", root).addEventListener("click", async (e) => { const b = e.target.closest("[data-copy]"); if (!b) return; try { await navigator.clipboard.writeText(b.closest(".msg")?.querySelector(".txt")?.innerText || ""); toast("Copied."); } catch { toast("Couldn't reach the clipboard."); } });
  $("#stop", root).addEventListener("click", () => ctx.conversation.interrupt());
  $("#end", root).addEventListener("click", () => ctx.conversation.endSession());
  $("#repeat", root).addEventListener("click", async () => { const r = ctx.conversation.lastReply; if (!r) return toast("Nothing to repeat yet."); const sp = voice.createSpeaker(); sp.push(r); sp.finish(); });
  $("#newC", root).addEventListener("click", async () => { await api("/api/conversations", { method: "POST" }); await load(); });
  $("#delC", root).addEventListener("click", async () => { if (await confirmDialog("Delete this conversation?", "Its messages are removed from every device. Saved memories stay.", { ok: "Delete", danger: true })) { await api(`/api/conversations/${convId}`, { method: "DELETE" }); await load(); } });
  $("#convSel", root).addEventListener("change", async (e) => { await api(`/api/conversations/${e.target.value}/current`, { method: "POST" }); await load(); });
  const offState = core.on((st) => { const el = $("#cState", root); if (el) el.textContent = STATE_LABEL[st]; $("#mic", root)?.classList.toggle("live", st === "listening"); });
  // Live bubble while SABLE's reply streams in.
  const offStream = ctx.conversation.onStream((ev) => {
    const box = $("#msgs", root); if (!box) return;
    let live = box.querySelector(".msg.live");
    if (ev.type === "start") { live?.remove(); box.querySelector(".empty")?.remove(); box.insertAdjacentHTML("beforeend", `<div class="msg user live-user"><div class="who">You · now</div><div class="txt">${esc(ev.text)}</div></div><div class="msg assistant live"><div class="who">SABLE · thinking…</div><div class="txt"><span class="aic-typing"><i></i><i></i><i></i></span></div></div>`); }
    if (ev.type === "delta" && live) { live.querySelector(".txt").textContent = ev.reply; live.querySelector(".who").textContent = "SABLE · speaking"; }
    if (ev.type === "done") setTimeout(load, 300);
    box.scrollTop = box.scrollHeight;
  });
  await load();
  return () => { offState(); offStream(); mini.destroy(); };
}

async function load() {
  const { current, list } = await api("/api/conversations");
  convId = current;
  const sel = $("#convSel"); if (!sel) return;
  sel.innerHTML = list.map((c) => `<option value="${c.id}" ${c.id === current ? "selected" : ""}>${esc(c.title)} (${c.count})</option>`).join("");
  const msgs = await api(`/api/conversations/${current}/messages?limit=200`);
  const box = $("#msgs");
  box.innerHTML = msgs.length ? msgs.map(msgHtml).join("") : `<div class="empty aic-empty"><p>Nothing here yet. Ask anything — this conversation follows you between your laptop and your phone.</p><div class="aic-starters">${STARTERS.map((t) => `<button type="button" class="chip ws-ex" data-start="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>`;
  box.querySelectorAll("[data-start]").forEach((b) => b.addEventListener("click", () => { voice.ensureAudio(); CTX.converse(b.dataset.start); }));
  box.scrollTop = box.scrollHeight;
}

export function onMessage(m) {
  if (m.conversation_id !== convId) return load();
  const box = $("#msgs"); if (!box || box.querySelector(`[data-id="${m.id}"]`)) return;
  if (box.querySelector(".msg.live")) return;          // the streaming bubble is replaced when the reply is complete
  box.querySelector(".empty")?.remove();
  box.insertAdjacentHTML("beforeend", msgHtml(m));
  box.scrollTop = box.scrollHeight;
}
export function refresh(entities) { if (entities.includes("*") || entities.includes("conversations")) { if (!document.querySelector("#msgs .msg.live")) load(); } }
void CTX;
