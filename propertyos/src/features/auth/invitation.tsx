"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useBusy } from "@/lib/use-busy";
import { acceptInvitation } from "@/server/account-actions";
import { Card, Problem } from "./card";
import { CheckInbox } from "./check-inbox";
import { NewPerson } from "./register";
import { SignOut } from "./welcome";

const ABOUT = {
  team: { title: (o: string) => `Help manage ${o}`, body: "You will be able to see and work on this landlord's properties and repairs." },
  tenant: { title: (o: string) => `Report repairs to ${o}`, body: "Report a problem, add photos, and see when someone is coming. It is free." },
  contractor: { title: (o: string) => `Work with ${o}`, body: "See the jobs you are given, send prices, agree times and send invoices. It is free." },
};

export function Invitation({ token, type, landlord, email, signedInAs }: { token: string; type: keyof typeof ABOUT; landlord: string; email: string; signedInAs?: string }) {
  const [busy, run] = useBusy();
  const [problem, setProblem] = useState<string>();
  const [sent, setSent] = useState<string>();
  const here = `/invite/${token}`;
  const about = ABOUT[type];
  if (sent) return <CheckInbox email={sent} callbackURL={here} />;
  if (!signedInAs) {
    return (
      <Card
        title={about.title(landlord)}
        intro={about.body}
        below={
          <>
            Already use PropertyOS?{" "}
            <Link href={`/sign-in?next=${encodeURIComponent(here)}&email=${encodeURIComponent(email)}`} className="font-medium text-accent underline underline-offset-2">
              Sign in to accept
            </Link>
          </>
        }
      >
        <NewPerson kind={type === "team" ? "landlord" : type} email={email} callbackURL={here} onSent={setSent} />
      </Card>
    );
  }
  if (signedInAs.toLowerCase() !== email) {
    return (
      <Card title={about.title(landlord)} intro={<>This invitation is for <strong className="font-medium break-all text-ink">{email}</strong>, but you are signed in as <span className="break-all">{signedInAs}</span>.</>} below={<SignOut next={here} label="Sign out and use the other address" />} />
    );
  }
  return (
    <Card title={about.title(landlord)} intro={about.body}>
      <div className="space-y-4">
        <Problem>{problem}</Problem>
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setProblem(undefined);
              const x = await acceptInvitation(token).catch(() => undefined);
              if (x?.ok) window.location.assign(x.to ?? "/welcome");
              else setProblem(x?.message ?? "We couldn't reach the server. Check your connection and try again.");
            })
          }
        >
          Accept the invitation
        </Button>
      </div>
    </Card>
  );
}
