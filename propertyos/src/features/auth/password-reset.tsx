"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { PasswordInput, passwordProblem } from "@/components/ui/password";
import { authProblem } from "@/features/account/profile";
import { authClient } from "@/lib/auth-client";
import { useBusy } from "@/lib/use-busy";
import { Card, Problem } from "./card";

const OFFLINE = { message: "We couldn't reach the server. Check your connection and try again.", status: 0, code: undefined };

export function ForgotPassword() {
  const [busy, run] = useBusy();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (sent) {
    return <Card title="Check your email" intro={<>If <strong className="font-medium break-all text-ink">{email.trim()}</strong> has an account, we have sent it a link to choose a new password. The link works for an hour.</>} below={<Link href="/sign-in" className="text-accent hover:underline">Back to sign in</Link>} />;
  }
  return (
    <Card title="Forgotten password" intro="We will email you a link to choose a new one." below={<Link href="/sign-in" className="text-accent hover:underline">Back to sign in</Link>}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            setProblem(undefined);
            const { error } = await authClient.requestPasswordReset({ email: email.trim() }).catch(() => ({ error: OFFLINE }));
            if (error) setProblem(authProblem(error));
            else setSent(true);
          });
        }}
      >
        <Field label="Email address">{(p) => <Input {...p} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
          Send me a link
        </Button>
      </form>
    </Card>
  );
}

export function ResetPassword({ token }: { token?: string }) {
  const [busy, run] = useBusy();
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<"form" | "done" | "expired">(token ? "form" : "expired");
  const [problem, setProblem] = useState<string>();
  if (state === "done") {
    return (
      <Card title="Password changed" intro="You have been signed out everywhere. Sign in with your new password.">
        <ButtonLink href="/sign-in" variant="primary" size="lg" className="w-full">
          Sign in
        </ButtonLink>
      </Card>
    );
  }
  if (state === "expired") {
    return (
      <Card title="This link no longer works" intro="Password links work once and expire after an hour.">
        <ButtonLink href="/forgot-password" variant="primary" size="lg" className="w-full">
          Get a new link
        </ButtonLink>
      </Card>
    );
  }
  const weak = passwordProblem(password);
  return (
    <Card title="Choose a new password">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (weak) return;
          void run(async () => {
            setProblem(undefined);
            const { error } = await authClient.resetPassword({ newPassword: password, token }).catch(() => ({ error: OFFLINE }));
            if (!error) setState("done");
            else if (error.code === "INVALID_TOKEN") setState("expired");
            else setProblem(authProblem(error));
          });
        }}
      >
        <Field label="New password" hint="At least 12 characters. Three or four unrelated words work well." error={tried ? weak : undefined}>
          {(p) => <PasswordInput {...p} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Problem>{problem}</Problem>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
          Save new password
        </Button>
      </form>
    </Card>
  );
}
