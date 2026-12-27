import { CircleCheck, CircleHelp, Phone, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { PriorityLabel } from "@/components/ui/status";
import type { TriageResult } from "@/lib/triage";

const Cell = ({ label, children, className }: { label: string; children: ReactNode; className?: string }) => (
  <div className={`px-4 py-3 ${className ?? ""}`}>
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold text-ink">{children}</dd>
  </div>
);

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <div>
    <h3 className="text-sm font-semibold">{title}</h3>
    {children}
  </div>
);

/** Everything the simulated analysis found. Used by the coordinator and inside a case. */
export function TriageDetails({ result: r, children }: { result: TriageResult; children?: ReactNode }) {
  return (
    <>
      <dl className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4 [&>*]:bg-surface">
        <Cell label="Identified problem" className="col-span-2 lg:col-span-1">
          {r.problem}
        </Cell>
        <Cell label="Suggested category">{r.category}</Cell>
        <Cell label="Potential urgency">
          <PriorityLabel priority={r.priority} />
        </Cell>
        <Cell label="Recommended trade" className="col-span-2 lg:col-span-1">
          {r.trade}
          {r.alsoConsider ? <span className="block text-[13px] font-normal text-muted">Also consider: {r.alsoConsider.toLowerCase()}</span> : null}
        </Cell>
      </dl>
      <div className="space-y-5 border-t border-line px-4 py-4 text-sm">
        {r.emergencyNote ? (
          <p className="flex gap-2.5 rounded-md bg-warn-tint px-3 py-2.5 text-warn">
            <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
            {r.emergencyNote}
          </p>
        ) : null}
        <Section title="Suggested next action">
          <p className="mt-1.5 rounded-md bg-accent-tint px-3 py-2.5 font-medium text-ink">{r.nextAction}</p>
          <ol start={2} className="mt-2 list-decimal space-y-1 pl-4.5 marker:text-muted">
            {r.nextSteps.slice(1).map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </Section>
        <p className="max-w-[68ch] leading-relaxed">
          {r.summary} <span className="text-muted">Urgency: {r.priorityReason}</span>
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          <Section title="Safety considerations">
            {r.safety.length ? (
              <ul className="mt-1.5 space-y-2">
                {r.safety.map((t) => (
                  <li key={t} className="flex gap-2">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warn-mark" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5">No prompts matched this wording. That does not mean there is no risk.</p>
            )}
            <p className="mt-2 text-[13px] text-muted">These are general prompts, not a safety assessment. A qualified person should decide. In an emergency call 999.</p>
          </Section>
          <Section title="Missing information">
            {r.emergency ? (
              <p className="mt-1.5">Leave this until the emergency service has been contacted.</p>
            ) : r.missing.length ? (
              <ul className="mt-1.5 space-y-1.5">
                {r.missing.map((m) => (
                  <li key={m.label} className="flex gap-2">
                    <CircleHelp className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                    {m.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 flex gap-2">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok-mark" aria-hidden />
                The report covers the usual details.
              </p>
            )}
          </Section>
        </div>
        {children}
      </div>
    </>
  );
}
