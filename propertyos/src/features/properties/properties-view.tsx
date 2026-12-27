"use client";

import { Building2, LayoutGrid, List, Pencil, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PropertyPicture } from "@/components/brand/property-picture";
import { Button, IconButton } from "@/components/ui/button";
import { FilterBar } from "@/components/ui/filter-bar";
import { FilterSelect, Segmented } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { TenancyBadge } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useCan, useWorkspace } from "@/lib/workspace";
import { money, plural } from "@/lib/format";
import { isOpen } from "@/lib/selectors";
import { PROPERTY_TYPES, TENANCY_STATUSES, type Property } from "@/lib/types";
import { PropertyFormModal } from "./property-form";

export function PropertiesView() {
  const s = useWorkspace();
  const router = useRouter();
  const canManage = useCan("manage");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [query, setQuery] = useState("");
  const [tenancy, setTenancy] = useState("");
  const [type, setType] = useState("");
  const [city, setCity] = useState("");
  const [issues, setIssues] = useState("");
  const [form, setForm] = useState<{ property?: Property } | null>(null);

  const openCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of s.cases) if (isOpen(c)) m.set(c.propertyId, (m.get(c.propertyId) ?? 0) + 1);
    return (id: string) => m.get(id) ?? 0;
  }, [s.cases]);

  const cities = [...new Set(s.properties.map((p) => p.city))].sort();
  const rows = s.properties.filter((p) => {
    if (tenancy && p.tenancy !== tenancy) return false;
    if (type && p.type !== type) return false;
    if (city && p.city !== city) return false;
    if (issues && (issues === "open") !== openCount(p.id) > 0) return false;
    const text = `${p.address} ${p.city} ${p.postcode} ${p.type} ${p.tenants.map((t) => t.name).join(" ")}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
  });
  const clear = () => {
    setQuery("");
    setTenancy("");
    setType("");
    setCity("");
    setIssues("");
  };

  return (
    <>
      <PageHeader
        title="Properties"
        description={`${plural(s.properties.length, "property", "properties")}, ${s.properties.filter((p) => p.tenancy === "Vacant").length} vacant.`}
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => setForm({})}>
              <Plus className="size-4" aria-hidden />
              Add property
            </Button>
          ) : null
        }
      />
      <FilterBar
        query={query}
        onQuery={setQuery}
        placeholder="Search address or tenant"
        active={[tenancy, type, city, issues].filter(Boolean).length}
        onClear={clear}
        end={
        <Segmented
          label="Layout"
          className="ml-auto max-sm:hidden"
          value={view}
          onChange={setView}
          options={[
            { value: "grid", label: <LayoutGrid className="size-4" />, title: "Card layout" },
            { value: "table", label: <List className="size-4" />, title: "Table layout" },
          ]}
        />
        }
      >
        <FilterSelect label="Tenant status" all="Any tenant status" value={tenancy} options={TENANCY_STATUSES} onChange={setTenancy} />
        <FilterSelect label="Property type" all="Any type" value={type} options={PROPERTY_TYPES} onChange={setType} />
        <FilterSelect label="City" all="Any city" value={city} options={cities} onChange={setCity} />
        <FilterSelect
          label="Maintenance"
          all="Any maintenance"
          value={issues}
          options={[
            { value: "open", label: "Has open cases" },
            { value: "clear", label: "No open cases" },
          ]}
          onChange={setIssues}
        />
      </FilterBar>

      {!s.properties.length ? (
        <Panel>
          <EmptyState icon={Building2} title="No properties yet" body="Add your first property to start tracking its repairs, costs and certificates." action={canManage ? <Button variant="primary" onClick={() => setForm({})}>Add property</Button> : null} />
        </Panel>
      ) : !rows.length ? (
        <Panel>
          <EmptyState icon={SearchX} title="No properties match" body="Try removing a filter or searching for part of the address." action={<Button onClick={clear}>Clear filters</Button>} />
        </Panel>
      ) : view === "grid" ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.map((p) => {
            const open = openCount(p.id);
            return (
              <li key={p.id} className="group relative overflow-hidden rounded-lg border border-line bg-surface shadow-raise transition-colors duration-100 hover:border-navy-300">
                <PropertyPicture property={p} className="h-36 w-full" />
                <div className="px-4 pt-3.5 pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-[15px] font-semibold">
                        <Link href={`/app/properties/${p.id}`} className="after:absolute after:inset-0">
                          {p.address}
                        </Link>
                      </h2>
                      <p className="text-[13px] text-muted">
                        {p.city} {p.postcode}
                      </p>
                    </div>
                    <TenancyBadge status={p.tenancy} />
                  </div>
                  <p className="mt-3 text-sm">
                    {p.type}, {plural(p.bedrooms, "bedroom")}
                  </p>
                  <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
                    <p className="text-sm">
                      <span className="font-semibold text-ink">{money(p.rent)}</span>
                      <span className="text-muted"> a month</span>
                      <span className={open ? "block text-[13px] font-medium text-warn" : "block text-[13px] text-muted"}>{open ? plural(open, "open case") : "No open cases"}</span>
                    </p>
                    {canManage ? (
                      <IconButton label={`Edit ${p.address}`} className="z-10 -mr-1.5 -mb-1.5" onClick={() => setForm({ property: p })}>
                        <Pencil className="size-4" strokeWidth={1.75} />
                      </IconButton>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Panel className="overflow-hidden">
          <Table label="Properties" className="[&_th]:border-t-0">
            <thead>
              <tr>
                <Th>Property</Th>
                <Th className="hidden lg:table-cell">Type</Th>
                <Th className="hidden lg:table-cell">Bedrooms</Th>
                <Th className="hidden sm:table-cell">Tenant</Th>
                <Th className="hidden md:table-cell">Open cases</Th>
                <Th className="text-right">Rent</Th>
                <Th>
                  <span className="sr-only">Edit</span>
                </Th>
              </tr>
            </thead>
            <Tbody>
              {rows.map((p) => (
                <tr key={p.id} className="cursor-pointer hover:bg-canvas" onClick={() => router.push(`/app/properties/${p.id}`)}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <PropertyPicture property={p} className="hidden h-10 w-14 shrink-0 rounded-sm sm:block" />
                      <div className="min-w-0">
                        <Link href={`/app/properties/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:text-accent hover:underline">
                          {p.address}
                        </Link>
                        <p className="text-[13px] text-muted">
                          {p.city} {p.postcode}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td className="hidden lg:table-cell">{p.type}</Td>
                  <Td className="hidden tabular-nums lg:table-cell">{p.bedrooms}</Td>
                  <Td className="hidden sm:table-cell">
                    <TenancyBadge status={p.tenancy} />
                    {p.tenantName ? <span className="mt-0.5 block text-[13px] text-muted">{p.tenants.map((t) => t.name).join(", ")}</span> : null}
                  </Td>
                  <Td className="hidden tabular-nums md:table-cell">{openCount(p.id)}</Td>
                  <Td className="text-right font-medium text-ink tabular-nums">{money(p.rent)}</Td>
                  <Td className="w-12 py-1!">
                    <IconButton
                      label={`Edit ${p.address}`}
                      disabled={!canManage}
                      onClick={(e) => {
                        e.stopPropagation();
                        setForm({ property: p });
                      }}
                    >
                      <Pencil className="size-4" strokeWidth={1.75} />
                    </IconButton>
                  </Td>
                </tr>
              ))}
            </Tbody>
          </Table>
        </Panel>
      )}
      {form ? (
        <PropertyFormModal
          property={form.property}
          onClose={() => setForm(null)}
          onSaved={() => {
            if (!form.property) clear();
          }}
        />
      ) : null}
    </>
  );
}
