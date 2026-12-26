import path from "node:path";
import type { NextConfig } from "next";

const headers = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const fonts = ["./node_modules/@expo-google-fonts/hanken-grotesk/400Regular/*.ttf", "./node_modules/@expo-google-fonts/hanken-grotesk/600SemiBold/*.ttf"];

const nextConfig: NextConfig = {
  // This app lives in a subfolder of a larger repository with its own lockfile.
  turbopack: { root: path.resolve(__dirname) },
  outputFileTracingRoot: path.resolve(__dirname),
  // A self-contained server for the Docker image.
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  // These read their own data files at run time, so they can't be bundled.
  serverExternalPackages: ["pdfkit", "nodemailer"],
  outputFileTracingIncludes: { "/api/invoices/[id]/pdf": [...fonts, "./node_modules/pdfkit/js/data/**"], "/opengraph-image": fonts },
  headers: async () => [
    { source: "/:path*", headers },
    // Social networks need to be able to show the preview picture.
    { source: "/opengraph-image", headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
  ],
};

export default nextConfig;
