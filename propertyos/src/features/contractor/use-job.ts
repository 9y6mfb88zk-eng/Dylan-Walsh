"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import type { z } from "zod";
import { useToasts } from "@/lib/toasts";
import type { ContractorActions } from "@/server/actions/contractor";
import { contractor, type Result } from "@/server/mutate";

/** Asks the server to do something to one job. Resolves to undefined, after showing why, when it did not happen. */
export function useJobAction(jobKey: string) {
  const { track, toast } = useToasts();
  const router = useRouter();
  return useCallback(
    async <K extends keyof ContractorActions>(name: K, ...args: z.input<ContractorActions[K]["args"]>) => {
      const result = await track(() => contractor(jobKey, name, args));
      if (!result) return undefined;
      if (!result.ok) {
        toast(result.message, "problem");
        return undefined;
      }
      if (result.message) toast(result.message);
      router.refresh();
      return result as Extract<Result, { ok: true }>;
    },
    [jobKey, router, toast, track],
  );
}
