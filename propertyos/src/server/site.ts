import "server-only";
import type { Metadata } from "next";
import { env } from "./env";

export const siteUrl = () => new URL(env().APP_URL);

/** Title, description, canonical address and social card for one public page. */
export function pageMeta(path: string, title: string, description: string, absolute = false): Metadata {
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "PropertyOS", locale: "en_GB", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}
