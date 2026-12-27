import { daysBetween } from "./format";
import { documentStatus, isOpen } from "./selectors";
import type { Category, Workspace, DocumentCategory, MaintenanceCase, Property, PropertyDocument } from "./types";

export interface CertificateType {
  kind: DocumentCategory;
  label: string;
  /** How it reads in the middle of a sentence. */
  noun: string;
  /** Used to suggest an expiry date when a new record is added. The date on the record is what counts. */
  usualMonths: number;
  /** Set when a contractor in the directory could carry out the renewal. */
  work?: Category;
}

export const CERTIFICATES: CertificateType[] = [
  { kind: "Gas safety", label: "Gas safety", noun: "gas safety record", usualMonths: 12, work: "Heating" },
  { kind: "Electrical inspection", label: "Electrical", noun: "electrical inspection report", usualMonths: 60, work: "Electrical" },
  { kind: "Energy certificate", label: "Energy", noun: "energy performance certificate", usualMonths: 120 },
  { kind: "Insurance", label: "Insurance", noun: "insurance schedule", usualMonths: 12 },
];

export type CertificateState = "Current" | "Expiring soon" | "Expired" | "No record" | "Not needed";

export interface Certificate {
  type: CertificateType;
  property: Property;
  state: CertificateState;
  document?: PropertyDocument;
  /** Days until expiry. Negative once it has passed. */
  left?: number;
  /** An open case for getting it renewed. */
  renewal?: MaintenanceCase;
}

export function certificate(s: Workspace, property: Property, type: CertificateType): Certificate {
  const document = s.documents
    .filter((d) => d.propertyId === property.id && d.category === type.kind && d.expiresAt)
    .sort((a, b) => b.expiresAt!.localeCompare(a.expiresAt!))[0];
  const renewal = s.cases.find((c) => c.propertyId === property.id && c.renews === type.kind && isOpen(c));
  const base = { type, property, document, renewal, left: document?.expiresAt ? daysBetween(s.now, document.expiresAt) : undefined };
  if (property.notNeeded?.includes(type.kind)) return { ...base, state: "Not needed" };
  if (!document) return { ...base, state: "No record" };
  return { ...base, state: documentStatus(document, s.now) as CertificateState };
}

export const certificatesFor = (s: Workspace, p: Property) => CERTIFICATES.map((t) => certificate(s, p, t));
export const allCertificates = (s: Workspace) => s.properties.flatMap((p) => certificatesFor(s, p));
