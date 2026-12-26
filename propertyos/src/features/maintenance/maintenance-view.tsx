"use client";

import clsx from "clsx";
import { ArrowDown, ArrowUp, Columns3, List, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { FilterSelect, SearchInput, Segmented } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { PaymentBadge, PriorityIcon, PriorityLabel, StatusIcon, StatusLabel } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useActions, useDemo } from "@/lib/demo-context";
import { formatDate, money, plural, relativeDay } from "@/lib/format";
import { byNewest, byPriority, caseCost, contractorOf, fullAddress, isOpen, paymentStage, propertyOf } from "@/lib/selectors";
import { CASE_STATUSES, CATEGORIES, PRIORITIES, type CaseStatus, type MaintenanceCase } from "@/lib/types";
import { StatusControl } from "./case-controls";
import { CaseFormModal } from "./case-form";

type Scope = "open" | "completed" | "all";
type SortKey = "priority" | "reported" | "cost" | "status";

export function MaintenanceView() {
  const params = useSearchParams();
  // Links into this page carry filters, so remount when they change.
  return <Cases key={params.toString()} params={params} />;
}

function Cases({ params }: { params: URLSearchParams }) {
  const s = useDemo();
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<"list" | "board">("list");
  const [scope, setScope] = useState<Scope>(params.get("status") === "Completed" ? "completed" : "open");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [priority, setPriority] = useState(params.get("priority") ?? "");
  const [category, setCategory] = useState("");
  const [propertyId, setPropertyId] = useState(params.get("property") ?? "");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "priority", desc: false });

  const filtered = Boolean(query || status || priority || category || propertyId);
  const clear = () => {
    setQuery("");
    setStatus("");
    setPriority("");
    setCategory("");
    setPropertyId("");
  };

  const matching = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return s.cases.filter((c) => {
      if (status && c.status !== status) return false;
      if (priority && c.priority !== priority) return false;
      if (category && c.category !== category) return false;
      if (propertyId && c.propertyId !== propertyId) return false;
      const text = `${c.id} ${c.title} ${c.description} ${fullAddress(propertyOf(s, c.propertyId))} ${contractorOf(s, c.contractorId)?.company ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [s, query, status, priority, category, propertyId]);

  const counts = { open: matching.filter(isOpen).length, completed: matching.filter((c) => !isOpen(c)).length, all: matching.length };

  const rows = useMemo(() => {
    const list = matching.filter((c) => (scope === "all" ? true : scope === "open" ? isOpen(c) : !isOpen(c)));
    const cost = (c: MaintenanceCase) => caseCost(s, c) ?? c.estimate ?? 0;
    const compare = {
      priority: byPriority,
      reported: (a: MaintenanceCase, b: MaintenanceCase) => -byNewest(a, b),
      cost: (a: MaintenanceCase, b: MaintenanceCase) => cost(a) - cost(b),
      status: (a: MaintenanceCase, b: MaintenanceCase) => CASE_STATUSES.indexOf(a.status) - CASE_STATUSES.indexOf(b.status) || byPriority(a, b),
    }[sort.key];
    return list.sort((a, b) => (sort.desc ? -1 : 1) * compare(a, b));
  }, [s, matching, scope, sort]);

  const chooseStatus = (v: string) => {
    setStatus(v);
    if (v === "Completed" && scope === "open") setScope("completed");
    if (v && v !== "Completed" && scope === "completed") setScope("open");
  };

  return (
    <>
      <PageHeader
        title="Maintenance"
        description={`${plural(s.cases.filter(isOpen).length, "open case")} across your portfolio.`}
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden />
            New case
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search cases" className="w-full sm:w-64" />
        <FilterSelect label="Status" all="Any status" value={status} options={CASE_STATUSES} onChange={chooseStatus} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect label="Priority" all="Any priority" value={priority} options={PRIORITIES} onChange={setPriority} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect label="Category" all="Any category" value={category} options={CATEGORIES} onChange={setCategory} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect
          label="Property"
          all="Any property"
          value={propertyId}
          options={s.properties.map((p) => ({ value: p.id, label: p.address }))}
          onChange={setPropertyId}
          className="grow basis-[45%] sm:max-w-44 sm:grow-0 sm:basis-auto"
        />
        {filtered ? (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        ) : null}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {view === "list" ? (
          <Segmented
            label="Case scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "open", label: <Count label="Open" n={counts.open} /> },
              { value: "completed", label: <Count label="Completed" n={counts.completed} /> },
              { value: "all", label: <Count label="All" n={counts.all} /> },
            ]}
          />
        ) : (
          <p className="text-[13px] text-muted">Drag a card to change its status, or use the menu on the card.</p>
        )}
        <Segmented
          label="Layout"
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: <><List className="size-4" /> List</> },
            { value: "board", label: <><Columns3 className="size-4" /> Board</> },
          ]}
        />
      </div>

      {view === "board" ? (
        <Board cases={matching} />
      ) : (
        <Panel className="overflow-hidden">
          {rows.length ? (
            <CaseTable rows={rows} sort={sort} onSort={(key) => setSort((x) => ({ key, desc: x.key === key ? !x.desc : key === "reported" || key === "cost" }))} />
          ) : (
            <EmptyState
              icon={SearchX}
              title="No cases match"
              body={filtered ? "Try removing a filter or searching for something else." : "Cases appear here when a tenant reports a problem or you create one."}
              action={filtered ? <Button onClick={clear}>Clear filters</Button> : <Button onClick={() => setCreating(true)}>New case</Button>}
            />
          )}
        </Panel>
      )}
      {creating ? <CaseFormModal draft={{ propertyId }} onClose={() => setCreating(false)} /> : null}
    </>
  );
}

const Count = ({ label, n }: { label: string; n: number }) => (
  <>
    {label}
    <span className="text-muted tabular-nums">{n}</span>
  </>
);

function SortTh({ label, k, sort, onSort, className }: { label: string; k: SortKey; sort: { key: SortKey; desc: boolean }; onSort: (k: SortKey) => void; className?: string }) {
  const on = sort.key === k;
  const Icon = sort.desc ? ArrowDown : ArrowUp;
  return (
    <Th className={className} aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined}>
      <button type="button" onClick={() => onSort(k)} className={clsx("inline-flex items-center gap-1 rounded-sm hover:text-ink", on && "text-ink", className?.includes("text-right") && "flex-row-reverse")}>
        {label}
        <Icon className={clsx("size-3", !on && "invisible")} aria-hidden />
      </button>
    </Th>
  );
}

function CaseTable({ rows, sort, onSort }: { rows: MaintenanceCase[]; sort: { key: SortKey; desc: boolean }; onSort: (k: SortKey) => void }) {
  const s = useDemo();
  const router = useRouter();
  return (
    <Table label="Maintenance cases" className="[&_th]:border-t-0">
      <thead className="hidden md:table-header-group">
        <tr>
          <SortTh label="Case" k="priority" sort={sort} onSort={onSort} />
          <SortTh label="Status" k="status" sort={sort} onSort={onSort} />
          <Th className="hidden lg:table-cell">Property</Th>
          <Th className="hidden xl:table-cell">Contractor</Th>
          <SortTh label="Reported" k="reported" sort={sort} onSort={onSort} className="hidden lg:table-cell" />
          <SortTh label="Cost" k="cost" sort={sort} onSort={onSort} className="text-right" />
        </tr>
      </thead>
      <Tbody>
        {rows.map((c) => {
          const p = propertyOf(s, c.propertyId);
          const contractor = contractorOf(s, c.contractorId);
          const cost = caseCost(s, c);
          const payment = paymentStage(s, c);
          return (
            <tr key={c.id} className="cursor-pointer hover:bg-canvas" onClick={() => router.push(`/app/maintenance/${c.id}`)}>
              <Td className="w-full md:w-auto">
                <div className="flex items-start gap-3">
                  <PriorityIcon priority={c.priority} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/maintenance/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:text-accent hover:underline">
                      {c.title}
                    </Link>
                    <p className="mt-0.5 text-[13px] text-muted">
                      <span className="sr-only">{c.priority} priority. </span>
                      <span className="tabular-nums">{c.id}</span>
                      <span className="lg:hidden">, {p?.address}</span>
                      <span className="hidden lg:inline">, {c.category.toLowerCase()}</span>
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-3 text-[13px] md:hidden">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <StatusLabel status={c.status} />
                        {payment && payment !== "Paid" ? <PaymentBadge stage={payment} /> : null}
                      </span>
                      <span className="shrink-0 text-muted">{relativeDay(c.reportedAt, s.now)}</span>
                    </div>
                  </div>
                </div>
              </Td>
              <Td className="hidden md:table-cell">
                <StatusControl item={c} />
                {payment && payment !== "Paid" ? (
                  <span className="mt-0.5 block">
                    <PaymentBadge stage={payment} />
                  </span>
                ) : null}
              </Td>
              <Td className="hidden lg:table-cell">
                <span className="text-ink">{p?.address}</span>
                <span className="block text-[13px] text-muted">{p?.city}</span>
              </Td>
              <Td className="hidden xl:table-cell">{contractor ? contractor.company : <span className="text-muted">Not assigned</span>}</Td>
              <Td className="hidden whitespace-nowrap lg:table-cell">
                <span title={formatDate(c.reportedAt)}>{relativeDay(c.reportedAt, s.now)}</span>
              </Td>
              <Td className="hidden text-right whitespace-nowrap tabular-nums md:table-cell">
                {cost !== undefined ? (
                  <>
                    <span className="font-medium text-ink">{money(cost)}</span>
                    <span className="block text-xs text-muted">invoiced</span>
                  </>
                ) : c.estimate !== undefined ? (
                  <>
                    <span className="text-ink">{money(c.estimate)}</span>
                    <span className="block text-xs text-muted">estimate</span>
                  </>
                ) : (
                  <span className="text-muted">Not set</span>
                )}
              </Td>
            </tr>
          );
        })}
      </Tbody>
    </Table>
  );
}

function Board({ cases }: { cases: MaintenanceCase[] }) {
  const s = useDemo();
  const actions = useActions();
  const [dragging, setDragging] = useState<string>();
  const [over, setOver] = useState<CaseStatus>();

  return (
    <div className="scroll-slim -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8">
      {CASE_STATUSES.map((status) => {
        const all = cases.filter((c) => c.status === status).sort(status === "Completed" ? byNewest : byPriority);
        const shown = status === "Completed" ? all.slice(0, 6) : all;
        return (
          <section
            key={status}
            aria-label={`${status}, ${plural(all.length, "case")}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(undefined);
            }}
            onDrop={(e) => {
              e.preventDefault();
              actions.setStatus(e.dataTransfer.getData("text/plain"), status);
              setOver(undefined);
              setDragging(undefined);
            }}
            className={clsx("flex w-64 shrink-0 snap-start flex-col rounded-lg p-2 transition-colors duration-100", over === status && dragging ? "bg-accent-soft/60" : "bg-sunken")}
          >
            <h2 className="flex items-center gap-1.5 px-1.5 pt-1 pb-2.5 text-[13px] font-medium">
              <StatusIcon status={status} />
              {status}
              <span className="font-normal text-muted tabular-nums">{all.length}</span>
            </h2>
            <div className="min-h-24 space-y-2">
              {shown.map((c) => (
                <article
                  key={c.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", c.id);
                    setDragging(c.id);
                  }}
                  onDragEnd={() => {
                    setDragging(undefined);
                    setOver(undefined);
                  }}
                  className={clsx("cursor-grab rounded-md border border-line bg-surface p-3 shadow-raise active:cursor-grabbing", dragging === c.id && "opacity-50")}
                >
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span className="tabular-nums">{c.id}</span>
                    <PriorityLabel priority={c.priority} />
                  </div>
                  <Link href={`/app/maintenance/${c.id}`} draggable={false} className="mt-1.5 block text-sm leading-snug font-medium text-ink hover:text-accent hover:underline">
                    {c.title}
                  </Link>
                  <p className="mt-0.5 text-[13px] text-muted">{propertyOf(s, c.propertyId)?.address}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-line pt-1.5">
                    <StatusControl item={c} />
                    {c.status === "Completed" ? <PaymentBadge stage={paymentStage(s, c)!} /> : null}
                  </div>
                </article>
              ))}
              {all.length > shown.length ? <p className="px-1.5 py-1 text-[13px] text-muted">{all.length - shown.length} older cases are in the list view.</p> : null}
              {!all.length ? <p className="px-1.5 py-1 text-[13px] text-muted">No cases</p> : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
