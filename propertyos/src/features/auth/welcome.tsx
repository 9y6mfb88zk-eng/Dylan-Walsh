"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { useOutcome } from "@/features/account/profile";
import { BusinessForm } from "@/features/contractor/business-form";
import { authClient } from "@/lib/auth-client";
import { useBusy } from "@/lib/use-busy";
import { openAccount } from "@/server/account-actions";
import { Card } from "./card";

type Kind = "landlord" | "tenant" | "contractor";

export function Welcome({ name, email, phone, kind: first }: { name: string; email: string; phone?: string; kind: Kind }) {
  const settle = useOutcome();
  const [busy, run] = useBusy();
  const [kind, setKind] = useState(first);
  const [account, setAccount] = useState("");
  const below = (
    <div className="space-y-2">
      {kind !== "landlord" ? <Switch onClick={() => setKind("landlord")}>I am a landlord</Switch> : null}
      {kind !== "contractor" ? <Switch onClick={() => setKind("contractor")}>I am a contractor</Switch> : null}
      {kind !== "tenant" ? <Switch onClick={() => setKind("tenant")}>I am renting</Switch> : null}
      <SignOut />
    </div>
  );
  if (kind === "tenant") {
    return <Card title={`Hello ${name.split(" ")[0]}`} intro={<>Your landlord needs to invite you before you can report repairs here. Ask them to invite <strong className="font-medium break-all text-ink">{email}</strong>, then open the link in the email.</>} below={below} />;
  }
  if (kind === "contractor") {
    return (
      <Card title="About your business" intro="Landlords see this when they give you a job. You can change it later." below={below}>
        <BusinessForm button="Continue" initial={{ company: "", contactName: name, email, phone: phone ?? "", trade: "", area: "", address: "", companyNumber: "", vatNumber: "", paymentDetails: "", invoicePrefix: "INV-" }} onSaved={() => window.location.assign("/contractor")} />
      </Card>
    );
  }
  return (
    <Card title={`Hello ${name.split(" ")[0]}`} intro="What should we call your account? Your tenants and contractors will see this name." below={below}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const done = await settle(() => openAccount({ name: account }));
            if (done?.to) window.location.assign(done.to);
          });
        }}
      >
        <Field label="Account name" hint="Your own name, or your business's name.">
          {(p) => <Input {...p} required maxLength={100} placeholder={name} autoComplete="organization" value={account} onChange={(e) => setAccount(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !account.trim()}>
          Open my account
        </Button>
        <p className="text-[13px] text-muted">Your 30-day trial starts now. There is nothing to cancel if you decide not to carry on.</p>
      </form>
    </Card>
  );
}

const Switch = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <button type="button" onClick={onClick} className="mx-auto block text-sm text-accent hover:underline">
    {children}
  </button>
);

export function SignOut({ next = "/sign-in", label = "Sign out" }: { next?: string; label?: string }) {
  const [busy, run] = useBusy();
  return (
    <button
      type="button"
      disabled={busy}
      className="mx-auto block text-sm text-muted hover:underline"
      onClick={() =>
        void run(async () => {
          await authClient.signOut().catch(() => undefined);
          window.location.assign(next);
        })
      }
    >
      {label}
    </button>
  );
}
