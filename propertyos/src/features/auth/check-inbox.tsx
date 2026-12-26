"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authProblem } from "@/features/account/profile";
import { authClient } from "@/lib/auth-client";
import { useBusy } from "@/lib/use-busy";
import { Card, Problem } from "./card";

/** Shown after registering, and when someone signs in before confirming their address. */
export function CheckInbox({ email, callbackURL, resendFirst }: { email: string; callbackURL: string; resendFirst?: boolean }) {
  const [busy, run] = useBusy();
  const [problem, setProblem] = useState<string>();
  const [again, setAgain] = useState(false);
  const send = () =>
    run(async () => {
      setProblem(undefined);
      const { error } = await authClient.sendVerificationEmail({ email, callbackURL }).catch(() => ({ error: { message: "We couldn't reach the server. Check your connection and try again." } }));
      if (error) setProblem(authProblem(error));
      else setAgain(true);
    });
  return (
    <Card
      title="Check your email"
      intro={
        resendFirst && !again ? (
          <>You need to confirm that <strong className="font-medium break-all text-ink">{email}</strong> is yours before you can sign in. We can send you a new link.</>
        ) : (
          <>We have sent a link to <strong className="font-medium break-all text-ink">{email}</strong>. Open it to confirm your address and carry on. It works for 24 hours.</>
        )
      }
    >
      <div className="space-y-3">
        <Problem>{problem}</Problem>
        {again ? <p role="status" className="text-sm text-ok">Sent. It can take a minute to arrive.</p> : null}
        <p className="text-[13px] text-muted">Can&apos;t find it? Look in your junk folder.</p>
        <Button disabled={busy} onClick={() => void send()} variant={resendFirst && !again ? "primary" : "secondary"}>
          {resendFirst && !again ? "Send me a link" : "Send it again"}
        </Button>
      </div>
    </Card>
  );
}
