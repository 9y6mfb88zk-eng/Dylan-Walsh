import { allCertificates, CERTIFICATES } from "./certificates";
import { formatDate, monthKey, money, plural, relativeDay } from "./format";
import { byPriority, contractorOf, daysOverdue, groupSpend, inRange, isOpen, jobsFor, lastMonths, propertyOf, sum, taxYears, upcomingVisits, within } from "./selectors";
import type { Category, DemoState, Invoice } from "./types";

/**
 * Answers plain questions from the records already in the browser, such as "What did I spend on 8 Park Avenue?"
 * It matches keywords and adds things up. No AI service is involved.
 */
export interface Answer {
  title: string;
  detail: string;
  href: string;
}

export const EXAMPLE_QUESTIONS = ["What did I spend on 8 Park Avenue?", "Which property costs the most?", "Which invoices are overdue?", "When is the next visit?", "Which certificates need attention?"];

const COMMON = new Set(["flat", "road", "street", "avenue", "close", "grove", "mews", "court", "lane", "drive", "house"]);
const CATEGORY_WORDS: [Category, RegExp][] = [
  ["Heating", /\b(heating|boilers?|radiators?)\b/],
  ["Plumbing", /\b(plumbing|leaks?|taps?|drains?)\b/],
  ["Electrical", /\b(electrical|electrics?|lights?|sockets?)\b/],
  ["Roofing", /\b(roof|roofing|roofs|gutters?)\b/],
  ["Damp and ventilation", /\b(damp|mould|ventilation)\b/],
  ["Locks and security", /\b(locks?|security)\b/],
  ["General repairs", /\bgeneral repairs?\b/],
];

const join = (list: string[]) => (list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);

function timeframe(s: DemoState, t: string): { label: string; test: (i: Invoice) => boolean } {
  const [last, current] = lastMonths(2, s.now);
  if (/\bthis month\b/.test(t)) return { label: "this month", test: (i) => monthKey(i.receivedAt) === current.key };
  if (/\blast month\b/.test(t)) return { label: `in ${last.full}`, test: (i) => monthKey(i.receivedAt) === last.key };
  const years = taxYears(s);
  if (/\blast (tax )?year\b/.test(t) && years[1]) return { label: `in the ${years[1].label} tax year`, test: (i) => within(i.receivedAt, years[1]) };
  if (/\b(this|tax) (tax )?year\b/.test(t)) return { label: "this tax year", test: (i) => inRange(i.receivedAt, "tax", s.now) };
  if (/\b(6|six) months\b/.test(t)) return { label: "in the last 6 months", test: (i) => inRange(i.receivedAt, "6m", s.now) };
  if (/\b(ever|total|lifetime|altogether|all time)\b/.test(t)) return { label: "since records began", test: () => true };
  return { label: "in the last 12 months", test: (i) => inRange(i.receivedAt, "12m", s.now) };
}

export function ask(s: DemoState, question: string): Answer | undefined {
  const t = question.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (t.length < 4) return undefined;
  const words = new Set(t.split(" "));
  const mentions = (name: string) => name.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && !COMMON.has(w) && words.has(w));
  const has = (r: RegExp) => r.test(t);

  const p = s.properties.find((x) => mentions(x.address)) ?? s.properties.find((x) => x.tenantName && mentions(x.tenantName));
  const contractor = s.contractors.find((c) => mentions(c.company.split(" ")[0]) || mentions(c.name));
  const category = CATEGORY_WORDS.find(([, r]) => r.test(t))?.[0];
  const at = p ? ` at ${p.address}` : "";

  if (p && has(/\b(tenants?|who lives|phone|number|email|contact)\b/)) {
    return p.tenantName
      ? { title: `${p.tenantName} lives at ${p.address}`, detail: [p.tenantPhone, p.tenantEmail].filter(Boolean).join(", ") || "No contact details added", href: `/app/properties/${p.id}` }
      : { title: `${p.address} is vacant`, detail: "There is no tenant on record.", href: `/app/properties/${p.id}` };
  }
  if (has(/\brent\b/)) {
    if (p) return { title: `${money(p.rent)} a month`, detail: `${p.tenancy === "Vacant" ? "Asking rent" : "Rent"} for ${p.address}`, href: `/app/properties/${p.id}` };
    const let_ = s.properties.filter((x) => x.tenancy !== "Vacant");
    return { title: `${money(let_.reduce((n, x) => n + x.rent, 0))} a month`, detail: `Rent across ${plural(let_.length, "let property", "let properties")}`, href: "/app/properties" };
  }

  if (has(/\b(certificates?|gas safety|eicr|epc|energy|insurance|insured|inspection report|expir\w+|compliance)\b/)) {
    const type = CERTIFICATES.find((c) => (c.kind === "Gas safety" && has(/\bgas\b/)) || (c.kind === "Electrical inspection" && has(/\b(electrical|eicr)\b/)) || (c.kind === "Energy certificate" && has(/\b(energy|epc)\b/)) || (c.kind === "Insurance" && has(/\binsur/)));
    const list = allCertificates(s).filter((c) => (!type || c.type === type) && (!p || c.property === p));
    const href = p ? `/app/documents?certificate=${p.id}` : "/app/documents";
    if (type && p) {
      const c = list[0];
      return c.document?.expiresAt && c.state !== "Not needed"
        ? { title: `${c.state === "Expired" ? "Expired" : "Expires"} ${formatDate(c.document.expiresAt)}`, detail: `${type.label} for ${p.address}`, href }
        : { title: c.state === "Not needed" ? "Marked as not needed" : "No record on file", detail: `${type.label} for ${p.address}`, href };
    }
    const bad = list.filter((c) => c.state === "Expired" || c.state === "Expiring soon").sort((a, b) => a.left! - b.left!);
    return {
      title: bad.length ? `${plural(bad.length, "record needs", "records need")} attention${at}` : `Nothing is close to expiry${at}`,
      detail: bad.slice(0, 3).map((c) => `${c.type.label}, ${c.property.address} (${c.state === "Expired" ? "expired" : `${c.left} days`})`).join("; ") || "Checked against the dates on your records",
      href,
    };
  }

  if (has(/\b(overdue|unpaid|owe|owed|outstanding|to pay|invoices?)\b/)) {
    const late = has(/\b(overdue|late)\b/);
    const list = s.invoices.filter((i) => !i.paidAt && (!late || daysOverdue(i, s.now)) && (!p || i.propertyId === p.id) && (!contractor || i.contractorId === contractor.id));
    return {
      title: list.length ? `${money(sum(list))} ${late ? "overdue" : "unpaid"}, ${plural(list.length, "invoice")}` : `No ${late ? "overdue" : "unpaid"} invoices`,
      detail: list.slice(0, 3).map((i) => `${i.description} (${money(i.amount)})`).join(", ") || "Everything received has been paid",
      href: "/app/finance?tab=invoices",
    };
  }

  if (has(/\b(visits?|visiting|appointments?|coming)\b/)) {
    const next = upcomingVisits(s).find(({ item, visit }) => (!p || item.propertyId === p.id) && (!contractor || visit.contractorId === contractor.id));
    return next
      ? { title: `${relativeDay(next.visit.date, s.now)}, ${next.visit.window}`, detail: `${contractorOf(s, next.visit.contractorId)?.company} at ${propertyOf(s, next.item.propertyId)?.address}, ${next.item.title.toLowerCase()}`, href: `/app/maintenance/${next.item.id}` }
      : { title: `No visits booked${at}`, detail: "Book one from any approved case", href: "/app/maintenance" };
  }

  const when = timeframe(s, t);
  const invoices = s.invoices.filter((i) => when.test(i) && (!category || i.category === category) && (!p || i.propertyId === p.id) && (!contractor || i.contractorId === contractor.id));
  if (has(/\b(most|highest|expensive|biggest|top)\b/)) {
    const by = has(/\b(contractors?|who)\b/) ? "contractor" : has(/\b(category|categories|types?|kind|problems?)\b/) ? "category" : "property";
    const groups = groupSpend(invoices, (i) => (by === "contractor" ? (i.contractorId ?? "") : by === "category" ? i.category : i.propertyId));
    const name = (key: string) => (by === "contractor" ? contractorOf(s, key)?.company : by === "category" ? key : propertyOf(s, key)?.address) ?? "Not recorded";
    if (!groups.length) return undefined;
    return {
      title: `${name(groups[0].key)}, ${money(groups[0].amount)}`,
      detail: `Highest ${category ? `${category.toLowerCase()} ` : ""}spend ${when.label}.${groups[1] ? ` Next is ${name(groups[1].key)} at ${money(groups[1].amount)}.` : ""}`,
      href: by === "category" ? "/app/finance" : "/app/finance?tab=compare",
    };
  }
  if (has(/\b(spend|spent|spending|cost|costs|paid|how much)\b/)) {
    const subject = [category?.toLowerCase(), p && `at ${p.address}`, contractor && `with ${contractor.company}`].filter(Boolean).join(" ");
    return {
      title: `${money(sum(invoices))} ${when.label}`,
      detail: `${plural(invoices.length, "invoice")}${subject ? ` for ${subject.replace(/^at |^with /, "")}` : " across every property"}`,
      href: p ? `/app/properties/${p.id}?tab=costs` : contractor ? `/app/contractors?open=${contractor.id}` : "/app/finance",
    };
  }

  if (has(/\b(urgent|open|active|how many)\b/)) {
    const list = s.cases.filter((c) => isOpen(c) && (!has(/\burgent\b/) || c.priority === "Urgent") && (!p || c.propertyId === p.id) && (!category || c.category === category)).sort(byPriority);
    const label = `${has(/\burgent\b/) ? "urgent" : "open"}${category ? ` ${category.toLowerCase()}` : ""} case`;
    return {
      title: list.length ? `${plural(list.length, label)}${at}` : `No ${label}s${at}`,
      detail: join(list.slice(0, 3).map((c) => c.title)) || "Nothing needs work",
      href: `/app/maintenance${p ? `?property=${p.id}` : has(/\burgent\b/) ? "?priority=Urgent" : ""}`,
    };
  }
  if (contractor && has(/\b(jobs?|done|work)\b/)) {
    const jobs = jobsFor(s, contractor);
    return { title: `${plural(jobs.completed.length, "finished job")}, ${jobs.active.length} active`, detail: contractor.company, href: `/app/contractors?open=${contractor.id}` };
  }
  return undefined;
}
