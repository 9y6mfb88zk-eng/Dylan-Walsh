import type { Metadata } from "next";
import { AudiencePage } from "@/features/marketing/audience-page";
import { TenantFragment } from "@/features/marketing/fragments";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/for-tenants", "For tenants", "Report a repair from your phone, add photos, say when you are home and see when someone is coming. Free for tenants.");

export default function Page() {
  return (
    <AudiencePage
      picture={<TenantFragment />}
      page={{
        title: "Report it once, then see what's happening",
        intro: "Tell your landlord what has gone wrong, add a photo and say when you are home. You can see each step without having to ask.",
        button: { href: "/sign-in", label: "Sign in" },
        second: { href: "/contact", label: "Get help" },
        points: [
          ["Two minutes on your phone", "Say what has happened in your own words. There is nothing to install and nothing to pay."],
          ["Visits that suit you", "Say when you are home. When a visit is offered, agree to it or ask for another time."],
          ["No more chasing", "See whether a price is being agreed, when someone is coming, and read your landlord's messages."],
          ["You say when it's fixed", "When the work is finished you are asked if it worked. If it didn't, say so and the repair is opened again."],
        ],
        privacy: { title: "How to join", body: "Your landlord needs to use PropertyOS and invite you by email. You only ever see your own home and your own reports. In an emergency, always call the emergency services, or the National Gas Emergency Service on 0800 111 999 if you smell gas." },
      }}
    />
  );
}
