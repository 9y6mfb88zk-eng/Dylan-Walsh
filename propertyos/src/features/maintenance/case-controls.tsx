"use client";

import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { ChoiceMenu } from "@/components/ui/menu";
import { PriorityLabel, StatusLabel } from "@/components/ui/status";
import { rankContractors } from "@/lib/contractors";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { plural } from "@/lib/format";
import { contractorOf } from "@/lib/selectors";
import { CASE_STATUSES, PRIORITIES, type MaintenanceCase } from "@/lib/types";

const inline = "inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 -mx-2 text-sm text-ink hover:bg-sunken aria-expanded:bg-sunken";
const boxed = "inline-flex h-10 items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-canvas sm:h-9";

export function StatusControl({ item, box }: { item: MaintenanceCase; box?: boolean }) {
  const actions = useActions();
  if (!useCan("work")) return <StatusLabel status={item.status} />;
  return (
    <ChoiceMenu
      label={`Status: ${item.status}. Change status`}
      value={item.status}
      choices={CASE_STATUSES.map((s) => ({ value: s, label: <StatusLabel status={s} /> }))}
      onSelect={(s) => void actions.setStatus(item.id, s)}
      className={box ? boxed : inline}
    >
      <StatusLabel status={item.status} />
      <ChevronDown className={clsx("size-3.5 text-muted", !box && "opacity-60")} aria-hidden />
    </ChoiceMenu>
  );
}

export function PriorityControl({ item }: { item: MaintenanceCase }) {
  const actions = useActions();
  if (!useCan("work")) return <PriorityLabel priority={item.priority} />;
  return (
    <ChoiceMenu
      label={`Priority: ${item.priority}. Change priority`}
      value={item.priority}
      choices={PRIORITIES.map((s) => ({ value: s, label: <PriorityLabel priority={s} /> }))}
      onSelect={(s) => void actions.setPriority(item.id, s)}
      className={inline}
    >
      <PriorityLabel priority={item.priority} />
      <ChevronDown className="size-3.5 text-muted opacity-60" aria-hidden />
    </ChoiceMenu>
  );
}

/** Contractors with the best fit first. See `rankContractors` for how they are ordered. */
export function useRankedContractors(item: MaintenanceCase) {
  return rankContractors(useWorkspace(), item);
}

export function ContractorControl({ item }: { item: MaintenanceCase }) {
  const actions = useActions();
  const ranked = useRankedContractors(item);
  const current = contractorOf(useWorkspace(), item.contractorId);
  if (!useCan("work")) return <span>{current?.company ?? "Nobody yet"}</span>;
  return (
    <ChoiceMenu
      label={current ? `Contractor: ${current.company}. Change contractor` : "Assign a contractor"}
      value={item.contractorId ?? ""}
      choices={[
        ...ranked.map(({ contractor: c, jobsHere }) => ({ value: c.id, label: c.company, detail: `${c.trade}, ${c.status.toLowerCase()}${jobsHere ? `, ${plural(jobsHere, "job")} here` : ""}` })),
        ...(current ? [{ value: "", label: "Remove contractor" }] : []),
      ]}
      onSelect={(id) => void actions.assign(item.id, id || undefined)}
      className={clsx(inline, "text-left")}
    >
      <span className={current ? "" : "text-accent"}>{current?.company ?? "Assign contractor"}</span>
      <ChevronDown className="size-3.5 shrink-0 text-muted opacity-60" aria-hidden />
    </ChoiceMenu>
  );
}
