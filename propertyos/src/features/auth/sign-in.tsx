"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password";
import { authProblem } from "@/features/account/profile";
import { authClient } from "@/lib/auth-client";
import { useBusy } from "@/lib/use-busy";
import { Card, Problem } from "./card";
import { CheckInbox } from "./check-inbox";

const OFFLINE = { message: "We couldn't reach the server. Check your connection and try again.", status: 0, code: undefined };

export function SignIn({ next, email: given, notice }: { next: string; email?: string; notice?: string }) {
  const [busy, run] = useBusy();
  const [email, setEmail] = useState(given ?? "");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string>();
  const [step, setStep] = useState<"password" | "code" | "confirm">("password");

  // A full page load, so nothing from before signing in is kept.
  const done = () => window.location.assign(next);

  if (step === "confirm") return <CheckInbox email={email.trim()} callbackURL={next} resendFirst />;
  if (step === "code") return <SecondStep onDone={done} onBack={() => setStep("password")} />;
  return (
    <Card
      title="Sign in"
      below={
        <>
          New to PropertyOS?{" "}
          <Link href="/register" className="font-medium text-accent underline underline-offset-2">
            Create an account
          </Link>
        </>
      }
    >
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-accent-tint px-3 py-2.5 text-sm text-ink">
          {notice}
        </p>
      ) : null}
      <form
        className="space-y-4"
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            setProblem(undefined);
            const { data, error } = await authClient.signIn.email({ email: email.trim(), password }).catch(() => ({ data: null, error: OFFLINE }));
            if (error?.code === "EMAIL_NOT_VERIFIED") return setStep("confirm");
            if (error) return setProblem(error.status === 401 ? "That email and password don't match. Check them and try again." : authProblem(error));
            if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) return setStep("code");
            done();
          });
        }}
      >
        <Field label="Email address">{(p) => <Input {...p} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password">{(p) => <PasswordInput {...p} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
          {busy ? "Signing in" : "Sign in"}
        </Button>
        <p className="text-center text-sm">
          <Link href="/forgot-password" className="text-accent underline underline-offset-2">
            Forgotten password
          </Link>
        </p>
      </form>
    </Card>
  );
}

function SecondStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [busy, run] = useBusy();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [problem, setProblem] = useState<string>();
  return (
    <Card title="Enter your code" intro={recovery ? "Type one of the recovery codes you saved. Each one works once." : "Open your authenticator app and type the six digits it shows for PropertyOS."}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            setProblem(undefined);
            const value = code.replace(/\s/g, "");
            const { error } = await (recovery ? authClient.twoFactor.verifyBackupCode({ code: value, trustDevice: trust }) : authClient.twoFactor.verifyTotp({ code: value, trustDevice: trust })).catch(() => ({ error: OFFLINE }));
            if (!error) return onDone();
            setProblem(error.status === 401 || error.status === 400 ? "That code isn't right, or it has expired. Try the next one." : authProblem(error));
          });
        }}
      >
        <Field label={recovery ? "Recovery code" : "Six-digit code"}>
          {(p) => <Input {...p} key={String(recovery)} autoFocus required inputMode={recovery ? "text" : "numeric"} autoComplete="one-time-code" value={code} maxLength={24} onChange={(e) => setCode(e.target.value)} />}
        </Field>
        <label className="flex min-h-8 items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-accent" checked={trust} onChange={(e) => setTrust(e.target.checked)} />
          Don&apos;t ask for a code on this device for 30 days
        </label>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !code.trim()}>
          Continue
        </Button>
        <div className="flex flex-wrap justify-between gap-3 text-sm">
          <button
            type="button"
            className="text-accent underline underline-offset-2"
            onClick={() => {
              setRecovery(!recovery);
              setCode("");
              setProblem(undefined);
            }}
          >
            {recovery ? "Use my authenticator app" : "Use a recovery code"}
          </button>
          <button type="button" className="text-muted hover:underline" onClick={onBack}>
            Start again
          </button>
        </div>
      </form>
    </Card>
  );
}
