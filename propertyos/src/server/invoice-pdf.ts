import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { formatDate, fromDateInput } from "@/lib/format";
import { toPounds, totals } from "@/lib/invoice-math";
import { invoiceState } from "@/lib/selectors";
import type { InvoiceDetail, Party } from "@/lib/types";

const FONTS = path.join(process.cwd(), "node_modules/@expo-google-fonts/hanken-grotesk");
const INK = "#141d2e";
const MUTED = "#5f6b7d";
const LINE = "#e2e6ec";
const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const day = (d: string) => formatDate(fromDateInput(d));

const partyLines = (p: Party) =>
  [p.contact && p.contact !== p.name ? p.contact : undefined, ...(p.address?.split("\n") ?? []), p.email, p.phone, p.vatNumber && `VAT number ${p.vatNumber}`, p.companyNumber && `Company number ${p.companyNumber}`].filter((l): l is string => Boolean(l));

/** Draws the invoice as a PDF. What it says comes only from the saved invoice. */
export function invoicePdf(i: InvoiceDetail, now = new Date().toISOString()): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: 56, bottom: 64, left: 56, right: 56 }, bufferPages: true, lang: "en-GB", displayTitle: true, info: { Title: `Invoice ${i.number}`, Author: i.supplier.name, Creator: "PropertyOS", Producer: "PropertyOS" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("body", path.join(FONTS, "400Regular/HankenGrotesk_400Regular.ttf"));
  doc.registerFont("bold", path.join(FONTS, "600SemiBold/HankenGrotesk_600SemiBold.ttf"));
  const left = 56;
  const right = doc.page.width - 56;
  const width = right - left;
  const bottom = doc.page.height - 72;
  const text = (t: string, x: number, y: number, o: { font?: "body" | "bold"; size?: number; color?: string; width?: number; align?: "left" | "right" } = {}) => {
    doc.font(o.font ?? "body").fontSize(o.size ?? 10).fillColor(o.color ?? INK).text(t, x, y, { width: o.width ?? width, align: o.align ?? "left", lineGap: 2 });
    return doc.y;
  };
  const rule = (y: number, color = LINE) => doc.moveTo(left, y).lineTo(right, y).lineWidth(0.75).strokeColor(color).stroke();

  // Supplier on the left, invoice facts on the right.
  let y1 = text(i.supplier.name, left, 56, { font: "bold", size: 17, width: width * 0.55 });
  for (const l of partyLines(i.supplier)) y1 = text(l, left, y1 + 1, { color: MUTED, width: width * 0.55 });
  const fx = left + width * 0.6;
  const fw = width * 0.4;
  let y2 = text("Invoice", fx, 56, { font: "bold", size: 17, width: fw, align: "right" });
  const state = invoiceState(i, now);
  for (const [k, v] of [["Number", i.number], ["Invoice date", day(i.issuedOn)], ["Payment due", formatDate(i.dueAt)], ["Status", i.status === "Draft" ? "Draft, not sent" : state]] as const) {
    text(k, fx, y2 + 3, { color: MUTED, width: fw * 0.45 });
    y2 = text(v, fx + fw * 0.4, y2 + 3, { width: fw * 0.6, align: "right" });
  }

  let y = Math.max(y1, y2) + 26;
  text("Bill to", left, y, { color: MUTED, size: 9 });
  text("Work at", left + width * 0.55, y, { color: MUTED, size: 9 });
  let yb = text(i.customer.name, left, y + 14, { font: "bold", width: width * 0.5 });
  for (const l of partyLines(i.customer)) yb = text(l, left, yb + 1, { color: MUTED, width: width * 0.5 });
  let yw = text(i.place, left + width * 0.55, y + 14, { width: width * 0.45 });
  yw = text(`${i.description} (${i.caseId})`, left + width * 0.55, yw + 1, { color: MUTED, width: width * 0.45 });
  y = Math.max(yb, yw) + 24;

  const charged = i.lines.some((l) => l.vatRate !== null);
  const cols = charged ? { d: 0.46, q: 0.12, u: 0.16, v: 0.1, n: 0.16 } : { d: 0.54, q: 0.13, u: 0.165, v: 0, n: 0.165 };
  const at = { q: left + width * cols.d, u: left + width * (cols.d + cols.q), v: left + width * (cols.d + cols.q + cols.u), n: right - width * cols.n };
  const head = () => {
    const o = { color: MUTED, size: 9 } as const;
    text("Description", left, y, { ...o, width: width * cols.d });
    text("Quantity", at.q, y, { ...o, width: width * cols.q, align: "right" });
    text("Unit price", at.u, y, { ...o, width: width * cols.u, align: "right" });
    if (charged) text("VAT", at.v, y, { ...o, width: width * cols.v, align: "right" });
    y = text("Amount", at.n, y, { ...o, width: width * cols.n, align: "right" }) + 6;
    rule(y, "#cbd2dc");
    y += 8;
  };
  const space = (needed: number, again = false) => {
    if (y + needed <= bottom) return;
    doc.addPage();
    y = 56;
    if (again) head();
  };
  head();
  for (const l of i.lines) {
    space(doc.font("body").fontSize(10).heightOfString(l.description, { width: width * cols.d - 12, lineGap: 2 }) + 16, true);
    const top = y;
    text(String(l.quantity), at.q, top, { width: width * cols.q, align: "right" });
    text(gbp.format(l.unitPrice), at.u, top, { width: width * cols.u, align: "right" });
    if (charged) text(l.vatRate === null ? "No VAT" : `${l.vatRate}%`, at.v, top, { width: width * cols.v, align: "right" });
    text(gbp.format(l.net), at.n, top, { width: width * cols.n, align: "right" });
    y = text(l.description, left, top, { width: width * cols.d - 12 }) + 7;
    rule(y);
    y += 8;
  }

  const sx = left + width * 0.55;
  const sw = width * 0.45;
  const sum = (k: string, v: number, strong = false) => {
    space(20);
    const o = { font: strong ? "bold" : "body", size: strong ? 12 : 10 } as const;
    text(k, sx, y, { ...o, width: sw * 0.6 });
    y = text(gbp.format(v), sx + sw * 0.5, y, { ...o, width: sw * 0.5, align: "right" }) + 5;
  };
  space(90);
  y += 4;
  if (charged) {
    sum("Subtotal", i.net);
    for (const b of totals(i.lines).breakdown) sum(`VAT at ${b.rate}% on ${gbp.format(toPounds(b.net))}`, toPounds(b.vat));
  }
  sum("Total", i.amount, true);
  for (const p of i.payments) sum(`Paid ${day(p.paidOn)}${p.reference ? `, ref ${p.reference}` : ""}`, -p.amount);
  if (i.payments.length) sum("Left to pay", Math.max(0, Math.round((i.amount - i.paidAmount) * 100) / 100), true);

  const block = (title: string, body: string) => {
    space(doc.font("body").fontSize(10).heightOfString(body, { width, lineGap: 2 }) + 34);
    y = text(title, left, y + 14, { color: MUTED, size: 9 });
    y = text(body, left, y + 2);
  };
  if (i.supplier.paymentDetails) block("How to pay", `${i.supplier.paymentDetails}\nUse ${i.number} as the reference.`);
  if (i.notes) block("Notes", i.notes);

  const pages = doc.bufferedPageRange();
  for (let p = 0; p < pages.count; p++) {
    doc.switchToPage(p);
    // Writing below the bottom margin would otherwise start another page.
    doc.page.margins.bottom = 0;
    text(`${i.number}, page ${p + 1} of ${pages.count}. Made with PropertyOS${charged ? "" : i.supplier.vatNumber ? "" : ". No VAT is charged on this invoice"}.`, left, doc.page.height - 44, { color: MUTED, size: 8 });
  }
  doc.end();
  return done;
}
