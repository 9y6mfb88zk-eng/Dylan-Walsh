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
  tenancyStart?: string;
  tenancyEnd?: string;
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

export type CaseEventKind = "report" | "status" | "assign" | "quote" | "visit" | "note" | "message" | "cost";

export interface CaseEvent {
  id: string;
  at: string;
  kind: CaseEventKind;
  author: string;
  text: string;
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

export interface Visit {
  date: string;
  window: string;
  contractorId: string;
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
  priority: Priority;
  status: CaseStatus;
  reportedAt: string;
  reportedBy: "tenant" | "landlord";
  completedAt?: string;
  contractorId?: string;
  estimate?: number;
  finalCost?: number;
  access?: string;
  quotes: Quote[];
  visit?: Visit;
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
  issuedAt: string;
  dueAt: string;
  paidAt?: string;
}

export const DOCUMENT_CATEGORIES = [
  "Gas safety",
  "Electrical inspection",
  "Insurance",
  "Invoices",
  "Warranties",
  "Property documents",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export type DocumentStatus = "Current" | "Expiring soon" | "Expired" | "No expiry";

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
}

export const LANDLORD = { name: "Rebecca Lawson", company: "Lawson Lettings", email: "rebecca@lawsonlettings.example" };
