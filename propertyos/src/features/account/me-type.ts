import type { NotificationKind } from "@/lib/types";

/** What the settings pages need to know about the signed-in person. */
export interface Person {
  name: string;
  email: string;
  phone?: string;
  twoFactor: boolean;
  mutedEmails: string[];
  emailReady: boolean;
}

export const EMAIL_KINDS: Record<"landlord" | "tenant" | "contractor", { kind: NotificationKind; label: string; detail: string }[]> = {
  landlord: [
    { kind: "case", label: "Reports and messages", detail: "New reports, messages and finished repairs" },
    { kind: "quote", label: "Quotations", detail: "When a contractor sends a price" },
    { kind: "visit", label: "Visits", detail: "Suggested times, confirmations and reminders the day before" },
    { kind: "invoice", label: "Invoices", detail: "New invoices and ones that are overdue" },
    { kind: "document", label: "Certificates", detail: "60, 30 and 7 days before one runs out" },
    { kind: "account", label: "Your plan", detail: "Trial and payment news" },
  ],
  tenant: [
    { kind: "case", label: "Your reports", detail: "Messages and progress on a repair" },
    { kind: "visit", label: "Visits", detail: "When one is booked, moved or due tomorrow" },
  ],
  contractor: [
    { kind: "case", label: "Jobs and messages", detail: "New jobs and messages from landlords" },
    { kind: "quote", label: "Quotations", detail: "When a price is approved or declined" },
    { kind: "visit", label: "Visits", detail: "When one is booked, moved or due tomorrow" },
    { kind: "invoice", label: "Invoices", detail: "When an invoice is approved, rejected or paid" },
  ],
};
