/** Domain model. A future API should return these shapes so the UI can stay unchanged. */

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
  tenantName?: string;
  tenantEmail?: string;
  tenantPhone?: string;
  occupants?: number;
  deposit?: number;
  tenancyStart?: string;
  tenancyEnd?: string;
  /** Date the landlord started recording this property. Lifetime figures count from here. */
  managedSince: string;
  boilerServiceDue?: string;
  /** Certificates the landlord has said do not apply here, such as gas in an all-electric flat. */
  notNeeded?: DocumentCategory[];
  /** Dates the landlord has added. Certificates, visits and rent reviews are worked out from other records. */
  dates: PropertyDate[];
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
}

export type CaseEventKind = "report" | "status" | "assign" | "quote" | "visit" | "note" | "message" | "edit" | "invoice" | "feedback";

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
}

export type QuoteStatus = "Pending" | "Approved" | "Declined";

export interface Quote {
  id: string;
  contractorId: string;
  amount: number;
  status: QuoteStatus;
  receivedAt: string;
  notes?: string;
}

export const VISIT_WINDOWS = ["08:00 to 10:00", "10:00 to 13:00", "13:00 to 16:00", "16:00 to 18:00"] as const;

export type VisitState = "Booked" | "Attended" | "Cancelled";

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
  id: string;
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
  events: CaseEvent[];
}

export interface Invoice {
  id: string;
  caseId: string;
  propertyId: string;
  contractorId?: string;
  category: Category;
  description: string;
  amount: number;
  receivedAt: string;
  dueAt: string;
  approvedAt?: string;
  paidAt?: string;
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
  /** Object URL for files added in this browser session. Seeded records have none. */
  url?: string;
  mime?: string;
}

export interface Notification {
  id: string;
  kind: "case" | "quote" | "visit" | "document" | "invoice";
  title: string;
  body: string;
  at: string;
  read: boolean;
  href: string;
}

export interface DemoState {
  /** Time the demo was loaded. Seed dates are relative to it. */
  now: string;
  properties: Property[];
  contractors: Contractor[];
  cases: MaintenanceCase[];
  invoices: Invoice[];
  documents: PropertyDocument[];
  notifications: Notification[];
  /** Property intelligence findings the landlord has marked as reviewed. */
  reviewedFindings: string[];
}

export const LANDLORD = { name: "Rebecca Lawson", company: "Lawson Lettings", email: "rebecca@lawsonlettings.example" };
