import type { ReactNode } from "react";
import { LEGAL } from "@/config/legal";
import { formatDate, fromDateInput } from "@/lib/format";
import { env } from "@/server/env";

/** Something the business has to supply before launch. Shown on the page on purpose. */
export const Missing = ({ children }: { children: ReactNode }) => <mark className="rounded-sm bg-warn-tint px-1 py-0.5 text-warn">[{children} to be added]</mark>;

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-5 py-14 lg:py-20">
      {env().LEGAL_REVIEWED ? null : (
        <p role="note" className="mb-8 rounded-lg bg-warn-tint px-4 py-3 text-sm text-ink">
          Draft. This page describes how PropertyOS works, but a solicitor has not reviewed it yet. It must be reviewed and completed before the service is offered to the public.
        </p>
      )}
      <h1 className="text-4xl font-semibold tracking-[-0.025em]">{title}</h1>
      <p className="mt-4 text-[17px] leading-relaxed">{intro}</p>
      <p className="mt-2 text-sm text-muted">Last changed {formatDate(fromDateInput(LEGAL.updated))}</p>
      <div className="mt-10 space-y-9 text-[15px] leading-relaxed [&_a]:text-accent [&_a]:underline [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:my-1.5 [&_p]:my-2.5 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </article>
  );
}

export function Company() {
  const e = env();
  return (
    <>
      {e.COMPANY_NAME ?? <Missing>Company name</Missing>}
      {e.COMPANY_NUMBER ? `, company number ${e.COMPANY_NUMBER}` : null}, {e.COMPANY_ADDRESS ?? <Missing>registered address</Missing>}
    </>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div role="region" aria-label={head.join(", ")} tabIndex={0} className="my-4 overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="bg-canvas text-[13px] text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i} className="align-top">
              {r.map((c, n) => (
                <td key={n} className="px-4 py-3">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
