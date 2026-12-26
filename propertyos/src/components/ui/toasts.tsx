"use client";

import clsx from "clsx";
import { Check, TriangleAlert, X } from "lucide-react";
import { useToasts } from "@/lib/toasts";

export function Toasts() {
  const { toasts, pending, dismiss } = useToasts();
  return (
    <>
      <div aria-hidden className={clsx("fixed inset-x-0 top-0 z-60 h-0.5 overflow-hidden transition-opacity duration-150", pending ? "opacity-100 delay-150" : "opacity-0")}>
        <span className="block h-full w-1/3 animate-[slide_1.1s_ease-in-out_infinite] bg-accent" />
      </div>
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-60 flex flex-col items-center gap-2 sm:left-auto sm:items-end md:bottom-4">
        {toasts.map((t) => (
          <div key={t.id} className={clsx("enter-rise pointer-events-auto flex min-h-10 max-w-md items-start gap-2.5 rounded-lg pl-3.5 text-sm font-medium text-white shadow-pop", t.tone === "problem" ? "bg-danger" : "bg-navy-900")}>
            {t.tone === "problem" ? <TriangleAlert className="mt-3 size-4 shrink-0" aria-hidden /> : <Check className="mt-3 size-4 shrink-0 text-navy-300" aria-hidden />}
            <span className="py-2.5">{t.text}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="flex size-10 shrink-0 items-center justify-center rounded-lg text-white/70 hover:text-white focus-visible:-outline-offset-4 focus-visible:outline-white">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
