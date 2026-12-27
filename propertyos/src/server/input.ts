import { z } from "zod";
import { fromDateInput } from "@/lib/format";
import { AREAS, CATEGORIES, DOCUMENT_CATEGORIES, PRIORITIES, VISIT_WINDOWS } from "@/lib/types";

/** Shapes accepted from the browser. Anything not listed here is dropped or refused. */
export const line = (max: number, what = "This") =>
  z.string(`${what} is needed.`).transform((t) => t.replace(/[\u0000-\u001f\u007f]+/g, " ").trim()).pipe(z.string().min(1, `${what} is needed.`).max(max, `${what} is too long. The limit is ${max} characters.`));
export const maybeLine = (max: number, what?: string) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : (v ?? undefined)), line(max, what).optional());
/** Names appear in emails we send to other people, so they can't carry a link. */
export const name = (max: number, what: string) => line(max, what).refine((v) => !/:\/\/|www\./i.test(v), `${what} can't contain a web address.`);
export const personName = name(100, "Your name");
/** Text that can run over several lines. */
export const prose = (max: number, what = "This") =>
  z.string().transform((t) => t.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").trim()).pipe(z.string().min(1, `${what} is needed.`).max(max, `${what} is too long. The limit is ${max} characters.`));
export const maybeProse = (max: number, what?: string) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : (v ?? undefined)), prose(max, what).optional());

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a full email address, like name@example.co.uk."));
export const maybeEmail = z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : (v ?? undefined)), email.optional());
export const phone = z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : (v ?? undefined)), z.string().trim().regex(/^[+()\d\s-]{7,24}$/, "Enter a phone number using digits and spaces.").optional());
export const uuid = z.uuid("That link is out of date. Refresh the page and try again.");
export const caseRef = z.string().regex(/^PM-\d{1,9}$/);
export const pounds = z.number("Enter an amount.").min(0, "The amount can't be negative.").max(1_000_000, "That amount is too large.").refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use pounds and pence, like 45.50.");
export const price = pounds.refine((n) => n > 0, "Enter an amount more than zero.");

/** A calendar date, taken from a date or a timestamp. */
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Enter a date.").transform((d) => d.slice(0, 10)).pipe(z.iso.date("Enter a real date.")).refine((d) => d > "1990-01-01" && d < "2100-01-01", "Check the year.");
export const maybeDate = z.preprocess((v) => (v === "" ? undefined : (v ?? undefined)), date.optional());
export const midday = date.transform(fromDateInput);

export const slot = z.object({ date: midday, window: z.enum(VISIT_WINDOWS) });
export const availability = z.object({ anyTime: z.boolean(), slots: z.array(z.object({ date: midday, part: z.enum(["Morning", "Afternoon"]) })).max(20), note: maybeLine(300, "The note") });

export const report = z.object({
  title: line(120, "The title"), description: prose(4000, "The description"), category: z.enum(CATEGORIES), area: z.enum(AREAS), priority: z.enum(PRIORITIES), availability: availability.optional(),
});

export const invoice = z.object({
  issuedOn: date, dueOn: date, notes: maybeProse(1000, "The note"),
  lines: z.array(z.object({
    description: line(300, "The description"),
    quantity: z.number("Enter a quantity.").positive("The quantity needs to be more than zero.").max(100_000).refine((q) => Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6, "Use up to three decimal places."),
    unitPrice: pounds,
    vatRate: z.union([z.literal(20), z.literal(5), z.literal(0), z.null()]),
  })).min(1, "Add at least one line.").max(50),
});

export const documentDetails = z.object({ name: line(120, "The name"), category: z.enum(DOCUMENT_CATEGORIES), expiresAt: maybeDate, sharedWithTenant: z.boolean().default(false), sharedWithContractors: z.boolean().default(false) });

export const firstProblem = (e: z.ZodError) => {
  const m = e.issues[0]?.message ?? "";
  // Messages we wrote are for people. Anything else means the request was malformed.
  return m.startsWith("Invalid") || m.startsWith("Too") || !m ? "Some of that wasn't filled in correctly. Check it and try again." : m;
};
