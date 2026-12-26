// Settings & security centre: devices/pairing, laptop voice, preferences, integrations, notifications, privacy, health.
import { graphics, applyGraphics } from "../graphics.js";
import { api } from "../api.js";
import { voice } from "../voice.js";
import { renderMicSetup, stopLive } from "./micsetup.js";
import { $, $$, esc, toast, confirmDialog, formDialog, ago, fmtWhen } from "../util.js";

let tab = "devices";
const TABS = [["devices", "Devices & pairing"], ["voice", "Wake word & laptop"], ["prefs", "Preferences"], ["integrations", "Integrations"], ["notify", "Notifications"], ["security", "Security & privacy"], ["health", "System health"]];

export async function render(root, ctx, params = {}) {
  if (params.section) tab = params.section;
  root.innerHTML = `<div class="page-head"><div><h2 class="title">Settings</h2></div></div><div class="tabs">${TABS.map(([k, l]) => `<button data-s="${k}">${l}</button>`).join("")}</div><div id="sv"></div>`;
  $$("[data-s]", root).forEach((b) => b.onclick = () => { tab = b.dataset.s; draw(ctx); });
  await draw(ctx);
  return () => { clearInterval(meterTimer); stopLive(); };
}
export function refresh(e, ctx) { if (e.includes("*") || (tab === "health" && e.includes("health")) || (tab === "prefs" && e.includes("settings"))) draw(ctx); }

const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span></span></label>`;
const row = (title, sub, ctrl) => `<div class="set-row"><div><b>${title}</b>${sub ? `<div class="muted">${sub}</div>` : ""}</div>${ctrl || ""}</div>`;
let meterTimer = null;

async function draw(ctx) {
  clearInterval(meterTimer);
  $$("[data-s]").forEach((b) => b.classList.toggle("active", b.dataset.s === tab));
  const el = $("#sv"); if (!el) return;
  try { await SECTIONS[tab](el, ctx); } catch (e) { el.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}

const SECTIONS = {
  async devices(el, ctx) {
    const devs = await api("/api/devices");
    const local = ctx.desktop?.mode === "local" ? await ctx.desktop.local() : null;
    el.innerHTML = `<div class="grid cols-2">
      ${local ? `<article class="panel" style="grid-column:1/-1"><div class="panel-head"><span class="label">iPhone access (free, private)</span><span id="tsBadge"></span></div><div id="ts"><p class="muted">Checking Tailscale…</p></div></article>` : ""}
      <article class="panel"><div class="panel-head"><span class="label">Pair your iPhone</span></div>
        <ol style="padding-left:18px;margin:0 0 12px;font-size:14px">${local ? "<li>Turn on <b>iPhone access</b> above first.</li>" : ""}<li>Tap <b>Show pairing code</b>.</li><li>Point your iPhone camera at the QR code and open the link in Safari.</li><li>In Safari: Share → <b>Add to Home Screen</b>, then open SABLE from the icon and enable notifications.</li></ol>
        <button class="btn primary" id="pair" ${local && !local.phoneAccess ? "disabled" : ""}>Show pairing code</button><div id="pairOut" style="margin-top:12px"></div></article>
      <article class="panel"><div class="panel-head"><span class="label">Signed-in devices</span></div><ul class="list">${devs.map((d) => `<li class="item" style="${d.revoked_at ? "opacity:.45" : ""}"><span class="dot ${d.revoked_at ? "" : "ok"}"></span><div class="grow"><div>${esc(d.name)} ${d.current ? '<span class="pill ok">this device</span>' : ""}</div><div class="meta">${d.kind} · ${d.revoked_at ? `signed out ${ago(d.revoked_at)}` : `last seen ${ago(d.last_seen)}`}</div></div>${d.revoked_at ? "" : `<button class="btn small ghost" data-ren="${d.id}">Rename</button><button class="btn small danger" data-rev="${d.id}">Sign out</button>`}</li>`).join("")}</ul></article></div>`;
    if (local) drawTailscale(ctx, local);
    $("#pair").onclick = async () => {
      const p = await api("/api/pair/create", { method: "POST" });
      $("#pairOut").innerHTML = `<div class="row wrap" style="align-items:flex-start"><div class="qr">${p.qrSvg}</div><div><div class="label">Or type this code</div><div class="mid mono" style="letter-spacing:.1em">${esc(p.shortCode)}</div><p class="muted" style="font-size:13px">at ${esc(p.url.split("#")[0])}<br>Expires ${fmtWhen(p.expiresAt)}. Works once.</p></div></div>`;
    };
    $$("[data-rev]", el).forEach((b) => b.onclick = async () => { if (await confirmDialog("Sign this device out?", "It will lose access immediately and must be paired again.", { ok: "Sign out", danger: true })) { await api(`/api/devices/${b.dataset.rev}`, { method: "DELETE" }); draw(ctx); } });
    $$("[data-ren]", el).forEach((b) => b.onclick = async () => { const v = await formDialog("Rename device", [{ name: "name", label: "Name", required: true }]); if (v) { await api(`/api/devices/${b.dataset.ren}`, { method: "PATCH", body: v }); draw(ctx); } });
  },

  async voice(el, ctx) {
    const d = ctx.desktop;
    const mics = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) || []).filter((x) => x.kind === "audioinput");
    if (!d) {
      el.innerHTML = `<article class="panel">${row("Voice output", ctx.session.tts ? `Neural British voice (${ctx.session.tts})` : "Browser voice — add ELEVENLABS_API_KEY or OPENAI_API_KEY on the server for the natural butler voice", '<button class="btn small" id="test">Test</button>')}
        ${row("Voice input on this device", voice.sttMode() === "server" ? (ctx.session.sttLocal ? "Whisper on your laptop (free, private)" : "OpenAI Whisper transcription") : voice.sttMode() === "webspeech" ? "Browser speech recognition" : "Unavailable — type instead", "")}
        ${row("Microphone", "Used only while you hold a conversation", `<select class="inp" id="mic" style="max-width:240px"><option value="">System default</option>${mics.map((m) => `<option value="${esc(m.deviceId)}" ${voice.micDeviceId === m.deviceId ? "selected" : ""}>${esc(m.label || "Microphone")}</option>`).join("")}</select>`)}
        ${row("Wake word", "“Hey SABLE” runs in the Windows app on your laptop. iPhone apps can't listen in the background, so on the phone tap the core or mic instead.", "")}</article>`;
      $("#test").onclick = () => { voice.ensureAudio(); voice.speak("Good evening, sir. All systems are operational."); };
      $("#mic").onchange = (e) => { voice.micDeviceId = e.target.value || null; try { localStorage.setItem("jarvis.mic", voice.micDeviceId || ""); } catch {} };
      return;
    }
    const s = await d.getSettings(), st = await d.getStatus();
    el.innerHTML = `<div class="grid cols-2">
      <article class="panel"><div class="panel-head"><span class="label">Wake word</span><span class="pill ${st.wakeWord === "listening" ? "ok" : st.wakeWord === "error" ? "bad" : ""}">${esc(st.wakeWord)}</span></div>
        <p class="muted" style="font-size:13px;margin-top:0">Detection runs entirely on this laptop. No audio leaves the computer until the phrase is heard; then only your command is handled. Without a wake word you can always press ${esc(s.pttShortcut).replace("CommandOrControl", "Ctrl")} or tap the core.</p>
        ${row(`Listen for “${esc(st.wakeName || "Hey SABLE")}”`, "", sw("wake", s.wakeEnabled))}
        ${row("Phrase", st.kws === "error" ? `“Hey SABLE” can't run (${esc(st.kwsError || "")}), so only “Hey JARVIS” works` : st.kws === "ready" ? "What wakes SABLE" : "Starting…", `<select class="inp" id="phrase" style="width:auto">${[["both", "Hey SABLE or Hey JARVIS"], ["sable", "Hey SABLE only"], ["jarvis", "Hey JARVIS only"]].map(([v, n]) => `<option value="${v}" ${v === (s.wakePhrase || "both") ? "selected" : ""}>${n}</option>`).join("")}</select>`)}
        <div class="row" style="align-items:flex-start;gap:12px;margin:10px 0"><div class="grow"><div>Check it with your voice</div><div class="muted" style="font-size:13px" id="wcText">“Hey SABLE” was measured with computer-made voices, not yours. Say it ten times and see how many are heard.</div></div><button class="btn small" id="wc" ${s.wakeEnabled && !st.muted ? "" : "disabled"}>Start</button></div>
        ${s.wakePhrase === "sable" ? "" : row("Also wake on just “JARVIS”", "Without the “hey”", sw("wakeAlone", s.wakeJarvisAlone))}
        ${row("Mute microphone", "Stops all listening immediately (also in the tray menu and Ctrl+Shift+M)", sw("mute", st.muted))}
        ${row("Microphone", st.micDevice ? esc(st.micDevice) : "", `<select class="inp" id="mic" style="max-width:220px"><option value="">System default</option>${mics.map((m) => `<option value="${esc(m.deviceId)}" ${s.micDeviceId === m.deviceId ? "selected" : ""}>${esc(m.label || "Microphone")}</option>`).join("")}</select>`)}
        ${row("“Hey JARVIS” strictness", "Higher = fewer false triggers, may need clearer speech", `<input type="range" id="thr" min="0.3" max="0.95" step="0.05" value="${s.threshold}"><span class="mono" id="thrV" style="width:36px">${s.threshold}</span>`)}
        ${row("Consecutive frames required", "False-trigger protection (each frame is 80 ms)", `<select class="inp" id="frames" style="width:auto">${[1, 2, 3, 4].map((n) => `<option ${n === s.minFrames ? "selected" : ""}>${n}</option>`).join("")}</select>`)}
        ${row("Speech sensitivity", "How loud speech must be to count (after the wake word)", `<input type="range" id="vad" min="0.01" max="0.12" step="0.005" value="${s.vadThreshold}">`)}
        <div style="margin-top:10px"><div class="spread" style="font-size:13px"><span class="muted">Live wake-word score</span><span class="mono" id="score">0.00</span></div><div class="meter" style="margin-top:6px"><i id="meter" style="width:0"></i></div><p class="faint" style="font-size:12px">Say “Hey JARVIS” to see it peak. Last detection: <span id="lastWake">${st.lastWake ? fmtWhen(st.lastWake) : "none yet"}</span></p>
        ${st.error ? `<p class="error">${esc(st.error)}</p>` : ""}</div>
      </article>
      <article class="panel"><div class="panel-head"><span class="label">Windows app</span><span class="faint" style="font-size:12px">v${esc(d.version)}</span></div>
        ${row("Start with Windows", "SABLE starts in the tray when you sign in", sw("autostart", s.autoStart))}
        ${row("Close to tray", "Closing the window keeps SABLE running. Use Exit SABLE in the tray to quit.", sw("tray", s.closeToTray))}
        ${row("Push-to-talk shortcut", "Works from any app", `<span class="mono">${esc(s.pttShortcut).replace("CommandOrControl", "Ctrl")}</span>`)}
        ${row("Computer control", "Let SABLE open allowlisted apps, folders and documents", sw("computer", s.computerEnabled))}
        ${d.mode === "local" ? row("API keys & AI model", "SABLE runs on this laptop; keys are stored encrypted by Windows", '<button class="btn small" id="keys">Open</button>') : ""}
        ${row("Voice output", ctx.session.tts ? `Neural (${ctx.session.tts})` : "Windows voice (add a TTS key on the server for the butler voice)", '<button class="btn small" id="test">Test</button>')}
        <div class="label" style="margin-top:12px">Named shortcuts</div><p class="muted" style="font-size:13px;margin:4px 0 8px">“Open my SABLE project” opens the shortcut called “SABLE project”.</p>
        <ul class="list" id="bm">${Object.entries(s.bookmarks || {}).map(([k, v]) => `<li class="item"><div class="grow"><div>${esc(k)}</div><div class="meta mono">${esc(v)}</div></div><button class="x" data-bm="${esc(k)}" aria-label="Remove">×</button></li>`).join("") || '<li class="faint" style="font-size:13px">None yet.</li>'}</ul>
        <button class="btn small" id="addBm" style="margin-top:8px">+ Add shortcut</button>
        <div class="row" style="margin-top:14px"><button class="btn danger small" id="exit">Exit SABLE</button></div>
      </article></div>`;
    const set = (patch) => d.setSettings(patch);
    $("#wake").onchange = (e) => set({ wakeEnabled: e.target.checked });
    $("#phrase").onchange = async (e) => { await set({ wakePhrase: e.target.value }); this.voice(el, ctx); };
    let stopCheck = null;
    const check = async () => {
      if (stopCheck) return stopCheck();
      const text = $("#wcText"), btn = $("#wc"); let heard = 0;
      const off = d.onWakeCheck((r) => { heard = r.heard; if (text.isConnected) text.textContent = `Heard ${heard}. Say it ten times, a few seconds apart.`; });
      await d.wakeCheck(true); btn.textContent = "Done"; text.textContent = "Listening. Say “Hey SABLE” ten times, a few seconds apart. SABLE won't answer while you're checking.";
      const timer = setTimeout(() => stopCheck?.(), 90_000), gone = setInterval(() => { if (!btn.isConnected) stopCheck?.(); }, 1000);
      stopCheck = async () => { stopCheck = null; clearTimeout(timer); clearInterval(gone); off(); await d.wakeCheck(false); if (!btn.isConnected) return; btn.textContent = "Start again"; text.textContent = `Heard ${heard} time${heard === 1 ? "" : "s"}. ${heard >= 9 ? "That's reliable." : heard >= 6 ? "Usable. Being nearer the microphone usually helps." : "Not reliable with this microphone and voice. Try “Hey JARVIS”, or press the shortcut."}`; };
    };
    $("#wc").onclick = check;
    if ($("#wakeAlone")) $("#wakeAlone").onchange = (e) => set({ wakeJarvisAlone: e.target.checked });
    $("#mute").onchange = (e) => d.setMuted(e.target.checked);
    $("#mic").onchange = (e) => set({ micDeviceId: e.target.value || null });
    $("#thr").oninput = (e) => { $("#thrV").textContent = e.target.value; };
    $("#thr").onchange = (e) => set({ threshold: Number(e.target.value) });
    $("#frames").onchange = (e) => set({ minFrames: Number(e.target.value) });
    $("#vad").onchange = (e) => { set({ vadThreshold: Number(e.target.value) }); voice.vadThreshold = Number(e.target.value); };
    $("#autostart").onchange = (e) => set({ autoStart: e.target.checked });
    $("#tray").onchange = (e) => set({ closeToTray: e.target.checked });
    $("#computer").onchange = (e) => set({ computerEnabled: e.target.checked });
    $("#test").onclick = () => { voice.ensureAudio(); voice.speak("Good evening, sir. I'm online, and all available systems are operational."); };
    $("#keys")?.addEventListener("click", () => d.openKeys());
    $("#exit").onclick = async () => { if (await confirmDialog("Exit SABLE?", "The wake word and background services on this laptop will stop until you start SABLE again.", { ok: "Exit", danger: true })) d.quit(); };
    $("#addBm").onclick = async () => {
      const v = await formDialog("New shortcut", [{ name: "name", label: "Name (what you'll say)", required: true, placeholder: "SABLE project" }, { name: "target", label: "Folder, file or https link", required: true, placeholder: "C:\\Users\\you\\Projects\\jarvis" }]);
      if (v) { await set({ bookmarks: { ...(s.bookmarks || {}), [v.name]: v.target } }); draw(ctx); }
    };
    $$("[data-bm]", el).forEach((b) => b.onclick = async () => { const bm = { ...(s.bookmarks || {}) }; delete bm[b.dataset.bm]; await set({ bookmarks: bm }); draw(ctx); });
    meterTimer = setInterval(async () => {
      const x = await d.getStatus().catch(() => null); if (!x || !$("#meter")) return;
      $("#meter").style.width = `${Math.round((x.lastScore || 0) * 100)}%`;
      $("#score").textContent = (x.lastScore || 0).toFixed(2);
      if (x.lastWake) $("#lastWake").textContent = fmtWhen(x.lastWake);
    }, 120);
  },

  async prefs(el, ctx) {
    const s = await api("/api/settings");
    el.innerHTML = `<div class="grid cols-2">
      <article class="panel"><div class="panel-head"><span class="label">Location & units</span></div>
        ${row("Home location", esc(s.home.place), '<button class="btn small" id="loc">Change</button>')}
        ${row("Use my current location", "Sets home from this device's GPS", '<button class="btn small" id="gps">Use GPS</button>')}
        ${row("Units", "", `<select class="inp" id="units" style="width:auto"><option value="metric" ${s.units === "metric" ? "selected" : ""}>°C, km/h</option><option value="imperial" ${s.units === "imperial" ? "selected" : ""}>°F, mph</option></select>`)}
        ${row("Time zone", "Used for reminders, briefings and month boundaries", `<input class="inp" id="tz" value="${esc(s.timezone)}" style="max-width:200px">`)}
      </article>
      <article class="panel"><div class="panel-head"><span class="label">Daily briefing</span></div>
        ${row("Deliver a morning briefing", "Push notification + spoken on tap", sw("bOn", s.briefing.enabled))}
        ${row("Time", "", `<input class="inp" type="time" id="bTime" value="${esc(s.briefing.time)}" style="width:auto">`)}
        ${Object.entries({ weather: "Weather", calendar: "Calendar", tasks: "Tasks & reminders", finance: "Financial overview", projects: "Project progress", news: "Relevant news (web search)" }).map(([k, l]) => row(l, "", sw(`bs_${k}`, s.briefing.sections[k]))).join("")}
      </article>
      <article class="panel"><div class="panel-head"><span class="label">Intelligence</span></div>
        ${row("Background idea engine", `One new business idea ${s.ideas.everyMinutes >= 1440 ? "a day" : `every ${s.ideas.everyMinutes} minutes`}. Each uses paid AI, within your limits`, sw("ideas", s.ideas.enabled))}
        ${row("Let SABLE save memories automatically", "Sensitive ones still need your approval", sw("memAuto", s.memory.autoSave))}
        ${row("Keep summaries of long conversations as memories", "Off: a long conversation's summary stays with that conversation only. Things you ask SABLE to remember are always kept", sw("memSum", s.memory.saveSummaries === true))}
        ${row("Computer control", "Allow actions on your laptop", sw("comp", s.computer.enabled))}
      </article>
      <article class="panel"><div class="panel-head"><span class="label">Finance</span></div>
        ${row("Include finances in SABLE answers & briefings", "", sw("fin", s.finance.enabled))}
        ${row("Safety buffer", "Kept aside in “can I afford it?” answers", `<input class="inp" type="number" id="buf" value="${(s.finance.buffer / 100).toFixed(0)}" style="width:100px"> £`)}
      </article></div>`;
    const patch = (p) => api("/api/settings", { method: "PATCH", body: p }).then(() => toast("Saved.")).catch((e) => toast(e.message));
    $("#units").onchange = (e) => patch({ units: e.target.value });
    $("#tz").onchange = (e) => patch({ timezone: e.target.value.trim() });
    $("#bOn").onchange = (e) => patch({ briefing: { enabled: e.target.checked } });
    $("#bTime").onchange = (e) => patch({ briefing: { time: e.target.value } });
    for (const k of ["weather", "calendar", "tasks", "finance", "projects", "news"]) $(`#bs_${k}`).onchange = (e) => patch({ briefing: { sections: { [k]: e.target.checked } } });
    $("#ideas").onchange = (e) => patch({ ideas: { enabled: e.target.checked } });
    $("#memAuto").onchange = (e) => patch({ memory: { autoSave: e.target.checked } });
    $("#memSum").onchange = (e) => patch({ memory: { saveSummaries: e.target.checked } });
    $("#comp").onchange = (e) => patch({ computer: { enabled: e.target.checked } });
    $("#fin").onchange = (e) => patch({ finance: { enabled: e.target.checked } });
    $("#buf").onchange = (e) => patch({ finance: { buffer: Math.round(Number(e.target.value) * 100) } });
    $("#loc").onclick = async () => {
      const v = await formDialog("Find a place", [{ name: "q", label: "Town or city", required: true }]);
      if (!v) return;
      const res = await api(`/api/geocode?q=${encodeURIComponent(v.q)}`);
      if (!res.length) return toast("No match found.");
      const pick = await formDialog("Choose", [{ name: "i", label: "Place", type: "select", value: "0", options: res.map((r, i) => [String(i), r.name]) }]);
      if (!pick) return;
      const r = res[Number(pick.i)];
      await patch({ home: { lat: r.lat, lon: r.lon, place: r.name }, ...(r.timezone ? { timezone: r.timezone } : {}) });
      draw(ctx);
    };
    $("#gps").onclick = () => navigator.geolocation?.getCurrentPosition(async (p) => {
      await patch({ home: { lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), place: "Current location" } }); draw(ctx);
    }, () => toast("Location permission was declined."), { timeout: 10000 });
  },

  async integrations(el, ctx) {
    const h = await api("/api/health");
    const i = h.integrations;
    const localMode = ctx.desktop?.mode === "local";
    const item = (name, ok, detail, how) => `<li class="item"><span class="dot ${ok === true ? "ok" : ok === "warn" ? "warn" : "bad"}"></span><div class="grow"><div><b>${name}</b></div><div class="meta">${detail}</div>${how ? `<div class="meta faint">${how}</div>` : ""}</div></li>`;
    el.innerHTML = `<article class="panel">${localMode ? '<div class="spread" style="margin-bottom:10px"><span class="muted">SABLE runs on this laptop. Add or change keys in the keys window.</span><button class="btn small primary" id="openKeys">API keys & AI model</button></div>' : ""}<ul class="list">
      ${item("Local AI (free)", ctx.session?.ai?.localReady ? true : "warn", ctx.session?.ai?.localReady ? "Answering everyday conversation on this computer" : esc(ctx.session?.ai?.localProblem || "Not set up"), ctx.session?.ai?.localReady ? "" : "Set it up in AI & costs.")}
      ${item("Claude API (optional, paid)", i.ai.claude ? true : "warn", i.ai.claude ? `Model ${esc(i.ai.model)}. SABLE asks before using it` : "Not set up", i.ai.claude ? "" : "SABLE works without it. Add a key only if you want research, agents or advanced answers.")}
      ${item("Web research", i.webSearch && i.ai.claude ? true : "warn", i.webSearch ? "Claude web search with citations. Paid, asks first" : "Disabled (JARVIS_WEB_SEARCH=false)")}
      ${item("Voice output", i.voice.tts ? true : "warn", i.voice.tts ? `Neural voice via ${i.voice.tts}` : "Browser voices only", i.voice.tts ? "" : "Add ELEVENLABS_API_KEY (recommended) or OPENAI_API_KEY.")}
      ${item("Voice input", i.voice.stt ? true : "warn", i.voice.sttLocal?.available ? "Whisper on this laptop — free and private" : i.voice.stt ? "OpenAI Whisper" : "Not available", i.voice.stt ? "" : "Install the Windows app (built-in speech recognition) or add an OpenAI API key.")}
      ${item("Monzo", i.monzo.connection?.status === "active" ? true : i.monzo.configured ? "warn" : false, i.monzo.connection ? `Connection ${esc(i.monzo.connection.status)} · synced ${ago(i.monzo.connection.last_sync_at)}` : i.monzo.configured ? "Configured — connect from Money" : "Not configured", i.monzo.configured ? "" : "Create a confidential client at developers.monzo.com and add MONZO_CLIENT_ID / MONZO_CLIENT_SECRET.")}
      ${item("Google Calendar", i.google.connection ? true : i.google.configured ? "warn" : false, i.google.connection ? `Connected · synced ${ago(i.google.connection.last_sync_at)}` : i.google.configured ? "Configured — connect from Agenda" : "Not configured (SABLE's own calendar works)", i.google.configured ? "" : "Create an OAuth client in Google Cloud and add GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.")}
      ${item("Weather", true, "Open-Meteo (no key required)")}
    </ul></article>`;
    $("#openKeys")?.addEventListener("click", () => ctx.desktop.openKeys());
  },

  async notify(el, ctx) {
    const supported = "serviceWorker" in navigator && "PushManager" in window;
    const isIOS = /iPhone|iPad/.test(navigator.userAgent);
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    let sub = null; if (supported) { const reg = await navigator.serviceWorker.ready; sub = await reg.pushManager.getSubscription(); }
    el.innerHTML = `<article class="panel">
      ${ctx.desktop ? row("Windows notifications", "The Windows app shows native notifications and speaks reminders aloud while it's running.", '<span class="pill ok">on</span>') : ""}
      ${!ctx.desktop ? row("Push notifications on this device", !supported ? (isIOS && !standalone ? "On iPhone: open in Safari → Share → Add to Home Screen, then open SABLE from the icon." : "Not supported in this browser.") : sub ? "On" : Notification.permission === "denied" ? "Blocked in system settings" : "Off", supported ? `<button class="btn small ${sub ? "" : "primary"}" id="push">${sub ? "Turn off" : "Turn on"}</button>` : "") : ""}
      ${row("Send a test notification", "To every subscribed device", '<button class="btn small" id="test">Send</button>')}
      <p class="faint" style="font-size:13px">Reminders, the daily briefing, research results and new ideas are sent from the server, so they arrive even when every app is closed.</p></article>`;
    $("#test").onclick = async () => { const r = await api("/api/push/test", { method: "POST" }); toast(r.sent ? `Sent to ${r.sent} device(s).` : "No phones subscribed yet; open apps were notified live."); };
    $("#push")?.addEventListener("click", async () => {
      const reg = await navigator.serviceWorker.ready;
      if (sub) { await api("/api/push/unsubscribe", { method: "POST", body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); return draw(ctx); }
      void reg;
      try { await (await import("../iphone.js")).enablePush(ctx); toast(`Notifications on, ${ctx.settings.profile?.title || "Sir"}.`); } catch (e) { toast(e.message, 7000); }
      draw(ctx);
    });
  },

  async security(el, ctx) {
    const audit = await api("/api/audit?limit=60");
    el.innerHTML = `<div class="grid cols-2">
      <article class="panel"><div class="panel-head"><span class="label">Account</span></div>
        ${row("Change password", "Signs out every other device", '<button class="btn small" id="pw">Change</button>')}
        ${row("Sign out of this device", "", '<button class="btn small" id="logout">Sign out</button>')}
        ${row("Recovery codes", `<span id="rcLeft">Checking…</span>`, '<button class="btn small" id="rc">New codes</button>')}
        ${row("Export memories", "Download everything SABLE remembers", '<a class="btn small" href="/api/memories/export" download>Export</a>')}
        ${row("Delete conversation history", "Removes every conversation on every device", '<button class="btn small danger" id="wipeConv">Delete</button>')}
        ${row("Delete account", "Removes your account, every record and every file from this server", '<button class="btn small danger" id="delAcc">Delete account</button>')}
        <div class="label" style="margin-top:14px">How your data is protected</div>
        <ul style="font-size:13px;padding-left:18px" class="muted"><li>All traffic is HTTPS; sessions are random tokens stored only as hashes, rotated daily and expiring after inactivity.</li><li>Every device is individually authorised and can be signed out instantly.</li><li>Bank and calendar tokens are encrypted on the server (AES-256-GCM) and never sent to your devices. SABLE never sees your bank password.</li><li>Finance access is read-only. Calendar changes and clashing bookings need your confirmation.</li><li>The wake word runs locally on your laptop; idle microphone audio is never uploaded.</li><li>Computer control is limited to an allowlist: no shell, no deleting, installing or changing settings.</li></ul>
      </article>
      <article class="panel"><div class="panel-head"><span class="label">Audit log</span></div><div class="scroll-x" style="max-height:480px;overflow-y:auto"><table class="tbl"><tbody>${audit.map((a) => `<tr><td class="mono faint" style="white-space:nowrap">${fmtWhen(a.at)}</td><td>${esc(a.action)}</td><td class="muted">${esc(a.device_name || "")}${a.detail?.action ? ` · ${esc(a.detail.action)}` : ""}${a.ip ? ` · ${esc(a.ip)}` : ""}</td></tr>`).join("")}</tbody></table></div></article></div>`;
    $("#pw").onclick = async () => {
      const v = await formDialog("Change password", [{ name: "current", label: "Current password", type: "password", required: true }, { name: "next", label: "New password (10+ characters)", type: "password", required: true }]);
      if (!v) return;
      try { await api("/api/password", { method: "POST", body: v }); toast("Password changed. Other devices were signed out."); } catch (e) { toast(e.message); }
    };
    api("/api/recovery-codes").then((r) => { const x = $("#rcLeft"); if (x) x.textContent = r.left ? `${r.left} unused. Each gets you back in once if you forget your password` : "None yet. Without one, a forgotten password can't be reset, because SABLE has no email service"; });
    $("#rc").onclick = async () => {
      const v = await formDialog("New recovery codes", [{ name: "password", label: "Your password", type: "password", required: true, hint: "Older unused codes stop working." }], { ok: "Create codes" });
      if (!v) return;
      try { const { codes } = await api("/api/recovery-codes", { method: "POST", body: v }); await formDialog("Save these now", [{ name: "c", label: "They are shown only once. Keep them somewhere other than this device", type: "textarea", value: codes.join("\n") }], { ok: "I've saved them" }); draw(ctx); } catch (e) { toast(e.message, 6000); }
    };
    $("#delAcc").onclick = async () => {
      const v = await formDialog("Delete your account", [{ name: "password", label: "Your password", type: "password", required: true }, { name: "confirm", label: "Type DELETE MY ACCOUNT", required: true, hint: "Everything is removed for good, backups included. Download your data first if you want a copy." }], { ok: "Delete everything" });
      if (!v) return;
      try { await api("/api/account/delete", { method: "POST", body: v }); location.replace("/"); } catch (e) { toast(e.message, 7000); }
    };
    $("#logout").onclick = async () => { await api("/api/logout", { method: "POST" }); location.reload(); };
    $("#wipeConv").onclick = async () => {
      if (!(await confirmDialog("Delete all conversations?", "This can't be undone.", { ok: "Delete", danger: true }))) return;
      const { list } = await api("/api/conversations");
      for (const c of list) await api(`/api/conversations/${c.id}`, { method: "DELETE" });
      toast("Conversation history deleted.");
    };
  },

  async health(el) {
    const h = await api("/api/health");
    const label = { ok: ["Running", "ok"], waiting: ["Waiting for first run", "warn"], error: ["Error", "bad"], stale: ["Not running on schedule", "bad"], disabled: ["Switched off", ""], not_configured: ["Not configured", ""] };
    el.innerHTML = `<div class="grid cols-2">
      <article class="panel"><div class="panel-head"><span class="label">Background services (server)</span><span class="faint" style="font-size:12px">up ${Math.round(h.server.uptime / 60)} min · Node ${esc(h.server.node)}</span></div>
        ${h.services.map((s) => `<div class="svc"><span class="dot ${label[s.state][1]}"></span><div><b>${esc(s.label)}</b><div class="muted" style="font-size:12px">${label[s.state][0]}${s.lastOk ? ` · last success ${ago(s.lastOk)}` : ""}${s.lastError ? ` · <span style="color:var(--bad)">${esc(s.lastError)}</span>` : ""}${s.note ? `<br>${esc(s.note)}` : ""}</div></div></div>`).join("")}
        <p class="faint" style="font-size:12px">Last backup: ${h.backup ? `${esc(h.backup.file)} (${ago(h.backup.at)})` : "none yet"}</p></article>
      <article class="panel"><div class="panel-head"><span class="label">Laptop (wake word & computer control)</span></div>
        ${h.desktops.length ? h.desktops.map((d) => `<div class="svc"><span class="dot ${d.online ? (d.status?.wakeWord === "listening" ? "live" : "warn") : ""}"></span><div><b>${esc(d.deviceName)}</b><div class="muted" style="font-size:12px">${d.online ? `Online · wake word ${esc(d.status?.wakeWord || "unknown")}${d.status?.muted ? " · microphone muted" : ""}${d.status?.error ? ` · ${esc(d.status.error)}` : ""}` : `Offline since ${ago(d.offlineAt || d.at)} — asleep, shut down, or SABLE exited`}</div></div></div>`).join("")
          : '<p class="muted">The Windows app hasn\'t connected yet. Install it and sign in; its status appears here.</p>'}
        <p class="faint" style="font-size:12px">While the laptop sleeps or is offline, the wake word is unavailable. Reminders and briefings still arrive on your phone from the server.</p></article></div>`;
  },
};

async function drawTailscale(ctx, local) {
  const el = $("#ts"); if (!el) return;
  const d = ctx.desktop;
  const st = await d.tailscaleStatus();
  const badge = $("#tsBadge");
  if (local.phoneAccess && st.serving) {
    badge.innerHTML = '<span class="pill ok">on</span>';
    el.innerHTML = `<p style="margin-top:0">Your iPhone reaches SABLE at <b class="mono">${esc(local.phoneUrl)}</b> through Tailscale. Only devices signed in to your Tailscale account can open it.</p>
      <ol style="padding-left:18px;font-size:14px"><li>On the iPhone, install <b>Tailscale</b> from the App Store and sign in with the same account. Leave it connected.</li><li>Below, tap <b>Show pairing code</b> and scan it with the iPhone camera.</li></ol>
      <p class="faint" style="font-size:13px">When this laptop is off or asleep, the phone can't reach SABLE; reminders wait until it's back.</p>
      <button class="btn small ghost" id="tsOff">Turn off iPhone access</button>`;
    $("#tsOff").onclick = async () => { await d.tailscaleDisable(); toast("iPhone access turned off."); };
    return;
  }
  badge.innerHTML = '<span class="pill">off</span>';
  const steps = !st.installed
    ? `<p style="margin-top:0">To use SABLE on your iPhone for free, install <b>Tailscale</b> (a free private network) on this laptop and your iPhone. Nothing is opened to the public internet.</p><div class="row wrap"><button class="btn small primary" id="tsGet">Download Tailscale for Windows</button><button class="btn small" id="tsCheck">I've installed it</button></div>`
    : !st.running
      ? `<p style="margin-top:0">Tailscale is installed. Open it from the system tray and <b>sign in</b> (a free personal account is fine), then:</p><button class="btn small" id="tsCheck">Check again</button>`
      : `<p style="margin-top:0">Tailscale is connected as <b class="mono">${esc(st.dnsName)}</b>. Turn on iPhone access to give your own devices a private HTTPS address for SABLE.</p><button class="btn small primary" id="tsOn">Turn on iPhone access</button><p class="error" id="tsErr"></p>`;
  el.innerHTML = steps;
  $("#tsGet")?.addEventListener("click", () => d.tailscaleOpen("https://tailscale.com/download/windows"));
  $("#tsCheck")?.addEventListener("click", () => drawTailscale(ctx, local));
  $("#tsOn")?.addEventListener("click", async (e) => {
    e.target.disabled = true; e.target.textContent = "Turning on…";
    const r = await d.tailscaleEnable();
    if (r.ok) { toast("iPhone access is on."); return; }   // app reloads with the new address
    $("#tsErr").innerHTML = `${esc(r.error)}${r.enableUrl ? ' <button class="btn small" id="tsLink">Open approval page</button>' : ""}`;
    $("#tsLink")?.addEventListener("click", () => d.tailscaleOpen(r.enableUrl));
    e.target.disabled = false; e.target.textContent = "Try again";
  });
}

try { voice.micDeviceId = localStorage.getItem("jarvis.mic") || null; } catch {}

// ---------------------------------------------------------------- Ultimate upgrade sections
const LVL = ["None", "A little", "Moderate", "Plenty"];
const lvlOf = (v, d) => (Number.isFinite(+v) && v !== "" && v !== null ? Math.max(0, Math.min(3, Math.round(+v))) : v === "none" ? 0 : v === "dry" ? 1 : d);
const P = (p) => api("/api/settings", { method: "PATCH", body: p }).then(() => toast("Saved.")).catch((e) => toast(e.message));
Object.assign(SECTIONS, {
  async profile(el) {
    const s = await api("/api/settings");
    const pr = s.profile || {}, pe = s.personality || {};
    el.innerHTML = `<div class="grid cols-2"><article class="panel"><div class="panel-head"><span class="label">About you</span></div>
      <div class="stack"><label class="field"><span>Your name</span><input class="inp" id="pName" value="${esc(pr.name || "")}" placeholder="Dylan"></label>
      <label class="field"><span>How SABLE addresses you</span><input class="inp" id="pTitle" value="${esc(pr.title || "Sir")}" placeholder="Sir"><span class="hint">“Good morning, ${esc(pr.title || "Sir")}.”</span></label>
      <div class="grid cols-2"><label class="field"><span>City</span><input class="inp" id="pCity" value="${esc(pr.city || "")}"></label><label class="field"><span>Country</span><input class="inp" id="pCountry" value="${esc(pr.country || "")}"></label></div>
      <div class="row end"><button class="btn small primary" id="pSave">Save</button></div></div></article>
      <article class="panel"><div class="panel-head"><span class="label">Personality</span></div>
        ${row("Reply length", "Spoken replies are kept short either way", `<select class="inp" id="verb" style="width:auto"><option value="brief" ${pe.verbosity !== "detailed" ? "selected" : ""}>Brief</option><option value="detailed" ${pe.verbosity === "detailed" ? "selected" : ""}>More detail</option></select>`)}
        ${row("Form of address", `How often SABLE calls you “${esc(pr.title || "Sir")}”`, `<select class="inp" id="pSir" style="width:auto">${[["never", "Never"], ["rarely", "Rarely"], ["occasionally", "Occasionally"], ["often", "Often"]].map(([k, l]) => `<option value="${k}" ${(pe.sir || "occasionally") === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
        ${row("Voice mode", "Or say “Hey SABLE, switch to concise mode”", `<select class="inp" id="pMode" style="width:auto">${[["standard", "Standard"], ["cinematic", "Cinematic"], ["concise", "Concise"], ["professional", "Professional"], ["focus", "Focus (fewer interruptions)"]].map(([k, l]) => `<option value="${k}" ${(pe.mode || "standard") === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
        ${[["formality", "Formality", "Relaxed → very formal", 2], ["humour", "Humour", "None → plenty of dry wit", 1], ["cinematic", "Cinematic language", "Plain → film-style system phrasing", 1]].map(([k, l, sub, d]) => row(l, sub, `<div class="row" style="gap:8px"><input type="range" min="0" max="3" step="1" id="pl-${k}" value="${lvlOf(pe[k], d)}" aria-label="${l}"><b id="plv-${k}" style="min-width:64px">${LVL[lvlOf(pe[k], d)]}</b></div>`)).join("")}
        <p class="faint" style="font-size:12.5px">Whatever the setting, SABLE only states facts from your data or cited sources, and only confirms an action once it has actually been done.</p></article></div>`;
    $("#pSave").onclick = () => P({ profile: { name: $("#pName").value, title: $("#pTitle").value, city: $("#pCity").value, country: $("#pCountry").value } });
    $("#verb").onchange = (e) => P({ personality: { verbosity: e.target.value } });
    $("#pMode").onchange = (e) => P({ personality: { mode: e.target.value } });
    $("#pSir").onchange = (e) => P({ personality: { sir: e.target.value } });
    for (const k of ["formality", "humour", "cinematic"]) {
      $(`#pl-${k}`).oninput = (e) => { $(`#plv-${k}`).textContent = LVL[e.target.value]; };
      $(`#pl-${k}`).onchange = (e) => P({ personality: { [k]: Number(e.target.value) } });
    }
  },
  async conversation(el, ctx) {
    const s = await api("/api/settings");
    const v = s.voice || {};
    const voices = "speechSynthesis" in window ? speechSynthesis.getVoices().filter((x) => x.lang?.startsWith("en")) : [];
    // Only voices that can actually be used here are offered (a premium voice needs its key; the local one its model).
    const PROV = { auto: "Automatic", elevenlabs: "ElevenLabs (your key, billed by ElevenLabs)", openai: "OpenAI (your key, billed by OpenAI)", piper: "Local voice (free, on this laptop)", browser: "Browser / Windows voice (free)" };
    for (const n of ["Emma", "Isabella", "George", "Lewis"]) PROV[`kokoro-${n.toLowerCase()}`] = `${n}, natural voice (free, on this laptop)`;
    const provs = ctx.session?.ttsProviders || ["auto", "browser"];
    const provLine = ctx.session?.tts ? `Speaking now: ${esc(PROV[ctx.session.tts] || ctx.session.tts)}` : "Speaking now: the browser / Windows voice";
    el.innerHTML = `<div class="grid cols-2"><article class="panel"><div class="panel-head"><span class="label">Continuous conversation</span></div>
      ${row("Keep listening after each answer", "After “Hey SABLE”, ask follow-ups without the wake word. Ends on silence, “End conversation” or “Stop listening”.", sw("cont", v.continuous !== false))}
      ${row("Silence before standby", "How long SABLE waits for a follow-up", `<input class="inp" type="number" id="tout" min="3" max="60" value="${v.timeoutSec || 8}" style="width:80px"> s`)}
      ${row("“Stay with me” keeps listening for", "", `<input class="inp" type="number" id="stay" min="30" max="900" value="${v.stayWithMeSec || 120}" style="width:90px"> s`)}
      ${row("Interrupt by saying “SABLE”", "Stops SABLE mid-sentence (barge-in)", sw("barge", v.bargeIn !== false))}
      ${ctx.desktop ? row("Interrupt with “Wait” or “Hold on”", "While SABLE is talking: “Wait, explain that again” stops it and is taken as your next request. Ignored when it's SABLE's own voice saying a similar word", sw("iwords", v.interruptWords !== false)) : ""}
      ${row("Listening chime", "", sw("chime", v.chime !== false))}
      <p class="faint" style="font-size:12.5px">The microphone only records after the wake word, a key press or a tap — never while idle — and audio is only processed on this laptop unless you use a cloud speech service.</p></article>
      <article class="panel"><div class="panel-head"><span class="label">Speaking</span></div>
      ${row("Voice", `<span id="vnow">${provLine}</span>`, `<select class="inp" id="vprov" style="max-width:230px">${provs.map((k) => `<option value="${k}" ${(v.provider || "auto") === k ? "selected" : ""}>${esc(PROV[k])}</option>`).join("")}</select>`)}
      ${provs.some((k) => k.startsWith("kokoro-")) ? '<p class="faint" style="font-size:12.5px">The natural voices are a lot more work for your computer. If one is too slow here, the local voice speaks instead.</p>' : ""}
      ${row("Preview", "Hear each available voice", `<div class="row" style="gap:6px;flex-wrap:wrap">${provs.filter((k) => k !== "auto").map((k) => `<button class="btn small ghost" data-prev="${k}">${esc(PROV[k].split(" (")[0])}</button>`).join("")}</div>`)}
      ${row("Speaking speed", "For every voice. Say “speak more slowly” to slow down for one conversation", `<input type="range" id="vspeed" min="0.8" max="1.2" step="0.05" value="${v.speed || 1}" style="width:140px"> <span id="vspeedV" class="mono">${(v.speed || 1).toFixed(2)}×</span>`)}
      ${row("Voice volume", "", `<input type="range" id="vvol" min="0" max="1" step="0.05" value="${v.volume ?? 1}" style="width:140px"> <span id="vvolV" class="mono">${Math.round((v.volume ?? 1) * 100)}%</span>`)}
      ${row("Browser voice", "Used when no other voice is available, or chosen above", `<select class="inp" id="vname" style="max-width:230px"><option value="">Automatic (British)</option>${voices.map((x) => `<option ${x.name === v.voiceName ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`)}
      ${row("Speak replies to typed messages", "", sw("spk", v.speakReplies !== false))}
      ${row("Read briefings aloud", "", sw("spkB", v.speakBriefings !== false))}
      ${row("Say reminders and alerts aloud", "On the laptop", sw("spkN", v.speakNotifications !== false))}
      <div class="field" style="margin-top:8px"><span>Pronunciations</span><textarea class="inp" id="vpron" rows="3" placeholder="Dhekelia = Deh-kay-lia" style="font-family:var(--mono);font-size:12.5px">${esc((v.pronunciations || []).map((x) => `${x.from} = ${x.to}`).join("\n"))}</textarea><span class="hint">One per line: <i>word = how to say it</i>. Applied to every voice.</span></div>
      <div class="row" style="margin-top:8px"><button class="btn small" id="vpronSave">Save pronunciations</button><span class="faint" id="vstate" style="font-size:12.5px"></span></div></article></div>`;
    const b = (id, key) => $(`#${id}`).onchange = (e) => P({ voice: { [key]: e.target.checked } });
    b("cont", "continuous"); b("barge", "bargeIn"); b("chime", "chime"); b("spk", "speakReplies"); b("spkB", "speakBriefings"); b("spkN", "speakNotifications");
    $("#tout").onchange = (e) => P({ voice: { timeoutSec: Number(e.target.value) } });
    $("#stay").onchange = (e) => P({ voice: { stayWithMeSec: Number(e.target.value) } });
    $("#iwords")?.addEventListener("change", (e) => P({ voice: { interruptWords: e.target.checked } }));
    $("#vname").onchange = (e) => { voice.configure({ voiceName: e.target.value }); P({ voice: { voiceName: e.target.value } }); };
    // A natural voice may be standing aside because it was too slow here: say which voice is really heard.
    const showNatural = async () => {
      const want = $("#vprov")?.value, k = want === "auto" ? ctx.session?.tts : want;
      if (!k?.startsWith("kokoro-")) { if (k) $("#vnow").textContent = `Speaking now: ${PROV[k]}`; return; }
      const n = (await api("/api/health").catch(() => null))?.integrations?.voice?.ttsLocal?.natural, box = $("#vnow");
      if (n && box) box.textContent = n.state === "slow" ? "This voice was too slow on this computer, so the local voice is speaking" : n.state === "error" ? "This voice couldn't start, so the local voice is speaking" : `Speaking now: ${PROV[k]}`;
    };
    if (ctx.session?.tts?.startsWith("kokoro-")) showNatural();
    $("#vprov").onchange = async (e) => { await P({ voice: { provider: e.target.value } }); showNatural(); };
    $("#vspeed").oninput = (e) => { $("#vspeedV").textContent = `${Number(e.target.value).toFixed(2)}×`; };
    $("#vspeed").onchange = (e) => { voice.configure({ speed: Number(e.target.value) }); P({ voice: { speed: Number(e.target.value) } }); };
    $("#vvol").oninput = (e) => { $("#vvolV").textContent = `${Math.round(e.target.value * 100)}%`; voice.configure({ volume: Number(e.target.value) }); };
    $("#vvol").onchange = (e) => P({ voice: { volume: Number(e.target.value) } });
    $("#vpronSave").onclick = () => {
      const list = $("#vpron").value.split("\n").map((l) => l.split("=")).filter((p) => p.length >= 2).map(([f, ...t]) => ({ from: f.trim(), to: t.join("=").trim() })).filter((x) => x.from && x.to);
      voice.configure({ pronunciations: list }); P({ voice: { pronunciations: list } });
    };
    // Preview: the same line in each available voice, at the current speed and volume.
    const line = "Not bad at all. Everything's running normally, and nothing particularly dramatic on the horizon.";
    el.querySelectorAll("[data-prev]").forEach((btn) => btn.onclick = async () => {
      const k = btn.dataset.prev; voice.ensureAudio(); voice.stop();
      if (k === "browser") { const t = voice.cfg.tts; voice.cfg.tts = null; try { await voice.speak(line); } finally { voice.cfg.tts = t; } $("#vstate").textContent = "Browser voice."; return; }
      $("#vstate").textContent = "Preparing…";
      const t0 = performance.now();
      try {
        const r = await fetch("/api/tts", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-jarvis": "1" }, body: JSON.stringify({ text: line, preview: k }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
        const buf = await voice.ctx.decodeAudioData(await r.arrayBuffer());
        $("#vstate").textContent = `${PROV[k].split(" (")[0]} · ready in ${Math.round(performance.now() - t0)} ms`;
        if (r.headers.get("x-tts-too-slow")) $("#vstate").textContent += ". Too slow for conversation at the moment: if you choose it, the local voice speaks until it is fast enough.";
        const src = voice.ctx.createBufferSource(); src.buffer = buf; src.connect(voice.out); src.start();
      } catch (err) { $("#vstate").textContent = `That voice couldn't play: ${err.message}`; }
    });
  },
  async appearance(el) {
    const s = await api("/api/settings");
    const a = s.appearance || {};
    el.innerHTML = `<article class="panel" style="max-width:760px"><div class="panel-head"><span class="label">Appearance</span></div>
      ${row("Animation", "Reduced slows the core and turns off parallax; Off shows a still core", `<div class="seg" id="anim">${["full", "reduced", "off"].map((k) => `<button data-a="${k}" class="${(a.animation || "full") === k ? "active" : ""}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>`)}
      ${row("Sidebar", "", `<div class="seg" id="side"><button data-sb="expanded">Expanded</button><button data-sb="collapsed">Collapsed</button></div>`)}
      <p class="faint" style="font-size:12.5px">Your system's “reduce motion” setting is always respected.</p></article>`;
    $$("[data-a]", el).forEach((x) => x.onclick = async () => { await P({ appearance: { animation: x.dataset.a } }); location.reload(); });
    $$("[data-sb]", el).forEach((x) => x.onclick = () => { document.getElementById("app").classList.toggle("collapsed", x.dataset.sb === "collapsed"); try { localStorage.setItem("jarvis.sidebar", x.dataset.sb); } catch {} });
  },
  async alarmprefs(el) {
    const s = await api("/api/settings");
    const a = s.alarms || {}, f = s.focus || {};
    const sounds = await api("/api/alarms/sounds");
    el.innerHTML = `<div class="grid cols-2"><article class="panel"><div class="panel-head"><span class="label">Alarm defaults</span></div>
      ${row("Sound", "", `<select class="inp" id="aSound" style="width:auto">${sounds.map((x) => `<option value="${esc(x.id)}" ${x.id === a.defaultSound ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`)}
      ${row("Volume", "", `<input type="range" id="aVol" min="5" max="100" value="${a.defaultVolume ?? 80}" style="width:140px">`)}
      ${row("Start quietly and get louder", "Over the first 30 seconds", sw("aGrad", a.gradual !== false))}
      ${row("Snooze length", "", `<input class="inp" type="number" id="aSnz" min="1" max="60" value="${a.snoozeMinutes || 10}" style="width:80px"> min`)}
      ${row("Speak the time and a greeting", "“Good morning, Sir. It is 7 AM.”", sw("aSpeak", a.speak !== false))}
      ${row("Wake the laptop from sleep for alarms", "Uses a Windows scheduled wake-up", sw("aWake", a.wakeComputer !== false))}</article>
      <article class="panel"><div class="panel-head"><span class="label">Focus</span></div>
      ${row("Focus session", "", `<input class="inp" type="number" id="fW" min="5" max="240" value="${f.workMinutes || 25}" style="width:80px"> min`)}
      ${row("Break", "", `<input class="inp" type="number" id="fB" min="1" max="60" value="${f.breakMinutes || 5}" style="width:80px"> min`)}</article></div>`;
    $("#aSound").onchange = (e) => P({ alarms: { defaultSound: e.target.value } });
    $("#aVol").onchange = (e) => P({ alarms: { defaultVolume: Number(e.target.value) } });
    $("#aGrad").onchange = (e) => P({ alarms: { gradual: e.target.checked } });
    $("#aSnz").onchange = (e) => P({ alarms: { snoozeMinutes: Number(e.target.value) } });
    $("#aSpeak").onchange = (e) => P({ alarms: { speak: e.target.checked } });
    $("#aWake").onchange = (e) => P({ alarms: { wakeComputer: e.target.checked } });
    $("#fW").onchange = (e) => P({ focus: { workMinutes: Number(e.target.value) } });
    $("#fB").onchange = (e) => P({ focus: { breakMinutes: Number(e.target.value) } });
  },
  async data(el) {
    const SCOPES = [["conversations", "Conversations"], ["memories", "Memories"], ["notes", "Notes"], ["documents", "Documents"], ["research", "Research & ideas"], ["tasks", "Tasks & reminders"], ["alarms", "Alarms & history"], ["money", "Hand-entered money, goals & debts"], ["business", "Customers, invoices, income & expenses"], ["agents", "Agent tasks & approvals"], ["opportunities", "Opportunities"], ["market", "Market research"], ["studio", "Studio files & published pages"], ["trading", "Trading Lab"], ["productivity", "Goals, habits & focus"], ["activity", "Notifications & activity"]];
    el.innerHTML = `<div class="grid cols-2"><article class="panel"><div class="panel-head"><span class="label">Export</span></div><p class="muted" style="margin-top:0">A JSON file with everything you've stored in SABLE (never your passwords or bank tokens).</p><a class="btn primary" href="/api/export" download>${"Download my data"}</a></article>
      <article class="panel" id="privacyNote"><div class="panel-head"><span class="label">Privacy</span></div>
      <p class="muted" style="margin-top:0">Your records are kept in one database on the computer that runs SABLE. There is no advertising, analytics or tracking, and nothing is sold. The only cookie keeps you signed in.</p>
      <ul class="list">${[["The local AI", "Nothing. Your words, records and documents stay on this computer."], ["Claude (Anthropic), only for requests you agree to", "That request, and the records needed to answer it."], ["Voice services, only if you allow paid voice", "The words being spoken, or a recording when speech can't be recognised on the laptop."], ["Your bank and Google Calendar, if connected", "Only requests for your own data. The bank is read-only."], ["Weather, maps, flights, news and market prices", "The place or topic you look up. None of your records are sent."]].map(([t, d]) => `<li class="item"><div class="grow"><div>${t}</div><div class="meta">${d}</div></div></li>`).join("")}</ul>
      <p class="muted" style="font-size:13px;margin:10px 0 0">Records stay until you delete them here. Daily backups are kept for seven days, and the safety copy made before a deletion stays in the backups folder until you remove it. Both can still contain deleted records.</p></article>
      <article class="panel"><div class="panel-head"><span class="label">Delete</span></div><p class="muted" style="margin-top:0">A backup copy of the database is made before anything is deleted (kept in the backups folder).</p>
      <ul class="list">${SCOPES.map(([k, l]) => `<li class="item"><div class="grow">${l}</div><button class="btn tiny danger" data-wipe="${k}">Delete</button></li>`).join("")}</ul>
      <div class="row end" style="margin-top:10px"><button class="btn danger" data-wipe="everything">Delete everything</button></div></article></div>`;
    $$("[data-wipe]", el).forEach((b) => b.onclick = async () => {
      const scope = b.dataset.wipe, label = SCOPES.find((s) => s[0] === scope)?.[1] || "everything";
      const v = await formDialog(`Delete ${label.toLowerCase()}?`, [{ name: "confirm", label: "Type DELETE to confirm", required: true }], { ok: "Delete" });
      if (!v || v.confirm.trim().toUpperCase() !== "DELETE") return v && toast("Not deleted — you didn't type DELETE.");
      try { const r = await api("/api/data/wipe", { method: "POST", body: { scope, confirm: "DELETE" } }); toast(`Deleted (${r.rows} rows). Backup: ${r.backup}`, 7000); } catch (e) { toast(e.message); }
    });
  },
});
TABS.splice(1, 0, ["profile", "Profile & personality"], ["microphone", "Microphone & speech"], ["conversation", "Voice & conversation"]);
SECTIONS.microphone = (el, ctx) => renderMicSetup(el, ctx);
TABS.splice(TABS.findIndex((t) => t[0] === "integrations"), 0, ["appearance", "Appearance"], ["startup", "Startup"], ["performance", "Performance"], ["alarmprefs", "Alarms & focus"]);
TABS.splice(TABS.findIndex((t) => t[0] === "health"), 1, ["data", "Your data"]);


// ---------------------------------------------------------------- Startup & Performance (SABLE 6.4)
const STARTUP_DEFAULTS = { screen: "cinematic", skipAnimation: false, sound: true, volume: 0.6, silent: false, reducedAudio: false, autoOpen: true, fullDiagnostics: false };
const toggle = (id, on, label) => `<label class="switch" title="${label}"><input type="checkbox" id="${id}" ${on ? "checked" : ""} aria-label="${label}"><span></span></label>`;
Object.assign(SECTIONS, {
  async startup(el, ctx) {
    const s = await api("/api/settings");
    const st = { ...STARTUP_DEFAULTS, ...(s.startup || {}) };
    const desk = ctx.desktop ? await ctx.desktop.getSettings().catch(() => null) : null;
    el.innerHTML = `<article class="panel" style="max-width:820px"><div class="panel-head"><span class="label">Startup</span></div>
      <p class="muted" style="margin-top:0;font-size:13.5px">When SABLE opens it runs real checks on every system — the AI, database, voice, microphone, weather, calendar, the 3D core and more — and shows the honest result. These settings change how that looks and sounds; the checks themselves always run.</p>
      ${row("Startup screen", "Cinematic: the core forms, then SABLE opens. Minimal: a still picture and the results. Off: straight to the Command Centre", `<div class="seg" id="stScreen">${[["cinematic", "Cinematic"], ["minimal", "Minimal"], ["off", "Off"]].map(([k, l]) => `<button data-v="${k}" class="${st.screen === k ? "active" : ""}">${l}</button>`).join("")}</div>`)}
      ${row("Skip animation", "A still picture, and SABLE opens the moment what it needs is ready", toggle("stSkip", st.skipAnimation, "Skip animation"))}
      ${row("Show every check during startup", "Off: five lines sum them up, and you can open the full list", toggle("stFull", st.fullDiagnostics, "Show full diagnostics"))}
      ${row("Open the Command Centre automatically", "Off: SABLE waits on the start screen until you press Open", toggle("stAuto", st.autoOpen, "Open automatically"))}
      ${row("Startup sounds", "Generated on this device — no downloads or subscriptions", toggle("stSound", st.sound, "Startup sounds"))}
      ${row("Silent startup", "Keep sounds enabled elsewhere but start silently", toggle("stSilent", st.silent, "Silent startup"))}
      ${row("Reduced audio effects", "Only the power-on and activation sounds; no ticks or rising tone", toggle("stReduced", st.reducedAudio, "Reduced audio effects"))}
      ${row("Startup sound volume", "", `<div class="row" style="gap:8px"><input type="range" id="stVol" min="0" max="1" step="0.05" value="${st.volume}" aria-label="Startup sound volume"><b id="stVolV" style="min-width:42px">${Math.round(st.volume * 100)}%</b><button class="btn small ghost" id="stTest">Test sound</button></div>`)}
      ${ctx.desktop && desk ? row("Start SABLE with Windows", "Starts quietly in the tray when you sign in to Windows", toggle("stWin", desk.autoStart, "Start with Windows")) : ""}
      <div class="row" style="margin-top:12px"><button class="btn small" id="stReplay">Run the startup sequence now</button><span class="faint" id="stLast" style="font-size:12.5px"></span></div></article>`;
    const P2 = (patch) => api("/api/settings", { method: "PATCH", body: { startup: patch } }).then(() => toast("Saved.")).catch((e) => toast(e.message));
    $$("#stScreen [data-v]", el).forEach((b) => b.onclick = async () => { await P2({ screen: b.dataset.v }); $$("#stScreen [data-v]", el).forEach((x) => x.classList.toggle("active", x === b)); });
    for (const [id, key] of [["stSkip", "skipAnimation"], ["stFull", "fullDiagnostics"], ["stAuto", "autoOpen"], ["stSound", "sound"], ["stSilent", "silent"], ["stReduced", "reducedAudio"]]) $(`#${id}`, el).onchange = (e) => P2({ [key]: e.target.checked });
    $("#stVol", el).oninput = (e) => { $("#stVolV", el).textContent = `${Math.round(e.target.value * 100)}%`; };
    $("#stVol", el).onchange = (e) => P2({ volume: Number(e.target.value) });
    $("#stTest", el).onclick = async () => {
      const { sounds } = await import("../sounds.js");
      sounds.configure({ volume: Number($("#stVol", el).value), enabled: true, reduced: false });
      const r = await sounds.unlock();
      if (r === "playing") { sounds.powerOn(); setTimeout(() => sounds.activate(), 1500); toast("Playing the startup sound."); } else toast(r === "off" ? "Volume is at 0%." : `Sound couldn't play here (${r}).`);
    };
    $("#stWin", el)?.addEventListener("change", (e) => ctx.desktop.setSettings({ autoStart: e.target.checked }).then(() => toast(e.target.checked ? "SABLE will start with Windows." : "SABLE won't start with Windows.")));
    $("#stReplay", el).onclick = () => { try { sessionStorage.removeItem("jarvis.booted"); } catch {} location.reload(); };
    const last = window.__jarvisBoot;
    if (last?.summary) $("#stLast", el).textContent = `Last startup: ${last.summary.toLowerCase()} in ${(last.durationMs / 1000).toFixed(1)} s · sound ${last.sound}`;
  },
  async performance(el, ctx) {
    const s = await api("/api/settings");
    const a = { quality: "auto", particles: 1, bloom: 1, animation: "full", updates: "normal", mapQuality: "auto", ...(s.appearance || {}) };
    const c = window.__jarvisCore || {};
    const cores = navigator.hardwareConcurrency || "?";
    el.innerHTML = `<article class="panel" style="max-width:820px"><div class="panel-head"><span class="label">Performance</span></div>
      <p class="muted" style="margin-top:0;font-size:13.5px">This laptop: ${cores} processor threads${c.tier ? ` · the core is running at <b>${esc(c.tier)}</b> quality, ${c.fps || "—"} fps` : ""}${c.timings ? ` · started in ${c.timings.totalMs} ms` : ""}. Auto picks a quality from the hardware and drops to Low if frames are slow. ${graphics().software ? "<b>No graphics card was found</b>, so on Auto SABLE uses the 2D core and solid panels to stay quick." : ""} Changes apply when the Command Centre next opens.</p>
      ${row("Graphics quality", "", `<div class="seg" id="pfQ">${[["auto", "Auto"], ["high", "High"], ["medium", "Medium"], ["low", "Low"], ["2d", "2D"]].map(([k, l]) => `<button data-v="${k}" class="${a.quality === k ? "active" : ""}">${l}</button>`).join("")}</div>`)}
      ${row("Particle density", "How many particles orbit the core", `<div class="row" style="gap:8px"><input type="range" id="pfP" min="0.25" max="1.5" step="0.25" value="${a.particles}" aria-label="Particle density"><b id="pfPV" style="min-width:42px">${Math.round(a.particles * 100)}%</b></div>`)}
      ${row("Bloom intensity", "The glow around the core (0 turns bloom off and saves the most GPU)", `<div class="row" style="gap:8px"><input type="range" id="pfB" min="0" max="1.5" step="0.25" value="${a.bloom}" aria-label="Bloom intensity"><b id="pfBV" style="min-width:42px">${Math.round(a.bloom * 100)}%</b></div>`)}
      ${row("Animation quality", "Reduced slows the core and turns off parallax; Off shows a still core", `<div class="seg" id="pfA">${["full", "reduced", "off"].map((k) => `<button data-v="${k}" class="${a.animation === k ? "active" : ""}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>`)}
      ${row("Background updates", "Reduced halves how often the system bar refreshes (diagnostics, weather)", `<div class="seg" id="pfU">${[["normal", "Normal"], ["reduced", "Reduced"]].map(([k, l]) => `<button data-v="${k}" class="${a.updates === k ? "active" : ""}">${l}</button>`).join("")}</div>`)}
      ${row("Map rendering quality", "World globe and Mission Control map sharpness", `<div class="seg" id="pfM">${[["auto", "Auto"], ["high", "High"], ["low", "Low"]].map(([k, l]) => `<button data-v="${k}" class="${a.mapQuality === k ? "active" : ""}">${l}</button>`).join("")}</div>`)}
      <p class="faint" style="font-size:12.5px">Reduced motion: your Windows setting (Settings → Accessibility → Visual effects → Animation effects) is always respected.</p></article>`;
    const P3 = (patch) => api("/api/settings", { method: "PATCH", body: { appearance: patch } }).then(() => toast("Saved.")).catch((e) => toast(e.message));
    for (const [id, key] of [["pfQ", "quality"], ["pfA", "animation"], ["pfU", "updates"], ["pfM", "mapQuality"]]) $$(`#${id} [data-v]`, el).forEach((b) => b.onclick = async () => { await P3({ [key]: b.dataset.v }); if (key === "quality") applyGraphics({ appearance: { quality: b.dataset.v } }); $$(`#${id} [data-v]`, el).forEach((x) => x.classList.toggle("active", x === b)); });
    $("#pfP", el).oninput = (e) => { $("#pfPV", el).textContent = `${Math.round(e.target.value * 100)}%`; };
    $("#pfP", el).onchange = (e) => P3({ particles: Number(e.target.value) });
    $("#pfB", el).oninput = (e) => { $("#pfBV", el).textContent = `${Math.round(e.target.value * 100)}%`; };
    $("#pfB", el).onchange = (e) => P3({ bloom: Number(e.target.value) });
  },
});

// ---------------------------------------------------------------- Global Operations data sources (SABLE 6.5)
TABS.splice(TABS.findIndex((t) => t[0] === "integrations") + 1, 0, ["globalops", "Global Operations"]);
const GOC_KEYS = [
  { k: "adsbKey", name: "ADSB.lol API key", what: "Flight positions for zoomed-in views. Without a key: 500 requests a day from your connection. A free key (request form, no payment) raises it to 1,000.", url: "https://www.adsb.lol/mmb", secret: true },
  { k: "openskyClientId", name: "OpenSky client ID", what: "Continental and worldwide flight views. Anonymous: 400 credits a day (a worldwide view costs 4). A free account's API client gives 4,000. Non-commercial use only.", url: "https://opensky-network.org/my-opensky/account", secret: false },
  { k: "openskyClientSecret", name: "OpenSky client secret", what: "Goes with the client ID above.", url: null, secret: true },
  { k: "reliefwebAppname", name: "ReliefWeb appname", what: "UN OCHA disasters and humanitarian situations. ReliefWeb only answers requests carrying an appname they've approved; request one with their short form (free, reply by email).", url: "https://apidoc.reliefweb.int/parameters#appname", secret: false },
  { k: "windyKey", name: "Windy Webcams API key", what: "Sentinel: public webcams near any map area. Free tier: embeddable timelapse player and preview images (links valid 15 minutes) — not live video. Free account, no payment.", url: "https://api.windy.com/webcams", secret: true },
  { k: "youtubeKey", name: "YouTube Data API key", what: "Sentinel: confirms which operator-published webcam streams are live and embeddable before SABLE shows them. Free Google Cloud key (daily quota; SABLE checks each camera at most every 6 hours).", url: "https://developers.google.com/youtube/v3/getting-started", secret: true },
  { k: "nasaKey", name: "NASA API key", what: "Orbit: NASA DONKI space-weather notifications. Without it SABLE uses NASA's shared DEMO_KEY (a few requests an hour). Free, by email.", url: "https://api.nasa.gov/", secret: true },
  { k: "ucdpToken", name: "UCDP access token", what: "Researcher-coded conflict events from Uppsala University. Free; request a token by email (reply in 3–5 working days). Data is published with a delay of weeks.", url: "https://ucdp.uu.se/apidocs/", secret: true },
];
Object.assign(SECTIONS, {
  async globalops(el) {
    const st = await api("/api/globalops/status");
    const prov = (name, p) => `<tr><td>${esc(name)}</td><td>${esc(String(p.state).replace(/_/g, " "))}</td><td class="faint">${p.lastOkAt ? esc(ago(p.lastOkAt)) : "—"}</td><td class="faint">${esc(p.lastError || (p.remaining != null ? `${p.remaining} of ${p.limit} left today` : ""))}</td></tr>`;
    el.innerHTML = `<article class="panel" style="max-width:860px"><div class="panel-head"><span class="label">Global Operations data sources</span></div>
      <p class="muted" style="margin-top:0;font-size:13.5px">Mission Control's flight tracking, Global Events and maps use only free public sources. None of these keys is required: without them SABLE uses each provider's anonymous allowance or leaves that source off, and says so. Keys are stored encrypted on this computer and never shown again.</p>
      ${GOC_KEYS.map((x) => row(`${esc(x.name)} ${st.keys[x.k] ? '<span class="pill ok">set</span>' : '<span class="pill">not set</span>'}`, `${esc(x.what)}${x.url ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">How to get one ↗</a>` : ""}`,
        `<div class="row"><input class="input" data-gk="${x.k}" type="${x.secret ? "password" : "text"}" autocomplete="off" placeholder="${st.keys[x.k] ? "saved" : "paste here"}" aria-label="${esc(x.name)}" style="width:220px"><button class="btn tiny" data-gsave="${x.k}">Save</button>${st.keys[x.k] ? `<button class="btn tiny ghost" data-gclear="${x.k}">Clear</button>` : ""}</div>`)).join("")}
      <div class="label" style="margin-top:16px">Status now</div>
      <div class="scroll-x"><table class="tbl"><thead><tr><th>Source</th><th>State</th><th>Last success</th><th>Detail</th></tr></thead><tbody>
        ${prov("ADSB.lol (flights)", st.flights.providers.adsb)}${prov("OpenSky (flights)", st.flights.providers.opensky)}
        ${Object.values(st.events).map((p) => prov(p.name, p)).join("")}
      </tbody></table></div>
      <p class="faint" style="font-size:12.5px;margin-bottom:0">Map tiles: ${esc(st.tiles.hits)} served from the cache, ${esc(st.tiles.misses)} fetched, cache limit ${esc(st.tiles.capMb)} MB. Aircraft that ADSB.lol flags as military, LADD or privacy (PIA) are never shown.</p>
    </article>`;
    const save = async (k, v) => { try { await api("/api/globalops/keys", { method: "PATCH", body: { [k]: v } }); toast(v ? "Saved." : "Cleared."); SECTIONS.globalops(el); } catch (e) { toast(e.message); } };
    $$("[data-gsave]", el).forEach((b) => b.onclick = () => { const v = $(`[data-gk="${b.dataset.gsave}"]`, el).value.trim(); if (v) save(b.dataset.gsave, v); });
    $$("[data-gclear]", el).forEach((b) => b.onclick = () => save(b.dataset.gclear, ""));
  },
});

// ---------------------------------------------------------------- Interface: transitions, their sounds and the map (6.7)
TABS.splice(TABS.findIndex((t) => t[0] === "startup"), 0, ["interface", "Interface"]);
const IFACE_DEFAULTS = { activation: "full", transitions: true, transitionSpeed: "normal", sound: true, soundVolume: 0.5, silent: false, reducedSound: false, reducedEffects: false, mapAutoResize: true, mapAnimate: true };
Object.assign(SECTIONS, {
  async interface(el, ctx) {
    const s = await api("/api/settings");
    const it = { ...IFACE_DEFAULTS, ...(s.interface || {}) }, ap = s.appearance || {};
    el.innerHTML = `<article class="panel" style="max-width:820px"><div class="panel-head"><span class="label">Interface</span></div>
      <p class="muted" style="margin-top:0;font-size:13.5px">How the Command Centre changes into Mission Control and back, the sounds it makes, and how the map behaves. Changes apply straight away.</p>
      ${row("Mission Control activation", "Full: the activation sequence (about 7 s; skip any time with Esc). Short: about 2.5 s. Off: the quick transition. The real checks run either way", `<div class="seg" id="ifAct">${[["full", "Full sequence"], ["short", "Short"], ["off", "Off"]].map(([k, l]) => `<button data-v="${k}" class="${(it.activation || "full") === k ? "active" : ""}">${l}</button>`).join("")}</div>`)}
      ${row("Transition animation", "The coordinated change between the Command Centre and Mission Control. Off: an instant switch (the same checks still run)", toggle("ifTrans", it.transitions, "Transition animation"))}
      ${row("Transition speed", "Normal is about 1.5 seconds", `<div class="seg" id="ifSpeed">${[["fast", "Fast"], ["normal", "Normal"], ["slow", "Slow"]].map(([k, l]) => `<button data-v="${k}" class="${it.transitionSpeed === k ? "active" : ""}">${l}</button>`).join("")}</div>`)}
      ${row("Transition sounds", "Original sounds made on this device — no files, no downloads", toggle("ifSound", it.sound, "Transition sounds"))}
      ${row("Transition sound volume", "", `<div class="row" style="gap:8px"><input type="range" id="ifVol" min="0" max="1" step="0.05" value="${it.soundVolume}" aria-label="Transition sound volume"><b id="ifVolV" style="min-width:42px">${Math.round(it.soundVolume * 100)}%</b><button class="btn small ghost" id="ifTestIn">Test enter</button><button class="btn small ghost" id="ifTestOut">Test exit</button></div>`)}
      ${row("Reduced sound effects", "Just the main tone, no beeps or sweeps", toggle("ifRedSnd", it.reducedSound, "Reduced sound effects"))}
      ${row("Silent mode", "No interface sounds at all (alarms and SABLE's voice are unaffected)", toggle("ifSilent", it.silent, "Silent mode"))}
      ${row("Reduced motion", "Instant changes instead of movement (your Windows setting is also respected)", toggle("ifRedMo", !!ap.reduceMotion, "Reduced motion"))}
      ${row("Reduced visual effects", "No energy pulse, a gentler core brightening", toggle("ifRedFx", it.reducedEffects, "Reduced visual effects"))}
      ${row("Automatic map resize", "The map refits itself whenever its panel changes size", toggle("ifMapRs", it.mapAutoResize, "Automatic map resize"))}
      ${row("Map animations", "Animated zooming and flying to places; off for instant jumps", toggle("ifMapAn", it.mapAnimate, "Map animations"))}
      <p class="faint" style="font-size:12.5px;margin:10px 0 0" id="ifSoundState"></p>
    </article>`;
    const P = (patch) => api("/api/settings", { method: "PATCH", body: { interface: patch } }).then((r) => { if (ctx.settings) ctx.settings.interface = { ...(ctx.settings.interface || {}), ...patch }; toast("Saved."); return r; }).catch((e) => toast(e.message));
    const tg = (id, key) => { $(`#${id}`, el).onchange = (e) => P({ [key]: e.target.checked }); };
    tg("ifTrans", "transitions"); tg("ifSound", "sound"); tg("ifRedSnd", "reducedSound"); tg("ifSilent", "silent"); tg("ifRedFx", "reducedEffects"); tg("ifMapRs", "mapAutoResize"); tg("ifMapAn", "mapAnimate");
    $("#ifRedMo", el).onchange = (e) => api("/api/settings", { method: "PATCH", body: { appearance: { reduceMotion: e.target.checked } } }).then(() => { document.documentElement.classList.toggle("reduce-motion", e.target.checked || ap.animation === "off" || ap.animation === "reduced"); toast("Saved."); });
    $$("#ifSpeed [data-v]", el).forEach((b) => b.onclick = async () => { await P({ transitionSpeed: b.dataset.v }); $$("#ifSpeed [data-v]", el).forEach((x) => x.classList.toggle("active", x === b)); });
    $$("#ifAct [data-v]", el).forEach((b) => b.onclick = async () => { await P({ activation: b.dataset.v }); $$("#ifAct [data-v]", el).forEach((x) => x.classList.toggle("active", x === b)); });
    $("#ifVol", el).oninput = (e) => { $("#ifVolV", el).textContent = `${Math.round(e.target.value * 100)}%`; };
    $("#ifVol", el).onchange = (e) => P({ soundVolume: Number(e.target.value) });
    const test = async (kind) => {
      const { sounds } = await import("../sounds.js");
      sounds.configureUi({ enabled: true, volume: Number($("#ifVol", el).value), reduced: $("#ifRedSnd", el).checked });
      const r = await sounds.unlockUi();
      if (r === "playing") { sounds[kind](); const peak = await sounds.measure(900); $("#ifSoundState", el).textContent = peak > 0.002 ? `Sound is playing (peak level ${peak}).` : "Sound was sent but no signal was measured — check the output device."; }
      else $("#ifSoundState", el).textContent = r === "off" ? "Volume is at 0%." : `Sound couldn't play here (${r}).`;
    };
    $("#ifTestIn", el).onclick = () => test("mcEnter");
    $("#ifTestOut", el).onclick = () => test("mcExit");
  },
});

// ---------------------------------------------------------------- Business details and agent limits
TABS.splice(TABS.findIndex((t) => t[0] === "integrations"), 0, ["business", "Business & limits"]);
SECTIONS.business = async (el, ctx) => {
  const s = ctx.settings.sable || {}, b = s.seller || {}, F = [["name", "Business or trading name"], ["address", "Address", 1], ["email", "Email"], ["companyNumber", "Company number"], ["taxNumber", "VAT or tax number"], ["paymentDetails", "How to pay you", 1]];
  el.innerHTML = `<div class="grid cols-2"><form class="panel stack" id="sel"><h3 class="h3" style="margin:0">On your invoices</h3><p class="note">SABLE prints only what you enter. Anything left empty is marked as missing on a draft, never made up.</p>${F.map(([k, l, big]) => `<label class="field"><span>${l}</span>${big ? `<textarea name="${k}" maxlength="500">${esc(b[k] || "")}</textarea>` : `<input name="${k}" maxlength="200" value="${esc(b[k] || "")}">`}</label>`).join("")}<label class="row"><input type="checkbox" name="vat" ${s.vatRegistered ? "checked" : ""}> I'm registered to charge VAT</label><div><button class="btn primary">Save details</button></div></form>
    <form class="panel stack" id="lims" style="align-self:start"><h3 class="h3" style="margin:0">Agents</h3><p class="note">Spending limits are under <button type="button" class="link" id="toU">AI & costs</button>.</p><label class="field"><span>Tasks working at the same time</span><input name="concurrency" type="number" min="1" max="4" value="${s.concurrency ?? 2}"><span class="hint">More finish sooner and spend faster.</span></label><label class="field"><span>Hours an approval stays open</span><input name="approvalHours" type="number" min="1" max="168" value="${s.approvalHours ?? 24}"><span class="hint">After that the action is not carried out and the agent finishes without it.</span></label><div><button class="btn primary">Save</button></div></form></div>`;
  const save = async (body) => { try { await api("/api/sable/settings", { method: "PATCH", body }); toast("Saved."); } catch (e) { toast(e.message, 6000); } };
  $("#sel").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); save({ seller: Object.fromEntries(F.map(([k]) => [k, f.get(k)])), vatRegistered: f.get("vat") === "on" }); };
  $("#lims").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); save({ concurrency: Number(f.get("concurrency")), approvalHours: Number(f.get("approvalHours")) }); };
  $("#toU").onclick = () => ctx.go("usage", { tab: "spending" });
};
