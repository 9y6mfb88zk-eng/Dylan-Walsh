"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";

/** Page-level tabs. They scroll sideways on narrow screens and support the arrow keys. */
export function Tabs<T extends string>({
  label,
  value,
  options,
  onChange,
  children,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);

  // Keep the chosen tab in view without moving the page.
  useEffect(() => {
    const el = bar.current;
    const tab = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && tab) el.scrollTo({ left: tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2 });
  }, [value]);

  const onKeyDown = (e: KeyboardEvent) => {
    const at = options.findIndex((o) => o.value === value);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = (to + options.length) % options.length;
    onChange(options[next].value);
    bar.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus({ preventScroll: true });
  };

  return (
    <div className={className}>
      <div ref={bar} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative -mx-4 flex gap-5 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="tab"
              id={`${id}-${o.value}`}
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(o.value)}
              className={clsx(
                "flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm font-medium whitespace-nowrap focus-visible:-outline-offset-2",
                on ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {o.label}
              {o.count ? <span className="rounded-sm bg-sunken px-1.5 text-xs leading-5 text-body tabular-nums">{o.count}</span> : null}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`} className="pt-5">
        {children}
      </div>
    </div>
  );
}
