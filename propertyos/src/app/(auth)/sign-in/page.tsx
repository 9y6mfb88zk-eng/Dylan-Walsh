import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignIn } from "@/features/auth/sign-in";
import { nextPath } from "@/lib/next-path";
import { getActor, homeFor } from "@/server/session";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = { link: "That link has expired or has already been used. Sign in, and we will send you a new one if you need it.", ended: "You have been signed out. Sign in to carry on." };

/** `/go` works out where someone belongs once they are signed in. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const next = nextPath(q.next, "/go");
  const actor = await getActor();
  if (actor) redirect(next === "/go" ? homeFor(actor) : next);
  return <SignIn next={next} email={typeof q.email === "string" ? q.email.slice(0, 254) : undefined} notice={typeof q.notice === "string" ? NOTICES[q.notice] : undefined} />;
}
