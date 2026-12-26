import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/features/auth/card";
import { Invitation } from "@/features/auth/invitation";
import { findInvite } from "@/server/invites";
import { getActor } from "@/server/session";

export const metadata: Metadata = { title: "Invitation", referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [found, actor] = await Promise.all([findInvite(token), getActor()]);
  if (!found) {
    return (
      <Card title="This invitation no longer works" intro="It may have been used already, or it is more than 14 days old. If you have already accepted it, just sign in. Otherwise ask for a new one.">
        <ButtonLink href="/sign-in" variant="primary" size="lg" className="w-full">
          Sign in
        </ButtonLink>
      </Card>
    );
  }
  return <Invitation token={token} type={found.invite.type} landlord={found.org} email={found.invite.email} signedInAs={actor?.email} />;
}
