"use client";

import { ScanSearch } from "lucide-react";
import { useState } from "react";
import { PropertyArt } from "@/components/brand/property-art";
import { Button } from "@/components/ui/button";
import { FilterSelect, Segmented } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel, PanelLink, Stat, StatStrip } from "@/components/ui/panel";
import { useDemo } from "@/lib/demo-context";
import { plural } from "@/lib/format";
import { FINDING_KINDS, findings, isReviewed } from "@/lib/intelligence";
import { FindingCard, SimulatedNote } from "./finding-card";

/** Patterns across the whole portfolio, grouped by property. */
export function IntelligenceView() {
  const s = useDemo();
  const [kind, setKind] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [scope, setScope] = useState<"open" | "reviewed">("open");

  const all = findings(s);
  const todo = all.filter((f) => !isReviewed(s, f));
  const shown = all.filter((f) => isReviewed(s, f) === (scope === "reviewed") && (!kind || f.kind === kind) && (!propertyId || f.propertyId === propertyId));
  const groups = s.properties
    .map((p) => ({ p, list: shown.filter((f) => f.propertyId === p.id) }))
    .filter((g) => g.list.length)
    .sort((a, b) => b.list.filter((f) => f.strong).length - a.list.filter((f) => f.strong).length || b.list.length - a.list.length);
  const affected = new Set(all.map((f) => f.propertyId)).size;
  const clear = () => {
    setKind("");
    setPropertyId("");
  };

  return (
    <>
      <PageHeader title="Property intelligence" description="Patterns in your maintenance records that may deserve a closer look." />
      <SimulatedNote />
      <StatStrip className="mt-5 grid-cols-2 lg:grid-cols-4">
        <Stat label="Patterns to review" value={todo.length} detail={`${all.length - todo.length} reviewed`} />
        <Stat label="Clear patterns" value={todo.filter((f) => f.strong).length} detail="Stronger evidence in the records" />
        <Stat label="Properties with patterns" value={affected} detail={`of ${s.properties.length}`} />
        <Stat label="Nothing found" value={s.properties.length - affected} detail={affected === s.properties.length ? "Every property has a pattern" : "All five checks are clear"} />
      </StatStrip>
      <div className="mt-5 mb-5 flex flex-wrap items-center gap-2">
        <Segmented
          label="Review status"
          value={scope}
          onChange={setScope}
          options={[
            { value: "open", label: `To review ${todo.length}` },
            { value: "reviewed", label: `Reviewed ${all.length - todo.length}` },
          ]}
        />
        <FilterSelect label="Pattern" all="Any pattern" value={kind} options={FINDING_KINDS} onChange={setKind} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        <FilterSelect label="Property" all="Any property" value={propertyId} options={s.properties.map((p) => ({ value: p.id, label: p.address }))} onChange={setPropertyId} className="grow basis-[45%] sm:grow-0 sm:basis-auto" />
        {kind || propertyId ? (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        ) : null}
      </div>
      {groups.length ? (
        <div className="space-y-8">
          {groups.map(({ p, list }) => (
            <section key={p.id} aria-label={p.address}>
              <div className="mb-3 flex items-center gap-3">
                <PropertyArt type={p.type} seed={p.id} className="h-11 w-16 shrink-0 rounded-sm" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[15px] font-semibold">{p.address}</h2>
                  <p className="truncate text-[13px] text-muted">
                    {p.city}, {plural(list.length, "pattern")}
                  </p>
                </div>
                <PanelLink href={`/app/properties/${p.id}`}>Property</PanelLink>
              </div>
              <div className="space-y-3">
                {list.map((f) => (
                  <FindingCard key={f.id} finding={f} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <Panel>
          <EmptyState
            icon={ScanSearch}
            title={scope === "reviewed" ? "Nothing reviewed yet" : "No patterns to review"}
            body={kind || propertyId ? "Try removing a filter." : scope === "reviewed" ? "Patterns you mark as reviewed are kept here." : "New patterns appear as repairs and invoices are recorded."}
            action={kind || propertyId ? <Button onClick={clear}>Clear filters</Button> : undefined}
          />
        </Panel>
      )}
    </>
  );
}
