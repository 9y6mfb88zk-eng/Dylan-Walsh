import type { Area, Category, Priority, Trade } from "./types";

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

export interface MissingDetail {
  label: string;
  question: string;
}

export interface TriageResult {
  recognised: boolean;
  title: string;
  /** What the report appears to describe, in plain words. */
  problem: string;
  /** How much of the wording matched the rules. Not a measure of whether it is right. */
  match: "Strong" | "Partial" | "Weak";
  area?: Area;
  category: Category;
  priority: Priority;
  priorityReason: string;
  trade: Trade;
  /** A second trade worth asking, when the report crosses over. */
  alsoConsider?: Trade;
  summary: string;
  /** General prompts to think about. Never an assessment of whether something is safe. */
  safety: string[];
  missing: MissingDetail[];
  nextAction: string;
  questions: string[];
  nextSteps: string[];
  replyOpening: string;
  /** The report may need the emergency services, so contacting them comes before anything else. */
  emergency: boolean;
  /** Signposting only. The demo never assesses whether something is safe. */
  emergencyNote?: string;
  matched: string[];
}

type Weighted = [pattern: string, weight: number];

const CATEGORY_WORDS: Record<Category, Weighted[]> = {
  Plumbing: [
    ["leak(?:s|ing|ed|y)?", 3], ["water (?:is |was )?(?:coming|dripping|pouring|running)", 4], ["burst", 3], ["drip(?:s|ping)?", 3], ["taps?", 3], ["toilet", 3], ["cistern", 3],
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
    ["fence", 4], ["gate", 3], ["cupboard", 3], ["hinge", 3], ["skirting", 3], ["plaster(?:ing)?", 3], ["(?:re)?paint(?:ing|work)?", 5],
    ["window", 2], ["door", 1], ["floor(?:ing|board|boards)?", 2], ["carpet", 3], ["worktop", 3], ["shelf", 3], ["oven", 3], ["hob", 3],
    ["fridge", 3], ["crack(?:s|ed)?", 1],
  ],
};

const URGENT_WORDS = [
  "smell(?:s|ing)? (?:of )?gas", "gas (?:smell|leak)", "burst", "flood(?:ed|ing)?", "pouring", "spark(?:s|ing|ed)?", "burning smell",
  "smoke(?! alarm)", "electric shock", "shock", "locked out", "through the (?:\\w+ )?ceiling", "ceiling (?:is )?(?:sagging|bulging|coming down|leak\\w*)", "sewage", "emergency",
  "break[- ]?in", "carbon monoxide",
];
const HIGH_WORDS = [
  "no heating", "no hot water", "no heat", "no power", "no water (?:at|from|in|to|since)", "boiler", "won't (?:lock|shut|close)", "can't lock", "cannot lock",
  "broken lock", "only toilet", "sockets?", "getting worse", "spreading", "leaking (?:badly|heavily)", "insecure",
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

const AREA_WORDS: [Area, RegExp][] = [
  ["Bathroom", /\b(?:bathroom|shower|bath|toilet|en suite|ensuite|basin|wc)\b/],
  ["Kitchen", /\b(?:kitchen|oven|hob|washing machine|dishwasher|fridge|worktop)\b/],
  ["Bedroom", /\bbedrooms?\b/],
  ["Living room", /\b(?:living room|lounge|sitting room|dining room|front room)\b/],
  ["Hall and stairs", /\b(?:hall|hallway|stairs?|landing|front door|bannister)\b/],
  ["Roof or loft", /\b(?:roof|loft|attic|chimney|tiles? (?:has|have|are|slipped))\b/],
  ["Outside", /\b(?:garden|outside|fence|gate|gutters?|garage|drive|patio|back door)\b/],
  ["Whole home", /\b(?:whole (?:house|flat|home)|every room|all (?:the )?rooms|radiators|no (?:hot water|heating|power|electricity))\b/],
];

/** Details that help send the right person. `found` looks for them in the report. */
interface DetailCheck extends MissingDetail {
  found: RegExp;
  /** Only ask when the report matches this. */
  when?: RegExp;
}
const ESCAPE = /\b(?:leak\w*|drip\w*|burst|flood\w*|overflow\w*|water (?:is |was )?(?:coming|pouring|running))\b/;
const WHEN: DetailCheck = {
  label: "When it started",
  question: "When did you first notice it?",
  found: /\b(?:since|yesterday|today|tonight|last (?:night|week|month)|this (?:morning|afternoon|evening|week)|ago|started|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/,
};
const CHANGE: DetailCheck = {
  label: "Whether it is getting worse",
  question: "Is it getting worse, staying the same or coming and going?",
  found: /\b(?:worse|spreading|same|constant(?:ly)?|all the time|keeps?|comes and goes|now and then|on and off|every time|stopped|not changed)\b/,
};
const ACCESS: DetailCheck = {
  label: "When someone can visit",
  question: "Which days and times could someone visit?",
  found: /\b(?:any ?time|weekdays?|weekends?|mornings?(?! since)|afternoons?|after \d|before \d|home all day|available|let (?:you|them) in|visit)\b/,
};
const PHOTO: DetailCheck = { label: "A photo", question: "Could you send a photo of the problem?", found: /\b(?:photos?|pictures?|video)\b/ };

const DETAILS: Record<Category, DetailCheck[]> = {
  Plumbing: [
    { label: "Whether water is still escaping", question: "Is water still escaping, and can you see where it starts?", found: /\b(?:still|pouring|dripping|drips|stopped|bucket|steady|coming (?:through|from))\b/, when: ESCAPE },
    { label: "Whether the water can be turned off", question: "Do you know where the stopcock is, and does it turn?", found: /\b(?:stopcock|turned (?:it |the water )?off|isolat\w+|shut (?:it )?off)\b/, when: ESCAPE },
    { label: "Whether other drains are slow", question: "Are any other sinks, baths or drains slow too?", found: /\b(?:other|only|just the|all the|every)\b/, when: /\b(?:block\w*|slow\w*|drains?)\b/ },
    { label: "Whether other taps are affected", question: "Are the other taps in the home affected?", found: /\b(?:other taps?|taps (?:seem|are)|every tap|all the taps|only the)\b/, when: /\bpressure\b/ },
  ],
  Heating: [
    { label: "What the boiler display shows", question: "Is there an error code or flashing light on the boiler display?", found: /\b(?:code|display|flashing|pressure|gauge|error|no boiler)\b/ },
    { label: "Whether heating and hot water are both affected", question: "Are both the heating and the hot water affected?", found: /\b(?:both|heating and|and (?:no )?heating|hot water (?:works|is fine|is ok)|heating (?:works|is fine|is ok)|only the)\b/ },
  ],
  Electrical: [
    { label: "Whether anything has tripped", question: "Has anything tripped at the consumer unit?", found: /\b(?:trip\w*|consumer unit|fuse ?box|breaker)\b/ },
    { label: "Whether other fittings are affected", question: "Is it one fitting, or are others affected too?", found: /\b(?:only|just the|others?|every|all the|one)\b/ },
  ],
  Roofing: [
    { label: "Whether water is coming inside", question: "Is water coming inside, and which room is it reaching?", found: /\b(?:inside|indoors|ceiling|no water|dry)\b/ },
    { label: "Whether anything has fallen", question: "Has anything fallen into a garden or onto a footpath?", found: /\b(?:fallen|fell|on the (?:ground|path|pavement)|nothing (?:has )?(?:fallen|come down))\b/ },
  ],
  "Locks and security": [
    { label: "Whether the home can be secured", question: "Can the property be locked from the inside and the outside?", found: /\b(?:bolt|secure|can(?:'t|not) lock|won't lock|doesn't lock|locks from)\b/ },
    { label: "Whether another door can be used", question: "Is there another door you can use for now?", found: /\b(?:other door|another door|back door works|front door works|only door)\b/ },
  ],
  "Damp and ventilation": [
    { label: "How large the area is", question: "Roughly how large is the affected area?", found: /\b(?:\d+ ?(?:cm|m|inch\w*)|size of|small|large|patch(?:es)?|whole wall|corner)\b/, when: /\b(?:mou?ld|damp|condensation)\b/ },
    { label: "Whether the extractor fan runs", question: "Is there an extractor fan in the room, and does it run?", found: /\b(?:fan|extractor|no window|window open)\b/ },
  ],
  "General repairs": [
    { label: "Whether it can still be used", question: "Can you still use it, or the room, normally?", found: /\b(?:still (?:use|works?)|can't use|cannot use|unusable|usable)\b/ },
  ],
};

const PROBLEMS: Record<Category, [RegExp, string][]> = {
  Plumbing: [
    [/\b(?:block\w*|slow|drains?)\b/, "Blocked or slow drain"],
    [/\b(?:pressure)\b/, "Low water pressure"],
    [/\b(?:toilet|cistern|flush)\b/, "Toilet fault"],
    [/\btaps?\b/, "Dripping or faulty tap"],
    [/\b(?:leak\w*|drip\w*|burst|flood\w*|water)\b/, "Leak or escape of water"],
  ],
  Heating: [
    [/\bno hot water\b|\bhot water\b/, "Loss of hot water"],
    [/\bno heat(?:ing)?\b/, "Loss of heating"],
    [/\bboiler\b/, "Boiler fault"],
    [/\bradiators?\b/, "Radiator not heating"],
  ],
  Electrical: [
    [/\bsockets?\b/, "Faulty socket"],
    [/\b(?:no power|power cut|trip\w*)\b/, "Loss of power"],
    [/\b(?:lights?|bulbs?)\b/, "Lighting fault"],
    [/\bsmoke alarm\b/, "Smoke alarm fault"],
  ],
  Roofing: [
    [/\bgutter\w*\b/, "Gutter fault"],
    [/\b(?:tiles?|slates?)\b/, "Loose or missing roof tiles"],
    [/\bchimney\b/, "Chimney fault"],
  ],
  "Locks and security": [
    [/\blocked out\b/, "Tenant locked out"],
    [/\b(?:break[- ]?in|burglar\w*)\b/, "Reported break-in"],
    [/\bwindow\b/, "Window not securing"],
    [/./, "Door or lock not securing"],
  ],
  "Damp and ventilation": [
    [/\bmou?ld\b/, "Mould growth"],
    [/\b(?:extractor|fan)\b/, "Extractor fan not working"],
    [/./, "Damp or condensation"],
  ],
  "General repairs": [
    [/\b(?:fence|gate)\b/, "Damaged fence or gate"],
    [/\b(?:oven|hob|fridge)\b/, "Appliance fault"],
    [/\bwindow\b/, "Window fault"],
    [/\b(?:cupboard|hinge|worktop|shelf)\b/, "Damaged fitting"],
  ],
};

function safetyFor(text: string, category: Category, gas: boolean, fire: boolean, vulnerable?: string) {
  const out: string[] = [];
  const wet = /\b(?:water|leak\w*|drip\w*|flood\w*)\b/.test(text);
  const electric = /\b(?:sockets?|lights?|electric\w*|fuse\w*|wiring|consumer unit|spark\w*)\b/.test(text);
  if (gas) out.push("Gas and carbon monoxide are for the emergency service to assess. Do not try to diagnose this by message.");
  if (fire || category === "Electrical") out.push("Ask the tenant not to use the affected fitting until a qualified electrician has checked it.");
  if (wet && category !== "Heating") {
    out.push(electric ? "The report mentions water and electrics together. Ask the tenant to keep clear of both and get a qualified electrician's advice." : "Ask whether water is near lights, sockets or appliances. If it is, a qualified electrician should advise.");
  }
  if (/\bceiling\b/.test(text) && wet) out.push("Ask the tenant to keep out from under a wet ceiling until someone qualified has looked at it.");
  if (category === "Heating" && !gas) out.push("Work on a gas boiler must be done by a Gas Safe registered engineer. Ask the tenant not to open the casing.");
  if (category === "Roofing") out.push("Ask people to keep away from the area below. Nobody should climb up to look.");
  if (category === "Locks and security") out.push("If the tenant feels unsafe or there are signs of a break-in, they should contact the police: 999 in an emergency, or 101.");
  if (category === "Damp and ventilation" && /\b(?:mou?ld|damp)\b/.test(text)) out.push("Damp and mould can affect health. Ask whether anyone at home has concerns, and suggest they speak to their GP if so.");
  if (vulnerable) out.push(`The report mentions "${vulnerable}". Ask how the household is managing and whether they need anything while they wait.`);
  return out;
}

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

/** `known` covers details held outside the text, such as photos attached to a case. */
export function analyseReport(input: string, known: { photos?: boolean; access?: boolean; area?: Area } = {}): TriageResult {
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
  const finalCategory = gas ? "Heating" : category;

  const area = known.area ?? AREA_WORDS.find(([, words]) => words.test(text))?.[0];
  const checks: DetailCheck[] = [
    ...(area ? [] : [{ label: "Where in the home it is", question: "Which room or part of the home is it in?", found: /$^/ }]),
    ...(recognised ? DETAILS[finalCategory] : [{ label: "What has gone wrong", question: "What has stopped working or been damaged?", found: /$^/ }]),
    WHEN,
    CHANGE,
    ...(known.access ? [] : [ACCESS]),
    ...(known.photos ? [] : [PHOTO]),
  ];
  const missing = (emergency ? [] : checks).filter((c) => !c.found.test(text) && (!c.when || c.when.test(text))).map(({ label, question }) => ({ label, question }));

  const place = area && area !== "Whole home" && category !== "Locks and security" ? ` (${area.toLowerCase()})` : "";
  const problem = gas
    ? "Possible gas or carbon monoxide concern"
    : fire
      ? "Possible sparks, smoke or burning"
      : recognised
        ? `${PROBLEMS[category].find(([words]) => words.test(text))?.[1] ?? `${sentence(NOUN[category])} problem`}${place}`
        : "Not clear from the report yet";

  const nextSteps = emergency
    ? [`Ring the tenant now and check they know to call ${contact}${gas ? "" : " if there is a fire or an injury"}`, "Follow the instructions given by the emergency service", `Contact ${article} ${trade.toLowerCase()} once they say it is fine to do so`]
    : recognised
      ? [RESPONSE[priority], missing.length ? "Send the tenant the follow-up questions" : "Create a case, as the report has the details a contractor will need", `Request a quotation from ${article} ${trade.toLowerCase()}`]
      : ["Ask the tenant for more detail", "Add their answer below and run the analysis again"];

  return {
    recognised,
    title: makeTitle(input),
    problem,
    match: best >= 6 ? "Strong" : recognised ? "Partial" : "Weak",
    area,
    category: finalCategory,
    priority: recognised || urgent.length ? priority : "Medium",
    priorityReason,
    trade,
    alsoConsider: !emergency && category === "Plumbing" && /\b(?:sockets?|lights?|electric\w*|consumer unit)\b/.test(text) ? "Electrician" : undefined,
    summary: recognised
      ? `The tenant describes a likely ${NOUN[category]} problem. ${sentence(matched.slice(0, 3).map((m) => `"${m}"`).join(", "))} ${matched.length > 1 ? "were" : "was"} used to categorise it. A person should confirm this before any work is arranged.`
      : "There is not enough detail to categorise this with confidence. It has been filed under general repairs until the tenant adds more.",
    questions: emergency
      ? [gas ? "Have you called the National Gas Emergency Service?" : "Is anyone hurt, or is there any sign of fire?", "Is everyone in the home accounted for?", "What is the best number to reach you on right now?"]
      : missing.map((m) => m.question),
    safety: safetyFor(text, finalCategory, gas, fire, vulnerable[0]),
    missing,
    nextAction: nextSteps[0],
    nextSteps,
    replyOpening: emergency
      ? gas
        ? "Thanks for telling us. If you can smell gas or think there may be carbon monoxide, please call the National Gas Emergency Service on 0800 111 999 straight away and follow their instructions. We are trying to reach you by phone now."
        : "Thanks for telling us. If there is a fire or anyone is hurt, please call 999 straight away. We are trying to reach you by phone now so we can arrange for a qualified electrician."
      : recognised
        ? `Thanks for letting us know. We have logged this as ${/^[aeiou]/.test(NOUN[category]) ? "an" : "a"} ${NOUN[category]} issue and are reviewing it now.`
        : "Thanks for getting in touch.",
    emergency,
    emergencyNote,
    matched,
  };
}

/** The draft reply, with whichever questions the landlord has chosen to ask. */
export function draftReply(r: TriageResult, questions: string[]) {
  if (r.emergency) return r.replyOpening;
  if (!questions.length) return `${r.replyOpening} We will be in touch about the next step.`;
  return `${r.replyOpening} To help us send the right person, could you tell us:\n${questions.map((q) => `- ${q}`).join("\n")}`;
}
