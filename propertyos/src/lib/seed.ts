import { addDays, isoDate } from "./format";
import type {
  CaseEvent,
  Category,
  Contractor,
  DemoState,
  DocumentCategory,
  Invoice,
  MaintenanceCase,
  Notification,
  Priority,
  Property,
  PropertyDocument,
} from "./types";

/**
 * Fictional demonstration data. Phone numbers use the ranges Ofcom reserves for drama,
 * and email addresses use the reserved .example domain.
 */

const properties: Property[] = [
  { id: "p1", address: "24 Victoria Road", city: "Manchester", postcode: "M14", type: "Terraced house", bedrooms: 3, bathrooms: 1, rent: 1250, tenancy: "Let", tenantName: "Amelia Hart", tenantEmail: "amelia.hart@mail.example", tenantPhone: "07700 900142" },
  { id: "p2", address: "8 Park Avenue", city: "Leeds", postcode: "LS8", type: "Semi-detached house", bedrooms: 3, bathrooms: 1, rent: 1195, tenancy: "Let", tenantName: "Daniel Okafor", tenantEmail: "d.okafor@mail.example", tenantPhone: "07700 900318" },
  { id: "p3", address: "16 Station Road", city: "Preston", postcode: "PR1", type: "Terraced house", bedrooms: 2, bathrooms: 1, rent: 795, tenancy: "Let", tenantName: "Sofia Marsh", tenantEmail: "sofia.marsh@mail.example", tenantPhone: "07700 900457" },
  { id: "p4", address: "42 Willow Close", city: "Liverpool", postcode: "L18", type: "Detached house", bedrooms: 4, bathrooms: 2, rent: 1450, tenancy: "Let", tenantName: "Callum Bennett", tenantEmail: "callum.bennett@mail.example", tenantPhone: "07700 900523" },
  { id: "p5", address: "Flat 5, Kingsway Court", city: "Leeds", postcode: "LS2", type: "Flat", bedrooms: 2, bathrooms: 1, rent: 1050, tenancy: "Let", tenantName: "Priya Nair", tenantEmail: "priya.nair@mail.example", tenantPhone: "07700 900611" },
  { id: "p6", address: "71 Harcourt Street", city: "Manchester", postcode: "M4", type: "Flat", bedrooms: 1, bathrooms: 1, rent: 925, tenancy: "Notice given", tenantName: "Tom Whitlock", tenantEmail: "tom.whitlock@mail.example", tenantPhone: "07700 900764" },
  { id: "p7", address: "3 Albion Mews", city: "Sheffield", postcode: "S10", type: "Terraced house", bedrooms: 2, bathrooms: 1, rent: 875, tenancy: "Let", tenantName: "Grace Adeyemi", tenantEmail: "grace.adeyemi@mail.example", tenantPhone: "07700 900835" },
  { id: "p8", address: "19 Beech Grove", city: "Chester", postcode: "CH2", type: "Bungalow", bedrooms: 2, bathrooms: 1, rent: 980, tenancy: "Vacant" },
];

const contractors: Contractor[] = [
  { id: "c1", name: "Martin Hale", company: "Halewright Plumbing", trade: "Plumber", phone: "0161 496 0127", email: "martin@halewright.example", area: "Greater Manchester", status: "Available" },
  { id: "c2", name: "Rukhsana Iqbal", company: "Brightmoor Electrical", trade: "Electrician", phone: "0113 496 0184", email: "rukhsana@brightmoor.example", area: "Leeds and West Yorkshire", status: "Available" },
  { id: "c3", name: "Owen Pritchard", company: "Pritchard Heating Works", trade: "Heating engineer", phone: "0113 496 0239", email: "owen@pritchardheating.example", area: "Leeds, Sheffield and York", status: "Busy" },
  { id: "c4", name: "Steve Lomax", company: "Lomax Property Care", trade: "General maintenance", phone: "01632 960 318", email: "steve@lomaxcare.example", area: "Lancashire, Merseyside and Cheshire", status: "Available" },
  { id: "c5", name: "Declan Reid", company: "Reid Ridge Roofing", trade: "Roofer", phone: "0114 496 0451", email: "declan@reidridge.example", area: "South Yorkshire and Manchester", status: "Available" },
  { id: "c6", name: "Hannah Cole", company: "Cole Lock & Key", trade: "Locksmith", phone: "01632 960 562", email: "hannah@colelock.example", area: "Preston and Lancashire", status: "Available" },
  { id: "c7", name: "Aaron Fletcher", company: "Fletcher & Dunne Electrical", trade: "Electrician", phone: "0151 496 0673", email: "aaron@fletcherdunne.example", area: "Merseyside and Cheshire", status: "Available" },
  { id: "c8", name: "Joanna Byrne", company: "Byrne Drainage and Plumbing", trade: "Plumber", phone: "0114 496 0789", email: "joanna@byrnedrainage.example", area: "Yorkshire", status: "Not taking work" },
  { id: "c9", name: "Nathan Osei", company: "Osei Gas & Heating", trade: "Heating engineer", phone: "0161 496 0846", email: "nathan@oseiheating.example", area: "Greater Manchester and Preston", status: "Available" },
];

/** Completed work: [months ago, day of month, property, category, title, contractor, cost, days taken, priority] */
type Past = [number, number, string, Category, string, string, number, number, Priority];
const history: Past[] = [
  [11, 6, "p2", "Heating", "Boiler losing pressure", "c3", 185, 3, "High"],
  [11, 14, "p6", "Plumbing", "Blocked kitchen sink", "c1", 95, 2, "Medium"],
  [11, 20, "p4", "Electrical", "Outside light not working", "c7", 110, 6, "Low"],
  [10, 9, "p1", "Damp and ventilation", "Condensation in back bedroom", "c4", 240, 9, "Medium"],
  [10, 17, "p7", "Plumbing", "Toilet cistern constantly filling", "c8", 88, 3, "Medium"],
  [9, 4, "p3", "Roofing", "Blocked rear gutter", "c5", 145, 7, "Medium"],
  [9, 12, "p5", "Electrical", "Hallway lights tripping", "c2", 165, 2, "High"],
  [9, 21, "p1", "General repairs", "Loose stair handrail", "c4", 85, 5, "Medium"],
  [8, 7, "p4", "Heating", "Radiator cold in main bedroom", "c9", 120, 4, "Medium"],
  [8, 15, "p8", "General repairs", "Replace worn hallway carpet", "c4", 460, 10, "Low"],
  [7, 5, "p6", "Locks and security", "Door entry handset faulty", "c6", 135, 4, "Medium"],
  [7, 13, "p3", "Plumbing", "Leaking washing machine valve", "c1", 105, 2, "High"],
  [7, 23, "p7", "General repairs", "Broken garden gate hinge", "c4", 65, 8, "Low"],
  [6, 8, "p4", "Roofing", "Chimney flashing repair", "c5", 690, 12, "Medium"],
  [6, 18, "p5", "Plumbing", "Shower tray seal failed", "c8", 175, 5, "Medium"],
  [5, 6, "p2", "General repairs", "Kitchen worktop joint lifting", "c4", 155, 7, "Low"],
  [5, 16, "p1", "Electrical", "Smoke alarm replacement", "c2", 98, 1, "High"],
  [5, 22, "p8", "Plumbing", "Outside tap split", "c1", 90, 6, "Low"],
  [5, 25, "p3", "General repairs", "Bedroom door not closing", "c4", 55, 2, "Low"],
  [4, 9, "p2", "Heating", "No hot water in the mornings", "c3", 265, 3, "High"],
  [4, 13, "p6", "Plumbing", "Slow bathroom drain", "c1", 80, 3, "Medium"],
  [4, 19, "p4", "General repairs", "Patio door runner replaced", "c4", 210, 9, "Medium"],
  [4, 23, "p7", "Electrical", "Doorbell not working", "c2", 60, 4, "Low"],
  [3, 5, "p7", "Roofing", "Slipped slates at rear", "c5", 385, 8, "Medium"],
  [3, 9, "p1", "Plumbing", "Radiator valve weeping", "c1", 90, 3, "Medium"],
  [3, 14, "p3", "Damp and ventilation", "Mould around bathroom window", "c4", 180, 10, "Medium"],
  [3, 21, "p6", "Electrical", "Cooker switch replaced", "c2", 115, 3, "Medium"],
  [3, 24, "p5", "Locks and security", "Window latch broken", "c6", 70, 3, "Medium"],
  [2, 8, "p1", "Plumbing", "Bathroom basin waste leaking", "c1", 130, 2, "Medium"],
  [2, 10, "p7", "General repairs", "Loose bannister rail", "c4", 65, 4, "Medium"],
  [2, 12, "p2", "Heating", "Boiler shutting down overnight", "c3", 310, 4, "High"],
  [2, 19, "p5", "General repairs", "Kitchen cupboard doors rehung", "c4", 95, 6, "Low"],
  [2, 24, "p8", "Electrical", "Consumer unit upgrade", "c7", 540, 5, "Medium"],
  [2, 25, "p4", "Plumbing", "Garden tap leaking", "c1", 75, 2, "Low"],
  [1, 6, "p4", "Plumbing", "En suite toilet not flushing", "c1", 125, 2, "High"],
  [1, 8, "p2", "Electrical", "Landing light not working", "c2", 70, 3, "Low"],
  [1, 11, "p3", "Heating", "Thermostat not responding", "c9", 160, 4, "Medium"],
  [1, 14, "p1", "General repairs", "Kitchen drawer runner broken", "c4", 45, 5, "Low"],
  [1, 18, "p7", "Damp and ventilation", "Kitchen extractor replaced", "c4", 190, 7, "Medium"],
  [1, 23, "p6", "Plumbing", "Leak beneath bath", "c1", 285, 3, "Urgent"],
];

export function buildSeed(now: string): DemoState {
  const [year, month, today] = isoDate(now).split("-").map(Number);

  /** A date `monthsAgo` before this month, never later than now. */
  const inMonth = (monthsAgo: number, day: number, hour = 10) =>
    new Date(Date.UTC(year, month - 1 - monthsAgo, monthsAgo === 0 ? Math.min(day, today) : day, hour)).toISOString();

  /** `n` days from today at a set hour. Visits avoid weekends. */
  const day = (n: number, hour = 9, minute = 0) => new Date(Date.UTC(year, month - 1, today + n, hour, minute)).toISOString();
  const past = (n: number, hour = 9, minute = 0) => {
    const at = day(-n, hour, minute);
    return at < now ? at : new Date(Date.parse(now) - 20 * 60_000).toISOString();
  };
  const workday = (n: number) => {
    let at = day(n, 12);
    while ([0, 6].includes(new Date(at).getUTCDay())) at = addDays(at, 1);
    return at;
  };

  let eventCount = 0;
  const event = (at: string, kind: CaseEvent["kind"], author: string, text: string, tenantVisible = false): CaseEvent => ({
    id: `e${++eventCount}`,
    at,
    kind,
    author,
    text,
    tenantVisible,
  });

  const props = properties.map((p, i) =>
    p.tenancy === "Vacant"
      ? p
      : { ...p, tenancyStart: inMonth(13 + ((i * 7) % 22), 1), tenancyEnd: p.tenancy === "Notice given" ? day(24) : undefined },
  );
  const byId = new Map(props.map((p) => [p.id, p]));
  const tenantOf = (id: string) => byId.get(id)?.tenantName ?? "Rebecca Lawson";
  const companyOf = (id: string) => contractors.find((c) => c.id === id)?.company ?? "";

  let number = 1001;
  const cases: MaintenanceCase[] = [];
  const invoices: Invoice[] = [];

  history.forEach(([monthsAgo, dom, propertyId, category, title, contractorId, cost, taken, priority], i) => {
    const reportedAt = inMonth(monthsAgo, dom, 8 + (i % 9));
    // Seeded jobs finish inside their own month, so costs land where they were reported.
    const completedAt = addDays(reportedAt, Math.min(taken, 28 - dom));
    const id = `PM-${number++}`;
    const tenant = tenantOf(propertyId);
    cases.push({
      id,
      title,
      description: `${title}. Reported and resolved in the usual way.`,
      propertyId,
      category,
      priority,
      status: "Completed",
      reportedAt,
      reportedBy: propertyId === "p8" ? "landlord" : "tenant",
      completedAt,
      contractorId,
      estimate: Math.round(cost / 10) * 10,
      finalCost: cost,
      quotes: [],
      photos: [],
      events: [
        event(reportedAt, "report", tenant, "Issue reported", true),
        event(addDays(reportedAt, Math.min(1, taken)), "assign", "Rebecca Lawson", `${companyOf(contractorId)} assigned`, true),
        event(completedAt, "status", "Rebecca Lawson", "Work completed", true),
      ],
    });
    const outstanding = i >= history.length - 3;
    const issuedAt = outstanding ? past([26, 12, 6][i - (history.length - 3)]) : addDays(completedAt, 1);
    const dueAt = addDays(issuedAt, outstanding ? [14, 30, 30][i - (history.length - 3)] : 30);
    invoices.push({
      id: `INV-${2201 + i}`,
      caseId: id,
      propertyId,
      contractorId,
      category,
      description: title,
      amount: cost,
      issuedAt,
      dueAt,
      paidAt: outstanding ? undefined : addDays(issuedAt, 5 + (i % 7)),
    });
  });

  const live = (c: Omit<MaintenanceCase, "id" | "photos" | "quotes"> & Partial<Pick<MaintenanceCase, "quotes">>) => {
    const id = `PM-${number++}`;
    cases.push({ id, photos: [], quotes: [], ...c });
    return id;
  };

  // Work completed this month, so the current month has spending of its own.
  (
    [
      [3, "p5", "Plumbing", "Kitchen tap replaced", "c8", 118, "Medium"],
      [6, "p1", "Locks and security", "Back door handle loose", "c6", 85, "Medium"],
      [9, "p7", "Heating", "Annual boiler service", "c3", 95, "Low"],
      [14, "p4", "Electrical", "Bathroom light flickering", "c7", 142, "High"],
    ] as const
  ).forEach(([dom, propertyId, category, title, contractorId, cost, priority], i) => {
    const completedAt = inMonth(0, dom, 7);
    const reportedAt = addDays(completedAt, -3);
    const id = live({
      title,
      description: `${title}. Reported and resolved in the usual way.`,
      propertyId,
      category,
      priority,
      status: "Completed",
      reportedAt,
      reportedBy: "tenant",
      completedAt,
      contractorId,
      estimate: Math.round(cost / 10) * 10,
      finalCost: cost,
      events: [
        event(reportedAt, "report", tenantOf(propertyId), "Issue reported", true),
        event(completedAt, "status", "Rebecca Lawson", "Work completed", true),
      ],
    });
    invoices.push({
      id: `INV-${2301 + i}`,
      caseId: id,
      propertyId,
      contractorId,
      category,
      description: title,
      amount: cost,
      issuedAt: completedAt,
      dueAt: addDays(completedAt, 30),
      paidAt: i < 2 ? completedAt : undefined,
    });
  });

  live({
    title: "Repaint hallway before re-let",
    description: "Hallway and landing need filling and two coats of paint before viewings start. Keys are in the lockbox.",
    propertyId: "p8", category: "General repairs", priority: "Low", status: "In progress",
    reportedAt: past(13, 11), reportedBy: "landlord", contractorId: "c4", estimate: 520,
    quotes: [{ id: "q1", contractorId: "c4", amount: 495, status: "Approved", receivedAt: past(10, 14) }],
    visit: { date: day(-2, 12), window: "08:00 to 10:00", contractorId: "c4" },
    events: [
      event(past(13, 11), "report", "Rebecca Lawson", "Case created"),
      event(past(10, 14), "quote", "Lomax Property Care", "Quotation received for £495"),
      event(past(9, 10), "status", "Rebecca Lawson", "Quotation approved"),
      event(past(2, 9), "status", "Rebecca Lawson", "Work started"),
    ],
  });
  live({
    title: "Slipped tiles above bay window",
    description: "Two tiles have slipped above the front bay after the high winds. There's no water inside yet but I can see a gap from the pavement.",
    propertyId: "p7", category: "Roofing", priority: "Medium", status: "Awaiting quotation",
    reportedAt: past(9, 16), reportedBy: "tenant", contractorId: "c5", estimate: 380, access: "Outside only. Side gate is unlocked.",
    events: [
      event(past(9, 16), "report", "Grace Adeyemi", "Issue reported", true),
      event(past(8, 10), "assign", "Rebecca Lawson", "Reid Ridge Roofing asked to quote", true),
    ],
  });
  live({
    title: "Fence panel down after wind",
    description: "One panel between us and next door has come down completely. The post looks solid.",
    propertyId: "p4", category: "General repairs", priority: "Low", status: "Scheduled",
    reportedAt: past(8, 13), reportedBy: "tenant", contractorId: "c4", estimate: 190, access: "Someone is home most weekdays.",
    quotes: [{ id: "q2", contractorId: "c4", amount: 175, status: "Approved", receivedAt: past(6, 12) }],
    visit: { date: workday(5), window: "10:00 to 13:00", contractorId: "c4" },
    events: [
      event(past(8, 13), "report", "Callum Bennett", "Issue reported", true),
      event(past(6, 12), "quote", "Lomax Property Care", "Quotation received for £175"),
      event(past(5, 9), "status", "Rebecca Lawson", "Quotation approved"),
      event(past(4, 15), "visit", "Rebecca Lawson", "Visit booked with Lomax Property Care", true),
    ],
  });
  live({
    title: "Bathroom extractor fan failure",
    description: "The extractor fan has stopped working. The bathroom has no window, so it stays steamy for hours after a shower.",
    propertyId: "p5", category: "Damp and ventilation", priority: "Medium", status: "Approved",
    reportedAt: past(7, 18), reportedBy: "tenant", contractorId: "c2", estimate: 165, access: "Call first. I work from home on Wednesdays.",
    quotes: [{ id: "q3", contractorId: "c2", amount: 158, status: "Approved", receivedAt: past(3, 11), notes: "Includes a like-for-like fan and isolator check." }],
    events: [
      event(past(7, 18), "report", "Priya Nair", "Issue reported", true),
      event(past(6, 9), "assign", "Rebecca Lawson", "Brightmoor Electrical assigned", true),
      event(past(3, 11), "quote", "Brightmoor Electrical", "Quotation received for £158"),
      event(past(1, 16), "status", "Rebecca Lawson", "Quotation approved"),
    ],
  });
  live({
    title: "Dripping kitchen tap",
    description: "Cold tap in the kitchen drips all the time, about one drip a second. Not urgent.",
    propertyId: "p6", category: "Plumbing", priority: "Low", status: "Under review",
    reportedAt: past(5, 12), reportedBy: "tenant", estimate: 75, access: "Any time after 5pm.",
    events: [
      event(past(5, 12), "report", "Tom Whitlock", "Issue reported", true),
      event(past(4, 9), "status", "Rebecca Lawson", "Moved to Under review", true),
      event(past(4, 9, 5), "note", "Rebecca Lawson", "Tenant leaves next month. Could be done with the checkout works."),
    ],
  });
  live({
    title: "Faulty boiler",
    description: "Boiler keeps cutting out and we have no hot water again. The display shows a flashing light. We have a baby at home so would appreciate a quick visit.",
    propertyId: "p2", category: "Heating", priority: "Urgent", status: "Awaiting quotation",
    reportedAt: past(3, 7, 40), reportedBy: "tenant", contractorId: "c3", estimate: 450, access: "Home all day this week.",
    quotes: [{ id: "q4", contractorId: "c3", amount: 485, status: "Pending", receivedAt: past(1, 15), notes: "Replace fan assembly and test. Two-hour visit." }],
    events: [
      event(past(3, 7, 40), "report", "Daniel Okafor", "Issue reported", true),
      event(past(3, 8, 15), "assign", "Rebecca Lawson", "Pritchard Heating Works assigned", true),
      event(past(3, 8, 20), "message", "Rebecca Lawson", "Sorry about this, Daniel. Owen will ring you this morning, and we can drop off two electric heaters today.", true),
      event(past(1, 15), "quote", "Pritchard Heating Works", "Quotation received for £485"),
    ],
  });
  live({
    title: "Broken front door lock",
    description: "The key turns but the front door doesn't lock. We can bolt it from the inside but can't lock it when we go out.",
    propertyId: "p3", category: "Locks and security", priority: "High", status: "In progress",
    reportedAt: past(2, 17, 30), reportedBy: "tenant", contractorId: "c6", estimate: 140, access: "Home today until 3pm.",
    quotes: [{ id: "q5", contractorId: "c6", amount: 135, status: "Approved", receivedAt: past(2, 18) }],
    visit: { date: day(0, 12), window: "10:00 to 13:00", contractorId: "c6" },
    events: [
      event(past(2, 17, 30), "report", "Sofia Marsh", "Issue reported", true),
      event(past(2, 18), "quote", "Cole Lock & Key", "Quotation received for £135"),
      event(past(2, 18, 10), "status", "Rebecca Lawson", "Quotation approved"),
      event(past(1, 9), "visit", "Rebecca Lawson", "Visit booked with Cole Lock & Key", true),
      event(past(0, 6), "status", "Rebecca Lawson", "Work started", true),
    ],
  });
  live({
    title: "Kitchen ceiling leak",
    description: "Water is dripping through the kitchen ceiling, right under the bathroom. It gets worse when the shower runs. I've put a bucket under it and stopped using the shower.",
    propertyId: "p1", category: "Plumbing", priority: "Urgent", status: "Scheduled",
    reportedAt: past(1, 8, 12), reportedBy: "tenant", contractorId: "c1", estimate: 320, access: "I can be home any morning. Please ring first.",
    quotes: [{ id: "q6", contractorId: "c1", amount: 310, status: "Approved", receivedAt: past(1, 11), notes: "Trace and repair. Excludes making good the ceiling." }],
    visit: { date: day(1, 12), window: "08:00 to 10:00", contractorId: "c1" },
    events: [
      event(past(1, 8, 12), "report", "Amelia Hart", "Issue reported", true),
      event(past(1, 8, 30), "status", "Rebecca Lawson", "Moved to Under review", true),
      event(past(1, 8, 34), "assign", "Rebecca Lawson", "Halewright Plumbing assigned", true),
      event(past(1, 11), "quote", "Halewright Plumbing", "Quotation received for £310"),
      event(past(1, 11, 20), "status", "Rebecca Lawson", "Quotation approved"),
      event(past(1, 11, 45), "visit", "Rebecca Lawson", "Visit booked with Halewright Plumbing", true),
      event(past(1, 11, 50), "message", "Rebecca Lawson", "Thanks for acting so quickly, Amelia. Martin will ring before he sets off.", true),
    ],
  });
  live({
    title: "Low water pressure in shower",
    description: "Shower pressure has dropped to a trickle over the last week. Taps seem fine.",
    propertyId: "p7", category: "Plumbing", priority: "Medium", status: "New",
    reportedAt: past(4, 19), reportedBy: "tenant", estimate: 90,
    events: [event(past(4, 19), "report", "Grace Adeyemi", "Issue reported", true)],
  });
  live({
    title: "Electrical socket problem",
    description: "The double socket by the dining table has stopped working and the switch feels loose. We've stopped using it.",
    propertyId: "p4", category: "Electrical", priority: "High", status: "New",
    reportedAt: past(0, 7, 25), reportedBy: "tenant", estimate: 120, access: "Someone is home most weekdays.",
    events: [event(past(0, 7, 25), "report", "Callum Bennett", "Issue reported", true)],
  });

  const doc = (
    n: number, name: string, propertyId: string, category: DocumentCategory, uploadedDaysAgo: number, sizeKb: number, expiresIn?: number,
  ): PropertyDocument => ({
    id: `d${n}`, name, propertyId, category, sizeKb,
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
    doc(11, "Chimney flashing invoice", "p4", "Invoices", 170, 156),
    doc(12, "Consumer unit invoice", "p8", "Invoices", 57, 148),
    doc(13, "Oven warranty", "p5", "Warranties", 402, 236, 693),
    doc(14, "Boiler warranty", "p3", "Warranties", 520, 310, 1305),
    doc(15, "Tenancy agreement", "p1", "Property documents", 365, 640),
    doc(16, "Check-in inventory", "p6", "Property documents", 298, 5240),
  ];

  const caseByTitle = (title: string) => cases.find((c) => c.title === title)!.id;
  const note = (
    n: number, kind: Notification["kind"], title: string, body: string, at: string, href: string, read = false,
  ): Notification => ({ id: `n${n}`, kind, title, body, at, href, read });

  const late = invoices.find((i) => !i.paidAt && i.dueAt < now)!;
  const notifications: Notification[] = [
    note(1, "case", "New report from Callum Bennett", "Electrical socket problem, 42 Willow Close", past(0, 7, 25), `/app/maintenance/${caseByTitle("Electrical socket problem")}`),
    note(2, "quote", "Quotation received for £485", "Faulty boiler, 8 Park Avenue", past(1, 15), `/app/maintenance/${caseByTitle("Faulty boiler")}`),
    note(3, "document", "Gas safety record has expired", "42 Willow Close, Liverpool", past(2, 8), "/app/documents?status=Expired"),
    note(4, "visit", "Visit booked with Halewright Plumbing", "Kitchen ceiling leak, 24 Victoria Road", past(1, 11, 45), `/app/maintenance/${caseByTitle("Kitchen ceiling leak")}`, true),
    note(5, "invoice", "Invoice is overdue", `${late.description}, £${late.amount}`, past(5, 8), "/app/finance", true),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return { now, properties: props, contractors, cases, invoices, documents, notifications };
}
