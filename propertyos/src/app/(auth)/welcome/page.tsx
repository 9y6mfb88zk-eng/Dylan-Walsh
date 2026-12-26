import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Welcome } from "@/features/auth/welcome";
import { getActor, homeFor } from "@/server/session";

export const metadata: Metadata = { title: "Welcome" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await getActor();
  if (!actor) redirect((await searchParams).error ? "/sign-in?notice=link" : "/sign-in");
  const home = homeFor(actor);
  if (home !== "/welcome") redirect(home);
  return <Welcome name={actor.name} email={actor.email} phone={actor.phone} kind={actor.kind} />;
}
