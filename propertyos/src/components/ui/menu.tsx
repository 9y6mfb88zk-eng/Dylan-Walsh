"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** Positions a floating panel against its trigger and closes it on outside press, Escape, scroll or resize. */
export function Popover({
  anchor,
  onClose,
  align = "start",
  className,
  label,
  role = "dialog",
  children,
}: {
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: "start" | "end";
  className?: string;
  label: string;
  role?: "dialog" | "listbox" | "menu";
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    const trigger = anchor.current;
    const el = panel.current;
    if (!trigger || !el) return;
    const t = trigger.getBoundingClientRect();
    const p = el.getBoundingClientRect();
    const gap = 6;
    const edge = 8;
    let left = align === "end" ? t.right - p.width : t.left;
    left = Math.max(edge, Math.min(left, window.innerWidth - p.width - edge));
    const below = t.bottom + gap;
    const fits = below + p.height <= window.innerHeight - edge;
    const top = fits || t.top < p.height + gap ? below : t.top - gap - p.height;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.maxHeight = `${fits || top !== below ? p.height + 2 : window.innerHeight - below - edge}px`;
    el.style.visibility = "visible";
    (el.querySelector<HTMLElement>("[data-selected]") ?? el.querySelector<HTMLElement>("button, a, input"))?.focus({ preventScroll: true });
  }, [anchor, align]);

  useEffect(() => {
    const trigger = anchor.current;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !trigger?.contains(target)) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close.current();
        trigger?.focus();
      }
      if (e.key === "Tab" && role !== "dialog") close.current();
      if (role !== "dialog" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const items = [...(panel.current?.querySelectorAll<HTMLElement>("[role=option], [role=menuitem]") ?? [])];
        const at = items.indexOf(document.activeElement as HTMLElement);
        items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    const onScroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) close.current();
    };
    const onResize = () => close.current();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [anchor, role]);

  return createPortal(
    <div
      ref={panel}
      role={role}
      aria-label={label}
      style={{ visibility: "hidden" }}
      className={clsx(
        "scroll-slim fixed z-50 max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-line bg-surface shadow-pop",
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface Choice<T extends string> {
  value: T;
  label: ReactNode;
  detail?: ReactNode;
}

/** A listbox button for inline edits such as status, priority and contractor. */
export function ChoiceMenu<T extends string>({
  label,
  value,
  choices,
  onSelect,
  children,
  className,
}: {
  label: string;
  value?: T;
  choices: Choice<T>[];
  onSelect: (value: T) => void;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className={className}
      >
        {children}
      </button>
      {open ? (
        <Popover anchor={trigger} onClose={close} label={label} role="listbox" className="min-w-52 p-1">
          {choices.map((c) => (
            <button
              key={c.value}
              type="button"
              role="option"
              aria-selected={c.value === value}
              data-selected={c.value === value ? "" : undefined}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-ink hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none sm:min-h-8"
              onClick={(e) => {
                e.stopPropagation();
                close();
                trigger.current?.focus();
                onSelect(c.value);
              }}
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">{c.label}</span>
                {c.detail ? <span className="block text-xs text-muted">{c.detail}</span> : null}
              </span>
              {c.value === value ? <Check className="size-4 text-accent" aria-hidden /> : null}
            </button>
          ))}
        </Popover>
      ) : null}
    </>
  );
}
