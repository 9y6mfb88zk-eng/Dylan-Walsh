"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { PasswordInput, passwordProblem } from "@/components/ui/password";
import { authProblem } from "@/features/account/profile";
import { authClient } from "@/lib/auth-client";
import { useBusy } from "@/lib/use-busy";
import { Card, Problem } from "./card";
import { CheckInbox } from "./check-inbox";

type Kind = "landlord" | "contractor" | "tenant";

export function Register({ initialKind = "landlord" }: { initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [sent, setSent] = useState<string>();
  if (sent) return <CheckInbox email={sent} callbackURL="/welcome" />;
  return (
    <Card
      title="Create your account"
      intro={kind === "landlord" ? "Try everything free for 30 days. No card needed." : "Free for contractors."}
      below={
        <>
          Already have an account?{" "}
          <Link href="/sign-in" className="font-medium text-accent underline underline-offset-2">
            Sign in
          </Link>
          <span className="mt-2 block text-[13px] text-muted">Renting? Your landlord needs to invite you, so use the link in their email.</span>
        </>
      }
    >
      <fieldset className="mb-4">
        <legend className="mb-1.5 text-sm font-medium text-ink">I am a</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["landlord", "contractor"] as const).map((k) => (
            <label key={k} className={clsx("flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent", kind === k ? "border-accent bg-accent-tint text-ink" : "border-line-strong text-body")}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="size-4 accent-accent" />
              {k === "landlord" ? "Landlord" : "Contractor"}
            </label>
          ))}
        </div>
      </fieldset>
      <NewPerson kind={kind} callbackURL="/welcome" onSent={setSent} />
    </Card>
  );
}

/** Name, email and password. The address can be fixed when it comes from an invitation. */
export function NewPerson({ kind, email: fixed, callbackURL, onSent }: { kind: Kind; email?: string; callbackURL: string; onSent: (email: string) => void }) {
  const [busy, run] = useBusy();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(fixed ?? "");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const errors = {
    name: name.trim() ? undefined : "Enter your name",
    email: /^\S+@\S+\.\S+$/.test(email.trim()) ? undefined : "Enter a full email address, like name@example.co.uk",
    password: passwordProblem(password),
  };
  return (
    <form
      noValidate
      method="post"
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (errors.name || errors.email || errors.password) return;
        void run(async () => {
          setProblem(undefined);
          const input = { name: name.trim(), email: email.trim(), password, callbackURL, kind };
          const { error } = await authClient.signUp.email(input as Parameters<typeof authClient.signUp.email>[0]).catch(() => ({ error: { message: "We couldn't reach the server. Check your connection and try again." } }));
          if (error) setProblem(authProblem(error));
          else onSent(email.trim());
        });
      }}
    >
      <Field label="Your name" error={tried ? errors.name : undefined}>
        {(p) => <Input {...p} autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="Email address" error={tried ? errors.email : undefined}>
        {(p) => <Input {...p} type="email" autoComplete="username" readOnly={Boolean(fixed)} className={fixed ? "bg-canvas!" : undefined} value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Field label="Password" hint="At least 12 characters. Three or four unrelated words work well." error={tried ? errors.password : undefined}>
        {(p) => <PasswordInput {...p} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <Problem>{problem}</Problem>
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
        {busy ? "Creating your account" : "Create account"}
      </Button>
      <p className="text-[13px] text-muted">
        By creating an account you agree to the{" "}
        <Link href="/terms" target="_blank" className="text-accent underline underline-offset-2">
          terms
        </Link>
        . The{" "}
        <Link href="/privacy" target="_blank" className="text-accent underline underline-offset-2">
          privacy policy
        </Link>{" "}
        says how we use your details.
      </p>
    </form>
  );
}
