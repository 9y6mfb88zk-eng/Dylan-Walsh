import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Register } from "@/features/auth/register";
import { env } from "@/server/env";
import { getActor, homeFor } from "@/server/session";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => ({ ...pageMeta("/register", "Create an account", "Start a free 30-day trial of PropertyOS. No card needed."), robots: { index: env().SEARCH_INDEXING } });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await getActor();
  if (actor) redirect(homeFor(actor));
  return <Register initialKind={(await searchParams).as === "contractor" ? "contractor" : "landlord"} />;
}
