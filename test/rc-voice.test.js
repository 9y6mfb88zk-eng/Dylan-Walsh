// The free voices: what they are given to say, when the natural voice (Kokoro) steps aside for the quick one (Piper),
// which voices are offered, and that none of it uses a paid voice without permission. The last tests speak with the real
// models; they are skipped when the models aren't here (desktop: npm run prepare-server, or set JARVIS_TEST_TTS_DIR).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startMock } from "./mock-upstream.js";
import { startServer, Device, sleep, waitFor } from "./helpers.js";
import { kokoroPhonemes, naturalVoice, roomForNatural, sayable, toPhonemes, KOKORO, USUAL } from "../server/local-tts.js";
import { speakable } from "../public/js/speech-text.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TTS_DIR = process.env.JARVIS_TEST_TTS_DIR || path.join(ROOT, "desktop", "bundle", "tts"), ASR_DIR = process.env.JARVIS_TEST_ASR_DIR || path.join(ROOT, "desktop", "bundle", "asr");
const havePiper = fs.existsSync(path.join(TTS_DIR, "en_GB-northern_english_male-medium.onnx")), haveKokoro = havePiper && fs.existsSync(path.join(TTS_DIR, "kokoro", "model.onnx")), haveAsr = fs.existsSync(path.join(ASR_DIR, "encoder.int8.onnx"));
const ALL = ["piper", ...Object.keys(KOKORO)];

// ---------------------------------------------------------------- What is said
test("dates, times and titles are turned into the words a person would say", () => {
  for (const [from, to] of [
    ["Due 26/12/2026.", "Due 26 December 2026."], ["Due 2026-12-26.", "Due 26 December 2026."], ["Ratio 31/02/2026", "Ratio 31/02/2026"],
    ["Wake me at 7:05.", "Wake me at 7 oh 5."], ["At 3:30 p.m. on Tuesday.", "At 3 30 PM on Tuesday."], ["At 3:30 pm.", "At 3 30 PM."], ["At 9:00.", "At 9 o'clock."], ["At 15:00.", "At 15 hundred."], ["At 00:00.", "At midnight."],
    ["Home by 9 p.m. Then rest.", "Home by 9 pm. Then rest."], ["Dr. Patel called.", "Dr Patel called."], ["Score 10:30:15", "Score 10:30:15"],
  ]) assert.equal(sayable(from), to);
});
const heard = async (text) => (await toPhonemes(text)).map((s) => String.fromCodePoint(...s));
test("a comma or point inside a number is part of the number, not a pause; real pauses are kept", async () => {
  const [money, ...rest] = await heard("You spent 1,250 pounds.");
  assert.equal(rest.length, 0); assert.match(money, /θˈaʊzənd/, "one thousand…"); assert.doesNotMatch(money, /,/);
  const share = await heard("It rose 3.5 percent.");
  assert.equal(share.length, 1, "not cut in two at the point"); assert.match(share[0], /pɔɪnt/);
  assert.equal((await heard("See example.com now.")).length, 1);
  const two = await heard("Yes, of course. It's done!");
  assert.equal(two.length, 2); assert.match(two[0], /,.*\.$/); assert.match(two[1], /!$/);
});
test("Kokoro gets British sounds written its own way, using only sounds it knows", async () => {
  const known = new Set([...";:,.!?¡¿—…\"«»“” ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩ᵻ"]);
  const text = speakable("SABLE spent £1,250 on Thursday 14/01/2027 at 9:05. It's 21°C; the queen's measure of 3.5% was judged unusual, wasn't it? Chew, yes, loch, Zürich!");
  const said = (await heard(text)).map(kokoroPhonemes);
  assert.deepEqual([...new Set(said.join(""))].filter((c) => !known.has(c)), []);
  assert.equal(kokoroPhonemes("bˈɛtɐ hˈæpɪ dˈeɪ aɪ tˈuːhˈʌndɹɪd"), "bˈɛtə hˈapi dˈeɪ aɪ tˈuː hˈʌndɹɪd");
});

// ---------------------------------------------------------------- When the natural voice steps aside
/** Stand-in voices: `ms` to make a clip that lasts `sec`. */
function pair({ ms = 5, sec = 2, ...opts } = {}) {
  const o = { ms, sec, said: [], released: 0, fail: false };
  const clip = (who) => ({ samples: new Float32Array(o.sec * 1000), sampleRate: 1000, who });
  o.voice = naturalVoice({ quick: async () => clip("quick"), natural: async (t) => { if (o.fail) throw new Error("broken"); o.said.push(t); await sleep(o.ms); return clip("natural"); }, release: () => { o.released++; }, patienceMs: 60, ...opts });
  o.settled = () => waitFor(() => !["idle", "checking"].includes(o.voice.status().state), 5000);
  return o;
}
const LINE = "A few developments are worth a look.";
test("while the natural voice loads the quick one speaks, then the natural one takes over", async () => {
  const p = pair();
  assert.equal((await p.voice.speak(LINE)).audio.who, "quick", "nobody waits for the voice to load");
  await p.settled();
  assert.equal(p.voice.status().state, "ready");
  const r = await p.voice.speak(LINE); assert.equal(r.audio.who, "natural"); assert.equal(r.natural, true);
});
test("a computer that is too slow keeps the quick voice; it is timed again after a rest, and its memory is given back", async () => {
  const p = pair({ ms: 100, sec: 0.1, restMs: 150 });
  await p.voice.speak(LINE); await p.settled();
  assert.equal(p.voice.status().state, "slow"); assert.ok(p.voice.status().speed > 0.8); assert.equal(p.released, 1);
  const before = p.said.length;
  assert.equal((await p.voice.speak(LINE)).audio.who, "quick"); assert.equal(p.said.length, before, "not tried again straight away");
  p.ms = 5; p.sec = 2; await sleep(170);
  assert.equal((await p.voice.speak(LINE)).audio.who, "quick"); await p.settled();
  assert.equal(p.voice.status().state, "ready"); assert.equal((await p.voice.speak(LINE)).audio.who, "natural");
  p.ms = 1300; p.sec = 1.5; await p.voice.speak(LINE); assert.equal(p.voice.status().state, "slow");   // too slow a second time
  p.ms = 5; p.sec = 2; await sleep(250); const tried = p.said.length;
  await p.voice.speak(LINE); assert.equal(p.said.length, tried, "it rests longer after the second time, so the voice doesn't keep changing");
});
test("a sentence that is overdue is said by the quick voice instead of leaving a silence", async () => {
  const p = pair({ patienceMs: 40, limit: 0.01 }); p.voice.check(); await p.settled();
  p.ms = 1500;
  const t0 = performance.now(), r = await p.voice.speak(LINE);
  assert.equal(r.audio.who, "quick"); assert.ok(performance.now() - t0 < 800, "didn't wait for the slow one");
  assert.equal((await p.voice.speak(LINE)).audio.who, "quick"); assert.equal(p.voice.status().state, "slow");
});
test("a sentence measured too slow is still played, and the next one is quick", async () => {
  const p = pair({ patienceMs: 5000 }); p.voice.check(); await p.settled();
  p.ms = 1300; p.sec = 1.5;
  assert.equal((await p.voice.speak(LINE)).audio.who, "natural"); assert.equal((await p.voice.speak(LINE)).audio.who, "quick");
});
test("interrupting drops the sentences still waiting; a preview is always the voice asked for; a broken voice is replaced", async () => {
  const p = pair({ ms: 60, sec: 2, patienceMs: 5000 }); p.voice.check(); await p.settled();
  const ac = new AbortController(), n = p.said.length;
  const first = p.voice.speak("One.", { signal: ac.signal }), second = p.voice.speak("Two.", { signal: ac.signal });
  await sleep(10); ac.abort();
  await first; await assert.rejects(second, { name: "AbortError" }); assert.equal(p.said.length, n + 1, "the second was never made");
  const slow = pair({ ms: 100, sec: 0.1 });
  const heardNow = await slow.voice.speak(LINE, {}, { only: true }); assert.equal(heardNow.audio.who, "natural"); assert.equal(heardNow.tooSlow, true);
  const bad = pair(); bad.fail = true;
  assert.equal((await bad.voice.speak(LINE)).audio.who, "quick"); await bad.settled(); assert.equal(bad.voice.status().state, "error"); assert.equal((await bad.voice.speak(LINE)).audio.who, "quick");
});

// ---------------------------------------------------------------- Which voice is offered and used
/** Ask the real voice.js which voice would speak for each setting, with (empty) model files in place. */
function chosen(files, env, wants) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sable-voice-"));
  for (const f of files) { fs.mkdirSync(path.dirname(path.join(dir, "tts", f)), { recursive: true }); fs.writeFileSync(path.join(dir, "tts", f), ""); }
  const code = `const d = await import(${JSON.stringify(path.join(ROOT, "server/db.js"))}); d.migrate(); const v = await import(${JSON.stringify(path.join(ROOT, "server/voice.js"))});
    const out = {}; for (const paid of [false, true]) for (const w of ${JSON.stringify(wants)}) { d.updateSettings({ voice: { provider: w }, ai: { paidVoice: paid } }); out[w + (paid ? "+paid" : "")] = v.speechProvider(); out.offered = v.speechProviders(); } console.log("@@" + JSON.stringify(out)); process.exit(0);`;
  const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--input-type=module", "-e", code], { encoding: "utf8", env: { PATH: process.env.PATH, JARVIS_DATA_DIR: dir, JARVIS_TTS_DIR: path.join(dir, "tts"), ...env } });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.match(r.stdout, /@@/, r.stderr); return JSON.parse(r.stdout.split("@@")[1]);
}
const PIPER_FILES = ["en_GB-northern_english_male-medium.onnx", "tokens.txt"], KOKORO_FILES = ["kokoro/model.onnx", "kokoro/voices.bin", "kokoro/tokens.txt"], KEYS = { ELEVENLABS_API_KEY: "stand-in", OPENAI_API_KEY: "stand-in" };
test("Automatic uses a natural voice where there is room for it; every voice can be chosen; earlier choices still work", () => {
  const both = chosen([...PIPER_FILES, ...KOKORO_FILES], {}, ["auto", "piper", "browser", "kokoro-emma", "kokoro-george"]);
  assert.equal(roomForNatural(16e9), true); assert.equal(roomForNatural(8e9), false);
  assert.equal(both.auto, roomForNatural() ? USUAL : "piper"); assert.equal(both.piper, "piper"); assert.equal(both.browser, null); assert.equal(both["kokoro-emma"], "kokoro-emma"); assert.equal(both["kokoro-george"], "kokoro-george");
  assert.deepEqual(both.offered, ["auto", ...ALL, "browser"]);
  const older = chosen(PIPER_FILES, {}, ["kokoro-emma", "auto"]);
  assert.equal(older.auto, "piper");
  assert.equal(older["kokoro-emma"], "piper", "files missing: the voice that is here"); assert.ok(!older.offered.some((k) => k.startsWith("kokoro")), "and it isn't offered");
});
test("a paid voice is never used without permission, even when chosen by name; choosing a free one stays free with permission", () => {
  const r = chosen([...PIPER_FILES, ...KOKORO_FILES], KEYS, ["auto", "elevenlabs", "openai", "kokoro-lewis"]);
  const free = roomForNatural() ? USUAL : "piper";
  assert.equal(r.auto, free); assert.equal(r.elevenlabs, free); assert.equal(r.openai, free); assert.equal(r["kokoro-lewis"], "kokoro-lewis");
  assert.equal(r["elevenlabs+paid"], "elevenlabs"); assert.equal(r["openai+paid"], "openai"); assert.equal(r["kokoro-lewis+paid"], "kokoro-lewis");
});

// ---------------------------------------------------------------- The real server, and the real voices when they are here
let mock, srv, me;
before(async () => {
  mock = await startMock();
  srv = await startServer(mock, { ELEVENLABS_API_KEY: "", OPENAI_API_KEY: "", ...(havePiper ? { JARVIS_TTS_DIR: TTS_DIR } : {}) });
  me = new Device(srv.base); assert.equal((await me.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery" } })).status, 201);
});
after(async () => { await srv?.stop(); mock?.server.close(); });
const say = async (body) => { const r = await me.call("/api/tts", { method: "POST", body }); return { ...r, by: r.headers.get("x-tts-provider"), sec: r.status === 200 ? (r.data.length - 44) / 2 / r.data.readUInt32LE(24) : 0 }; };
const choose = (voice) => me.call("/api/settings", { method: "PATCH", body: { voice } });
test("Settings accepts each natural voice and refuses an unknown one", async () => {
  for (const provider of ALL) assert.equal((await choose({ provider })).status, 200, provider);
  assert.equal((await choose({ provider: "kokoro-nobody" })).status, 400); assert.equal((await choose({ provider: "auto" })).status, 200);
});
test("each free voice can be previewed, sounds different, follows the speed, and is understood by SABLE's own recogniser", { skip: !haveKokoro && "natural voice files not downloaded", timeout: 300_000 }, async () => {
  const line = "Remind me to call my mum at half past six, then lock the kitchen door.", clips = [];
  for (const preview of ALL) { const r = await say({ text: line, preview }); assert.equal(r.status, 200); assert.equal(r.by, preview); assert.ok(r.sec > 2.5 && r.sec < 9, `${preview}: ${r.sec}s`); clips.push(r.data); }
  assert.equal(new Set(clips.map((c) => c.toString("base64"))).size, ALL.length);
  const slower = await say({ text: line, preview: "kokoro-george", speed: 0.8 }), usual = await say({ text: line, preview: "kokoro-george" });
  assert.ok(slower.sec > usual.sec * 1.1, `${slower.sec} against ${usual.sec}`);
  if (!haveAsr) return;
  process.env.JARVIS_ASR_DIR = ASR_DIR;
  const { transcribeLocal } = await import("../server/local-asr.js");
  for (const [i, c] of clips.entries()) assert.match((await transcribeLocal(c)).toLowerCase(), /remind me to call my mum at half past six,? then lock the kitchen door/, ALL[i]);
});
test("straight after start-up a reply is spoken by the quick voice; then by the one chosen, unless it is too slow here", { skip: !haveKokoro && "natural voice files not downloaded", timeout: 180_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sable-voice-")), env = { ELEVENLABS_API_KEY: "", OPENAI_API_KEY: "", JARVIS_TTS_DIR: TTS_DIR, JARVIS_DATA_DIR: dir };
  let s = await startServer(mock, env);
  try {
    const d = new Device(s.base), speak = async (text) => { const r = await d.call("/api/tts", { method: "POST", body: { text } }); assert.equal(r.status, 200); assert.equal(r.data.toString("ascii", 0, 4), "RIFF"); return r.headers.get("x-tts-provider"); };
    assert.equal((await d.call("/api/setup", { method: "POST", body: { code: "SETUP-1234", password: "correct horse battery" } })).status, 201);
    assert.equal((await d.call("/api/settings", { method: "PATCH", body: { voice: { provider: "kokoro-isabella" } } })).status, 200);
    await s.stop(); s = await startServer(mock, env); d.base = s.base;
    assert.equal(await speak("Everything is running normally."), "piper", "the natural voice is still loading");
    const state = async () => (await d.call("/api/health")).data.integrations.voice.ttsLocal.natural.state;
    assert.ok(await waitFor(async () => ["ready", "slow"].includes(await state()), 120_000));
    const was = await state(), by = await speak("Two meetings today, and the weather looks fine.");
    // Ready but overdue (a busy computer) also means the quick voice, and the state then says so.
    if (was === "ready" && (await state()) === "ready") assert.equal(by, "kokoro-isabella"); else if (was === "slow") assert.equal(by, "piper");
  } finally { await s.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});
