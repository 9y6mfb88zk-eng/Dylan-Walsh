// Free, private speech synthesis on this machine: two voice engines, both run by sherpa-onnx, which SABLE already uses
// for speech recognition. No account and no per-use cost.
//
//  • Kokoro 82M v0.19: four British speakers. The usual voice; far more work for the computer. Apache 2.0.
//  • Piper "northern_english_male" (medium): very fast. Dataset OpenSLR 83 (CC-BY-SA 4.0). It speaks while Kokoro is
//    loading, when Kokoro is measured to be too slow for conversation here, and on computers with little memory.
//
// Text is turned into phonemes by espeak-ng (the `phonemizer` package; sherpa-onnx 2.x no longer bundles a phonemiser)
// clause by clause, keeping the punctuation so the voice pauses naturally at commas and full stops.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const DIR = process.env.JARVIS_TTS_DIR || "";
export const VOICE = { id: "en_GB-northern_english_male-medium", name: "Northern English male (Piper, on this laptop)", licence: "CC-BY-SA 4.0 (OpenSLR 83); Piper voice model" };
/** Kokoro's British speakers: the setting's value → the speaker's number in voices.bin (the order fixed by the v0.19 package). */
export const KOKORO = { "kokoro-emma": { sid: 7, name: "Emma" }, "kokoro-isabella": { sid: 8, name: "Isabella" }, "kokoro-george": { sid: 9, name: "George" }, "kokoro-lewis": { sid: 10, name: "Lewis" } };
export const isLocalVoice = (id) => id === "piper" || Object.hasOwn(KOKORO, id);

const file = (...p) => path.join(DIR, ...p);
const FILES = {
  piper: [`${VOICE.id}.onnx`, "tokens.txt"],
  kokoro: ["kokoro/model.onnx", "kokoro/voices.bin", "kokoro/tokens.txt"],
};
const errors = {};                   // engine → why it couldn't load
const loaded = {};                   // engine → promise of the loaded model
let phonemize = null, ready = false;
const cache = new Map();             // recent sentences → WAV (short replies such as "Standing by." repeat often)

const installed = (engine) => !errors[engine] && !!DIR && FILES[engine].every((f) => fs.existsSync(file(f)));
export const localTtsAvailable = () => installed("piper");
export const kokoroAvailable = () => installed("kokoro");
/** The free voices that can be used here, by the value stored in Settings. */
export const localVoices = () => [...(localTtsAvailable() ? ["piper"] : []), ...(kokoroAvailable() ? Object.keys(KOKORO) : [])];
/** The free voice for "Automatic". Kokoro needs up to 800 MB while in use, too much beside a local AI in 8 GB. */
export const USUAL = "kokoro-george";
export const roomForNatural = (memory = os.totalmem()) => memory >= 12e9;
export const freeVoice = () => (kokoroAvailable() && (roomForNatural() || !localTtsAvailable()) ? USUAL : localTtsAvailable() ? "piper" : null);
export function localTtsStatus() {
  return { available: localTtsAvailable(), voice: localTtsAvailable() ? VOICE.name : null, ready, error: errors.piper || null, natural: { available: kokoroAvailable(), error: errors.kokoro || null, ...natural.status() } };
}

/** Piper needs little. Kokoro gets up to half the processor, so the rest of the computer (and the local AI) keeps moving. */
const threads = (engine) => { const n = os.cpus().length; return engine === "piper" ? Math.max(1, Math.min(2, n - 1)) : Math.max(1, Math.min(4, Math.floor(n / 2))); };
function load(engine) {
  loaded[engine] ||= (async () => {
    const sherpa = require("sherpa-onnx-node");
    const model = engine === "piper"
      ? { vits: { model: file(FILES.piper[0]), tokens: file(FILES.piper[1]) } }
      : { kokoro: { model: file(FILES.kokoro[0]), voices: file(FILES.kokoro[1]), tokens: file(FILES.kokoro[2]) } };
    const tts = await sherpa.OfflineTts.createAsync({ model: { ...model, numThreads: threads(engine), provider: "cpu", debug: 0 }, maxNumSentences: 1 });
    await toPhonemes("Ready.");      // loads the phonemiser now, not on the first reply
    if (engine === "piper") ready = true;
    return { tts, sherpa };
  })().catch((e) => { errors[engine] = e.message; delete loaded[engine]; throw e; });
  return loaded[engine];
}

// ---------------------------------------------------------------- Text → phonemes
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const validDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Written dates, times and titles → the words a person would say. espeak reads "9:05" as "nine zero five" otherwise. */
export function sayable(text) {
  return String(text)
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => (validDate(+y, +m, +d) ? `${+d} ${MONTHS[m - 1]} ${y}` : all))
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (all, d, m, y) => (validDate(+y, +m, +d) ? `${+d} ${MONTHS[m - 1]} ${y}` : all))
    .replace(/\b([AaPp])\.[Mm]\b(?:\.(?=\s+[^\sA-Z]|[,;:!?]))?/g, "$1m")      // "9 p.m. today": not the end of the sentence
    .replace(/(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])(?:\s?([ap]m)\b)?/gi, (all, h, m, ap) => {
      const half = ap ? ` ${ap.toUpperCase()}` : "";
      if (m === "00") return ap ? `${+h}${half}` : +h >= 1 && +h <= 12 ? `${+h} o'clock` : +h === 0 ? "midnight" : `${+h} hundred`;
      return `${+h} ${m[0] === "0" ? `oh ${m[1]}` : m}${half}`;
    })
    .replace(/\b(Dr|Mr|Mrs|Ms|Prof)\.(?=\s)/g, "$1");
}

/** Phonemes per sentence as strings, with punctuation kept for pauses. Points and commas inside numbers and web names aren't pauses. */
async function phonemeStrings(text) {
  if (!phonemize) ({ phonemize } = await import("phonemizer"));
  const out = [];
  let ph = "";
  const end = () => { if (ph.trim()) out.push(ph.trim()); ph = ""; };
  for (const part of sayable(text).split(/(\.+(?=[^\p{L}\p{N}]|$)|[,;:!?…]+(?!\d)|(?<!\d)[,;:!?…]+)/u)) {
    if (/^[,;:.!?…]+$/.test(part)) { ph = `${ph.trimEnd()}${part[0] === "…" ? "." : part[0]} `; if (/[.!?…]/.test(part)) end(); }
    // One dialect for both engines: the phonemiser keeps earlier dialects loaded, so asking for "en-gb" later is unreliable.
    else if (/[\p{L}\p{N}]/u.test(part)) ph += `${(await phonemize(part.trim(), "en-gb-x-rp")).join(" ")} `;
  }
  end();
  return out;
}
const codepoints = (list) => list.map((s) => [...s].map((c) => c.codePointAt(0)));
export const toPhonemes = async (text) => codepoints(await phonemeStrings(text));
/** Kokoro learnt British speech from a slightly different espeak dialect: these are the sounds written differently there. */
export const kokoroPhonemes = (ph) => ph.replace(/(?<=\p{L})ɐ(?=z?(?:[^\p{L}ˈˌː]|$))/gu, "ə").replace(/ɪ(?=[^\p{L}ˈˌː]|$)/gu, (m, i, s) => (/[aeɔ]/.test(s[i - 1] || "") ? "ɪ" : "i"))
  .replace(/æ/g, "a").replace(/r/g, "ɹ").replace(/x/g, "k").replace(/ʲ/g, "j").replace(/ɬ/g, "l")
  .replace(/(?<=[a-zɹːɪə])(?=hˈʌndɹɪd)/g, " ");

// ---------------------------------------------------------------- Speaking
const aborted = () => Object.assign(new Error("Speech was stopped."), { name: "AbortError" });
/** One sentence or more on one engine → { samples, sampleRate }. Stops between sentences when the listener has interrupted. */
async function synthesize(engine, text, { sid = 0, speed = 1, signal } = {}) {
  const { tts, sherpa } = await load(engine);
  const strings = await phonemeStrings(text);
  const parts = [];
  let length = 0;
  for (const pc of codepoints(engine === "kokoro" ? strings.map(kokoroPhonemes) : strings)) {
    if (signal?.aborted) throw aborted();
    const a = await tts.generateAsync({ text: "", sid, speed, generationConfig: new sherpa.GenerationConfig({ phonemeCodepoints: [pc], speed, sid }) });
    parts.push(a.samples); length += a.samples.length;
  }
  const samples = new Float32Array(length);
  let at = 0;
  for (const p of parts) { samples.set(p, at); at += p.length; }
  return { samples, sampleRate: tts.sampleRate };
}
/** Runs jobs one at a time: each model is shared. */
function queue() {
  let chain = Promise.resolve();
  return (job) => { const p = chain.then(job); chain = p.catch(() => {}); return p; };
}
const piperQueue = queue();
const seconds = (a) => a.samples.length / a.sampleRate;

/** Making a sentence may take this share of the time it takes to say it. Above that, speech starts late and has gaps. */
export const TOO_SLOW = 0.8;
/**
 * Decides, sentence by sentence, whether the natural voice speaks or the quick one. The quick voice speaks while the
 * natural one loads and is timed, when a sentence is overdue, and after a sentence was measured to be too slow; the
 * natural voice is then timed again in the background after a rest, in case the computer was only busy. Each time it
 * turns out too slow the rest is six times longer, so the voice doesn't keep changing.
 * @param {{ quick, natural: (text, opts) => Promise<{samples, sampleRate}>, release?: () => void, limit?, restMs?, patienceMs? }} o
 */
export function naturalVoice({ quick, natural, release = () => {}, limit = TOO_SLOW, restMs = 10 * 60_000, patienceMs = 1000 }) {
  let state = "idle", speed = null, since = 0, strikes = 0;               // idle → checking → ready | slow | error
  const run = queue();
  const tooSlow = () => { state = "slow"; since = Date.now(); strikes++; };
  const judge = (ratio) => { speed = +ratio.toFixed(2); if (ratio > limit) { tooSlow(); release(); } else state = "ready"; };
  const timed = async (text, opts) => { const t0 = performance.now(), a = await natural(text, opts); return { a, ratio: (performance.now() - t0) / 1000 / Math.max(0.1, seconds(a)) }; };
  /** Load and time the voice on a fixed sentence: the better of two tries, after a first run that is always slower. */
  function check() {
    if (state === "checking" || state === "ready" || state === "error" || (state === "slow" && Date.now() - since < restMs * 6 ** (strikes - 1))) return null;
    state = "checking";
    return run(async () => { await natural("Ready.", {}); const line = "Good morning. Everything is running normally today."; judge(Math.min((await timed(line, {})).ratio, (await timed(line, {})).ratio)); }).catch(() => { state = "error"; });
  }
  return {
    check,
    status: () => ({ state, speed }),
    /** Not needed for now: give its memory back. */
    rest() { if (state === "checking") return; if (state === "ready") state = "idle"; release(); },
    /** → { audio, natural: did the natural voice speak? }. `only`: a preview, always in the natural voice however slow. */
    async speak(text, opts = {}, { only = false } = {}) {
      if (only) return run(async () => { if (opts.signal?.aborted) throw aborted(); if (state !== "ready") await natural("Ready.", {}); const { a, ratio } = await timed(text, opts); if (state === "slow") release(); return { audio: a, natural: true, tooSlow: ratio > limit }; });
      check();
      if (state !== "ready") return { audio: await quick(text, opts), natural: false };
      return run(async () => {
        if (opts.signal?.aborted) throw aborted();
        if (state !== "ready") return { audio: await quick(text, opts), natural: false };
        const work = timed(text, opts);
        let timer;
        const expected = String(text).length * 55 / (opts.speed || 1);       // about 55 ms of speech for each letter
        const late = new Promise((r) => { timer = setTimeout(r, patienceMs + limit * expected, null); });
        const got = await Promise.race([work, late]).catch((e) => { if (e.name === "AbortError") throw e; state = "error"; return null; }).finally(() => clearTimeout(timer));
        if (got) { if (seconds(got.a) >= 1.5) judge(got.ratio); return { audio: got.a, natural: true }; }   // very short clips say little about speed
        if (state !== "error") { tooSlow(); work.then(({ ratio }) => { speed = +ratio.toFixed(2); }, () => {}).finally(release); }
        return { audio: await quick(text, opts), natural: false };
      });
    },
  };
}
const quickSpeak = (text, opts) => piperQueue(() => { if (opts.signal?.aborted) throw aborted(); return synthesize("piper", text, { ...opts, sid: 0 }); });
const natural = naturalVoice({ quick: quickSpeak, natural: (text, opts) => synthesize("kokoro", text, { sid: KOKORO["kokoro-emma"].sid, ...opts }), release: () => { delete loaded.kokoro; } });

/** Load the chosen voice in the background (called at start-up when a local voice is the one in use). */
export function warmLocalTts(voice = "piper") {
  if (localTtsAvailable()) load("piper").catch(() => {});    // also the stand-in while Kokoro gets ready
  if (voice !== "piper" && kokoroAvailable()) natural.check();
}

/**
 * Speak text in a free voice → { wav, voice, tooSlow }. `voice` in the answer is the one that really spoke.
 * `preview` is always spoken by the voice asked for.
 */
export async function speakLocal(text, { voice = "piper", speed = 1, signal, preview = false } = {}) {
  const kokoro = KOKORO[voice] && kokoroAvailable() ? KOKORO[voice] : null;
  if (!kokoro && !preview) natural.rest();
  const key = `${kokoro ? voice : "piper"}|${speed.toFixed(2)}|${text}`;
  if (!preview && cache.has(key)) { const wav = cache.get(key); cache.delete(key); cache.set(key, wav); return { wav, voice: kokoro ? voice : "piper" }; }
  let r;
  if (!kokoro) r = { audio: await quickSpeak(text, { speed, signal }), natural: false };
  else r = await natural.speak(text, { speed, signal, sid: kokoro.sid }, { only: preview || !localTtsAvailable() });
  const spoke = r.natural ? voice : "piper", buf = wav(r.audio.samples, r.audio.sampleRate);
  if (text.length < 200) { cache.set(`${spoke}|${speed.toFixed(2)}|${text}`, buf); if (cache.size > 60) cache.delete(cache.keys().next().value); }
  return { wav: buf, voice: spoke, tooSlow: !!r.tooSlow };
}
/** Synthesise text → 16-bit mono WAV (Buffer) with the quick voice. speed: 1 = normal, higher is faster. */
export const synthesizeLocal = async (text, { speed = 1 } = {}) => (await speakLocal(text, { speed })).wav;

function wav(samples, rate) {
  const n = samples.length, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return buf;
}
