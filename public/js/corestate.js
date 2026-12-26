// The single source of truth for what the SABLE core shows. Every state comes from a real event:
//   alarm       — an alarm is ringing (server or Windows agent said so)
//   offline     — the live connection to SABLE is down
//   listening   — the microphone is capturing a command (real mic level drives the core)
//   speaking    — SABLE is talking (real output audio drives the core)
//   researching — a web search / research tool is running
//   executing   — any other tool (alarm, task, laptop action…) is running
//   thinking    — waiting for the AI's reply
//   error       — something just failed (the AI couldn't answer, speech couldn't be recognised); clears after a moment
//   completed   — a background task just finished; clears after a moment
//   approval    — an agent is waiting for your decision
//   agent work  — background agents are researching / executing / thinking (the server reports each run's real phase)
//   idle        — ready
// What you are doing with SABLE now comes first, then a waiting approval, then work in the background.
const PRIORITY = ["alarm", "offline", "listening", "speaking", "error", "researching", "executing", "thinking", "completed", "approval"];
const flags = { alarm: false, offline: false, listening: false, speaking: false, error: false, researching: 0, executing: 0, thinking: false, completed: false, approval: false };
let background = null, doneTimer = null;
let errorTimer = null;
const listeners = new Set();
let external = null;            // { level, freq } pushed by the Windows app (mic level from the always-on listener)
let externalAt = 0;
let levelSource = () => ({ level: null, freq: null });

export const core = {
  state: "idle",
  detail: "",
  get flags() { return { ...flags }; },
  /** Set a boolean flag (alarm, offline, listening, speaking, thinking). */
  set(flag, on, detail) {
    if (!(flag in flags)) return;
    flags[flag] = typeof flags[flag] === "number" ? Math.max(0, flags[flag] + (on ? 1 : -1)) : !!on;
    if (detail !== undefined) core.detail = detail;
    recompute();
  },
  /** Tools: counted, so overlapping tool calls keep the state until all have finished. */
  tool(name, phase) {
    const k = /web_search|research|world_time|get_weather/.test(name) ? "researching" : "executing";
    flags[k] = Math.max(0, flags[k] + (phase === "start" ? 1 : -1));
    if (phase === "start") core.detail = name;
    recompute();
  },
  clearTools() { flags.researching = 0; flags.executing = 0; recompute(); },
  /** A failure the user should notice: the core shows "Fault" for a moment, then returns to normal. */
  fault(detail = "", ms = 2600) { flags.error = true; core.detail = detail; recompute(); clearTimeout(errorTimer); errorTimer = setTimeout(() => { flags.error = false; recompute(); }, ms); },
  /** Background agents: what they are doing right now ("researching" | "executing" | "thinking" | null), and approvals waiting. */
  platform({ phase = null, approvals = 0 }) { background = ["researching", "executing", "thinking"].includes(phase) ? phase : phase ? "thinking" : null; flags.approval = approvals > 0; recompute(); },
  completed(detail = "", ms = 3200) { flags.completed = true; core.detail = detail; recompute(); clearTimeout(doneTimer); doneTimer = setTimeout(() => { flags.completed = false; recompute(); }, ms); },
  /** True while the person is in the middle of something with SABLE, as opposed to agents working in the background. */
  get interactive() { return !!(flags.listening || flags.speaking || flags.thinking || flags.researching || flags.executing); },
  on(fn) { listeners.add(fn); fn(core.state, core.detail); return () => listeners.delete(fn); },
  /** Where the audio level comes from (voice.js registers itself). */
  setLevelSource(fn) { levelSource = fn; },
  pushExternalLevel(level, freq) { external = { level, freq }; externalAt = performance.now(); },
  levels() {
    const own = levelSource();
    if (own.level != null) return own;
    if (external && performance.now() - externalAt < 250) return external;
    return { level: null, freq: null };
  },
};
function recompute() {
  const next = PRIORITY.find((k) => !!flags[k]) || background || "idle";
  if (next === core.state) { listeners.forEach((fn) => fn(core.state, core.detail, true)); return; }
  core.state = next;
  listeners.forEach((fn) => fn(next, core.detail));
}
export const STATE_LABEL = {
  idle: "Ready", listening: "Listening", thinking: "Thinking", speaking: "Speaking", researching: "Researching", executing: "Working",
  approval: "Waiting for your approval", completed: "Completed", alarm: "Alarm", offline: "Offline", error: "Something went wrong",
};
