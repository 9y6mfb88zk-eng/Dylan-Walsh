"use client";

import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { ChoiceMenu } from "@/components/ui/menu";
import { PriorityLabel, StatusLabel } from "@/components/ui/status";
import { useActions, useDemo } from "@/lib/demo-context";
import { TRADE_FOR } from "@/lib/triage";
import { CASE_STATUSES, PRIORITIES, type MaintenanceCase } from "@/lib/types";

const inline = "inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 -mx-2 text-sm text-ink hover:bg-sunken aria-expanded:bg-sunken";
const boxed = "inline-flex h-10 items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-canvas sm:h-9";

export function StatusControl({ item, box }: { item: MaintenanceCase; box?: boolean }) {
  const actions = useActions();
  return (
    <ChoiceMenu
      label={`Status: ${item.status}. Change status`}
      value={item.status}
      choices={CASE_STATUSES.map((s) => ({ value: s, label: <StatusLabel status={s} /> }))}
      onSelect={(s) => actions.setStatus(item.id, s)}
      className={box ? boxed : inline}
    >
      <StatusLabel status={item.status} />
      <ChevronDown className={clsx("size-3.5 text-muted", !box && "opacity-60")} aria-hidden />
    </ChoiceMenu>
  );
}

export function PriorityControl({ item }: { item: MaintenanceCase }) {
  const actions = useActions();
  return (
    <ChoiceMenu
      label={`Priority: ${item.priority}. Change priority`}
      value={item.priority}
      choices={PRIORITIES.map((s) => ({ value: s, label: <PriorityLabel priority={s} /> }))}
      onSelect={(s) => actions.setPriority(item.id, s)}
      className={inline}
    >
      <PriorityLabel priority={item.priority} />
      <ChevronDown className="size-3.5 text-muted opacity-60" aria-hidden />
    </ChoiceMenu>
  );
}

/** Contractors whose trade fits the case, then everyone else. */
export function useRankedContractors(item: MaintenanceCase) {
  const { contractors } = useDemo();
  const trade = TRADE_FOR[item.category];
  return [...contractors].sort((a, b) => Number(b.trade === trade) - Number(a.trade === trade) || a.company.localeCompare(b.company));
}

export function ContractorControl({ item }: { item: MaintenanceCase }) {
  const actions = useActions();
  const contractors = useRankedContractors(item);
  const current = contractors.find((c) => c.id === item.contractorId);
  return (
    <ChoiceMenu
      label={current ? `Contractor: ${current.company}. Change contractor` : "Assign a contractor"}
      value={item.contractorId ?? ""}
      choices={[
        ...contractors.map((c) => ({ value: c.id, label: c.company, detail: `${c.trade}, ${c.status.toLowerCase()}` })),
        ...(current ? [{ value: "", label: "Remove contractor" }] : []),
      ]}
      onSelect={(id) => actions.assign(item.id, id || undefined)}
      className={clsx(inline, "text-left")}
    >
      <span className={current ? "" : "text-accent"}>{current?.company ?? "Assign contractor"}</span>
      <ChevronDown className="size-3.5 shrink-0 text-muted opacity-60" aria-hidden />
    </ChoiceMenu>
  );
}
