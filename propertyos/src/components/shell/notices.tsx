"use client";

import { FlaskConical, Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";

/** Things that affect the whole account: changes are blocked, or it holds sample data. */
export function Notices() {
  const s = useWorkspace();
  const actions = useActions();
  const owner = useCan("own");
  const sample = s.properties.some((p) => p.sample);
  if (!s.account.locked && !sample) return null;
  return (
    <div className="mb-5 space-y-2.5 print:hidden">
      {s.account.locked ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-tint py-3 pr-3 pl-4 text-sm text-ink">
          <p className="flex min-w-0 flex-1 basis-64 items-start gap-2.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
            {s.account.locked}
          </p>
          {owner ? (
            <Link href="/app/settings?tab=billing" className="rounded-md px-2.5 py-1.5 font-medium text-accent hover:underline">
              Choose a plan
            </Link>
          ) : null}
        </div>
      ) : null}
      {sample ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface py-2.5 pr-2.5 pl-4 text-sm">
          <p className="flex min-w-0 flex-1 basis-64 items-start gap-2.5">
            <FlaskConical className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <span>
              <span className="font-medium text-ink">You are looking at sample data.</span> The people, properties and figures are made up.
            </span>
          </p>
          {owner ? (
            <Button size="sm" onClick={() => void actions.removeSampleData()}>
              Remove sample data
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
