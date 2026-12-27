"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export interface Toast {
  id: number;
  text: string;
  tone: "ok" | "problem";
}
interface Value {
  toasts: Toast[];
  /** Changes on their way to the server. */
  pending: number;
  toast: (text: string, tone?: Toast["tone"]) => void;
  dismiss: (id: number) => void;
  /** Runs a request, shows that something is happening, and turns a lost connection into a message. */
  track: <T>(work: () => Promise<T>) => Promise<T | undefined>;
}

const Context = createContext<Value | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState(0);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (text: string, tone: Toast["tone"] = "ok") => {
      const id = ++counter.current;
      setToasts((list) => [...list.slice(-2), { id, text, tone }]);
      // Longer messages, and anything that went wrong, stay up long enough to read.
      setTimeout(() => dismiss(id), tone === "problem" ? 9000 : Math.max(3600, text.length * 70));
    },
    [dismiss],
  );
  const track = useCallback(
    async <T,>(work: () => Promise<T>) => {
      setPending((n) => n + 1);
      try {
        return await work();
      } catch {
        toast(navigator.onLine ? "That didn't reach us. Check your connection and try again." : "You are offline. Nothing was saved. Try again when you are connected.", "problem");
        return undefined;
      } finally {
        setPending((n) => n - 1);
      }
    },
    [toast],
  );
  const value = useMemo(() => ({ toasts, pending, toast, dismiss, track }), [toasts, pending, toast, dismiss, track]);
  return <Context value={value}>{children}</Context>;
}

export function useToasts() {
  const value = useContext(Context);
  if (!value) throw new Error("useToasts must be used inside ToastProvider");
  return value;
}
