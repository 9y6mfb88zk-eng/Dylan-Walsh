// A stand-in for Ollama, for the automated tests only: the same addresses and reply shapes as the real program, with a
// few fixed answers in place of a model. It proves the wiring, not how well a real model talks.
import http from "node:http";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startOllama({ port = 0, models = ["qwen3:4b-instruct"], delay = 0 } = {}) {
  const M = { chats: [], requests: [], models: [...models], delay, breakAfter: 0, error: null, handler: null, loaded: null };
  const tags = () => M.models.map((n) => ({ name: n, model: n, size: 2.5e9, details: { family: "qwen3", parameter_size: "4.0B", quantization_level: "Q4_K_M" }, ...(n.includes("cloud") ? { remote_host: "https://ollama.com" } : {}) }));
  const answer = (b) => {
    if (M.handler) { const r = M.handler(b); if (r) return r; }
    const last = b.messages.at(-1), said = String(last.content).split("]\n\n").pop(), call = (name, args) => ({ calls: [{ function: { name, arguments: args } }] });
    if (b.format) { const fake = (s) => (s.enum ? s.enum[0] : s.type === "object" ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, fake(v)])) : s.type === "array" ? [fake(s.items), fake(s.items), fake(s.items)] : s.type === "number" || s.type === "integer" ? 1 : s.type === "boolean" ? false : "Local words"); return { text: JSON.stringify(fake(b.format)) }; }
    if (last.role === "tool") return { text: `Here is what I found: ${String(last.content).slice(0, 80)}` };
    let m;
    if ((m = said.match(/^remind me to (.+?) (tomorrow )?at (\S+?)\.?$/i))) return call("set_reminder", { text: m[1], time: m[3] });
    if ((m = said.match(/^i need a reminder to (.+?) at (\S+?)\.?$/i))) return call("set_reminder", { text: m[1], time: m[2] });
    if ((m = said.match(/^i need (.+) on my (?:to-do )?list/i))) return call("add_task", { title: m[1] });
    if ((m = said.match(/^add (.+) to my (?:to-do )?list/i))) return call("add_task", { title: m[1] });
    if ((m = said.match(/^remember (?:that )?(.+)/i))) return call("remember", { fact: m[1] });
    if (/weather/i.test(said)) return call("get_weather", {});
    if (/bitcoin/i.test(said)) return call("market_price", { symbol: "BTC/USD" });
    if (/pretend/i.test(said) || /You haven't done that/.test(said)) return { text: "Done, I've added it to your list." };
    if (/business idea/i.test(said)) return { text: "**Tool library for allotments.** Growers near you share one good strimmer instead of buying ten. They pay five pounds a month each. Start by asking one allotment society." };
    return { text: `Local answer to: ${said.slice(0, 60)}. It costs nothing.` };
  };
  const srv = http.createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c; const b = raw ? JSON.parse(raw) : {}; M.requests.push(`${req.method} ${req.url}`);
    const json = (o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); }, line = (o) => res.write(`${JSON.stringify(o)}\n`);
    if (req.url === "/api/version") return json({ version: "0.0.0-test" });
    if (req.url === "/api/tags") return json({ models: tags() });
    if (req.url === "/api/ps") return json({ models: M.loaded ? [{ name: M.loaded, size: 3.4e9, size_vram: 0, expires_at: new Date(Date.now() + 1e6).toISOString() }] : [] });
    if (req.url === "/api/delete") { M.models = M.models.filter((n) => n !== b.model); return json({}); }
    if (req.url === "/api/generate") { M.loaded = null; return json({ done: true }); }
    if (req.url === "/api/pull") { res.writeHead(200, { "content-type": "application/x-ndjson" }); line({ status: "pulling manifest" }); for (const n of [10, 60, 100]) { line({ status: "pulling abc", digest: "sha256:abc", total: 100, completed: n }); await wait(40); } M.models.push(b.model); line({ status: "success" }); return res.end(); }
    if (req.url !== "/api/chat") return json({ error: "not found" }, 404);
    if (M.error) return json({ error: M.error }, 500);
    if (!M.models.includes(b.model)) return json({ error: `model "${b.model}" not found, try pulling it first` }, 404);
    M.chats.push(b); M.loaded = b.model;
    const a = answer(b), words = (a.text || "").match(/\S+\s*/g) || [], end = { done: true, done_reason: "stop", load_duration: 1e6, prompt_eval_count: 900, prompt_eval_duration: 5e8, eval_count: Math.max(20, words.length), eval_duration: 1.6e9 };
    res.writeHead(200, { "content-type": "application/x-ndjson" });
    for (let i = 0; i < words.length; i++) { if (res.destroyed) return; if (M.breakAfter && i === M.breakAfter) { await wait(60); return res.destroy(); } line({ message: { role: "assistant", content: words[i] }, done: false }); if (M.delay) await wait(M.delay); }
    if (a.calls) line({ message: { role: "assistant", content: "", tool_calls: a.calls }, done: false });
    line({ message: { role: "assistant", content: "" }, ...end }); res.end();
  });
  await new Promise((r) => srv.listen(port, "127.0.0.1", r));
  M.port = srv.address().port; M.url = `http://127.0.0.1:${M.port}`; M.env = { SABLE_LOCAL_AI_URL: M.url };
  M.close = () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); });
  return M;
}
if (process.argv[1]?.endsWith("mock-ollama.js")) startOllama({ port: Number(process.argv[2]) || 11434 }).then((m) => console.log(`Stand-in for Ollama on ${m.url}`));
