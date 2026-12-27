import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/site";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/pricing", "/for-landlords", "/for-tenants", "/for-contractors", "/contact", "/register", "/privacy", "/cookies", "/terms"].map((path) => ({ url: new URL(path, siteUrl()).href }));
}
