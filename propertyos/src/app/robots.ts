import type { MetadataRoute } from "next";
import { env } from "@/server/env";
import { siteUrl } from "@/server/site";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!env().SEARCH_INDEXING) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/app", "/tenant", "/contractor", "/admin", "/api/", "/invite/", "/welcome", "/go", "/sign-in", "/reset-password"] }, sitemap: new URL("/sitemap.xml", siteUrl()).href };
}
