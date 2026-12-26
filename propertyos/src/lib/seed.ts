import { addDays, isoDate } from "./format";
import { HISTORY } from "./seed-history";
import {
  type Contractor,
  type DocumentCategory,
  type Invoice,
  type MaintenanceCase,
  type Notification,
  type Property,
  type PropertyDocument,
  type Workspace,
} from "./types";
import * as flow from "./workflow";

/** The records that make up the sample portfolio. */
export type Sample = Pick<Workspace, "now" | "properties" | "contractors" | "cases" | "invoices" | "rejectedInvoices" | "documents" | "notifications" | "reviewedFindings">;

/**
 * Fictional sample data, for "Add sample data" and the pictures on the public site. Phone numbers use the ranges Ofcom reserves for drama,
 * and email addresses use the reserved .example domain.
 */

/** Months of records held for each property, and when its boiler is next due a service. */
const RECORDS: Record<string, { months: number; boiler?: number; occupants?: number; notNeeded?: Property["notNeeded"] }> = {
  p1: { months: 36, boiler: 74, occupants: 3 },
  p2: { months: 34, boiler: 12, occupants: 3 },
  p3: { months: 30, boiler: 201, occupants: 2 },
  p4: { months: 36, boiler: 38, occupants: 5 },
  p5: { months: 27, occupants: 2, notNeeded: ["Gas safety"] },
  p6: { months: 33, occupants: 1, notNeeded: ["Gas safety"] },
  p7: { months: 28, boiler: 351, occupants: 2 },
  p8: { months: 21, boiler: 118 },
};

const properties: Omit<Property, "managedSince" | "dates" | "tenants" | "photos">[] = [
  { id: "p1", address: "24 Victoria Road", city: "Manchester", postcode: "M14", type: "Terraced house", bedrooms: 3, bathrooms: 1, rent: 1250, tenancy: "Let", tenantName: "Amelia Hart", tenantEmail: "amelia.hart@mail.example", tenantPhone: "07700 900142" },
  { id: "p2", address: "8 Park Avenue", city: "Leeds", postcode: "LS8", type: "Semi-detached house", bedrooms: 3, bathrooms: 1, rent: 1195, tenancy: "Let", tenantName: "Daniel Okafor", tenantEmail: "d.okafor@mail.example", tenantPhone: "07700 900318" },
  { id: "p3", address: "16 Station Road", city: "Preston", postcode: "PR1", type: "Terraced house", bedrooms: 2, bathrooms: 1, rent: 795, tenancy: "Let", tenantName: "Sofia Marsh", tenantEmail: "sofia.marsh@mail.example", tenantPhone: "07700 900457" },
  { id: "p4", address: "42 Willow Close", city: "Liverpool", postcode: "L18", type: "Detached house", bedrooms: 4, bathrooms: 2, rent: 1450, tenancy: "Let", tenantName: "Callum Bennett", tenantEmail: "callum.bennett@mail.example", tenantPhone: "07700 900523" },
  { id: "p5", address: "Flat 5, Kingsway Court", city: "Leeds", postcode: "LS2", type: "Flat", bedrooms: 2, bathrooms: 1, rent: 1050, tenancy: "Let", tenantName: "Priya Nair", tenantEmail: "priya.nair@mail.example", tenantPhone: "07700 900611" },
  { id: "p6", address: "71 Harcourt Street", city: "Manchester", postcode: "M4", type: "Flat", bedrooms: 1, bathrooms: 1, rent: 925, tenancy: "Notice given", tenantName: "Tom Whitlock", tenantEmail: "tom.whitlock@mail.example", tenantPhone: "07700 900764" },
  { id: "p7", address: "3 Albion Mews", city: "Sheffield", postcode: "S10", type: "Terraced house", bedrooms: 2, bathrooms: 1, rent: 875, tenancy: "Let", tenantName: "Grace Adeyemi", tenantEmail: "grace.adeyemi@mail.example", tenantPhone: "07700 900835" },
  { id: "p8", address: "19 Beech Grove", city: "Chester", postcode: "CH2", type: "Bungalow", bedrooms: 2, bathrooms: 1, rent: 980, tenancy: "Vacant" },
];

const contractors: Contractor[] = ([
  { id: "c1", name: "Martin Hale", company: "Halewright Plumbing", trade: "Plumber", phone: "0161 496 0127", email: "martin@halewright.example", area: "Greater Manchester", status: "Available" },
  { id: "c2", name: "Rukhsana Iqbal", company: "Brightmoor Electrical", trade: "Electrician", phone: "0113 496 0184", email: "rukhsana@brightmoor.example", area: "Leeds and West Yorkshire", status: "Available" },
  { id: "c3", name: "Owen Pritchard", company: "Pritchard Heating Works", trade: "Heating engineer", phone: "0113 496 0239", email: "owen@pritchardheating.example", area: "Leeds, Sheffield and York", status: "Busy" },
  { id: "c4", name: "Steve Lomax", company: "Lomax Property Care", trade: "General maintenance", phone: "01632 960 318", email: "steve@lomaxcare.example", area: "Lancashire, Merseyside and Cheshire", status: "Available" },
  { id: "c5", name: "Declan Reid", company: "Reid Ridge Roofing", trade: "Roofer", phone: "0114 496 0451", email: "declan@reidridge.example", area: "South Yorkshire and Manchester", status: "Available" },
  { id: "c6", name: "Hannah Cole", company: "Cole Lock & Key", trade: "Locksmith", phone: "01632 960 562", email: "hannah@colelock.example", area: "Preston and Lancashire", status: "Available" },
  { id: "c7", name: "Aaron Fletcher", company: "Fletcher & Dunne Electrical", trade: "Electrician", phone: "0151 496 0673", email: "aaron@fletcherdunne.example", area: "Merseyside and Cheshire", status: "Available" },
  { id: "c8", name: "Joanna Byrne", company: "Byrne Drainage and Plumbing", trade: "Plumber", phone: "0114 496 0789", email: "joanna@byrnedrainage.example", area: "Yorkshire", status: "Not taking work" },
  { id: "c9", name: "Nathan Osei", company: "Osei Gas & Heating", trade: "Heating engineer", phone: "0161 496 0846", email: "nathan@oseiheating.example", area: "Greater Manchester and Preston", status: "Available" },
] as Omit<Contractor, "access">[]).map((c) => ({ ...c, access: "none" }));

/** The made-up landlord in the sample portfolio. */
export const LANDLORD = { name: "Rebecca Lawson", company: "Lawson Lettings" };

const BUFFER_MINUTES = 20;

export function buildSeed(now: string): Sample {
  const [year, month, today] = isoDate(now).split("-").map(Number);

  /** A time on a given day, `monthsAgo` before this month. Days in this month never pass today. */
  const inMonth = (monthsAgo: number, day: number, hour = 10, minute = 0) =>
    new Date(Date.UTC(year, month - 1 - monthsAgo, monthsAgo === 0 ? Math.min(day, today) : day, hour, minute)).toISOString();

  /** `n` days from today at a set time. */
  const day = (n: number, hour = 9, minute = 0) => new Date(Date.UTC(year, month - 1, today + n, hour, minute)).toISOString();

  /** `n` days ago, but never in the future if the app is opened early in the morning. */
  const latest = new Date(Date.parse(now) - BUFFER_MINUTES * 60_000).toISOString();
  const ago = (n: number, hour = 9, minute = 0) => {
    const at = day(-n, hour, minute);
    return at < latest ? at : latest;
  };
  const workday = (n: number) => {
    // Counts working days, so two different offsets never land on the same Monday.
    let at = day(0, 12);
    for (let left = n; left > 0; ) {
      at = addDays(at, 1);
      if (![0, 6].includes(new Date(at).getUTCDay())) left -= 1;
    }
    return at;
  };
  const sameDay = (iso: string, hour: number, minute = 0) => {
    const d = new Date(iso);
    d.setUTCHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const props: Property[] = properties.map((p) => {
    const r = RECORDS[p.id];
    const managedSince = inMonth(r.months, 1);
    const base = { ...p, managedSince, dates: [], photos: [], tenants: p.tenantName ? [{ id: `t-${p.id}`, name: p.tenantName, email: p.tenantEmail, phone: p.tenantPhone, access: "none" as const }] : [], notNeeded: r.notNeeded, boilerServiceDue: r.boiler ? day(r.boiler, 12) : undefined };
    if (p.tenancy === "Vacant") return base;
    return {
      ...base,
      occupants: r.occupants,
      deposit: Math.floor((p.rent * 12) / 52) * 5,
      tenancyStart: managedSince,
      tenancyEnd: p.tenancy === "Notice given" ? day(24) : undefined,
    };
  });
  const tenantOf = (id: string) => props.find((p) => p.id === id)?.tenantName ?? LANDLORD.name;
  const firm = (id: string) => contractors.find((c) => c.id === id)!;
  const me = (at: string): flow.Step => ({ at, by: LANDLORD.name });

  let caseNumber = 1001;
  let invoiceNumber = 2001;
  const cases: MaintenanceCase[] = [];
  const invoices: Invoice[] = [];

  const open = (c: Pick<MaintenanceCase, "title" | "description" | "propertyId" | "category" | "area" | "priority"> & Partial<MaintenanceCase>, at: string) => {
    const reportedBy = c.reportedBy ?? (tenantOf(c.propertyId) === LANDLORD.name ? "landlord" : "tenant");
    return flow.opened({ photos: [], ...c, id: `PM-${caseNumber}`, key: `case-${caseNumber++}`, reportedBy, reportedAt: at }, { at, by: reportedBy === "tenant" ? tenantOf(c.propertyId) : LANDLORD.name });
  };

  /** Adds the invoice to the ledger and its steps to the case history. */
  const bill = (c: MaintenanceCase, amount: number, receivedAt: string, approvedAt?: string, paidAt?: string, terms = 30) => {
    const id = `INV-${invoiceNumber++}`;
    invoices.push({
      id, number: id, status: paidAt ? "Paid" : approvedAt ? "Approved" : "Awaiting approval", vat: 0, paidAmount: paidAt ? amount : 0, caseId: c.id, propertyId: c.propertyId, contractorId: c.contractorId, category: c.category, description: c.title, amount,
      receivedAt, dueAt: addDays(receivedAt, terms), approvedAt, paidAt,
    });
    let next = flow.invoiceReceived(c, { at: receivedAt, by: firm(c.contractorId!).company }, { number: id, amount, contractorId: c.contractorId });
    if (approvedAt) next = flow.invoiceApproved(next, me(approvedAt), { number: id, amount });
    if (paidAt) next = flow.invoicePaid(next, me(paidAt), { number: id, amount });
    return next;
  };

  const repair = (job: (typeof HISTORY)[number], reportDay: string, doneDay: string) => {
    const [, , propertyId, category, area, title, contractorId, cost, , priority] = job;
    const quoted = cost >= 100;
    let c = open({ title, description: `${title}. ${area}.`, propertyId, category, area, priority, estimate: Math.round(cost / 10) * 10 }, sameDay(reportDay, 8, 10));
    c = flow.review(c, me(sameDay(reportDay, 9, 5)));
    c = flow.assign(c, me(sameDay(reportDay, 9, 20)), firm(contractorId));
    if (quoted) {
      c = flow.askForQuote(c, me(sameDay(reportDay, 9, 25)));
      c = flow.receiveQuote(c, me(sameDay(reportDay, 13)), firm(contractorId), cost);
      c = flow.approveQuote(c, me(sameDay(reportDay, 14, 30)), c.quotes[0].id);
    }
    c = flow.bookVisit(c, me(sameDay(reportDay, 15)), firm(contractorId), sameDay(doneDay, 12), "08:00 to 10:00");
    c = flow.start(c, me(sameDay(doneDay, 9, 15)));
    return flow.complete(c, me(sameDay(doneDay, 11, 40)));
  };

  // Oldest first, so case numbers run in date order.
  const jobs = HISTORY.toSorted((a, b) => b[0] - a[0] || a[1] - b[1]);
  jobs.forEach((job, i) => {
    const [monthsAgo, dom, , , , , , cost, days] = job;
    const reportDay = inMonth(monthsAgo, dom);
    // Finished and invoiced inside the month it was reported, so monthly totals are easy to follow.
    const doneDay = inMonth(monthsAgo, Math.min(dom + days, 27));
    const received = sameDay(doneDay, 16);
    const late = job[5] === "Thermostat not responding";
    const paid = addDays(received, 4 + (i % 5));
    let c = repair(job, reportDay, doneDay);
    c = late ? bill(c, cost, received, addDays(received, 1), undefined, 10) : bill(c, cost, received, addDays(received, 1), paid < latest ? paid : latest);
    cases.push(c);
  });

  // The latest finished repairs, one at each stage of payment.
  const recent: [number, (typeof HISTORY)[number], "paid" | "approved" | "received" | "none"][] = [
    [3, [0, 0, "p5", "Plumbing", "Kitchen", "Kitchen tap replaced", "c8", 118, 0, "Medium"], "paid"],
    [6, [0, 0, "p1", "Locks and security", "Kitchen", "Back door handle loose", "c6", 85, 0, "Medium"], "paid"],
    [9, [0, 0, "p7", "Heating", "Whole home", "Annual boiler service", "c3", 95, 0, "Low"], "approved"],
    [14, [0, 0, "p4", "Electrical", "Bathroom", "Bathroom light flickering", "c7", 142, 0, "High"], "received"],
    [20, [0, 0, "p3", "Plumbing", "Kitchen", "Stopcock stiff to turn", "c1", 95, 0, "Medium"], "none"],
  ];
  // Early in a month there is nothing finished yet, so these fall in the month before.
  const base = today > 3 ? 0 : 1;
  for (const [dom, job, stage] of recent) {
    const done = inMonth(base, base ? dom : Math.min(dom, today - 1));
    let c = repair(job, addDays(done, -3), done);
    const received = sameDay(done, 16);
    const next = (n: number) => (addDays(received, n) < latest ? addDays(received, n) : latest);
    if (stage !== "none") c = bill(c, job[7], received, stage === "received" ? undefined : next(1), stage === "paid" ? next(3) : undefined);
    cases.push(c);
  }

  /* Open work */
  let c = open({
    title: "Repaint hallway before re-let",
    description: "Hallway and landing need filling and two coats of paint before viewings start. Keys are in the lockbox.",
    propertyId: "p8", category: "General repairs", area: "Hall and stairs", priority: "Low", estimate: 520,
  }, ago(13, 11));
  c = flow.receiveQuote(c, me(ago(10, 14)), firm("c4"), 495);
  c = flow.approveQuote(c, me(ago(9, 10)), c.quotes[0].id);
  c = flow.bookVisit(c, me(ago(9, 10, 15)), firm("c4"), day(-2, 12), "08:00 to 10:00");
  c = flow.start(c, me(ago(2, 9)));
  cases.push(c);

  c = open({
    title: "Slipped tiles above bay window",
    description: "Two tiles have slipped above the front bay after the high winds. There's no water inside yet but I can see a gap from the pavement.",
    propertyId: "p7", category: "Roofing", area: "Roof or loft", priority: "Medium", estimate: 380,
    availability: { anyTime: true, slots: [], note: "Outside only. Side gate is unlocked." },
  }, ago(9, 16));
  c = flow.review(c, me(ago(8, 9, 40)));
  c = flow.assign(c, me(ago(8, 10)), firm("c5"));
  c = flow.askForQuote(c, me(ago(8, 10, 5)));
  cases.push(c);

  c = open({
    title: "Fence panel down after wind",
    description: "One panel between us and next door has come down completely. The post looks solid.",
    propertyId: "p4", category: "General repairs", area: "Outside", priority: "Low", estimate: 190,
    availability: { anyTime: true, slots: [], note: "Someone is home most weekdays." },
  }, ago(8, 13));
  c = flow.review(c, me(ago(7, 9)));
  c = flow.receiveQuote(c, me(ago(6, 12)), firm("c4"), 175);
  c = flow.approveQuote(c, me(ago(5, 9)), c.quotes[0].id);
  c = flow.bookVisit(c, me(ago(4, 15)), firm("c4"), workday(5), "10:00 to 13:00");
  cases.push(c);

  c = open({
    title: "Bathroom extractor fan failure",
    description: "The extractor fan has stopped working. The bathroom has no window, so it stays steamy for hours after a shower.",
    propertyId: "p5", category: "Damp and ventilation", area: "Bathroom", priority: "Medium", estimate: 165,
    availability: { anyTime: false, slots: [{ date: workday(2), part: "Morning" }, { date: workday(4), part: "Afternoon" }], note: "Call first, please." },
  }, ago(7, 18));
  c = flow.review(c, me(ago(6, 8, 50)));
  c = flow.assign(c, me(ago(6, 9)), firm("c2"));
  c = flow.askForQuote(c, me(ago(6, 9, 10)));
  c = flow.receiveQuote(c, me(ago(3, 11)), firm("c2"), 158, "Includes a like-for-like fan and isolator check.");
  c = flow.approveQuote(c, me(ago(1, 16)), c.quotes[0].id);
  cases.push(c);

  c = open({
    title: "Dripping kitchen tap",
    description: "Cold tap in the kitchen drips all the time, about one drip a second. Not urgent.",
    propertyId: "p6", category: "Plumbing", area: "Kitchen", priority: "Low", estimate: 75,
    availability: { anyTime: false, slots: [], note: "Any time after 5pm." },
  }, ago(5, 12));
  c = flow.review(c, me(ago(4, 9)));
  c = flow.say(c, me(ago(4, 9, 5)), "Tenant leaves next month. Could be done with the checkout works.", false);
  cases.push(c);

  c = open({
    title: "Low water pressure in shower",
    description: "Shower pressure has dropped to a trickle over the last week. Taps seem fine.",
    propertyId: "p7", category: "Plumbing", area: "Bathroom", priority: "Medium", estimate: 90,
    availability: { anyTime: false, slots: [{ date: workday(1), part: "Afternoon" }, { date: workday(3), part: "Afternoon" }] },
  }, ago(4, 19));
  cases.push(c);

  c = open({
    title: "Faulty boiler",
    description: "Boiler keeps cutting out and we have no hot water again. The display shows a flashing light. We have a baby at home so would appreciate a quick visit.",
    propertyId: "p2", category: "Heating", area: "Kitchen", priority: "Urgent", estimate: 450,
    availability: { anyTime: true, slots: [], note: "Home all day this week." },
  }, ago(3, 7, 40));
  c = flow.review(c, me(ago(3, 8, 10)));
  c = flow.assign(c, me(ago(3, 8, 15)), firm("c3"));
  c = flow.askForQuote(c, me(ago(3, 8, 18)));
  c = flow.say(c, me(ago(3, 8, 20)), "Sorry about this, Daniel. Owen will ring you this morning, and we can drop off two electric heaters today.", true);
  c = flow.receiveQuote(c, me(ago(1, 15)), firm("c3"), 485, "Replace fan assembly and test. Two-hour visit.");
  cases.push(c);

  c = open({
    title: "Broken front door lock",
    description: "The key turns but the front door doesn't lock. We can bolt it from the inside but can't lock it when we go out.",
    propertyId: "p3", category: "Locks and security", area: "Hall and stairs", priority: "High", estimate: 140,
    availability: { anyTime: false, slots: [{ date: day(0, 12), part: "Morning" }], note: "Home today until 3pm." },
  }, ago(2, 17, 30));
  c = flow.receiveQuote(c, me(ago(2, 18)), firm("c6"), 135);
  c = flow.approveQuote(c, me(ago(2, 18, 10)), c.quotes[0].id);
  c = flow.bookVisit(c, me(ago(1, 9)), firm("c6"), day(0, 12), "08:00 to 10:00");
  c = flow.start(c, me(ago(0, 8, 10)));
  cases.push(c);

  c = open({
    title: "Kitchen ceiling leak",
    description: "Water is dripping through the kitchen ceiling, right under the bathroom. It gets worse when the shower runs. I've put a bucket under it and stopped using the shower.",
    propertyId: "p1", category: "Plumbing", area: "Kitchen", priority: "Urgent", estimate: 320,
    availability: { anyTime: false, slots: [{ date: day(1, 12), part: "Morning" }, { date: day(2, 12), part: "Morning" }], note: "Please ring first." },
  }, ago(1, 8, 12));
  c = flow.review(c, me(ago(1, 8, 30)));
  c = flow.assign(c, me(ago(1, 8, 34)), firm("c1"));
  c = flow.askForQuote(c, me(ago(1, 8, 36)));
  c = flow.receiveQuote(c, me(ago(1, 11)), firm("c1"), 310, "Trace and repair. Excludes making good the ceiling.");
  c = flow.approveQuote(c, me(ago(1, 11, 20)), c.quotes[0].id);
  c = flow.bookVisit(c, me(ago(1, 11, 45)), firm("c1"), day(1, 12), "08:00 to 10:00");
  c = flow.say(c, me(ago(1, 11, 50)), "Thanks for acting so quickly, Amelia. Martin will ring before he sets off.", true);
  cases.push(c);

  c = open({
    title: "Electrical socket problem",
    description: "The double socket by the dining table has stopped working and the switch feels loose. We've stopped using it.",
    propertyId: "p4", category: "Electrical", area: "Kitchen", priority: "High", estimate: 120,
    availability: { anyTime: false, slots: [{ date: workday(1), part: "Morning" }, { date: workday(2), part: "Morning" }, { date: workday(2), part: "Afternoon" }] },
  }, ago(0, 7, 25));
  cases.push(c);

  const doc = (
    n: number, name: string, propertyId: string, category: DocumentCategory, uploadedDaysAgo: number, sizeKb: number, expiresIn?: number,
  ): PropertyDocument => ({
    id: `d${n}`, name, propertyId, category, sizeKb, sharedWithTenant: false, sharedWithContractors: false,
    uploadedAt: day(-uploadedDaysAgo, 11),
    expiresAt: expiresIn === undefined ? undefined : day(expiresIn, 12),
  });

  const documents: PropertyDocument[] = [
    doc(1, "Gas safety record", "p1", "Gas safety", 212, 418, 153),
    doc(2, "Gas safety record", "p2", "Gas safety", 347, 402, 18),
    doc(3, "Gas safety record", "p3", "Gas safety", 96, 396, 269),
    doc(4, "Gas safety record", "p4", "Gas safety", 371, 411, -6),
    doc(5, "Gas safety record", "p7", "Gas safety", 131, 389, 234),
    doc(6, "Electrical inspection report", "p1", "Electrical inspection", 640, 1840, 1186),
    doc(7, "Electrical inspection report", "p5", "Electrical inspection", 1784, 1622, 42),
    doc(8, "Electrical inspection report", "p8", "Electrical inspection", 58, 1705, 1767),
    doc(9, "Landlord insurance schedule", "p1", "Insurance", 301, 922, 64),
    doc(10, "Landlord insurance schedule", "p4", "Insurance", 118, 934, 247),
    doc(17, "Electrical inspection report", "p2", "Electrical inspection", 700, 1690, 1125),
    doc(18, "Electrical inspection report", "p3", "Electrical inspection", 455, 1733, 1370),
    doc(19, "Electrical inspection report", "p4", "Electrical inspection", 912, 1812, 913),
    doc(20, "Electrical inspection report", "p7", "Electrical inspection", 1240, 1598, 585),
    doc(21, "Landlord insurance schedule", "p2", "Insurance", 205, 917, 160),
    doc(22, "Landlord insurance schedule", "p3", "Insurance", 88, 908, 277),
    doc(23, "Landlord insurance schedule", "p5", "Insurance", 143, 926, 222),
    doc(24, "Landlord insurance schedule", "p6", "Insurance", 260, 911, 105),
    doc(25, "Landlord insurance schedule", "p7", "Insurance", 31, 930, 334),
    doc(26, "Landlord insurance schedule", "p8", "Insurance", 174, 902, 191),
    ...["p1", "p2", "p3", "p4", "p5", "p6", "p8"].map((id, i) => doc(27 + i, "Energy performance certificate", id, "Energy certificate", 600 + i * 210, 288 + i * 7, 3050 - i * 210)),
    doc(11, "Chimney flashing invoice", "p4", "Invoices", 170, 156),
    doc(12, "Consumer unit invoice", "p8", "Invoices", 57, 148),
    doc(13, "Oven warranty", "p5", "Warranties", 402, 236, 693),
    doc(14, "Boiler warranty", "p3", "Warranties", 520, 310, 1305),
    doc(15, "Tenancy agreement", "p1", "Property documents", 365, 640),
    doc(16, "Check-in inventory", "p6", "Property documents", 298, 5240),
  ];

  // Filed invoices carry the date the invoice arrived.
  for (const [id, title] of [["d11", "Chimney flashing repair"], ["d12", "Consumer unit upgrade"]]) {
    const invoice = invoices.find((i) => i.description === title);
    const file = documents.find((d) => d.id === id);
    if (invoice && file) file.uploadedAt = invoice.receivedAt;
  }

  const caseByTitle = (title: string) => cases.find((c) => c.title === title)!.id;
  const note = (
    n: number, kind: Notification["kind"], title: string, body: string, at: string, href: string, read = false,
  ): Notification => ({ id: `n${n}`, kind, title, body, at, href, read });

  const late = invoices.find((i) => !i.paidAt && i.dueAt < now)!;
  const notifications: Notification[] = [
    note(1, "case", "New report from Callum Bennett", "Electrical socket problem, 42 Willow Close", ago(0, 7, 25), `/app/maintenance/${caseByTitle("Electrical socket problem")}`),
    note(2, "quote", "Quotation received for £485", "Faulty boiler, 8 Park Avenue", ago(1, 15), `/app/maintenance/${caseByTitle("Faulty boiler")}`),
    note(3, "document", "Gas safety record has expired", "42 Willow Close, Liverpool", ago(2, 8), "/app/documents?status=Expired"),
    note(4, "visit", "Visit booked with Halewright Plumbing", "Kitchen ceiling leak, 24 Victoria Road", ago(1, 11, 45), `/app/maintenance/${caseByTitle("Kitchen ceiling leak")}`, true),
    note(5, "invoice", "Invoice is overdue", `${late.description}, £${late.amount}`, ago(5, 8), "/app/finance", true),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return { now, properties: props, contractors, cases, invoices, rejectedInvoices: [], documents, notifications, reviewedFindings: [] };
}
