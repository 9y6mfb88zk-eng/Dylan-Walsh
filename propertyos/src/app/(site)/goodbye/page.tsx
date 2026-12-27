import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Goodbye", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="text-3xl font-semibold tracking-[-0.02em]">Your sign-in has been deleted</h1>
      <p className="mt-3 text-base">Thank you for trying PropertyOS. Backups that still contain your details are replaced over time, as our privacy policy explains.</p>
      <ButtonLink href="/" className="mt-7">
        Back to the home page
      </ButtonLink>
    </div>
  );
}
