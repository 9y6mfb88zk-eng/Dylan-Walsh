import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import nodemailer, { type Transporter } from "nodemailer";
import { db, type Tx } from "./db";
import { emailReady, env, isProduction } from "./env";
import { emailOutbox } from "./schema";

export interface Mail {
  /** Which template, for the delivery record. */
  template: string;
  subject: string;
  heading: string;
  lines: string[];
  button?: { label: string; href: string };
  /** Small print under the button. */
  note?: string;
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const absolute = (href: string) => (href.startsWith("/") ? env().APP_URL + href : href);

export function render(mail: Mail) {
  const href = mail.button && absolute(mail.button.href);
  const p = (t: string, style = "") => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#3d485a;${style}">${esc(t).replace(/\n/g, "<br>")}</p>`;
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(mail.subject)}</title></head>
<body style="margin:0;background:#f5f6f8;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f8"><tr><td align="center" style="padding:28px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#ffffff;border:1px solid #e2e6ec;border-radius:12px;overflow:hidden">
<tr><td style="background:#0f1b2f;padding:18px 28px;font-size:18px;font-weight:600;color:#ffffff">PropertyOS</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#141d2e">${esc(mail.heading)}</h1>
${mail.lines.map((l) => p(l)).join("\n")}
${href ? `<p style="margin:22px 0"><a href="${esc(href)}" style="display:inline-block;background:#2a5bd7;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:12px 20px;border-radius:6px">${esc(mail.button!.label)}</a></p>
<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#5f6b7d">If the button does not work, copy this address into your browser:<br><a href="${esc(href)}" style="color:#2a5bd7;word-break:break-all">${esc(href)}</a></p>` : ""}
${mail.note ? p(mail.note, "font-size:13px;color:#5f6b7d;margin-bottom:0") : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [mail.heading, ...mail.lines, ...(href ? [`${mail.button!.label}: ${href}`] : []), ...(mail.note ? [mail.note] : [])].join("\n\n");
  return { html, text };
}

let transport: Transporter | undefined;
const send = (to: string, subject: string, html: string, text: string) => {
  transport ??= nodemailer.createTransport({ url: env().SMTP_URL, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 } as never);
  return transport.sendMail({ from: env().EMAIL_FROM, to, subject, html, text, ...(env().SUPPORT_EMAIL ? { replyTo: env().SUPPORT_EMAIL } : {}) });
};

const reason = (e: unknown) => String((e as Error)?.message ?? e).split("\n")[0].slice(0, 300);

/**
 * Sends an email that carries a private link. The link is never written to the database or the logs,
 * except in development without an email provider, where it is printed so you can carry on.
 * Returns false when it was not sent, so the caller can say so.
 */
export async function sendPrivate(to: string, mail: Mail, orgId?: string): Promise<boolean> {
  const row = { orgId, recipient: to, template: mail.template, subject: mail.subject, attempts: 1 };
  if (!emailReady()) {
    if (!isProduction) console.log(`\n[email not set up] ${mail.subject}\n  ${mail.button && absolute(mail.button.href)}\n`);
    await db.insert(emailOutbox).values({ ...row, status: "not_configured" });
    return false;
  }
  const { html, text } = render(mail);
  try {
    await send(to, mail.subject, html, text);
    await db.insert(emailOutbox).values({ ...row, status: "sent", sentAt: new Date().toISOString() });
    return true;
  } catch (e) {
    await db.insert(emailOutbox).values({ ...row, status: "failed", lastError: reason(e) });
    return false;
  }
}

/** Adds an email to the outbox as part of a change, so it is only sent if the change is saved. */
export async function queueEmail(tx: Tx, orgId: string, to: string, mail: Mail) {
  const { html, text } = render(mail);
  const [row] = await tx
    .insert(emailOutbox)
    .values({ orgId, recipient: to, template: mail.template, subject: mail.subject, html, body: text, status: emailReady() ? "queued" : "not_configured" })
    .returning({ id: emailOutbox.id });
  return row.id;
}

const MAX_ATTEMPTS = 5;

/** Sends queued emails. With no ids it retries anything that has failed or been left behind. */
export async function flushEmails(ids?: string[]) {
  if (!emailReady() || ids?.length === 0) return { sent: 0, failed: 0 };
  const due = ids
    ? and(inArray(emailOutbox.id, ids), eq(emailOutbox.status, "queued"))
    : and(inArray(emailOutbox.status, ["queued", "failed"]), lt(emailOutbox.attempts, MAX_ATTEMPTS), sql`${emailOutbox.html} is not null`, sql`${emailOutbox.createdAt} > now() - interval '3 days'`);
  const rows = await db.select().from(emailOutbox).where(due).limit(200);
  let sent = 0;
  for (const m of rows) {
    // Claim the row first, so two processes never send the same message.
    const [mine] = await db.update(emailOutbox).set({ attempts: m.attempts + 1, status: "failed", lastError: "Sending was interrupted" }).where(and(eq(emailOutbox.id, m.id), eq(emailOutbox.attempts, m.attempts))).returning({ id: emailOutbox.id });
    if (!mine) continue;
    try {
      await send(m.recipient, m.subject, m.html!, m.body!);
      await db.update(emailOutbox).set({ status: "sent", sentAt: new Date().toISOString(), lastError: null }).where(eq(emailOutbox.id, m.id));
      sent += 1;
    } catch (e) {
      await db.update(emailOutbox).set({ status: "failed", lastError: reason(e) }).where(eq(emailOutbox.id, m.id));
    }
  }
  return { sent, failed: rows.length - sent };
}
