"use client";

import { Mail, MapPin, Pencil, Phone, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FilterSelect, SearchInput } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { ContractorBadge, StatusLabel } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useDemo } from "@/lib/demo-context";
import { formatDate, money, plural } from "@/lib/format";
import { byNewest, jobsFor, propertyOf } from "@/lib/selectors";
import { CONTRACTOR_STATUSES, TRADES, type Contractor, type MaintenanceCase } from "@/lib/types";
import { ContractorFormModal } from "./contractor-form";

export function ContractorsView() {
  const s = useDemo();
  const router = useRouter();
  const openId = useSearchParams().get("open");
  const [query, setQuery] = useState("");
  const [trade, setTrade] = useState("");
  const [status, setStatus] = useState("");
  const [form, setForm] = useState<{ contractor?: Contractor } | null>(null);

  const rows = s.contractors.filter((c) => {
    if (trade && c.trade !== trade) return false;
    if (status && c.status !== status) return false;
    const text = `${c.name} ${c.company} ${c.trade} ${c.area} ${c.phone} ${c.email}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
  });
  const clear = () => {
    setQuery("");
    setTrade("");
    setStatus("");
  };
  const show = (id: string) => router.push(`/app/contractors?open=${id}`, { scroll: false });
  const hide = () => router.push("/app/contractors", { scroll: false });
  const selected = form ? undefined : s.contractors.find((c) => c.id === openId);

  return (
    <>
      <PageHeader
        title="Contractors"
        description={`${plural(s.contractors.length, "contractor")}, ${s.contractors.filter((c) => c.status === "Available").length} available for new work.`}
        actions={
          <Button variant="primary" onClick={() => setForm({})}>
            <Plus className="size-4" aria-hidden />
            Add contractor
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, trade or area" className="w-full sm:w-72" />
        <FilterSelect label="Trade" all="Any trade" value={trade} options={TRADES} onChange={setTrade} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect label="Status" all="Any status" value={status} options={CONTRACTOR_STATUSES} onChange={setStatus} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        {query || trade || status ? (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        ) : null}
      </div>

      <Panel className="overflow-hidden">
        {rows.length ? (
          <Table label="Contractors" className="[&_th]:border-t-0">
            <thead className="hidden md:table-header-group">
              <tr>
                <Th>Contractor</Th>
                <Th>Trade</Th>
                <Th>Contact</Th>
                <Th className="hidden xl:table-cell">Service area</Th>
                <Th className="hidden text-right lg:table-cell">Previous jobs</Th>
                <Th className="hidden text-right lg:table-cell">Active</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <Tbody>
              {rows.map((c) => {
                const jobs = jobsFor(s, c);
                return (
                  <tr key={c.id} className="cursor-pointer hover:bg-canvas" onClick={() => show(c.id)}>
                    <Td>
                      <div className="flex items-start gap-3 md:items-center">
                        <Avatar name={c.name} />
                        <div className="min-w-0">
                          <button
                            type="button"
                            className="text-left font-medium text-ink hover:text-accent hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              show(c.id);
                            }}
                          >
                            {c.name}
                          </button>
                          <p className="text-[13px] text-muted">{c.company}</p>
                          <p className="mt-1 text-[13px] md:hidden">
                            {c.trade}, {c.phone}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">{c.trade}</Td>
                    <Td className="hidden md:table-cell">
                      <span className="whitespace-nowrap text-ink">{c.phone}</span>
                      <span className="block text-[13px] text-muted">{c.email || "No email"}</span>
                    </Td>
                    <Td className="hidden xl:table-cell">{c.area}</Td>
                    <Td className="hidden text-right tabular-nums lg:table-cell">{jobs.completed.length}</Td>
                    <Td className="hidden text-right tabular-nums lg:table-cell">{jobs.active.length}</Td>
                    <Td className="text-right md:text-left">
                      <ContractorBadge status={c.status} />
                    </Td>
                  </tr>
                );
              })}
            </Tbody>
          </Table>
        ) : (
          <EmptyState icon={SearchX} title="No contractors match" body="Try another trade, or clear the filters to see everyone." action={<Button onClick={clear}>Clear filters</Button>} />
        )}
      </Panel>

      {selected ? <ContractorPanel key={selected.id} contractor={selected} onClose={hide} onEdit={() => setForm({ contractor: selected })} /> : null}
      {form ? <ContractorFormModal contractor={form.contractor} onClose={() => setForm(null)} onSaved={() => !form.contractor && clear()} /> : null}
    </>
  );
}

function ContractorPanel({ contractor: c, onClose, onEdit }: { contractor: Contractor; onClose: () => void; onEdit: () => void }) {
  const s = useDemo();
  const jobs = jobsFor(s, c);
  const billed = s.invoices.filter((i) => i.contractorId === c.id).reduce((t, i) => t + i.amount, 0);
  return (
    <Modal
      side
      title={c.name}
      description={c.company}
      onClose={onClose}
      footer={
        <Button onClick={onEdit}>
          <Pencil className="size-4" aria-hidden />
          Edit details
        </Button>
      }
    >
      <div className="flex items-center gap-2 text-sm">
        <ContractorBadge status={c.status} />
        <span>{c.trade}</span>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        <li className="flex items-center gap-2.5">
          <Phone className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
          <span className="text-ink">{c.phone}</span>
        </li>
        <li className="flex items-center gap-2.5">
          <Mail className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 truncate text-ink">{c.email || "No email added"}</span>
        </li>
        <li className="flex items-center gap-2.5">
          <MapPin className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
          <span className="text-ink">{c.area}</span>
        </li>
      </ul>
      <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line [&>*]:bg-surface [&>*]:px-3 [&>*]:py-2.5">
        <div>
          <dt className="text-xs text-muted">Active jobs</dt>
          <dd className="mt-0.5 font-semibold text-ink">{jobs.active.length}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Previous jobs</dt>
          <dd className="mt-0.5 font-semibold text-ink">{jobs.completed.length}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Billed</dt>
          <dd className="mt-0.5 font-semibold text-ink">{money(billed)}</dd>
        </div>
      </dl>
      <Jobs title="Active jobs" rows={jobs.active} empty="Nothing assigned at the moment." />
      <Jobs title="Previous jobs" rows={jobs.completed} empty="No completed jobs yet." />
    </Modal>
  );
}

function Jobs({ title, rows, empty }: { title: string; rows: MaintenanceCase[]; empty: string }) {
  const s = useDemo();
  return (
    <section className="mt-6">
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length ? (
        <ul className="mt-1.5 divide-y divide-line">
          {[...rows].sort(byNewest).map((c) => (
            <li key={c.id} className="py-2.5 text-sm">
              <Link href={`/app/maintenance/${c.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                {c.title}
              </Link>
              <div className="mt-0.5 flex justify-between gap-3 text-[13px] text-muted">
                <span className="truncate">{propertyOf(s, c.propertyId)?.address}</span>
                {c.status === "Completed" ? <span>{formatDate(c.completedAt ?? c.reportedAt)}</span> : <StatusLabel status={c.status} />}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-muted">{empty}</p>
      )}
    </section>
  );
}
