"use client";

import clsx from "clsx";
import { ChevronDown, CircleCheck, MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, StatusLabel } from "@/components/ui/status";
import { CaseFormModal } from "@/features/maintenance/case-form";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { formatDate, money, plural } from "@/lib/format";
import { inspectionFor, isReviewed, type Finding } from "@/lib/intelligence";
import { caseCost, isOpen } from "@/lib/selectors";

export function RulesNote() {
  return (
    <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm">
      <span className="font-semibold text-ink">Based on your records.</span> These come from fixed rules that count repeat problems, ages and costs. They point out patterns to check. They cannot say what is wrong with a building, and they do not replace a qualified
      professional.
    </p>
  );
}

/** One pattern, with the cases behind it and what to do about it. */
export function FindingCard({ finding: f }: { finding: Finding }) {
  const s = useWorkspace();
  const actions = useActions();
  const canWork = useCan("work");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const reviewed = isReviewed(s, f);
  const inspection = inspectionFor(s, f);
  const cases = f.caseIds.flatMap((x) => s.cases.find((c) => c.id === x) ?? []);

  return (
    <article aria-label={f.title} className={clsx("rounded-lg border border-line shadow-raise", reviewed ? "bg-canvas" : "bg-surface")}>
      <div className="px-4 pt-4 pb-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-medium text-muted">{f.kind}</span>
          {reviewed ? <Badge>Reviewed</Badge> : <Badge tone={f.strong ? "warn" : "neutral"}>{f.strong ? "Clear pattern" : "Early sign"}</Badge>}
        </div>
        <div className="mt-1.5 gap-x-8 gap-y-3 md:flex md:items-start md:justify-between">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">{f.title}</h3>
            <p className="mt-1 max-w-[64ch] text-sm leading-relaxed">{f.detail}</p>
          </div>
          <dl className="mt-3 flex shrink-0 gap-6 md:mt-0">
            {f.figures.map((x) => (
              <div key={x.label}>
                <dt className="text-[13px] text-muted">{x.label}</dt>
                <dd className="mt-0.5 text-lg leading-6 font-semibold text-ink tabular-nums">{x.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="mt-3 flex max-w-[72ch] gap-2 text-sm text-ink">
          <MessageCircleQuestion className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          {f.ask}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {inspection ? (
            <ButtonLink href={`/app/maintenance/${inspection.id}`} size="sm">
              <CircleCheck className="size-4 text-ok-mark" aria-hidden />
              View inspection {inspection.id}
            </ButtonLink>
          ) : canWork ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              Request an inspection
            </Button>
          ) : null}
          {canWork ? (
            <Button size="sm" onClick={() => void actions.toggleFinding(f.id)}>
              {reviewed ? "Move back to review" : "Mark as reviewed"}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" className="max-sm:-ml-3" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            {open ? "Hide" : "Show"} {plural(cases.length, "case")}
            <ChevronDown className={clsx("size-4 transition-transform duration-100", open && "rotate-180")} aria-hidden />
          </Button>
        </div>
      </div>
      {open ? (
        <ul id={id} className="divide-y divide-line border-t border-line">
          {cases.map((c) => {
            const cost = caseCost(s, c);
            return (
              <li key={c.id}>
                <Link href={`/app/maintenance/${c.id}`} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{c.title}</span>
                    <span className="block text-[13px] text-muted">
                      Reported {formatDate(c.reportedAt)}, {c.area.toLowerCase()}
                    </span>
                  </span>
                  {isOpen(c) ? <StatusLabel status={c.status} className="shrink-0 text-[13px]" /> : <span className="shrink-0 font-medium text-ink tabular-nums">{cost === undefined ? "No invoice yet" : money(cost)}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {creating ? (
        <CaseFormModal
          draft={{
            propertyId: f.propertyId,
            title: `Inspection: ${f.title.charAt(0).toLowerCase()}${f.title.slice(1)}`.slice(0, 80),
            description: `${f.ask}\n\nBackground: ${f.detail} See ${f.caseIds.join(", ")}.`,
            category: f.category,
            area: f.area,
            priority: f.strong ? "High" : "Medium",
            fromFinding: f.id,
          }}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </article>
  );
}
