// The request box each module has: say what you want, the right agent works on it in the background, and its recent
// requests stay listed underneath with their real status. Results are saved in the module itself.
import { api } from "./api.js";
import { $, $$, esc, icon, toast, gbp } from "./util.js";
import { runCard, act } from "./sable-ui.js";

/** options: { agent, label, placeholder, examples: [text], ctx, body: () => extra fields for the request, studioId } */
export async function askBar(host, { agent, label, placeholder, examples = [], ctx, body = () => ({}), studioId = null }) {
  if (!host) return { refresh() {} };
  const [META, status] = await Promise.all([api("/api/agents"), api("/api/sable/status")]); if (!host.isConnected) return { refresh() {} };
  const A = Object.fromEntries(META.agents.map((a) => [a.id, a])), ready = status.ai, cap = META.settings.runCapPence;
  host.innerHTML = `<article class="panel ask"><form><label for="ask-${agent}"><b>${esc(label)}</b></label><div class="askrow"><textarea class="inp" id="ask-${agent}" rows="2" maxlength="4000" required placeholder="${esc(placeholder)}" ${ready ? "" : "disabled"}></textarea><button class="btn primary" ${ready ? "" : "disabled"}>${icon("send")}Ask</button></div>
    <div class="row wrap chips">${examples.map((e, i) => `<button type="button" class="btn tiny" data-ex="${i}" ${ready ? "" : "disabled"}>${esc(e)}</button>`).join("")}</div>
    <p class="note">${ready ? `SABLE works on this in the background and saves the result here. It uses paid AI, up to ${gbp(cap)} a request.` : 'This needs your Claude API key. <button type="button" class="link" data-key>Add it in Settings</button>'}</p></form><div data-hist></div></article>`;
  const T = $("textarea", host), H = $("[data-hist]", host);
  $$("[data-ex]", host).forEach((b) => b.onclick = () => { T.value = examples[b.dataset.ex]; T.focus(); });
  $("[data-key]", host)?.addEventListener("click", () => ctx.go("settings"));
  T.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("form", host).requestSubmit(); } };
  $("form", host).onsubmit = (e) => {
    e.preventDefault(); const objective = T.value.trim(); if (!objective) return toast("Write what you want first.");
    act($("button.primary", host), async () => { await api("/api/runs", { method: "POST", body: { agent, objective, studioId, permissionLevel: 2, idempotencyKey: crypto.randomUUID?.(), ...body() } }); T.value = ""; toast("Started. It carries on if you close this window."); await refresh(); }, toast);
  };
  async function refresh() {
    const runs = (await api("/api/runs?limit=100")).filter((r) => r.agent === agent && (!studioId || r.studioId === studioId || r.input?.studioId === studioId)).slice(0, 3); if (!H.isConnected) return;
    H.innerHTML = runs.length ? `<div class="spread" style="margin:12px 0 6px"><span class="muted" style="font-size:12.5px">Recent requests</span><button class="link" data-all style="font-size:12.5px">All agent work</button></div><div class="stack" style="gap:6px">${runs.map((r) => runCard(r, A)).join("")}</div>` : "";
    $$("[data-run]", H).forEach((b) => b.onclick = () => ctx.go("agents", { id: b.dataset.run })); $("[data-all]", H)?.addEventListener("click", () => ctx.go("agents"));
  }
  await refresh();
  return { refresh: () => { if (H.isConnected) refresh().catch(() => {}); } };
}
