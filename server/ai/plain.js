// Everyday requests that need no thinking: "remind me in 30 minutes to turn the oven off", "add milk to my list".
// SABLE reads these itself, so they work the same with any local model, at once, and can't be claimed without being done.
// Anything less plain (two requests in one, no clear time, a question) returns null and goes to the model.
import { getSettings } from "../db.js";
import { tasks, reminders } from "../services/work.js";
import { localDate, localParts, addDays } from "../services/time.js";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45, fifty: 50, sixty: 60, ninety: 90 };
const N = `\\d{1,3}|${Object.keys(WORDS).sort((a, b) => b.length - a.length).join("|")}`, num = (s) => WORDS[s.toLowerCase()] ?? Number(s);
const H = "\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";
/** The ways of saying when that can be understood without doubt. Each adds what it knows to w. */
const WHEN = [
  [`in half an hour`, (w) => { w.mins = 30; }],
  [`in (${N}) (?:and a half )?(minute|min|hour|hr)s?(?: time)?`, (w, m) => { if (/and a half/i.test(m[0])) w.odd = true; w.mins = num(m[1]) * (/^h/i.test(m[2]) ? 60 : 1); }],
  [`(?:at |for |by )?(noon|midday|midnight)`, (w, m) => { w.h = /night/i.test(m[1]) ? 0 : 12; w.min = 0; w.exact = true; }],
  [`(?:at |for |by )?(${H})(?:[:.](\\d{2}))? ?(am|pm|a\\.m\\.?|p\\.m\\.?)`, (w, m) => { w.h = num(m[1]) % 12 + (/^p/i.test(m[3]) ? 12 : 0); w.min = +(m[2] || 0); w.exact = true; if (num(m[1]) > 12) w.odd = true; }],
  [`(?:at |for |by )(${H})(?:[:.](\\d{2}))?(?: o'?clock)?`, (w, m) => { w.h = num(m[1]); w.min = +(m[2] || 0); w.exact = w.h > 12 || /^0/.test(m[1]); }],
  [`(?:at )?(\\d{1,2}):(\\d{2})`, (w, m) => { w.h = +m[1]; w.min = +m[2]; w.exact = w.h > 12 || /^0/.test(m[1]); }],
  [`(?:every ?day|daily|each day)`, (w) => { w.repeat = "daily"; }], [`every weekday|on weekdays`, (w) => { w.repeat = "weekdays"; }], [`every week|weekly`, (w) => { w.repeat = "weekly"; }], [`every month|monthly`, (w) => { w.repeat = "monthly"; }],
  [`every (${DAYS.join("|")})`, (w, m) => { w.repeat = "weekly"; w.day = m[1].toLowerCase(); }],
  [`(?:by |for )?today`, (w) => { w.day = "today"; }], [`tonight|this evening`, (w) => { w.day = "today"; w.part = "pm"; }], [`this afternoon`, (w) => { w.day = "today"; w.part = "pm"; }], [`this morning`, (w) => { w.day = "today"; w.part = "am"; }],
  [`(?:by |for )?tomorrow(?: (morning|afternoon|evening|night))?`, (w, m) => { w.day = "tomorrow"; if (m[1]) w.part = /morning/i.test(m[1]) ? "am" : "pm"; }],
  [`in the (morning|afternoon|evening)`, (w, m) => { w.part = /morning/i.test(m[1]) ? "am" : "pm"; }],
  [`(?:on |by |this |for )?(${DAYS.join("|")})(?: (morning|afternoon|evening))?`, (w, m) => { w.day = m[1].toLowerCase(); if (m[2]) w.part = /morning/i.test(m[2]) ? "am" : "pm"; }],
];
/** Take the words about time off the front and the end of a sentence. Time words in the middle belong to what is said. */
function peel(s, now) {
  const w = {}; let rest = s.trim(), again = true;
  while (again && rest) {
    again = false;
    for (const [re, put] of WHEN) for (const at of [`^(?:${re})(?=[\\s,]|$)[\\s,]*`, `(?:^|[\\s,]+)(?:${re})$`]) { const m = rest.match(new RegExp(at, "i")); if (m && !again) { put(w, m); rest = (rest.slice(0, m.index) + rest.slice(m.index + m[0].length)).trim().replace(/,$/, ""); again = true; } }
  }
  if (w.odd || w.h > 23 || w.min > 59 || (w.mins != null && !(w.mins > 0))) return null;
  const today = localDate(now), here = localParts(now); let date = null;
  if (w.day === "today") date = today; else if (w.day === "tomorrow") date = addDays(today, 1); else if (w.day) for (let i = 0; i < 7 && !date; i++) { const d = addDays(today, i); if (DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()] === w.day) date = d; }
  let h = w.h;
  if (h != null && !w.exact) {
    // "at 9" with no am or pm: what they said about the part of the day, else the next one that is a waking hour.
    const late = here.h * 60 + here.mi >= h * 60 + (w.min || 0);
    if (w.part === "pm" && h < 12) h += 12; else if (w.part === "am") h %= 12; else if (h < 7) h += 12; else if (h < 12 && (!date || date === today) && late) h += 12;
  }
  const time = h == null ? null : `${String(h).padStart(2, "0")}:${String(w.min || 0).padStart(2, "0")}`;
  if (time && date === today && here.h * 60 + here.mi >= h * 60 + (w.min || 0)) { if (!DAYS.includes(w.day)) return null; date = addDays(today, 7); }   // already gone
  return { rest, date, time, mins: w.mins ?? null, repeat: w.repeat || "none", any: Object.keys(w).length > 0 };
}
const clean = (s) => s.trim().replace(/^["“']|["”']$/g, "").replace(/[.!\s]+$/, "").trim();
const list = (l) => (l.length < 2 ? l[0] : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);

/** Returns { name, input } for one of the assistant's tools, { answer } for something SABLE can simply read out, or null. */
export function plainRequest(text, now = new Date()) {
  let t = String(text || "").trim().replace(/\s+/g, " ").replace(/^(?:(?:hey|ok|okay|hi)[, ]+)?(?:sable|jarvis)\b[,.! ]*/i, "").replace(/^(?:please|now|and)[, ]+/i, "");
  const asks = /\?$/.test(t); t = t.replace(/[?.!\s]+$/, "").replace(/[, ]+(?:please|thanks|thank you|for me)$/i, "");
  const polite = t.match(/^(?:can|could|would|will) you (?:please )?/i); if (polite) t = t.slice(polite[0].length);
  if (!t || t.length > 220) return null;

  if (/^(?:what(?:'s|’s| is| are)|show me|read(?: me| out)?|tell me|list)\b/i.test(t) && !/\b(shopping|calendar|email|idea|project|play|price|watch|bucket)/i.test(t)) {
    if (/\b(?:on|in) my (?:to-?do |task )?list\b(?: to do| today)?$|\bmy (?:open )?(?:tasks|to-?dos?)$|\bmy to-?do list$/i.test(t)) { const l = tasks.list(); return { answer: l.length ? `You have ${l.length === 1 ? "one thing" : `${l.length} things`} to do: ${list(l.slice(0, 7).map((x) => x.title))}${l.length > 7 ? `, and ${l.length - 7} more on the Tasks page` : ""}.` : "Your list is empty." }; }
    if (/\bmy reminders$/i.test(t)) { const l = reminders.upcoming().slice(0, 5), tz = getSettings().timezone; return { answer: l.length ? `Coming up: ${list(l.map((r) => `${r.text}, ${new Date(r.due_at).toLocaleString("en-GB", { timeZone: tz, weekday: "long", hour: "2-digit", minute: "2-digit" })}`))}.` : "You have no reminders set." }; }
    return null;
  }
  // Two requests in one sentence, or a real question: that needs thinking.
  if ((asks && !polite) || /[.;?!] |\b(?:and|then|also)\b.{0,12}\b(?:remind|add|set|put|tell|give|write|note|remember|what)\b/i.test(t)) return null;
  let m;
  if ((m = t.match(/^(?:remind me|set (?:me )?a reminder|give me a reminder)\b[, ]*(.+)$/i))) {
    let s = m[1], w1 = null; const lead = s.match(/^(.*?)\b(?:to|about|that)\s+(.+)$/i); if (!lead) return null;
    if (lead[1].trim()) { w1 = peel(lead[1], now); if (!w1 || w1.rest.replace(/^(?:for|at)$/i, "")) return null; }
    const w2 = peel(lead[2], now), w = !w1 ? w2 : w2?.any ? null : w1; if (!w || !w2) return null;      // time words at both ends: leave it to the model
    const what = clean(w2.rest); if (!what || (!w.mins && !w.time) || (w.mins && (w.time || w.date)) || (w.repeat !== "none" && w.mins)) return null;
    return { name: "set_reminder", input: { text: what, ...(w.mins ? { in_minutes: w.mins } : { time: w.time, ...(w.date ? { date: w.date } : {}) }), repeat: w.repeat } };
  }
  if ((m = t.match(/^(?:set (?:me )?an? alarm|wake me(?: up)?)\b[, ]*(.+)$/i))) {
    const w = peel(m[1].replace(/^for (?=\d|noon|mid)/i, "at "), now); if (!w || w.rest || !w.time || w.mins || (w.date && w.date !== addDays(localDate(now), 1))) return null;
    const stated = /(?:\b|\d)(?:am|pm|noon|midday|midnight|afternoon|evening|tonight)\b|a\.m|p\.m|\b(?:1[3-9]|2\d|0\d):/i.test(m[1]); let [h, min] = w.time.split(":"); if (!stated && +h > 12) h = String(+h - 12).padStart(2, "0");   // an alarm "for 6" is for the morning
    if (w.date && !stated && +h >= 12) return null;
    return { name: "set_alarm", input: { time: `${h}:${min}`, repeat: ["daily", "weekdays"].includes(w.repeat) ? w.repeat : "once" } };
  }
  const task = (s, shop) => { const w = peel(s, now); if (!w || w.time || w.mins || w.repeat !== "none") return null; const title = clean(w.rest); return title.length < 2 ? null : { name: "add_task", input: { title: shop ? `buy ${title.replace(/^(?:some|a|an) /i, "")}` : title, ...(w.date ? { due: w.date } : {}) } }; };
  if ((m = t.match(/^(?:add|create|make|put)(?: me)? (?:a |an |the )?(?:new )?(?:task|to-?do)(?: item)?(?: on my list| to my list)?(?:\s*:\s*|\s+(?:to|called|named|saying|for)\s+)(.+)$/i))) return task(m[1]);
  if ((m = t.match(/^(?:add|put) (.+?) (?:to|on|onto|in) (?:my |the )?(shopping list|(?:to-?do|task)s?(?: list)?|list)( .+)?$/i)) && !/^(?:it|that|this|them|these|those)$/i.test(m[1])) return task(m[1] + (m[3] || ""), /shopping/i.test(m[2]));
  if ((m = t.match(/^(?:mark|tick|cross) (?:off )?(?:the )?(.+?)(?: task| to-?do)?(?: off(?: my list)?| (?:as )?(?:done|complete|completed|finished))?$/i))) {
    const want = m[1].toLowerCase(), hits = /^#?\d+$/.test(want) ? tasks.list().filter((x) => x.id === Number(want.replace("#", ""))) : want.length < 3 ? [] : tasks.list().filter((x) => x.title.toLowerCase().includes(want));
    return hits.length === 1 ? { name: "complete_task", input: { id: hits[0].id } } : null;
  }
  if ((m = t.match(/^(?:take|make|write|add)(?: me)? a note(?:\s*:\s*|\s+(?:that|saying|to say)\s+)(.+)$/i))) return { name: "take_note", input: { body: m[1].trim() } };
  return null;
}
