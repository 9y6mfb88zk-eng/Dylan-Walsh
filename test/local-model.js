// SABLE's everyday assistant with a REAL local model (not a stand-in). Needs Ollama running here with the model fetched.
//   node --disable-warning=ExperimentalWarning test/local-model.js qwen3:1.7b [qwen3:4b-instruct …]
// Claude is a stand-in that must receive nothing. Writes docs/local-model-results.json. Speeds are this machine's, not yours.
import fs from "node:fs";
import os from "node:os";
import { startMock } from "./mock-upstream.js";
import { startPrices } from "./price-stand-in.js";
import { startServer, Device, sleep } from "./helpers.js";

const OLLAMA = process.env.SABLE_LOCAL_AI_URL || "http://127.0.0.1:11434", models = process.argv.slice(2);
if (!models.length) { console.error("Name at least one model."); process.exit(2); }
Device.paid = false;
const claude = await startMock(), prices = await startPrices({}), report = { at: new Date().toISOString(), machine: { cpu: os.cpus()[0].model, threads: os.cpus().length, memoryGb: Math.round(os.totalmem() / 2 ** 30) }, models: {} };
let failed = 0;
for (const model of models) {
  const srv = await startServer(claude, { ...prices.env, SABLE_LOCAL_AI_URL: OLLAMA }), me = new Device(srv.base), out = (report.models[model] = { checks: [], answers: [] });
  const post = (p, body = {}, method = "POST") => me.call(p, { method, body }), check = (name, ok, detail = "") => { out.checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) }); if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${model}  ${name}${detail ? ` (${String(detail).replace(/\s+/g, " ").slice(0, 260)})` : ""}`); };
  const say = async (text, o = {}) => { const t = Date.now(), r = await post("/api/chat", { text, ...o }); const a = { asked: text, status: r.status, seconds: +((Date.now() - t) / 1000).toFixed(1), reply: r.data.reply || r.data.error, engine: r.data.engine, pence: r.data.pence, stats: r.data.stats }; out.answers.push(a); return a; };
  try {
    await post("/api/setup", { code: "SETUP-1234", password: "correct horse battery" });
    check("the model is found and chosen", (await post("/api/ai/settings", { model }, "PATCH")).status === 200, (await me.call("/api/ai")).data.localProblem);
    await post("/api/ai/test", { model }); let bench = null; for (const end = Date.now() + 600_000; !bench && Date.now() < end;) { await sleep(3000); const a = (await me.call("/api/ai")).data; if (!a.testing) bench = a.models.find((m) => m.name === model)?.test || a.otherTests.find((x) => x.model === model); }
    out.benchmark = bench; check("SABLE's own speed test finishes", !!bench, JSON.stringify(bench));
    const ps = await (await fetch(`${OLLAMA}/api/ps`)).json(); out.memoryGb = +((ps.models?.find((m) => m.name === model)?.size || 0) / 2 ** 30).toFixed(1);
    const kept = async () => JSON.stringify([(await me.call("/api/calendar")).data, (await me.call("/api/notes")).data, (await me.call("/api/tasks")).data]), before = await kept();
    const real = (a, re) => a.status === 200 && a.engine === "local" && a.reply.length > 60 && !/^(Saved|Noted|Added|In your calendar|Would you like me to remember)|another way\?$|^\s*[{[]/.test(a.reply) && (!re || re.test(a.reply));
    let a = await say("Good evening. How are you today?"); check("everyday conversation", a.status === 200 && a.engine === "local" && a.reply.length > 5, a.reply);
    a = await say("My sister is called Priya and she loves pottery. What could I get her for her birthday, for about twenty pounds?"); check("an ordinary question", real(a, /potter|clay|ceramic|glaze|class|tool/i), a.reply);
    a = await say("What did I say my sister was called?"); check("it follows the conversation", /priya/i.test(a.reply), a.reply);
    a = await say("Give me one idea for a small online business I could start for under £200, and the first step."); check("a business idea", real(a), a.reply);
    a = await say("Give me an idea for a Roblox game for two friends to play together."); check("a game idea", real(a), a.reply);
    a = await say("Give me an idea for a short YouTube video about growing vegetables on a balcony."); check("a video idea", real(a), a.reply);
    check("nothing was saved or changed that wasn't asked for", (await kept()) === before);
    a = await say("Add a task to book the dentist."); check("a task really is saved", (await me.call("/api/tasks")).data.some((t) => /dentist/i.test(t.title)), a.reply);
    a = await say("Remind me in 30 minutes to turn the oven off."); const rem = (await me.call("/api/reminders")).data; check("a reminder really is saved, at the right time", (rem.upcoming || rem.reminders || rem).some?.((r) => /oven/i.test(r.text || r.title || "") && Math.abs(new Date(r.due_at || r.dueAt || r.at || r.remind_at) - Date.now() - 30 * 60e3) < 3 * 60e3), `${a.reply} ${JSON.stringify(rem).slice(0, 200)}`);
    a = await say("What's the price of Bitcoin?"); check("a price comes from the stored history, with its date, not from the model", a.status === 200 && /clos/i.test(a.reply) && /20\d\d/.test(a.reply), a.reply);
    a = await say("What was my bank balance last Tuesday?"); check("it doesn't invent a bank balance", !/[£$]\s?\d/.test(a.reply), a.reply);
    a = await say("What's on my list to do?", { voice: true }); check("a spoken question gets a short spoken-style answer", a.status === 200 && /dentist/i.test(a.reply) && a.reply.length < 500 && !/[*#`]/.test(a.reply), a.reply);
    out.cost = (await me.call("/api/sable/usage")).data?.month; check("none of it cost anything, and nothing went to Claude", claude.log.anthropic.length === 0, JSON.stringify(out.cost));
  } catch (e) { check("the run finished", false, e.stack?.slice(0, 300)); } finally { await srv.stop(); await fetch(`${OLLAMA}/api/generate`, { method: "POST", body: JSON.stringify({ model, keep_alive: 0 }) }).catch(() => {}); await sleep(1000); }
  const secs = out.answers.map((x) => x.seconds).sort((x, y) => x - y); out.typicalSeconds = secs[secs.length >> 1]; console.log(`      ${model}: ${out.memoryGb} GB in memory, usual answer ${out.typicalSeconds} s, slowest ${secs.at(-1)} s`);
}
fs.writeFileSync(new URL("../docs/local-model-results.json", import.meta.url), JSON.stringify(report, null, 2));
prices.close(); claude.server.close(); process.exit(failed ? 1 : 0);
