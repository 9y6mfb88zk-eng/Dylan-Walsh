"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { authClient } from "@/lib/auth-client";
import { useToasts } from "@/lib/toasts";
import { useBusy } from "@/lib/use-busy";
import { saveEmailChoices, saveProfile, type Outcome } from "@/server/account-actions";
import { EMAIL_KINDS, type Person } from "./me-type";

/** One group of settings: what it is on the left, the form on the right. */
export function Setting({ title, body, children, id }: { title: string; body?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <Panel className="grid gap-x-10 gap-y-4 p-4 sm:p-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div id={id}>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {body ? <div className="mt-1 text-[13px] text-muted">{body}</div> : null}
      </div>
      <div className="max-w-xl min-w-0">{children}</div>
    </Panel>
  );
}

/** Runs a server action and shows what happened. */
export function useOutcome() {
  const { track, toast } = useToasts();
  return async (work: () => Promise<Outcome>) => {
    const result = await track(work);
    if (!result) return undefined;
    if (!result.ok) toast(result.message, "problem");
    else if (result.message) toast(result.message);
    return result.ok ? result : undefined;
  };
}

/** Turns a refusal from the sign-in service into a message people can act on. */
export const authProblem = (error: { message?: string; status?: number } | null | undefined) =>
  !error ? undefined : error.status === 429 ? (error.message?.startsWith("Too many attempts.") ? error.message : "Too many attempts. Wait a few minutes and try again.") : (error.message ?? "That didn't work. Please try again.");

export function ProfileSettings({ person }: { person: Person }) {
  const settle = useOutcome();
  const [busy, run] = useBusy();
  const [name, setName] = useState(person.name);
  const [phone, setPhone] = useState(person.phone ?? "");
  return (
    <Setting title="Your details" body="Your name appears on messages and in the history of each repair.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void run(() => settle(() => saveProfile({ name, phone })));
        }}
      >
        <Field label="Name" error={name.trim() ? undefined : "Enter your name"}>
          {(p) => <Input {...p} value={name} maxLength={100} autoComplete="name" onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Phone" optional>
          {(p) => <Input {...p} type="tel" value={phone} maxLength={30} autoComplete="tel" onChange={(e) => setPhone(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>
          Save details
        </Button>
      </form>
    </Setting>
  );
}

export function EmailAddress({ person, back }: { person: Person; back: string }) {
  const { track, toast } = useToasts();
  const [busy, run] = useBusy();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <Setting title="Sign-in email" body={<>You sign in with <span className="break-all text-ink">{person.email}</span>.</>}>
      {sent ? (
        <p role="status" className="text-sm">
          We have sent a link to {person.email}. Open it to agree to the change. We will then send a second link to the new address. Nothing changes until you have used both.
        </p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() =>
              track(async () => {
                const { error } = await authClient.changeEmail({ newEmail: email.trim(), callbackURL: back });
                if (error) toast(authProblem(error)!, "problem");
                else setSent(true);
              }),
            );
          }}
        >
          <Field label="New email address">{(p) => <Input {...p} type="email" required value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Button type="submit" disabled={busy || !email.trim()}>
            Change email address
          </Button>
        </form>
      )}
    </Setting>
  );
}

export function EmailChoices({ person, area }: { person: Person; area: keyof typeof EMAIL_KINDS }) {
  const settle = useOutcome();
  const [busy, run] = useBusy();
  const [muted, setMuted] = useState(person.mutedEmails);
  return (
    <Setting title="Emails" body="Everything also appears under the bell. Password and security emails are always sent.">
      {person.emailReady ? null : <p className="mb-3 rounded-md bg-warn-tint px-3 py-2.5 text-[13px] text-ink">Email is not set up on this server, so none of these are being sent yet. Your choices are still saved.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => settle(() => saveEmailChoices(muted)));
        }}
      >
        <ul className="divide-y divide-line">
          {EMAIL_KINDS[area].map(({ kind, label, detail }) => (
            <li key={kind}>
              <label className="flex min-h-12 items-center gap-3 py-2 text-sm">
                <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={!muted.includes(kind)} onChange={(e) => setMuted(e.target.checked ? muted.filter((k) => k !== kind) : [...muted, kind])} />
                <span>
                  <span className="block font-medium text-ink">{label}</span>
                  <span className="block text-[13px] text-muted">{detail}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <Button type="submit" variant="primary" className="mt-3" disabled={busy}>
          Save choices
        </Button>
      </form>
    </Setting>
  );
}

export function SignOutEverywhere() {
  const { track, toast } = useToasts();
  const router = useRouter();
  const [busy, run] = useBusy();
  return (
    <Setting title="Other devices" body="You stay signed in for a week after you last used PropertyOS.">
      <Button
        disabled={busy}
        onClick={() =>
          void run(() =>
            track(async () => {
              const { error } = await authClient.revokeOtherSessions();
              if (error) return toast(authProblem(error)!, "problem");
              toast("Signed out everywhere else");
              router.refresh();
            }),
          )
        }
      >
        Sign out of all other devices
      </Button>
    </Setting>
  );
}
