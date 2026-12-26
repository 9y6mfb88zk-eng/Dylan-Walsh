"use client";

import clsx from "clsx";
import { SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "./button";
import { SearchInput } from "./form";

/** Search with filters beside it. On a phone the filters fold behind one button. */
export function FilterBar({
  query,
  onQuery,
  placeholder,
  active,
  onClear,
  end,
  children,
}: {
  query: string;
  onQuery: (v: string) => void;
  placeholder: string;
  /** How many dropdown filters are set. */
  active: number;
  onClear: () => void;
  end?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <SearchInput value={query} onChange={onQuery} placeholder={placeholder} className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
      <Button className={clsx("sm:hidden", active && "border-accent! bg-accent-tint!")} aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal className="size-4" aria-hidden />
        Filters{active ? ` (${active})` : ""}
      </Button>
      <div className={clsx("w-full grid-cols-2 gap-2 sm:contents [&>select]:w-full! sm:[&>select]:w-auto!", open ? "grid" : "hidden")}>{children}</div>
      {query || active ? (
        <Button variant="ghost" onClick={onClear}>
          Clear
        </Button>
      ) : null}
      {end}
    </div>
  );
}
