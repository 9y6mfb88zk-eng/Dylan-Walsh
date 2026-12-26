"use client";

import { Building2, FlaskConical, HardHat, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/ui/panel";
import { PropertyFormModal } from "@/features/properties/property-form";
import { useBusy } from "@/lib/use-busy";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { useRouter } from "next/navigation";

/** The first screen of a new account. */
export function GetStarted() {
  const s = useWorkspace();
  const actions = useActions();
  const router = useRouter();
  const owner = useCan("own");
  const canManage = useCan("manage");
  const [adding, setAdding] = useState(false);
  const [busy, run] = useBusy();
  const steps = [
    { icon: Building2, title: "Add a property", body: "The address, rent and who lives there." },
    { icon: UserPlus, title: "Invite the tenant", body: "They get their own sign-in to report problems and see visits. They never see your costs." },
    { icon: HardHat, title: "Add your contractors", body: "Keep them in one list, or invite them to send prices and invoices themselves." },
  ];
  return (
    <>
      <PageHeader title={`Welcome, ${s.me.name.split(" ")[0]}`} description="Your account is ready. Start with one property. You can add the rest whenever you like." />
      <Panel className="p-5 sm:p-7">
        <ol className="grid gap-6 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <li key={title}>
              <span className="flex size-10 items-center justify-center rounded-lg bg-accent-tint text-accent">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <h2 className="mt-3 text-[15px] font-semibold">
                {i + 1}. {title}
              </h2>
              <p className="mt-1 text-sm">{body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-7 flex flex-wrap gap-2.5">
          {canManage ? (
            <Button variant="primary" size="lg" onClick={() => setAdding(true)}>
              Add your first property
            </Button>
          ) : (
            <p className="text-sm text-muted">The account owner has not added any properties yet.</p>
          )}
          {s.contractors.length ? null : canManage ? (
            <ButtonLink size="lg" href="/app/contractors">
              Add a contractor
            </ButtonLink>
          ) : null}
        </div>
      </Panel>
      {owner ? (
        <Panel className="mt-5 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
            <FlaskConical className="mt-0.5 size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
            <div>
              <h2 className="text-[15px] font-semibold">Want to look around first?</h2>
              <p className="mt-0.5 text-sm">Fill the account with eight made-up properties and three years of repairs. You can remove them in one click, and they don&apos;t count towards your plan.</p>
            </div>
          </div>
          <Button disabled={busy} onClick={() => void run(async () => (await actions.addSampleData())?.ok && router.refresh())}>
            {busy ? "Adding sample data" : "Add sample data"}
          </Button>
        </Panel>
      ) : null}
      {adding ? <PropertyFormModal onClose={() => setAdding(false)} onSaved={(id) => router.push(`/app/properties/${id}`)} /> : null}
    </>
  );
}
