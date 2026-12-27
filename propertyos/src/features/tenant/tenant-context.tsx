"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import type { z } from "zod";
import { useToasts } from "@/lib/toasts";
import type { TenantActions, TenantWorkspace } from "@/server/actions/tenant";
import { tenant, type Result } from "@/server/mutate";

type Done = Extract<Result, { ok: true }>;
interface Value {
  s: TenantWorkspace;
  homeId: string;
  /** Asks the server to do something. Resolves to undefined, after showing why, when it did not happen. */
  act: <K extends keyof TenantActions>(name: K, ...args: z.input<TenantActions[K]["args"]>) => Promise<Done | undefined>;
}
const Context = createContext<Value | null>(null);

export function useTenant() {
  const value = useContext(Context);
  if (!value) throw new Error("useTenant must be used inside TenantProvider");
  return value;
}

export function TenantProvider({ workspace: s, homeId, children }: { workspace: TenantWorkspace; homeId: string; children: ReactNode }) {
  const router = useRouter();
  const { track, toast } = useToasts();
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 10_000 || document.querySelector("dialog[open]")) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(check, 60_000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [router]);

  const act = useCallback<Value["act"]>(
    async (name, ...args) => {
      const result = await track(() => tenant(homeId, name, args));
      if (!result) return undefined;
      if (!result.ok) {
        toast(result.message, "problem");
        return undefined;
      }
      if (result.message) toast(result.message);
      return result;
    },
    [homeId, toast, track],
  );
  const value = useMemo(() => ({ s, homeId, act }), [s, homeId, act]);
  return <Context value={value}>{children}</Context>;
}
