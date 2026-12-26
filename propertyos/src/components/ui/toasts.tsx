"use client";

import { Check } from "lucide-react";
import { useToasts } from "@/lib/demo-context";

export function Toasts() {
  const toasts = useToasts();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-60 flex flex-col items-center gap-2 sm:left-auto sm:items-end">
      {toasts.map((t) => (
        <div key={t.id} className="enter-rise flex items-center gap-2.5 rounded-lg bg-navy-900 px-3.5 py-2.5 text-sm font-medium text-white shadow-pop">
          <Check className="size-4 text-navy-300" aria-hidden />
          {t.text}
        </div>
      ))}
    </div>
  );
}
