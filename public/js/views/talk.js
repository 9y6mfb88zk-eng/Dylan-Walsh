// Conversation: the shared transcript (laptop + phone), live streaming replies, voice controls and history.
import { api } from "../api.js";
import { voice } from "../voice.js";
import { core, STATE_LABEL } from "../corestate.js";
import { mountCore } from "../core.js";
import { $, $$, esc, icon, fmtWhen, toast, confirmDialog, formDialog, debounce } from "../util.js";

import { answeredBy } from "../paid.js";

let convId = null, CTX = null;
const metaOf = (m) => { try { return typeof m.meta === "string" ? JSON.parse(m.meta) : m.meta || {}; } catch { return {}; } };
const by = (m) => { const a = m.role === "assistant" && answeredBy(metaOf(m)); return a ? `<span class="by">${esc(a)}</span>` : ""; };

const msgHtml = (m) => `<div class="msg ${m.role}" data-id="${m.id}"><div class="who">${m.role === "user" ? esc(m.device_name || "You") : "SABLE"} · ${esc(fmtWhen(m.created_at.replace(" ", "T") + (m.created_at.includes("Z") ? "" : "Z")))}${by(m)}</div>${esc(m.content)}${m.sources?.length ? `<div class="sources">${m.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join("")}</div>` : ""}</div>`;

export async function render(root, ctx) {
  CTX = ctx;
  const s = ctx.settings.voice || {};
  root.innerHTML = `<div class="convo">
    <div class="spread wrap">
      <div class="conv-state"><canvas id="miniCore"></canvas><div><b id="cState" class="label" style="color:var(--cyan-3)">${STATE_LABEL[core.state]}</b><div class="faint" style="font-size:12px" id="cMode">${s.continuous === false ? "Single question mode" : `Continuous conversation · ends after ${s.timeoutSec || 8}s of silence or “End conversation”`}</div></div></div>
      <div class="row wrap"><select class="inp" id="convSel" style="max-width:240px" aria-label="Conversation"></select><button class="btn small" id="newC">${icon("plus")}New</button><button class="btn small ghost" id="findC">${icon("search")}Search</button><button class="btn small ghost" id="renC">Rename</button><button class="btn small ghost" id="delC" title="Delete this conversation">${icon("trash")}</button></div>
    </div>
    <div class="panel flat stack" id="find" hidden style="gap:8px"><input class="inp" id="findQ" type="search" placeholder="Search every conversation" aria-label="Search every conversation"><div class="stack" id="findR" style="gap:4px;max-height:300px;overflow:auto" role="status"></div></div>
    <div class="messages panel flat" id="msgs"></div>
    <div class="stack" style="gap:8px">
      <div class="composer" style="width:100%">
        <form class="pill-input" id="f" autocomplete="off"><input id="t" placeholder="Message SABLE…" enterkeyhint="send" aria-label="Message"><button class="icon-btn" aria-label="Send">${icon("send")}</button></form>
        <button class="mic" id="mic" aria-label="Speak">${icon("mic")}</button>
      </div>
      <div class="row wrap" style="justify-content:center;font-size:12px" class="faint">
        <button class="btn tiny ghost" id="stop">${icon("stop")}Stop</button>
        <button class="btn tiny ghost" id="end">End conversation</button>
        <button class="btn tiny ghost" id="repeat">Repeat that</button>
        <span class="faint">Voice commands: “Stop listening” · “End conversation” · “Stay with me” · “Listen again” · “Stop speaking” · “Repeat that”</span>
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
  $("#stop", root).addEventListener("click", () => { const c = ctx.conversation; if (!c.abort && !c.session && voice.state === "idle") toast("SABLE isn't speaking or answering."); else c.interrupt(); });
  $("#end", root).addEventListener("click", () => ctx.conversation.endSession());
  $("#repeat", root).addEventListener("click", async () => { const r = ctx.conversation.lastReply; if (!r) return toast("Nothing to repeat yet."); const sp = voice.createSpeaker(); sp.push(r); sp.finish(); });
  $("#newC", root).addEventListener("click", async () => { await api("/api/conversations", { method: "POST" }); await load(); });
  $("#delC", root).addEventListener("click", async () => { if (await confirmDialog("Delete this conversation?", "Its messages are removed from every device. Saved memories stay.", { ok: "Delete", danger: true })) { await api(`/api/conversations/${convId}`, { method: "DELETE" }); await load(); } });
  $("#renC", root).addEventListener("click", async () => { const v = await formDialog("Rename conversation", [{ name: "t", label: "Name", value: $("#convSel", root).selectedOptions[0]?.dataset.t || "", required: true }]); if (v) try { await api(`/api/conversations/${convId}`, { method: "PATCH", body: { title: v.t } }); await load(); } catch (e) { toast(e.message); } });
  $("#findC", root).addEventListener("click", () => { const f = $("#find", root); f.hidden = !f.hidden; if (!f.hidden) $("#findQ", root).focus(); });
  $("#findQ", root).addEventListener("input", debounce(async () => {
    const q = $("#findQ", root)?.value.trim(), R = $("#findR", root); if (!R) return; if (!q) { R.innerHTML = ""; return; }
    const { list } = await api(`/api/conversations?q=${encodeURIComponent(q)}`); if (!R.isConnected || $("#findQ", root).value.trim() !== q) return;
    R.innerHTML = list.map((c) => `<button class="run" data-open="${c.id}"><span class="t">${esc(c.title)}</span><span class="m">${c.hit ? esc(c.hit) : esc(fmtWhen(c.updated_at))}</span></button>`).join("") || '<p class="note">No conversation mentions that.</p>';
    $$("[data-open]", R).forEach((b) => b.onclick = async () => { await api(`/api/conversations/${b.dataset.open}/current`, { method: "POST" }); $("#find", root).hidden = true; await load(); });
  }, 250));
  $("#convSel", root).addEventListener("change", async (e) => { await api(`/api/conversations/${e.target.value}/current`, { method: "POST" }); await load(); });
  const offState = core.on((st) => { const el = $("#cState", root); if (el) el.textContent = STATE_LABEL[st]; $("#mic", root)?.classList.toggle("live", st === "listening"); });
  // Live bubble while SABLE's reply streams in.
  const offStream = ctx.conversation.onStream((ev) => {
    const box = $("#msgs", root); if (!box) return;
    let live = box.querySelector(".msg.live");
    if (ev.type === "start") { live?.remove(); box.querySelectorAll(".empty, .unsent").forEach((x) => x.remove()); box.insertAdjacentHTML("beforeend", `<div class="msg user live-user"><div class="who">You · now</div>${esc(ev.text)}</div><div class="msg assistant live"><div class="who">SABLE · thinking…</div><span class="txt"></span></div>`); }
    if (ev.type === "delta" && live) { live.querySelector(".txt").textContent = ev.reply; live.querySelector(".who").textContent = `SABLE · ${live.dataset.engine || "answering"}`; }
    if (ev.type === "engine" && live) live.dataset.engine = ev.engine === "local" ? "Local AI" : "Claude";
    // Declined: nothing was sent, so there is nothing saved to load. The question stays on screen.
    if (ev.type === "done" && ev.unsent && live) { box.querySelector(".live-user")?.classList.replace("live-user", "unsent"); live.classList.replace("live", "unsent"); live.querySelector(".who").textContent = "SABLE"; live.querySelector(".txt").textContent = ev.reply; }
    else if (ev.type === "done") setTimeout(load, 300);
    box.scrollTop = box.scrollHeight;
  });
  await load();
  return () => { offState(); offStream(); mini.destroy(); };
}

async function load() {
  const { current, list } = await api("/api/conversations"), same = current === convId || convId == null;
  convId = current;
  const sel = $("#convSel"); if (!sel) return;
  sel.innerHTML = list.map((c) => `<option value="${c.id}" data-t="${esc(c.title)}" ${c.id === current ? "selected" : ""}>${esc(c.title)} (${c.count})</option>`).join("");
  const msgs = await api(`/api/conversations/${current}/messages?limit=200`);
  const box = $("#msgs"); if (!box) return;
  // A question can be asked before this has loaded. What is on the screen but not saved yet must not be wiped.
  const said = msgs.findLast((m) => m.role === "user")?.content, busy = !!CTX?.conversation.abort;
  const keep = same ? [...box.querySelectorAll(busy ? ".live-user, .live, .unsent" : ".unsent")].filter((x) => !(x.matches(".live-user") && x.lastChild?.textContent === said)) : [];
  box.innerHTML = msgs.length ? msgs.map(msgHtml).join("") : CTX?.session && !CTX.session.brain ? `<div class="empty"><p>No AI is set up yet, so SABLE can't hold a conversation. Setting up the free one takes a few minutes.</p><button class="btn small primary" id="noAi">Open AI & costs</button></div>` : `<p class="empty">Nothing yet. Say hello — this conversation follows you between your laptop and your phone.</p>`;
  $("#noAi", box)?.addEventListener("click", () => CTX.go("usage"));
  if (keep.length) { box.querySelector(".empty")?.remove(); box.append(...keep); }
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
