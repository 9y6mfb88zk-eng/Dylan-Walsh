/** Domain model. The server returns these shapes, and the database checks use the same lists. */

export const CASE_STATUSES = [
  "New",
  "Under review",
  "Awaiting quotation",
  "Approved",
  "Scheduled",
  "In progress",
  "Completed",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const PRIORITIES = ["Urgent", "High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CATEGORIES = [
  "Plumbing",
  "Heating",
  "Electrical",
  "Roofing",
  "Locks and security",
  "Damp and ventilation",
  "General repairs",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const AREAS = ["Kitchen", "Bathroom", "Living room", "Bedroom", "Hall and stairs", "Roof or loft", "Outside", "Whole home"] as const;
export type Area = (typeof AREAS)[number];

export const TRADES = [
  "Plumber",
  "Heating engineer",
  "Electrician",
  "Roofer",
  "Locksmith",
  "General maintenance",
] as const;
export type Trade = (typeof TRADES)[number];

export const PROPERTY_TYPES = ["Terraced house", "Semi-detached house", "Detached house", "Flat", "Bungalow"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const TENANCY_STATUSES = ["Let", "Notice given", "Vacant"] as const;
export type TenancyStatus = (typeof TENANCY_STATUSES)[number];

export interface Property {
  id: string;
  address: string;
  city: string;
  postcode: string;
  type: PropertyType;
  bedrooms: number;
  bathrooms: number;
  rent: number;
  tenancy: TenancyStatus;
  /** People living there now. */
  tenants: Tenant[];
  /** The first current tenant, for places that show one name. */
  tenantName?: string;
  tenantEmail?: string;
  tenantPhone?: string;
  photos: Photo[];
  occupants?: number;
  deposit?: number;
  tenancyStart?: string;
  tenancyEnd?: string;
  /** Date the landlord started recording this property. Lifetime figures count from here. */
  managedSince: string;
  boilerServiceDue?: string;
  /** Certificates the landlord has said do not apply here, such as gas in an all-electric flat. */
  notNeeded?: DocumentCategory[];
  /** Fictional, from "Add sample data". */
  sample?: boolean;
  /** Dates the landlord has added. Certificates, visits and rent reviews are worked out from other records. */
  dates: PropertyDate[];
}

export interface Tenant {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Where they are with portal access. */
  access: "none" | "invited" | "active";
}

export interface PropertyDate {
  id: string;
  label: string;
  date: string;
}

export const CONTRACTOR_STATUSES = ["Available", "Busy", "Not taking work"] as const;
export type ContractorStatus = (typeof CONTRACTOR_STATUSES)[number];

export interface Contractor {
  id: string;
  name: string;
  company: string;
  trade: Trade;
  phone: string;
  email: string;
  area: string;
  status: ContractorStatus;
  /** Where they are with contractor portal access. */
  access: "none" | "invited" | "active";
  vatNumber?: string;
  sample?: boolean;
  /** Removed from the directory. Kept because past jobs refer to them. */
  archived?: boolean;
}

export const CASE_EVENT_KINDS = ["report", "status", "assign", "quote", "visit", "note", "message", "edit", "invoice", "feedback"] as const;
export type CaseEventKind = (typeof CASE_EVENT_KINDS)[number];

export interface CaseEvent {
  id: string;
  at: string;
  kind: CaseEventKind;
  author: string;
  text: string;
  /** Set on status events, so the history can show what changed. */
  change?: { from: CaseStatus; to: CaseStatus };
  /** Shown to the tenant in their portal. */
  tenantVisible: boolean;
  /** The contractor who can see this in their portal, if any. */
  contractorId?: string;
}

export const QUOTE_STATUSES = ["Pending", "Approved", "Declined", "Withdrawn"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export interface Quote {
  id: string;
  contractorId: string;
  amount: number;
  status: QuoteStatus;
  receivedAt: string;
  notes?: string;
}

export const VISIT_WINDOWS = ["08:00 to 10:00", "10:00 to 13:00", "13:00 to 16:00", "16:00 to 18:00"] as const;

export const VISIT_STATES = ["Booked", "Attended", "Cancelled"] as const;
export type VisitState = (typeof VISIT_STATES)[number];

/** A time a contractor has said they could come. */
export interface Slot {
  date: string;
  window: string;
}

/** Whether the contractor has taken the job on. Only set for contractors who use the portal. */
export const ASSIGNMENTS = ["Asked", "Accepted"] as const;
export type Assignment = (typeof ASSIGNMENTS)[number];

export interface Visit {
  id: string;
  date: string;
  window: string;
  contractorId: string;
  state: VisitState;
  tenantConfirmed?: boolean;
  /** The tenant cannot make it and has offered other times. */
  needsNewTime?: boolean;
}

/** When a tenant can let someone in. */
export interface Availability {
  anyTime: boolean;
  slots: { date: string; part: "Morning" | "Afternoon" }[];
  note?: string;
}

export interface Photo {
  id: string;
  name: string;
  url: string;
}

export interface MaintenanceCase {
  /** The reference people see, such as PM-1024. Unique within one landlord account. */
  id: string;
  /** Unique everywhere. Used in the contractor portal, which spans landlords. */
  key: string;
  title: string;
  description: string;
  propertyId: string;
  category: Category;
  area: Area;
  priority: Priority;
  status: CaseStatus;
  reportedAt: string;
  reportedBy: "tenant" | "landlord";
  completedAt?: string;
  contractorId?: string;
  assignment?: Assignment;
  proposedTimes?: Slot[];
  estimate?: number;
  /** Completed with nothing to pay, so no invoice is expected. */
  noCharge?: boolean;
  /** Set when the case was opened to look into a property intelligence finding. Not counted as a new fault. */
  fromFinding?: string;
  /** Set when the case is for renewing a certificate. Not counted as a fault. */
  renews?: DocumentCategory;
  availability?: Availability;
  tenantFeedback?: "fixed" | "problem";
  quotes: Quote[];
  visits: Visit[];
  photos: Photo[];
  /** Photos the contractor added when the work was finished. */
  completionPhotos: Photo[];
  events: CaseEvent[];
  /** Set when the history was left out to keep the page light. Opening the case loads it. */
  slim?: boolean;
}

/** Overdue is not stored. It is worked out from the due date. */
export const INVOICE_STATUSES = ["Draft", "Submitted", "Awaiting approval", "Approved", "Rejected", "Partially paid", "Paid"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** A supplier or customer as printed on an invoice. */
export interface Party {
  name: string;
  contact?: string;
  address?: string;
  email?: string;
  phone?: string;
  vatNumber?: string;
  companyNumber?: string;
  paymentDetails?: string;
}

export interface Invoice {
  id: string;
  number: string;
  caseId: string;
  propertyId: string;
  contractorId?: string;
  category: Category;
  description: string;
  status: InvoiceStatus;
  /** Total including any VAT. */
  amount: number;
  /** VAT included in the total. */
  vat: number;
  paidAmount: number;
  receivedAt: string;
  dueAt: string;
  approvedAt?: string;
  rejectedAt?: string;
  paidAt?: string;
}

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPrice: number;
  /** Percent. Null when the supplier does not charge VAT on this line. */
  vatRate: number | null;
}

export interface Payment {
  id: string;
  amount: number;
  paidOn: string;
  reference?: string;
  recordedBy: string;
}

export interface InvoiceDetail extends Invoice {
  issuedOn: string;
  supplier: Party;
  customer: Party;
  lines: (InvoiceLine & { net: number })[];
  net: number;
  notes?: string;
  rejectionReason?: string;
  payments: Payment[];
  place: string;
}

export type InvoiceStage = "To approve" | "To pay" | "Paid";

export const DOCUMENT_CATEGORIES = [
  "Gas safety",
  "Electrical inspection",
  "Energy certificate",
  "Insurance",
  "Invoices",
  "Warranties",
  "Property documents",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export type DocumentStatus = "Current" | "Expiring soon" | "Expired" | "No expiry" | "Replaced";

export interface PropertyDocument {
  id: string;
  name: string;
  propertyId: string;
  category: DocumentCategory;
  uploadedAt: string;
  expiresAt?: string;
  sizeKb: number;
  /** Where to open the file. Sample records have none. */
  url?: string;
  mime?: string;
  sharedWithTenant: boolean;
  sharedWithContractors: boolean;
}

export const NOTIFICATION_KINDS = ["case", "quote", "visit", "document", "invoice", "account"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface Notification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: string;
  read: boolean;
  href: string;
}

/** owner: everything. manager: everything except billing, team and closing the account. coordinator: day-to-day repairs, no spending decisions. viewer: read only. */
export const MEMBER_ROLES = ["owner", "manager", "coordinator", "viewer"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export interface Me {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  /** Other parts of PropertyOS this person can open. */
  areas: { href: string; label: string }[];
}

export interface Account {
  id: string;
  name: string;
  /** Other accounts this person can switch to. */
  others: { id: string; name: string }[];
  /** Why changes are blocked, if they are. */
  locked?: string;
  emailReady: boolean;
}

/** Everything the landlord app works from, for one account. */
export interface Workspace {
  now: string;
  me: Me;
  account: Account;
  properties: Property[];
  contractors: Contractor[];
  cases: MaintenanceCase[];
  /** Invoices that count as spending. */
  invoices: Invoice[];
  rejectedInvoices: Invoice[];
  documents: PropertyDocument[];
  notifications: Notification[];
  /** Property intelligence findings the landlord has marked as reviewed. */
  reviewedFindings: string[];
}
