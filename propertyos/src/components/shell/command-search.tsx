"use client";

import clsx from "clsx";
import { Building2, CornerDownRight, FileText, HardHat, MessageCircleQuestion, Search, Wrench, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ask, EXAMPLE_QUESTIONS } from "@/lib/ask";
import { useWorkspace } from "@/lib/workspace";
import { byNewest, contractorOf, fullAddress, isOpen, propertyOf } from "@/lib/selectors";
import { NAV } from "./nav";

interface Hit {
  key: string;
  group: string;
  icon: LucideIcon;
  title: string;
  detail: string;
  href: string;
  text: string;
  /** Puts this in the search box instead of opening a page. */
  fill?: string;
}

export function CommandSearch({ onClose }: { onClose: () => void }) {
  const s = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  const index = useMemo<Hit[]>(
    () => [
      ...NAV.map((n) => ({ key: n.href, group: "Go to", icon: n.icon, title: n.label, detail: "", href: n.href, text: n.label })),
      ...[...s.cases].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || byNewest(a, b)).map((c) => {
        const place = fullAddress(propertyOf(s, c.propertyId));
        return {
          key: c.id, group: "Maintenance", icon: Wrench, title: c.title, detail: `${c.id}, ${place}`, href: `/app/maintenance/${c.id}`,
          text: `${c.id} ${c.title} ${place} ${c.category} ${c.status} ${contractorOf(s, c.contractorId)?.company ?? ""}`,
        };
      }),
      ...s.properties.map((p) => ({
        key: p.id, group: "Properties", icon: Building2, title: p.address, detail: `${p.city} ${p.postcode}`, href: `/app/properties/${p.id}`,
        text: `${p.address} ${p.city} ${p.postcode} ${p.type} ${p.tenantName ?? ""}`,
      })),
      ...s.contractors.map((c) => ({
        key: c.id, group: "Contractors", icon: HardHat, title: c.company, detail: `${c.name}, ${c.trade.toLowerCase()}`, href: `/app/contractors?open=${c.id}`,
        text: `${c.company} ${c.name} ${c.trade} ${c.area}`,
      })),
      ...s.documents.map((d) => {
        const place = fullAddress(propertyOf(s, d.propertyId));
        return { key: d.id, group: "Documents", icon: FileText, title: d.name, detail: place, href: `/app/documents?q=${encodeURIComponent(d.name)}`, text: `${d.name} ${d.category} ${place}` };
      }),
    ],
    [s],
  );

  const hits = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return [
        ...EXAMPLE_QUESTIONS.map((q) => ({ key: q, group: "Try asking", icon: MessageCircleQuestion, title: q, detail: "", href: "", text: "", fill: q })),
        ...index.filter((h) => h.group === "Go to"),
      ];
    }
    const answer = ask(s, query);
    const seen: Record<string, number> = {};
    const found = index.filter((h) => {
      const text = h.text.toLowerCase();
      if (!words.every((w) => text.includes(w))) return false;
      seen[h.group] = (seen[h.group] ?? 0) + 1;
      return seen[h.group] <= 5;
    });
    return answer ? [{ key: "answer", group: "From your records", icon: CornerDownRight, ...answer, text: "" }, ...found] : found;
  }, [index, query, s]);

  const go = (hit?: Hit) => {
    if (!hit) return;
    if (hit.fill) {
      setQuery(hit.fill);
      setCursor(0);
      return;
    }
    onClose();
    router.push(hit.href);
  };

  const move = (to: number) => {
    if (!hits.length) return;
    const next = (to + hits.length) % hits.length;
    setCursor(next);
    list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Search PropertyOS"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      className="enter-rise mx-auto mt-3 mb-auto w-[calc(100%-24px)] max-w-xl overflow-hidden rounded-xl bg-surface shadow-pop sm:mt-[12vh]"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-4.5 text-muted" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={hits[cursor] ? `hit-${cursor}` : undefined}
          aria-label="Search properties, cases, contractors and documents, or ask a question"
          placeholder="Search, or ask a question"
          className="h-13 w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(cursor + (e.key === "ArrowDown" ? 1 : -1));
            }
            if (e.key === "Enter") go(hits[cursor]);
          }}
        />
        <button type="button" onClick={onClose} className="rounded-sm border border-line px-1.5 py-0.5 text-xs text-muted hover:text-ink">
          Esc
        </button>
      </div>
      <div ref={list} id="search-results" role="listbox" aria-label="Results" className="scroll-slim max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {hits.map((h, i) => (
          <div key={`${h.group}-${h.key}`}>
            {h.group !== hits[i - 1]?.group ? <p className="px-2.5 pt-2.5 pb-1 text-xs font-medium text-muted">{h.group}</p> : null}
            <div
              id={`hit-${i}`}
              data-index={i}
              role="option"
              aria-selected={i === cursor}
              onMouseMove={() => i !== cursor && setCursor(i)}
              onClick={() => go(h)}
              className={clsx("flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5", i === cursor && "bg-accent-tint")}
            >
              <h.icon className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
              {h.key === "answer" ? (
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block text-lg leading-6 font-semibold text-ink">{h.title}</span>
                  <span className="mt-0.5 block text-[13px] text-body">{h.detail}</span>
                </span>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{h.title}</span>
                  <span className="max-w-[50%] truncate text-[13px] text-muted">{h.detail}</span>
                </>
              )}
            </div>
          </div>
        ))}
        {!hits.length ? <p className="px-3 py-10 text-center text-sm text-muted">Nothing matches &ldquo;{query}&rdquo;. Try an address or a trade, or ask what you spent this month.</p> : null}
      </div>
    </dialog>
  );
}
