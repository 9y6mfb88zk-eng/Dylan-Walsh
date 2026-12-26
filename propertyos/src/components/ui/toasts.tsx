"use client";

import { Check } from "lucide-react";
import { useDemo, useToasts, useUndo } from "@/lib/demo-context";

export function Toasts() {
  const toasts = useToasts();
  const state = useDemo();
  const undo = useUndo();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-60 flex flex-col items-center gap-2 sm:left-auto sm:items-end md:bottom-4">
      {toasts.map((t) => (
        <div key={t.id} className="enter-rise flex min-h-10 items-center gap-2.5 rounded-lg bg-navy-900 pl-3.5 text-sm font-medium text-white shadow-pop">
          <Check className="size-4 shrink-0 text-navy-300" aria-hidden />
          <span className="py-2.5 pr-3.5">{t.text}</span>
          {t.before && t.after === state ? (
            <button type="button" onClick={() => undo(t.id)} className="pointer-events-auto self-stretch rounded-r-lg border-l border-navy-700 px-4 text-accent-soft hover:bg-navy-800 hover:text-white focus-visible:-outline-offset-2 focus-visible:outline-accent-soft">
              Undo
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
