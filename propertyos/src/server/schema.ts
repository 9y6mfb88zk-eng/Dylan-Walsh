import { sql } from "drizzle-orm";
import { bigint, bigserial, boolean, check, customType, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import {
  AREAS, ASSIGNMENTS, CASE_EVENT_KINDS, CASE_STATUSES, CATEGORIES, CONTRACTOR_STATUSES, DOCUMENT_CATEGORIES, INVOICE_STATUSES, MEMBER_ROLES, NOTIFICATION_KINDS, PRIORITIES, PROPERTY_TYPES,
  QUOTE_STATUSES, TENANCY_STATUSES, TRADES, VISIT_STATES, type Availability, type Party, type Slot,
} from "../lib/types";

/**
 * Money is stored as whole pence. Dates without a time are stored as `date`.
 * Every table that holds a customer's records has `org_id`, and Postgres row-level security
 * (see drizzle/*_security.sql) stops a query scoped to one account from reading another.
 */

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });
const created = () => at("created_at").notNull().defaultNow();
const id = () => uuid("id").primaryKey().defaultRandom();
const oneOf = (name: string, col: AnyPgColumn, values: readonly string[]) => check(name, sql`${col} in (${sql.raw(values.map((v) => `'${v.replaceAll("'", "''")}'`).join(", "))})`);

/* ── Sign-in (managed by Better Auth) ─────────────────────────────────────────── */

export const USER_KINDS = ["landlord", "tenant", "contractor"] as const;

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  /** What the person signed up to do. Access comes from memberships, tenancies and businesses, not from this. */
  kind: text("kind", { enum: USER_KINDS }).notNull().default("landlord"),
  phone: text("phone"),
  platformAdmin: boolean("platform_admin").notNull().default(false),
  suspendedAt: at("suspended_at"),
  activeOrgId: uuid("active_org_id"),
  /** Kinds of notification the person does not want by email. */
  mutedEmails: text("muted_emails").array().notNull().default(sql`'{}'`),
  termsAcceptedAt: at("terms_accepted_at"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

const userRef = (name: string, onDelete: "cascade" | "set null") => text(name).references(() => user.id, { onDelete });

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  userId: userRef("user_id", "cascade").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("session_user").on(t.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: userRef("user_id", "cascade").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("account_user").on(t.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("verification_identifier").on(t.identifier)]);

export const twoFactor = pgTable("two_factor", {
  id: text("id").primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: userRef("user_id", "cascade").notNull(),
  verified: boolean("verified").default(true),
  failedVerificationCount: integer("failed_verification_count").default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
}, (t) => [index("two_factor_user").on(t.userId)]);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/** Our own counters: failed sign-ins per account, uploads, reports, contact messages. */
export const throttle = pgTable("throttle", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetsAt: at("resets_at").notNull(),
});

/* ── Accounts ─────────────────────────────────────────────────────────────────── */

export const organisations = pgTable("organisations", {
  id: id(),
  name: text("name").notNull(),
  /** Shown as the customer on invoices. */
  billingName: text("billing_name"),
  address: text("address"),
  email: text("email"),
  phone: text("phone"),
  vatNumber: text("vat_number"),
  nextCaseNumber: integer("next_case_number").notNull().default(1001),
  /** Months to keep a former tenant's contact details. Null keeps them until deleted by hand. */
  keepFormerTenants: integer("keep_former_tenants"),
  /** Months to keep photos on finished cases. Null keeps them. */
  keepCasePhotos: integer("keep_case_photos"),
  suspendedAt: at("suspended_at"),
  createdAt: created(),
});

const orgRef = () => uuid("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" });

export const memberships = pgTable("memberships", {
  orgId: orgRef(),
  userId: userRef("user_id", "cascade").notNull(),
  role: text("role", { enum: MEMBER_ROLES }).notNull(),
  createdAt: created(),
}, (t) => [primaryKey({ columns: [t.orgId, t.userId] }), index("memberships_user").on(t.userId), oneOf("memberships_role", t.role, MEMBER_ROLES)]);

/** A contractor's own account. One business can work for many landlords. */
export const businesses = pgTable("businesses", {
  id: id(),
  ownerId: userRef("owner_id", "cascade").notNull().unique(),
  company: text("company").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull().default(""),
  trade: text("trade", { enum: TRADES }).notNull(),
  area: text("area").notNull().default(""),
  address: text("address"),
  companyNumber: text("company_number"),
  /** Null means not registered for VAT, so invoices cannot charge it. */
  vatNumber: text("vat_number"),
  /** Printed on invoices so the landlord knows how to pay. */
  paymentDetails: text("payment_details"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV-"),
  nextInvoiceNumber: integer("next_invoice_number").notNull().default(1),
  createdAt: created(),
}, (t) => [oneOf("businesses_trade", t.trade, TRADES)]);

export const invitations = pgTable("invitations", {
  id: id(),
  orgId: orgRef(),
  type: text("type", { enum: ["team", "tenant", "contractor"] }).notNull(),
  email: text("email").notNull(),
  role: text("role", { enum: MEMBER_ROLES }),
  tenantId: uuid("tenant_id"),
  contractorId: uuid("contractor_id"),
  /** SHA-256 of the link's token. The token itself is never stored. */
  tokenHash: text("token_hash").notNull().unique(),
  invitedBy: userRef("invited_by", "set null"),
  expiresAt: at("expires_at").notNull(),
  acceptedAt: at("accepted_at"),
  revokedAt: at("revoked_at"),
  createdAt: created(),
}, (t) => [index("invitations_org").on(t.orgId)]);

/* ── Portfolio ────────────────────────────────────────────────────────────────── */

export const properties = pgTable("properties", {
  id: id(),
  orgId: orgRef(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  postcode: text("postcode").notNull(),
  type: text("type", { enum: PROPERTY_TYPES }).notNull(),
  bedrooms: integer("bedrooms").notNull(),
  bathrooms: integer("bathrooms").notNull(),
  rent: integer("rent").notNull(),
  tenancy: text("tenancy", { enum: TENANCY_STATUSES }).notNull(),
  occupants: integer("occupants"),
  deposit: integer("deposit"),
  tenancyStart: date("tenancy_start"),
  tenancyEnd: date("tenancy_end"),
  boilerServiceDue: date("boiler_service_due"),
  notNeeded: text("not_needed", { enum: DOCUMENT_CATEGORIES }).array().notNull().default(sql`'{}'`),
  managedSince: at("managed_since").notNull().defaultNow(),
  /** Fictional records added from "Add sample data". They do not count towards the plan and can be removed together. */
  sample: boolean("sample").notNull().default(false),
  createdAt: created(),
}, (t) => [
  unique("properties_org_id").on(t.orgId, t.id),
  oneOf("properties_type", t.type, PROPERTY_TYPES),
  oneOf("properties_tenancy", t.tenancy, TENANCY_STATUSES),
  check("properties_amounts", sql`${t.rent} >= 0 and coalesce(${t.deposit}, 0) >= 0`),
]);

export const propertyDates = pgTable("property_dates", {
  id: id(),
  orgId: orgRef(),
  propertyId: uuid("property_id").notNull(),
  label: text("label").notNull(),
  date: date("date").notNull(),
}, (t) => [index("property_dates_property").on(t.orgId, t.propertyId), foreignKey({ name: "property_dates_property_fk", columns: [t.orgId, t.propertyId], foreignColumns: [properties.orgId, properties.id] }).onDelete("cascade")]);

export const tenants = pgTable("tenants", {
  id: id(),
  orgId: orgRef(),
  propertyId: uuid("property_id").notNull(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  userId: userRef("user_id", "set null"),
  movedOutAt: at("moved_out_at"),
  createdAt: created(),
}, (t) => [
  unique("tenants_org_id").on(t.orgId, t.id),
  index("tenants_property").on(t.orgId, t.propertyId),
  index("tenants_user").on(t.userId),
  foreignKey({ name: "tenants_property_fk", columns: [t.orgId, t.propertyId], foreignColumns: [properties.orgId, properties.id] }).onDelete("cascade"),
]);

export const contractors = pgTable("contractors", {
  id: id(),
  orgId: orgRef(),
  company: text("company").notNull(),
  name: text("name").notNull(),
  trade: text("trade", { enum: TRADES }).notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  area: text("area").notNull().default(""),
  status: text("status", { enum: CONTRACTOR_STATUSES }).notNull().default("Available"),
  businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
  archivedAt: at("archived_at"),
  sample: boolean("sample").notNull().default(false),
  createdAt: created(),
}, (t) => [
  unique("contractors_org_id").on(t.orgId, t.id),
  uniqueIndex("contractors_org_business").on(t.orgId, t.businessId),
  index("contractors_business").on(t.businessId),
  oneOf("contractors_trade", t.trade, TRADES),
  oneOf("contractors_status", t.status, CONTRACTOR_STATUSES),
]);

/* ── Maintenance ──────────────────────────────────────────────────────────────── */

export const cases = pgTable("cases", {
  id: id(),
  orgId: orgRef(),
  ref: integer("ref").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  propertyId: uuid("property_id").notNull(),
  category: text("category", { enum: CATEGORIES }).notNull(),
  area: text("area", { enum: AREAS }).notNull(),
  priority: text("priority", { enum: PRIORITIES }).notNull(),
  status: text("status", { enum: CASE_STATUSES }).notNull(),
  reportedAt: at("reported_at").notNull(),
  reportedBy: text("reported_by", { enum: ["tenant", "landlord"] }).notNull(),
  /** The tenancy record of whoever reported it. A tenant sees only their own household's reports. */
  tenantId: uuid("tenant_id"),
  completedAt: at("completed_at"),
  contractorId: uuid("contractor_id"),
  assignment: text("assignment", { enum: ASSIGNMENTS }),
  estimate: integer("estimate"),
  noCharge: boolean("no_charge").notNull().default(false),
  fromFinding: text("from_finding"),
  renews: text("renews", { enum: DOCUMENT_CATEGORIES }),
  availability: jsonb("availability").$type<Availability>(),
  proposedTimes: jsonb("proposed_times").$type<Slot[]>(),
  tenantFeedback: text("tenant_feedback", { enum: ["fixed", "problem"] }),
  updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [
  unique("cases_org_id").on(t.orgId, t.id),
  uniqueIndex("cases_org_ref").on(t.orgId, t.ref),
  index("cases_property").on(t.orgId, t.propertyId),
  index("cases_contractor").on(t.orgId, t.contractorId),
  index("cases_status").on(t.orgId, t.status),
  foreignKey({ name: "cases_property_fk", columns: [t.orgId, t.propertyId], foreignColumns: [properties.orgId, properties.id] }).onDelete("cascade"),
  foreignKey({ name: "cases_contractor_fk", columns: [t.orgId, t.contractorId], foreignColumns: [contractors.orgId, contractors.id] }),
  oneOf("cases_status_values", t.status, CASE_STATUSES),
  oneOf("cases_priority_values", t.priority, PRIORITIES),
  oneOf("cases_category_values", t.category, CATEGORIES),
]);

const caseKey = (name: string, t: { orgId: AnyPgColumn; caseId: AnyPgColumn }) => foreignKey({ name, columns: [t.orgId, t.caseId], foreignColumns: [cases.orgId, cases.id] }).onDelete("cascade");

export const quotes = pgTable("quotes", {
  id: id(),
  orgId: orgRef(),
  caseId: uuid("case_id").notNull(),
  contractorId: uuid("contractor_id").notNull(),
  amount: integer("amount").notNull(),
  status: text("status", { enum: QUOTE_STATUSES }).notNull(),
  receivedAt: at("received_at").notNull(),
  notes: text("notes"),
  position: integer("position").notNull(),
}, (t) => [
  index("quotes_case").on(t.orgId, t.caseId),
  caseKey("quotes_case_fk", t),
  foreignKey({ name: "quotes_contractor_fk", columns: [t.orgId, t.contractorId], foreignColumns: [contractors.orgId, contractors.id] }),
  oneOf("quotes_status", t.status, QUOTE_STATUSES),
  check("quotes_amount", sql`${t.amount} > 0`),
]);

export const visits = pgTable("visits", {
  id: id(),
  orgId: orgRef(),
  caseId: uuid("case_id").notNull(),
  contractorId: uuid("contractor_id").notNull(),
  date: at("date").notNull(),
  window: text("window").notNull(),
  state: text("state", { enum: VISIT_STATES }).notNull(),
  tenantConfirmed: boolean("tenant_confirmed").notNull().default(false),
  needsNewTime: boolean("needs_new_time").notNull().default(false),
  position: integer("position").notNull(),
}, (t) => [
  index("visits_case").on(t.orgId, t.caseId),
  caseKey("visits_case_fk", t),
  foreignKey({ name: "visits_contractor_fk", columns: [t.orgId, t.contractorId], foreignColumns: [contractors.orgId, contractors.id] }),
  oneOf("visits_state", t.state, VISIT_STATES),
]);

export const caseEvents = pgTable("case_events", {
  id: id(),
  orgId: orgRef(),
  caseId: uuid("case_id").notNull(),
  position: integer("position").notNull(),
  at: at("at").notNull(),
  kind: text("kind", { enum: CASE_EVENT_KINDS }).notNull(),
  author: text("author").notNull(),
  text: text("text").notNull(),
  changeFrom: text("change_from", { enum: CASE_STATUSES }),
  changeTo: text("change_to", { enum: CASE_STATUSES }),
  tenantVisible: boolean("tenant_visible").notNull(),
  /** The contractor who can see this entry, if any. */
  contractorId: uuid("contractor_id"),
}, (t) => [uniqueIndex("case_events_order").on(t.caseId, t.position), index("case_events_org").on(t.orgId, t.caseId), caseKey("case_events_case_fk", t)]);

/* ── Files and documents ──────────────────────────────────────────────────────── */

export const FILE_KINDS = ["case_photo", "completion_photo", "property_photo", "document"] as const;

export const files = pgTable("files", {
  id: id(),
  orgId: orgRef(),
  kind: text("kind", { enum: FILE_KINDS }).notNull(),
  propertyId: uuid("property_id"),
  caseId: uuid("case_id"),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  sha256: text("sha256").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  scanned: boolean("scanned").notNull().default(false),
  uploadedBy: userRef("uploaded_by", "set null"),
  createdAt: created(),
}, (t) => [
  unique("files_org_id").on(t.orgId, t.id),
  index("files_case").on(t.orgId, t.caseId),
  index("files_property").on(t.orgId, t.propertyId),
  caseKey("files_case_fk", t),
  foreignKey({ name: "files_property_fk", columns: [t.orgId, t.propertyId], foreignColumns: [properties.orgId, properties.id] }).onDelete("cascade"),
]);

export const documents = pgTable("documents", {
  id: id(),
  orgId: orgRef(),
  propertyId: uuid("property_id").notNull(),
  /** Sample records have no file. */
  fileId: uuid("file_id"),
  name: text("name").notNull(),
  category: text("category", { enum: DOCUMENT_CATEGORIES }).notNull(),
  uploadedAt: at("uploaded_at").notNull().defaultNow(),
  expiresAt: date("expires_at"),
  sharedWithTenant: boolean("shared_with_tenant").notNull().default(false),
  sharedWithContractors: boolean("shared_with_contractors").notNull().default(false),
}, (t) => [
  index("documents_property").on(t.orgId, t.propertyId),
  foreignKey({ name: "documents_property_fk", columns: [t.orgId, t.propertyId], foreignColumns: [properties.orgId, properties.id] }).onDelete("cascade"),
  foreignKey({ name: "documents_file_fk", columns: [t.orgId, t.fileId], foreignColumns: [files.orgId, files.id] }),
  oneOf("documents_category", t.category, DOCUMENT_CATEGORIES),
]);

/* ── Invoices ─────────────────────────────────────────────────────────────────── */

export const invoices = pgTable("invoices", {
  id: id(),
  orgId: orgRef(),
  caseId: uuid("case_id").notNull(),
  propertyId: uuid("property_id").notNull(),
  contractorId: uuid("contractor_id").notNull(),
  /** Set when the contractor raised it in PropertyOS. Null when the landlord recorded one received elsewhere. */
  businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
  number: text("number").notNull(),
  status: text("status", { enum: INVOICE_STATUSES }).notNull(),
  category: text("category", { enum: CATEGORIES }).notNull(),
  description: text("description").notNull(),
  /** Names, addresses and tax details as they were when the invoice was issued. */
  supplier: jsonb("supplier").$type<Party>().notNull(),
  customer: jsonb("customer").$type<Party>().notNull(),
  issuedOn: date("issued_on").notNull(),
  dueOn: date("due_on").notNull(),
  net: integer("net").notNull(),
  vat: integer("vat").notNull(),
  total: integer("total").notNull(),
  paid: integer("paid").notNull().default(0),
  notes: text("notes"),
  submittedAt: at("submitted_at"),
  approvedAt: at("approved_at"),
  rejectedAt: at("rejected_at"),
  rejectionReason: text("rejection_reason"),
  paidAt: at("paid_at"),
  createdAt: created(),
}, (t) => [
  unique("invoices_org_id").on(t.orgId, t.id),
  uniqueIndex("invoices_supplier_number").on(t.orgId, t.contractorId, t.number),
  uniqueIndex("invoices_business_number").on(t.businessId, t.number),
  index("invoices_case").on(t.orgId, t.caseId),
  index("invoices_property").on(t.orgId, t.propertyId),
  caseKey("invoices_case_fk", t),
  foreignKey({ name: "invoices_property_fk", columns: [t.orgId, t.propertyId], foreignColumns: [properties.orgId, properties.id] }).onDelete("cascade"),
  foreignKey({ name: "invoices_contractor_fk", columns: [t.orgId, t.contractorId], foreignColumns: [contractors.orgId, contractors.id] }),
  oneOf("invoices_status", t.status, INVOICE_STATUSES),
  check("invoices_totals", sql`${t.total} = ${t.net} + ${t.vat} and ${t.net} >= 0 and ${t.vat} >= 0 and ${t.paid} between 0 and ${t.total}`),
]);

export const invoiceLines = pgTable("invoice_lines", {
  id: id(),
  orgId: orgRef(),
  invoiceId: uuid("invoice_id").notNull(),
  position: integer("position").notNull(),
  description: text("description").notNull(),
  /** Thousandths, so 1.5 hours is 1500. */
  quantity: integer("quantity").notNull(),
  unitPrice: integer("unit_price").notNull(),
  /** Percent. Null means no VAT is charged on this line. */
  vatRate: integer("vat_rate"),
  net: integer("net").notNull(),
}, (t) => [
  index("invoice_lines_invoice").on(t.orgId, t.invoiceId),
  foreignKey({ name: "invoice_lines_fk", columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }).onDelete("cascade"),
  check("invoice_lines_amounts", sql`${t.quantity} > 0 and ${t.unitPrice} >= 0`),
]);

/** Payments the landlord has made outside PropertyOS and recorded here. */
export const payments = pgTable("payments", {
  id: id(),
  orgId: orgRef(),
  invoiceId: uuid("invoice_id").notNull(),
  amount: integer("amount").notNull(),
  paidOn: date("paid_on").notNull(),
  reference: text("reference"),
  recordedBy: text("recorded_by").notNull(),
  createdAt: created(),
}, (t) => [
  index("payments_invoice").on(t.orgId, t.invoiceId),
  foreignKey({ name: "payments_invoice_fk", columns: [t.orgId, t.invoiceId], foreignColumns: [invoices.orgId, invoices.id] }).onDelete("cascade"),
  check("payments_amount", sql`${t.amount} > 0`),
]);

/* ── Everything else ──────────────────────────────────────────────────────────── */

export const reviewedFindings = pgTable("reviewed_findings", { orgId: orgRef(), findingId: text("finding_id").notNull() }, (t) => [primaryKey({ columns: [t.orgId, t.findingId] })]);

export const notifications = pgTable("notifications", {
  id: id(),
  orgId: orgRef(),
  userId: userRef("user_id", "cascade").notNull(),
  kind: text("kind", { enum: NOTIFICATION_KINDS }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  href: text("href").notNull(),
  at: at("at").notNull().defaultNow(),
  readAt: at("read_at"),
}, (t) => [index("notifications_user").on(t.userId, t.at)]);

/** Who did what. The application can add to this table but cannot change or delete entries. */
export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  orgId: uuid("org_id"),
  userId: text("user_id"),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entity: text("entity"),
  detail: text("detail"),
  at: at("at").notNull().defaultNow(),
}, (t) => [index("audit_log_org").on(t.orgId, t.at)]);

export const emailOutbox = pgTable("email_outbox", {
  id: id(),
  orgId: uuid("org_id").references(() => organisations.id, { onDelete: "cascade" }),
  recipient: text("recipient").notNull(),
  template: text("template").notNull(),
  subject: text("subject").notNull(),
  /** Null for messages that contain a sign-in, reset or invitation link. Those are never stored. */
  html: text("html"),
  body: text("body"),
  status: text("status", { enum: ["queued", "sent", "failed", "not_configured"] }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  createdAt: created(),
  sentAt: at("sent_at"),
}, (t) => [index("email_outbox_status").on(t.status, t.createdAt)]);

/** Stops the daily job sending the same reminder twice. */
export const remindersSent = pgTable("reminders_sent", { orgId: orgRef(), key: text("key").notNull(), at: at("at").notNull().defaultNow() }, (t) => [primaryKey({ columns: [t.orgId, t.key] })]);

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/** Uploaded files, when STORAGE_DRIVER is `database`. Reached only through src/server/files.ts, never by the role customers' queries run as. */
export const storedFiles = pgTable("stored_files", { key: text("key").primaryKey(), body: bytes("body").notNull(), createdAt: at("created_at").notNull().defaultNow() });

/** Stored files whose record has gone but which storage failed to delete. The daily job tries again until it works. */
export const fileDeletions = pgTable("file_deletions", { key: text("key").primaryKey(), since: at("since").notNull().defaultNow() });

export const subscriptions = pgTable("subscriptions", {
  orgId: uuid("org_id").primaryKey().references(() => organisations.id, { onDelete: "cascade" }),
  plan: text("plan").notNull(),
  /** Copied from Stripe once there is a subscription there. */
  status: text("status", { enum: ["trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused"] }).notNull(),
  interval: text("interval", { enum: ["month", "year"] }),
  trialEndsAt: at("trial_ends_at"),
  currentPeriodEnd: at("current_period_end"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const billingInvoices = pgTable("billing_invoices", {
  id: text("id").primaryKey(),
  orgId: orgRef(),
  number: text("number"),
  total: integer("total").notNull(),
  currency: text("currency").notNull(),
  status: text("status").notNull(),
  hostedUrl: text("hosted_url"),
  createdAt: at("created_at").notNull(),
}, (t) => [index("billing_invoices_org").on(t.orgId, t.createdAt)]);

export const stripeEvents = pgTable("stripe_events", { id: text("id").primaryKey(), type: text("type").notNull(), at: at("at").notNull().defaultNow() });

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  topic: text("topic", { enum: ["sales", "support", "privacy", "security"] }).notNull(),
  message: text("message").notNull(),
  resolvedAt: at("resolved_at"),
  createdAt: created(),
});
