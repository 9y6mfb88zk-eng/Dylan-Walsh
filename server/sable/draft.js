// How the free Drafting agent works: plan, write, review its own draft, improve it. A small model does badly with one big
// request and fairly well with several short ones, so each request here asks for one small thing. The caller saves the
// state after every request, so a restart carries on from the last one. Nothing here can reach the web, a tool or money.
import { getSettings } from "../db.js";
import { contextSize } from "../ai/ollama.js";

const NUM = Object.fromEntries("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ").map((w, i) => [w, i + 1]));
const MOST = 10, PER = 3;                              // ideas in one draft, and in one request
const KIND = { game_design: "game", business_research: "business", content: "content" };

/** What each kind of idea must say, and what to look for when reviewing it. */
const GUIDE = {
  game: { word: "game ideas", idea: ["What it is", "What the player does over and over", "What makes it play differently", "The first playable version", "Main risk"],
    rules: "One person must be able to build it. Each idea must play differently, not only look different. Never say a game is finished, tested or fun: nothing has been built.",
    look: "ideas that only copy a well-known game, a core loop that isn't clear, a first version too big for one person" },
  business: { word: "business ideas", idea: ["Who pays, and for what problem", "What you would sell, and a price to test", "Start-up cost, adding up its parts", "First step this week", "Main risk"],
    rules: "Give amounts in pounds. The person has £100 to £500 to start with, so prefer ideas that fit it. Leave out ordinary dropshipping and basic AI agencies. Call every price and cost a guess to check.",
    look: "ideas that need more than £500, ordinary dropshipping or AI agency ideas, customers described too vaguely, prices stated as facts" },
  content: { word: "video ideas", idea: ["What happens in it", "Who it's for", "Opening line", "What makes it different", "How hard it is to make"],
    rules: "One person must be able to make it. Write [CHECK] after any fact that needs looking up. Never promise views or income.",
    look: "a slow opening, facts without [CHECK], titles that promise more than the video gives" },
  other: { word: "ideas", idea: ["What it is", "Why it's worth doing", "First step", "Main risk"], rules: "", look: "vague advice, missing steps" },
};
/** Longer pieces are written in these parts, a few headings to a request. Headings match the fields of the studio they can be saved to. */
const SHAPES = {
  script: { parts: [["Title options", "Thumbnail idea", "Structure"], ["Script"], ["Production plan", "Description for search"]], tokens: 1600,
    how: { Script: "Write every word to be spoken, about 500 to 700 words, with what we see in [square brackets]. Open on the most interesting thing.", "Title options": "Five titles, each under 60 characters.", "Production plan": "Footage, sound, what is needed, the order of work and rough costs." } },
  channel: { parts: [["Who it's for and the promise", "Kinds of video", "How often"], ["Content calendar"], ["What to test first", "How to judge it"]], tokens: 1100,
    how: { "Content calendar": "One line for each week: Week 1: working title, and one sentence on it. Cover the time asked for, or eight weeks." } },
  business: { parts: [["In one paragraph", "Customers and their problem", "Offer and price to test"], ["Start-up costs", "Reaching customers", "First version"], ["Risks", "How to test it cheaply", "First 30 days"]], tokens: 1100,
    how: { "Start-up costs": "A list with a guessed amount for each, and the total. Aim for £100 to £500.", "How to test it cheaply": "What to do before spending money, and what result would mean stop." } },
  design: { parts: [["Pitch", "Who plays it", "Core loop"], ["Controls", "Progression and difficulty", "Look, sound and assets"], ["First playable version", "How it could make money", "What is different"]], tokens: 1100,
    how: { "Core loop": "What the player does minute by minute, with starting numbers.", "First playable version": "What is in it, what is left out, and how to playtest it." } },
  prompt: { parts: [["Goal", "What to build", "Rules to keep"], ["Files and names", "How to check it is done"]], tokens: 900, how: { Goal: "Written as instructions to Claude, who will do the work." } },
};

/** Work out what is being asked for. Plain rules, so it costs no time and always gives the same answer. */
export function shapeOf(objective, module = null) {
  const t = String(objective).toLowerCase();
  if (/\bprompt\b.*\b(claude|developer|ai)\b|\b(claude|developer|ai)\b.*\bprompt\b/.test(t)) return { kind: "other", shape: "prompt" };
  const kind = KIND[module] || (/\b(games?|roblox)\b/.test(t) ? "game" : /\b(videos?|youtube|documentar(y|ies)|podcasts?|channel|scripts?|tiktok)\b/.test(t) ? "content" : /\b(business(es)?|opportunit(y|ies)|start-?ups?|side hustles?|saas|products? to sell|services? to sell)\b/.test(t) ? "business" : "other");
  const what = "(?:ideas?|concepts?|opportunit(?:y|ies)|niches?)", m = t.match(new RegExp(`\\b(\\d{1,3}|${Object.keys(NUM).join("|")})\\s+(?:[\\w£'-]+\\s+){0,5}?${what}\\b`));
  const plan = /\bbusiness plan\b/.test(t) ? "business" : /\b(game design|design document|gdd)\b/.test(t) ? "design" : /\bscript\b/.test(t) && kind === "content" ? "script" : kind === "content" && /\b(strategy|calendar|months? of|weeks? of|publishing plan)\b/.test(t) ? "channel" : null;
  if (plan && !m) return { kind: plan === "business" ? "business" : plan === "design" ? "game" : kind, shape: plan };
  if (m || new RegExp(`\\b${what}\\b`).test(t) || (module && /^(give|find|list|suggest|think|what)\b/.test(t))) {
    const single = !m && /\b(an?|one) (?:[\w'-]+ ){0,5}?(idea|concept|opportunity|niche)\b/.test(t), asked = m ? Number(m[1]) || NUM[m[1]] : single ? 1 : 3;
    return { kind, shape: "ideas", asked, want: Math.min(MOST, Math.max(1, asked)) };
  }
  return plan ? { kind, shape: plan } : { kind, shape: "text" };
}

const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/** "1. Name: what it is" lines, whatever small variations the model used. The title is empty when it only wrote "Name:" and no name. */
export function readList(text, want) {
  const out = [];
  for (const l of String(text).split("\n")) {
    const m = l.match(/^\s*(?:\d+[.)]|[-*•])\s*(.+)$/); if (!m) continue;
    const [first, ...rest] = m[1].replace(/\*\*|__/g, "").split(/\s*(?::|\s[–—-])\s+/), label = rest.length && /^((short |working )?(name|title)|idea)( \d+)?$/i.test(first.trim());
    const name = !label ? first : rest.length > 1 || rest[0].split(" ").length <= 6 ? rest.shift() : "", title = name.replace(/^["“'#\s]+|["”'\s.]+$/g, "").slice(0, 80);
    const line = rest.join(": ").trim().slice(0, 300); if (!title && !line) continue;
    if (title.split(" ").length <= 12 && !out.some((x) => (title ? x.title.toLowerCase() === title.toLowerCase() : x.line === line))) out.push({ title, line });
  }
  return out.slice(0, want);
}
const heads = (t) => String(t).match(/^## .+$/gm) || [];
/** Tidy one reply: no code fence or chat before the first heading, and headings all at the same level. */
function tidy(text, expected) {
  let t = String(text).replace(/^\s*```\w*\n?|\n?```\s*$/g, "").trim();
  if (!heads(t).length) t = t.replace(/^#{1,6}\s+/gm, "## ");
  if (!heads(t).length) t = t.replace(/^(?:\d+[.)]\s*)?\*\*([^*\n]{2,80})\*\*:?\s*$/gm, (all, h) => (expected.some((e) => h.toLowerCase().startsWith(e.toLowerCase())) ? `## ${h.replace(/:$/, "")}` : all));
  const i = t.search(/^## /m); if (i > 0 && i < 400) t = t.slice(i);
  if (!heads(t).length && expected.length === 1 && t) t = `## ${expected[0]}\n\n${t}`;
  return t;
}
/** Take the rewrite only when it is whole: a small model sometimes returns a summary, or stops half way. */
export const better = (was, now, stop) => (stop === "length" || now.length < was.length * 0.5 || heads(now).length < heads(was).length ? was : now);

function begin(objective, module) { return { v: 1, ...shapeOf(objective, module), plan: null, parts: [], drafts: [], review: null, final: [], cut: false, progress: { done: 0, total: 4, text: "Planning" } }; }

/**
 * ask({messages, maxTokens, temperature}) → {text, stats}. save(state, message) is called after every request.
 * Returns { output, notes }.
 */
export async function write({ objective, module, context = "", state, ask, save, signal }) {
  const s = state?.v === 1 ? state : begin(objective, module), G = GUIDE[s.kind], S = SHAPES[s.shape], place = getSettings().home.place;
  const room = Math.max(3000, (contextSize() - 1500) * 3);        // characters of our own text that safely fit beside a reply
  const system = `You help one person in ${place}. Write plain British English. You can't search the web: never give statistics, sources or quotes as facts, and don't claim anything has been done, sent, built or tested. ${G.rules}`.trim();
  const request = `The request: ${String(objective).slice(0, 2000)}${context ? `\n\nBackground:\n${String(context).slice(0, Math.min(4000, room / 3))}` : ""}`;
  const go = async (prompt, maxTokens, temperature) => { const r = await ask({ maxTokens, temperature, messages: [{ role: "system", content: system }, { role: "user", content: `${request}\n\n${prompt}` }] }); return signal?.aborted ? null : { text: r.text.trim(), stop: r.stats.stop }; };
  const done = (message, next) => { s.progress = { done: s.progress.done + 1, total: 2 + s.parts.length * 2, text: next }; save(s, message); };

  if (s.plan == null) {
    const r = await go(s.shape === "ideas" ? `List exactly ${s.want} different ${s.want === 1 ? "idea" : "ideas"} for this, avoiding the first ones anybody would think of. Number them. Put each on one line: the idea's own name in two to four words, a colon, then one sentence saying what it is. Write only the list.`
      : S ? `Plan it before writing. For each of these parts, write one line saying what it will contain:\n${S.parts.flat().map((h) => `- ${h}`).join("\n")}\nWrite only those lines.` : "Plan it before writing. In three to six short lines, say what the piece will cover, in order. Write only those lines.", 500, 0.8);
    if (!r) return null;
    s.plan = r.text.slice(0, 3000);
    if (s.shape === "ideas") {
      const list = readList(r.text, s.want);
      s.parts = list.length ? chunk(list, PER).map((l) => ({ heads: l.map((x) => x.title).filter(Boolean), count: l.length, brief: l.map((x) => `- ${x.title || "No name yet, so give it one"}${x.line ? `: ${x.line}` : ""}`).join("\n") })) : chunk(Array.from({ length: s.want }, (_, i) => i + 1), PER).map((l) => ({ heads: [], count: l.length }));
    } else s.parts = S ? S.parts.map((h) => ({ heads: h })) : [{ heads: [] }];
    const named = s.parts.flatMap((p) => p.heads), count = s.parts.reduce((a, p) => a + (p.count || 0), 0);
    done(s.shape === "ideas" && s.parts[0].brief ? `Planned ${count} ${count === 1 ? "idea" : "ideas"}${named.length === count ? `: ${named.join(", ")}` : ""}` : "Planned the draft", "Writing");
  }
  const n = s.parts.length, of = (i) => (n > 1 ? ` part ${i + 1} of ${n}` : " the draft");
  while (s.drafts.length < n) {
    const i = s.drafts.length, p = s.parts[i], before = s.drafts.flatMap(heads).map((h) => h.slice(3)).join(", ");
    const r = await go(s.shape === "ideas" ? `${p.brief ? `Write up ${p.count === 1 ? "this idea" : "only these ideas"}:\n${p.brief}` : `Write up ${p.count} ${p.count === 1 ? "idea" : "different ideas"}.${before ? ` Already written, so don't repeat: ${before}.` : ""}`}\n\nStart each with a line "## " and its name. Under it, one short bullet for each of: ${G.idea.join("; ")}. About 100 words an idea.`
      : S ? `The plan:\n${s.plan}\n\nNow write only ${p.heads.length === 1 ? "this part" : "these parts"}, each under its heading exactly as written here:\n${p.heads.map((h) => `## ${h}${S.how[h] ? `\n(${S.how[h]})` : ""}`).join("\n")}\nBe specific. Don't write the other parts.` : `The plan:\n${s.plan}\n\nNow write the piece in full. Start with one sentence that gives the main point.`, S?.tokens || (s.shape === "ideas" ? 1000 : 1400), 0.7);
    if (!r) return null;
    s.drafts.push(tidy(r.text, p.heads)); s.cut ||= r.stop === "length";
    done(`Wrote${of(i)}`, i + 1 < n ? "Writing" : "Reviewing its own draft");
  }
  if (s.review == null) {
    const share = Math.floor(room / n), text = s.drafts.map((d) => d.slice(0, share)).join("\n\n");
    const r = await go(`Here is a draft for it:\n\n${text}\n\nYou are a strict editor. List up to five things to fix, one line each, naming the part. Look for: ${G.look}, anything that doesn't answer the request, repetition. Write only the list.`, 400, 0.3);
    if (!r) return null;
    s.review = r.text.slice(0, 2500); done("Reviewed its own draft", "Improving");
  }
  while (s.final.length < n) {
    const i = s.final.length, was = s.drafts[i];
    const r = await go(`Here is ${n > 1 ? "one part of a draft" : "a draft"}:\n\n${was.slice(0, room)}\n\nAn editor's notes on the whole draft:\n${s.review}\n\nRewrite ${n > 1 ? "this part" : "it"}, putting right whatever the notes say about it. Keep every heading and keep what is already good. Write only the new text.`, (S?.tokens || 1400) + 200, 0.5);
    if (!r) return null;
    const now = tidy(r.text, s.parts[i].heads), kept = was.length > room ? was : better(was, now, r.stop); s.final.push(kept);
    done(kept === now ? `Improved${of(i)}` : `Kept${of(i)} as first written: the rewrite was worse`, i + 1 < n ? "Improving" : "Finishing");
  }

  const body = s.final.join("\n\n").trim(), names = heads(body).map((h) => h.slice(3).replace(/\*/g, "").trim());
  const plain = body.replace(/^## .*$/gm, "").replace(/^[\s*-]+/, "").split(/(?<=[.!?])\s|\n/)[0].replace(/[*#]/g, "").trim().slice(0, 400);
  const notes = ["SABLE planned it, wrote it, reviewed it and improved it, all with the same small AI. That isn't a check by anyone else"];
  if (s.kind === "game") notes.push("This is an idea on paper. No game has been built or tested");
  const next = [];
  if (s.shape === "ideas" && s.asked > s.want) next.push(`You asked for ${s.asked}. A free draft writes up to ${MOST} at a time, so ask again for more.`);
  else if (s.shape === "ideas" && names.length && names.length < s.want) next.push(`You asked for ${s.want} and it came up with ${names.length}. Ask again for more.`);
  if (s.cut) next.push("Part of the draft reached its length limit, so it may end early.");
  return { notes, output: { summary: s.shape === "ideas" && names.length > 1 ? `${names.length} ${G.word}: ${names.join(", ")}.`.slice(0, 600) : plain, statements: [], confidence: "low", next_steps: next, draft: { kind: s.kind, shape: s.shape },
    report: body.length < 40 ? "" : `${body}\n\n*Written from general knowledge on this computer. Nothing was looked up on the web, so check facts, prices and what already exists before relying on it.*` } };
}
