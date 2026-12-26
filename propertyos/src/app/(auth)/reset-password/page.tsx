import type { Metadata } from "next";
import { ResetPassword } from "@/features/auth/password-reset";

// The address of this page holds the reset token, so it is never passed on to another page or site.
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await searchParams;
  return <ResetPassword token={typeof token === "string" ? token : undefined} />;
}
