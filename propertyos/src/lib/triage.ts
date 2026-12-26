import type { Category, Priority, Trade } from "./types";

/**
 * Simulated AI triage. This is a keyword matcher that runs in the browser, not a model.
 * Swap `analyseReport` for an API call in a later phase and keep the return type.
 */

export const TRADE_FOR: Record<Category, Trade> = {
  Plumbing: "Plumber",
  Heating: "Heating engineer",
  Electrical: "Electrician",
  Roofing: "Roofer",
  "Locks and security": "Locksmith",
  "Damp and ventilation": "General maintenance",
  "General repairs": "General maintenance",
};

export interface TriageResult {
  recognised: boolean;
  title: string;
  category: Category;
  priority: Priority;
  priorityReason: string;
  trade: Trade;
  summary: string;
  questions: string[];
  nextSteps: string[];
  tenantReply: string;
  /** Signposting only. The demo never assesses whether something is safe. */
  emergencyNote?: string;
  matched: string[];
}

type Weighted = [pattern: string, weight: number];

const CATEGORY_WORDS: Record<Category, Weighted[]> = {
  Plumbing: [
    ["leak(?:s|ing|ed|y)?", 3], ["burst", 3], ["drip(?:s|ping)?", 3], ["taps?", 3], ["toilet", 3], ["cistern", 3],
    ["sink", 2], ["drains?", 3], ["blocked", 2], ["water pressure", 3], ["pipes?", 2], ["overflow(?:ing)?", 2],
    ["shower", 2], ["bath", 1], ["water", 1], ["stopcock", 3], ["flood(?:ed|ing)?", 3], ["washing machine", 1],
  ],
  Heating: [
    ["boiler", 5], ["radiators?", 4], ["heating", 4], ["hot water", 4], ["thermostat", 4], ["no heat", 4],
    ["pilot light", 4], ["cold", 1], ["gas", 2],
  ],
  Electrical: [
    ["sockets?", 5], ["electric(?:s|al|ity)?", 4], ["fuse(?:s|box)?", 4], ["trip(?:s|ped|ping)?", 3], ["wiring", 4],
    ["lights?", 3], ["light switch", 4], ["power cut", 3], ["no power", 4], ["spark(?:s|ing|ed)?", 4], ["bulbs?", 2],
    ["smoke alarm", 4], ["burning smell", 2],
  ],
  Roofing: [
    ["roof", 5], ["tiles?", 2], ["slates?", 3], ["gutter(?:s|ing)?", 4], ["chimney", 4], ["loft", 2], ["flashing", 3], ["skylight", 3],
  ],
  "Locks and security": [
    ["locks?", 4], ["locked out", 5], ["keys?", 3], ["door handle", 3], ["front door", 2], ["back door", 2],
    ["door entry", 4], ["burglar(?:y|ed)?", 4], ["break[- ]?in", 4], ["window latch", 3], ["won't shut", 2], ["insecure", 2],
  ],
  "Damp and ventilation": [
    ["mould", 5], ["mold", 5], ["damp", 5], ["condensation", 4], ["extractor", 5], ["ventilation", 4], ["fan", 3], ["musty", 3],
  ],
  "General repairs": [
    ["fence", 4], ["gate", 3], ["cupboard", 3], ["hinge", 3], ["skirting", 3], ["plaster(?:ing)?", 3], ["paint(?:ing|work)?", 3],
    ["window", 2], ["door", 1], ["floor(?:ing|board|boards)?", 2], ["carpet", 3], ["worktop", 3], ["shelf", 3], ["oven", 3], ["hob", 3],
    ["fridge", 3], ["crack(?:s|ed)?", 1],
  ],
};

const URGENT_WORDS = [
  "smell(?:s|ing)? (?:of )?gas", "gas (?:smell|leak)", "burst", "flood(?:ed|ing)?", "pouring", "spark(?:s|ing|ed)?", "burning smell",
  "smoke(?! alarm)", "electric shock", "shock", "locked out", "ceiling (?:is )?(?:sagging|bulging|coming down|leak\\w*)", "sewage", "emergency",
  "break[- ]?in", "carbon monoxide",
];
const HIGH_WORDS = [
  "no heating", "no hot water", "no heat", "no power", "no water", "boiler", "won't (?:lock|shut|close)", "can't lock", "cannot lock",
  "broken lock", "only toilet", "sockets?", "through the ceiling", "getting worse", "spreading", "leaking (?:badly|heavily)", "insecure",
];
const LOW_WORDS = ["drip(?:s|ping)?", "cosmetic", "scuff(?:s|ed)?", "paint(?:work)?", "squeak(?:s|y|ing)?", "minor", "when you can", "no rush", "not urgent", "fence", "bulbs?"];
const VULNERABLE = ["baby", "newborn", "young children", "toddler", "elderly", "pregnant", "disabled", "wheelchair", "asthma", "medical"];

const NEGATED = /(?:\bno|\bnot|\bnever|\bwithout|\bisn't|\bhasn't|\bdoesn't|\bdon't|\bcan't)(?:\s+(?:a|any|the|to|be|been|smell|sign|signs|of|see|is))*\s*$/;

function find(text: string, patterns: string[], allowNegated = false) {
  const hits: string[] = [];
  for (const p of patterns) {
    for (const m of text.matchAll(new RegExp(`\\b(?:${p})\\b`, "g"))) {
      if (!allowNegated && NEGATED.test(text.slice(0, m.index))) continue;
      hits.push(m[0]);
      break;
    }
  }
  return hits;
}

const QUESTIONS: Record<Category, string[]> = {
  Plumbing: [
    "Is water still escaping, and can you see where it starts?",
    "Do you know where the stopcock is, and does it turn?",
    "Is water near any lights, sockets or appliances?",
  ],
  Heating: [
    "Is there an error code or flashing light on the boiler display?",
    "Are both the heating and hot water affected?",
    "When did it last work normally?",
  ],
  Electrical: [
    "Which room is affected, and is it one fitting or several?",
    "Has anything tripped at the consumer unit?",
    "Did it start after plugging in a particular appliance?",
  ],
  Roofing: [
    "Is water coming inside, and which room is it reaching?",
    "Did this start after high winds or heavy rain?",
    "Has anything fallen into a garden or onto a footpath?",
  ],
  "Locks and security": [
    "Can the property be secured from the inside and the outside?",
    "Is the problem with the key, the handle or the door itself?",
    "Is there another door you can use for now?",
  ],
  "Damp and ventilation": [
    "Which rooms are affected, and roughly how large is the area?",
    "Is there an extractor fan in the room, and does it run?",
    "Has it changed with the weather, or since a leak?",
  ],
  "General repairs": [
    "Can you still use the item or room normally?",
    "Roughly what size is the damaged area?",
    "Is it getting worse?",
  ],
};

const NOUN: Record<Category, string> = {
  Plumbing: "plumbing",
  Heating: "heating or hot water",
  Electrical: "electrical",
  Roofing: "roof or guttering",
  "Locks and security": "lock or security",
  "Damp and ventilation": "damp or ventilation",
  "General repairs": "general repair",
};

const RESPONSE: Record<Priority, string> = {
  Urgent: "Contact the tenant now and arrange the earliest available visit",
  High: "Review today and arrange a visit in the next few days",
  Medium: "Review this week and request a quotation",
  Low: "Group with other work at this property where practical",
};

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function makeTitle(text: string) {
  const first = text.trim().split(/(?<=[.!?])\s|\n/)[0].replace(/[.!?]+$/, "");
  if (first.length <= 60) return sentence(first);
  return `${sentence(first.slice(0, 57).replace(/\s+\S*$/, ""))}...`;
}

export function analyseReport(input: string): TriageResult {
  const text = input.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

  let category: Category = "General repairs";
  let best = 0;
  let matched: string[] = [];
  for (const [name, words] of Object.entries(CATEGORY_WORDS) as [Category, Weighted[]][]) {
    let score = 0;
    const hits: string[] = [];
    for (const [pattern, weight] of words) {
      // "No hot water" is a real fault, so category words count even when negated.
      const hit = find(text, [pattern], true);
      if (hit.length) {
        score += weight;
        hits.push(hit[0]);
      }
    }
    if (score > best) {
      best = score;
      category = name;
      matched = hits;
    }
  }
  const recognised = best >= 2;

  const urgent = find(text, URGENT_WORDS);
  const high = find(text, HIGH_WORDS, true);
  const low = find(text, LOW_WORDS, true);
  const vulnerable = find(text, VULNERABLE);

  let priority: Priority = "Medium";
  let priorityReason = "No signs of immediate damage or loss of an essential service in the wording.";
  if (urgent.length) {
    priority = "Urgent";
    priorityReason = `The report mentions "${urgent[0]}".`;
  } else if (high.length) {
    priority = "High";
    priorityReason = `The report mentions "${high[0]}", which can affect daily use of the home.`;
  } else if (low.length) {
    priority = "Low";
    priorityReason = `"${sentence(low[0])}" usually points to a smaller repair.`;
  }
  if (vulnerable.length && priority !== "Urgent") {
    const from = priority;
    priority = priority === "Low" ? "Medium" : priority === "Medium" ? "High" : "Urgent";
    priorityReason = `Raised from ${from.toLowerCase()} because the report mentions "${vulnerable[0]}".`;
  }

  const gas = find(text, ["smell(?:s|ing)? (?:of )?gas", "gas (?:smell|leak)", "carbon monoxide"]).length > 0;
  const fire = find(text, ["spark(?:s|ing|ed)?", "burning smell", "smoke(?! alarm)", "electric shock", "shock"]).length > 0;
  const emergencyNote = gas
    ? "This demo cannot assess safety. Anyone who smells gas or suspects carbon monoxide should call the National Gas Emergency Service on 0800 111 999."
    : fire
      ? "This demo cannot assess safety. If there is a fire or someone is hurt, call 999. Otherwise ask a qualified electrician to look at it."
      : undefined;

  // When a report may need the emergency services, signposting comes before any triage questions.
  const contact = gas ? "the National Gas Emergency Service on 0800 111 999" : "999";
  const emergency = gas || fire;

  const trade = gas ? "Heating engineer" : TRADE_FOR[category];
  const article = /^[aeiou]/i.test(trade) ? "an" : "a";

  return {
    recognised,
    title: makeTitle(input),
    category: gas ? "Heating" : category,
    priority: recognised || urgent.length ? priority : "Medium",
    priorityReason,
    trade,
    summary: recognised
      ? `The tenant describes a likely ${NOUN[category]} problem. ${sentence(matched.slice(0, 3).map((m) => `"${m}"`).join(", "))} ${matched.length > 1 ? "were" : "was"} used to categorise it. A person should confirm this before any work is arranged.`
      : "There is not enough detail to categorise this with confidence. It has been filed under general repairs until the tenant adds more.",
    questions: emergency
      ? [gas ? "Have you called the National Gas Emergency Service?" : "Is anyone hurt, or is there any sign of fire?", "Is everyone in the home accounted for?", "What is the best number to reach you on right now?"]
      : recognised ? QUESTIONS[category] : ["Which room is the problem in?", "What has stopped working or been damaged?", "When did you first notice it?"],
    nextSteps: emergency
      ? [`Ring the tenant now and check they know to call ${contact}${gas ? "" : " if there is a fire or an injury"}`, "Follow the instructions given by the emergency service", `Contact ${article} ${trade.toLowerCase()} once they say it is fine to do so`]
      : recognised
      ? [RESPONSE[priority], `Ask the tenant for a photo and the answers below`, `Request a quotation from ${article} ${trade.toLowerCase()}`]
      : ["Ask the tenant for more detail", "Run the analysis again with their answer"],
    tenantReply: emergency
      ? gas
        ? "Thanks for telling us. If you can smell gas or think there may be carbon monoxide, please call the National Gas Emergency Service on 0800 111 999 straight away and follow their instructions. We are trying to reach you by phone now."
        : "Thanks for telling us. If there is a fire or anyone is hurt, please call 999 straight away. We are trying to reach you by phone now so we can arrange for a qualified electrician."
      : recognised
      ? `Thanks for letting us know. We have logged this as a ${NOUN[category]} issue and are reviewing it now. To help us send the right person, could you tell us: ${QUESTIONS[category][0].charAt(0).toLowerCase()}${QUESTIONS[category][0].slice(1)} A photo would help too.`
      : "Thanks for getting in touch. Could you tell us which room this is in, what has gone wrong and when it started? A photo would help too.",
    emergencyNote,
    matched,
  };
}
