import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { InvoiceDetail } from "@/lib/types";
import { db, scoped } from "./db";
import { UserError } from "./errors";
import { invoiceDetail } from "./invoices";
import { invoices } from "./schema";
import type { Actor } from "./session";

/** An invoice this person may read: their own landlord account's, unless it is a contractor's draft, or one their own business raised. */
export async function readInvoice(actor: Actor, id: string, as: "landlord" | "contractor" | "either" = "either"): Promise<{ detail: InvoiceDetail; orgId: string; jobKey: string } | undefined> {
  if (!z.uuid().safeParse(id).success) return undefined;
  const [row] = await db.select({ orgId: invoices.orgId, businessId: invoices.businessId, caseId: invoices.caseId }).from(invoices).where(eq(invoices.id, id));
  if (!row) return undefined;
  const landlord = as !== "contractor" && actor.memberships.some((m) => m.orgId === row.orgId && !m.suspended);
  const supplier = as !== "landlord" && Boolean(actor.business) && actor.business!.id === row.businessId;
  if (!landlord && !supplier) return undefined;
  try {
    const detail = await scoped(row.orgId, (tx) => invoiceDetail(tx, row.orgId, id, (i) => (supplier && i.businessId === actor.business!.id) || (landlord && i.status !== "Draft")));
    return { detail, orgId: row.orgId, jobKey: row.caseId };
  } catch (e) {
    if (e instanceof UserError && e.status === 404) return undefined;
    throw e;
  }
}

