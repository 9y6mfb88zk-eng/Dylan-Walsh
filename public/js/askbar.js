// The request box each module has: say what you want, the right agent works on it in the background, and its recent
// requests stay listed underneath with their real status. Results are saved in the module itself.
import { api } from "./api.js";
import { $, $$, esc, icon, toast, gbp, fmtWhen } from "./util.js";
import { runCard, act } from "./sable-ui.js";

/** options: { agent, label, placeholder, examples: [text], ctx, body: () => extra fields for the request, studioId } */
export async function askBar(host, { agent, label, placeholder, examples = [], ctx, body = () => ({}), studioId = null, free = true, does = "searches the web and checks sources" }) {
  if (!host) return { refresh() {} };
  const [META, E] = await Promise.all([api("/api/agents"), api("/api/ai")]); if (!host.isConnected) return { refresh() {} };
  const A = Object.fromEntries(META.agents.map((a) => [a.id, a])), cap = META.settings.runCapPence, asks = E.provider === "local" || !(E.settings.askAbovePence >= cap), local = free && E.localReady, paid = E.claudeReady, ready = local || paid;
  // The free one comes first wherever it can do the job. Both are named, so it is always clear which is about to work.
  const notes = [local ? `<b>Free draft</b> is planned, written, reviewed and improved on this computer from general knowledge, without looking anything up on the web. It can take several minutes. Open it when it is done to save what you like.` : free ? `Free drafts need the local AI. ${esc(E.localProblem || "")} <button type="button" class="link" data-ai>Set it up</button>.` : "", paid ? `<b>Claude</b> ${esc(does)}, costs up to ${gbp(cap)}, ${asks ? "and SABLE asks first" : "and starts without asking, because that is within the amount you set in AI & costs"}.` : `Claude, which ${esc(does)}, is optional and not set up.`].filter(Boolean).join(" ");
  host.innerHTML = `<article class="panel ask"><form><label for="ask-${agent}"><b>${esc(label)}</b></label><textarea class="inp" id="ask-${agent}" rows="2" maxlength="4000" required placeholder="${esc(placeholder)}" ${ready ? "" : "disabled"}></textarea>
    <div class="spread wrap askgo" style="flex-wrap:wrap"><div class="row wrap chips" style="flex:1 1 230px">${examples.map((e, i) => `<button type="button" class="btn tiny" data-ex="${i}" ${ready ? "" : "disabled"}>${esc(e)}</button>`).join("")}</div><div class="row wrap">${local ? `<button class="btn primary" value="draft">${icon("send")}Free draft</button>` : ""}${paid ? `<button class="btn ${local ? "" : "primary"}" value="${esc(agent)}">${icon("search")}Use Claude</button>` : ""}</div></div>
    <p class="note">${notes}</p></form><div data-hist></div></article>`;
  const T = $("textarea", host), H = $("[data-hist]", host);
  $$("[data-ex]", host).forEach((b) => b.onclick = () => { T.value = examples[b.dataset.ex]; T.focus(); });
  $("[data-ai]", host)?.addEventListener("click", () => ctx.go("usage"));
  T.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("form", host).requestSubmit($("button.primary", host)); } };
  $("form", host).onsubmit = (e) => {
    e.preventDefault(); const objective = T.value.trim(), b = e.submitter || $("button.primary", host), who = b?.value || agent; if (!objective) return toast("Write what you want first.");
    act(b, async () => { const r = await api("/api/runs", { method: "POST", body: { agent: who, module: agent, objective, studioId: who === agent ? studioId : null, permissionLevel: 2, idempotencyKey: crypto.randomUUID?.(), ...body() } }); T.value = ""; toast(r.startsAt ? `Saved. It starts ${fmtWhen(r.startsAt)}, in your working hours. Open it to start it sooner.` : "Started. It carries on if you close this window, while the computer is on and awake."); await refresh(); }, toast);
  };
  let every = false;
  async function refresh() {
    const mine = (await api("/api/runs?limit=200")).filter((r) => (r.agent === agent || r.input?.module === agent) && (!studioId || r.studioId === studioId || r.input?.studioId === studioId)), runs = every ? mine : mine.slice(0, 3); if (!H.isConnected) return;
    H.innerHTML = runs.length ? `<div class="spread" style="margin:12px 0 6px"><span class="muted" style="font-size:12.5px">${every ? "All your requests here" : "Recent requests"}</span>${mine.length > 3 ? `<button class="link" data-all style="font-size:12.5px">${every ? "Show fewer" : `Show all ${mine.length}`}</button>` : ""}</div><div class="stack" style="gap:6px">${runs.map((r) => runCard(r, r.startsAt ? { [r.agent]: { label: `${A[r.agent]?.label || r.agent}. Starts ${fmtWhen(r.startsAt)}` } } : A)).join("")}</div>` : "";
    $$("[data-run]", H).forEach((b) => b.onclick = () => ctx.go("agents", { id: b.dataset.run })); $("[data-all]", H)?.addEventListener("click", () => { every = !every; refresh(); });
  }
  await refresh();
  return { refresh: () => { if (H.isConnected) refresh().catch(() => {}); } };
}
